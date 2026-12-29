import Dexie, { type Table } from 'dexie';
import type { FoodItem } from '../content/foods';
import type { Profile, Session } from '../engine/model';
import type { Macros, WeightEntry } from '../engine/nutrition';
import { BACKUP_APP, BACKUP_VERSION, EXTRA_TABLES, parseBackup, type BackupData, type BackupSettings } from './backup';

interface KV { key: string; value: unknown }

export type MealId = 'breakfast' | 'lunch' | 'dinner' | 'snacks';

export interface FoodEntry {
  id: string;
  date: string;
  meal: MealId;
  name: string;
  grams: number;
  macros: Macros;
  foodId?: string;
  /** When it was eaten (ms) — the user can set it; the food day and the timing advice use it. */
  at: number;
  /** The amount as the person counted it: "3 עוגיות". */
  amt?: string;
  /** Grams of pure alcohol in this entry, for the night-out count. */
  alc?: number;
}

export interface SavedMeal {
  id: string;
  name: string;
  items: Omit<FoodEntry, 'id' | 'date' | 'meal' | 'at'>[];
}

export interface CreatineEntry { date: string; g: number }

/** Body measurements in cm, one entry per day. */
export interface Measure { date: string; waist?: number; chest?: number; arm?: number; shoulders?: number; thigh?: number }
export type Pose = 'front' | 'side' | 'back';
/** Progress photo — stored as a compressed JPEG data URL so it lives on the phone and travels with backups. */
export interface ProgressPhoto { id: string; date: string; pose: Pose; dataUrl: string }
export interface WaterEntry { date: string; ml: number }
/** One cardio block (treadmill, bike…). kcal is an estimate from METs × body weight. */
export interface CardioEntry { id: string; date: string; at: number; kind: string; minutes: number; level: 1 | 2 | 3; kcal: number; /** Set on the one-per-day entry that holds the phone's step count. */ steps?: number }

class AppDB extends Dexie {
  kv!: Table<KV, string>;
  sessions!: Table<Session, string>;
  food!: Table<FoodEntry, string>;
  myFoods!: Table<FoodItem, string>;
  savedMeals!: Table<SavedMeal, string>;
  weights!: Table<WeightEntry, string>;
  creatine!: Table<CreatineEntry, string>;
  measures!: Table<Measure, string>;
  photos!: Table<ProgressPhoto, string>;
  water!: Table<WaterEntry, string>;
  cardio!: Table<CardioEntry, string>;
  constructor() {
    super('boneh-guf');
    this.version(1).stores({ kv: 'key', sessions: 'id, start' });
    this.version(2).stores({
      kv: 'key', sessions: 'id, start',
      food: 'id, date', myFoods: 'id, barcode', savedMeals: 'id', weights: 'date', creatine: 'date',
    });
    this.version(3).stores({
      kv: 'key', sessions: 'id, start',
      food: 'id, date', myFoods: 'id, barcode', savedMeals: 'id', weights: 'date', creatine: 'date',
      measures: 'date', photos: 'id, date', water: 'date',
    });
    this.version(4).stores({
      kv: 'key', sessions: 'id, start',
      food: 'id, date', myFoods: 'id, barcode', savedMeals: 'id', weights: 'date', creatine: 'date',
      measures: 'date', photos: 'id, date', water: 'date', cardio: 'id, date',
    });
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

export async function exportAll(settings?: BackupSettings): Promise<string> {
  const extra: Record<string, unknown[]> = {};
  for (const t of EXTRA_TABLES) extra[t] = await db.table(t).toArray();
  const data: BackupData = {
    app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: Date.now(),
    profile: await getProfile(), sessions: await listSessions(), extra,
    settings: { ...settings, music: (await getMeta<string>('music')) ?? undefined },
  };
  return JSON.stringify(data);
}

/** Validates first; on any error nothing is changed. */
export async function importAll(json: string): Promise<{ ok: boolean; error?: string; count?: number; hasProfile?: boolean; settings?: BackupSettings }> {
  const parsed = parseBackup(json);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  const { profile, sessions, extra, settings } = parsed.data;
  const tables = [db.kv, db.sessions, ...EXTRA_TABLES.map((t) => db.table(t))];
  await db.transaction('rw', tables, async () => {
    if (profile) await setKV('profile', profile);
    await db.sessions.clear();
    await db.sessions.bulkPut(sessions);
    if (extra) {
      for (const t of EXTRA_TABLES) {
        if (!extra[t]) continue;
        await db.table(t).clear();
        await db.table(t).bulkPut(extra[t]);
      }
    }
  });
  if (settings?.music) await setMeta('music', settings.music);
  await setMeta('lastBackup', Date.now());
  return { ok: true, count: sessions.length, hasProfile: !!profile, settings };
}

/** Ask the browser not to evict our data under storage pressure. */
export async function requestPersistence() {
  try { await navigator.storage?.persist?.(); } catch { /* not supported */ }
}
