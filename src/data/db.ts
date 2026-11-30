import Dexie, { type Table } from 'dexie';
import type { Profile, Session } from '../engine/model';
import { BACKUP_APP, BACKUP_VERSION, parseBackup, type BackupData } from './backup';

interface KV { key: string; value: unknown }

class AppDB extends Dexie {
  kv!: Table<KV, string>;
  sessions!: Table<Session, string>;
  constructor() {
    super('boneh-guf');
    this.version(1).stores({ kv: 'key', sessions: 'id, start' });
  }
}

export const db = new AppDB();

async function getKV<T>(key: string): Promise<T | null> {
  return ((await db.kv.get(key))?.value as T) ?? null;
}
async function setKV(key: string, value: unknown) {
  await db.kv.put({ key, value });
}

export const getProfile = () => getKV<Profile>('profile');
export const saveProfile = (p: Profile) => setKV('profile', p);

export const listSessions = () => db.sessions.orderBy('start').toArray();
export const saveSession = (s: Session) => db.sessions.put(s);
export const deleteSession = (id: string) => db.sessions.delete(id);

/** The workout in progress is saved on every logged set so closing the app loses nothing. */
export const getActive = () => getKV<Session>('active');
export const saveActive = (s: Session) => setKV('active', s);
export const clearActive = () => db.kv.delete('active');

export const getMeta = <T>(k: string) => getKV<T>(`meta:${k}`);
export const setMeta = (k: string, v: unknown) => setKV(`meta:${k}`, v);

export async function exportAll(): Promise<string> {
  const data: BackupData = {
    app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: Date.now(),
    profile: await getProfile(), sessions: await listSessions(),
  };
  return JSON.stringify(data);
}

/** Validates first; on any error nothing is changed. */
export async function importAll(json: string): Promise<{ ok: boolean; error?: string; count?: number }> {
  const parsed = parseBackup(json);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  const { profile, sessions } = parsed.data;
  await db.transaction('rw', db.kv, db.sessions, async () => {
    if (profile) await setKV('profile', profile);
    await db.sessions.clear();
    await db.sessions.bulkPut(sessions);
  });
  await setMeta('lastBackup', Date.now());
  return { ok: true, count: sessions.length };
}

/** Ask the browser not to evict our data under storage pressure. */
export async function requestPersistence() {
  try { await navigator.storage?.persist?.(); } catch { /* not supported */ }
}
