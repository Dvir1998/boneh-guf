/**
 * Automatic, end-to-end encrypted cloud backup.
 * The phone makes a recovery code (20 characters, ~100 bits). From it come both the storage id and the AES key,
 * so the server only ever sees an id and unreadable bytes. Lose the phone → type the code on the new one → everything returns.
 */
import { exportAll, getMeta, importAll, setMeta } from '../data/db';
import { getMode, setMode } from './theme';

export const BACKUP_URL = 'https://boneh-guf-server.vercel.app/api/backup';
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // no 0/O, 1/I/L — easy to read aloud and type
const PART = 3_400_000;
const MAGIC = [83, 78, 49]; // "SN1"
export const DAY_MS = 864e5;

/** A new recovery code, shown as XXXX-XXXX-XXXX-XXXX-XXXX. */
export function newCode(rand: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  const b = rand(20);
  const chars = Array.from(b, (x) => ALPHABET[x % 32]).join('');
  return chars.match(/.{4}/g)!.join('-');
}

/** Tolerant of spaces, dashes and lower case. */
export function normCode(s: string): string {
  return s.toUpperCase().split('').filter((c) => ALPHABET.includes(c)).join('');
}
export const validCode = (s: string) => normCode(s).length === 20;

const enc = new TextEncoder();
type Bytes = Uint8Array<ArrayBuffer>;
const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');

export async function codeId(code: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(`setnaim-id:${normCode(code)}`)));
}

async function codeKey(code: string): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', enc.encode(normCode(code)), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('setnaim-backup-v1'), iterations: 150_000 },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

async function pipe(data: Bytes, stream: CompressionStream | DecompressionStream): Promise<Bytes> {
  const out = new Blob([data]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}
const canZip = () => typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';

/** text → "SN1" | gzip flag | iv(12) | AES-GCM(ciphertext). */
export async function seal(text: string, code: string): Promise<Bytes> {
  const zip = canZip();
  const plain: Bytes = zip ? await pipe(enc.encode(text) as Bytes, new CompressionStream('gzip')) : (enc.encode(text) as Bytes);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await codeKey(code), plain));
  const out = new Uint8Array(4 + 12 + ct.length);
  out.set(MAGIC, 0); out[3] = zip ? 1 : 0; out.set(iv, 4); out.set(ct, 16);
  return out;
}

export async function open(bytes: Bytes, code: string): Promise<string> {
  if (bytes.length < 17 || MAGIC.some((m, i) => bytes[i] !== m)) throw new Error('הקובץ בענן לא תקין.');
  let plain: Bytes;
  try {
    plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(4, 16) }, await codeKey(code), bytes.slice(16)));
  } catch { throw new Error('הקוד לא מתאים לגיבוי הזה. בדוק שהקלדת אותו נכון.'); }
  return new TextDecoder().decode(bytes[3] === 1 ? await pipe(plain, new DecompressionStream('gzip')) : plain);
}

export interface CloudState { code?: string; on: boolean; last?: number; lastSize?: number; lastHash?: string; error?: string }
export const getCloud = async (): Promise<CloudState> => (await getMeta<CloudState>('cloud')) ?? { on: false };
const setCloud = async (patch: Partial<CloudState>) => setMeta('cloud', { ...(await getCloud()), ...patch });

/** Turn on: make (or keep) the code and upload right away. */
export async function enableCloud(): Promise<string> {
  const cur = await getCloud();
  const code = cur.code ?? newCode();
  await setCloud({ code, on: true, error: undefined });
  await backupNow();
  return code;
}
export const disableCloud = () => setCloud({ on: false });

/** Encrypt and upload everything; replaces the previous cloud copy only after every part arrived. */
/** Same data → same fingerprint (the export time is left out). */
export async function fingerprint(text: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(text.replace(/"exportedAt":\d+,?/, ''))));
}

export async function backupNow(opts: { ifChanged?: boolean } = {}): Promise<{ size: number; skipped?: boolean }> {
  const st = await getCloud();
  if (!st.code) throw new Error('אין קוד גיבוי');
  const text = await exportAll({ theme: getMode() });
  const fp = await fingerprint(text);
  // nothing changed since the last copy → don't upload again (a full week still refreshes it)
  if (opts.ifChanged && st.lastHash === fp && st.last && Date.now() - st.last < DAY_MS * 7) return { size: st.lastSize ?? 0, skipped: true };
  const bytes = await seal(text, st.code);
  const id = await codeId(st.code);
  const ver = String(Date.now());
  const parts = Math.max(1, Math.ceil(bytes.length / PART));
  if (parts > 14) throw new Error('הגיבוי גדול מדי לענן (מעל 50MB) — אפשר לגבות לקובץ.');
  try {
    for (let i = 0; i < parts; i++) {
      const r = await fetch(`${BACKUP_URL}?id=${id}&ver=${ver}&part=${i}&parts=${parts}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: bytes.slice(i * PART, (i + 1) * PART), signal: AbortSignal.timeout(60_000),
      });
      if (!r.ok) throw new Error(`upload ${r.status}`);
    }
    const c = await fetch(`${BACKUP_URL}?id=${id}&ver=${ver}&parts=${parts}`, { method: 'POST', signal: AbortSignal.timeout(30_000) });
    if (!c.ok) throw new Error(`commit ${c.status}`);
  } catch (e) {
    await setCloud({ error: 'הגיבוי לענן לא הצליח — ננסה שוב בפעם הבאה שהאפליקציה תיפתח.' });
    throw e;
  }
  await setCloud({ last: Date.now(), lastSize: bytes.length, lastHash: fp, error: undefined });
  await setMeta('lastBackup', Date.now());
  return { size: bytes.length };
}

/** Once a day, quietly, when the app is opened or comes back to the front. Never throws. */
export async function autoBackup(now = Date.now()): Promise<boolean> {
  try {
    const st = await getCloud();
    if (!st.on || !st.code || !navigator.onLine) return false;
    if (st.last && now - st.last < DAY_MS * 0.85) return false;
    return !(await backupNow({ ifChanged: true })).skipped;
  } catch { return false; }
}

/** When was the last cloud copy (to show before restoring)? null = nothing stored for this code. */
export async function cloudInfo(code: string): Promise<{ at: number; size: number } | null> {
  const r = await fetch(`${BACKUP_URL}?id=${await codeId(code)}`, { signal: AbortSignal.timeout(20_000) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('לא הצלחתי להגיע לשרת — בדוק אינטרנט ונסה שוב.');
  const j = await r.json();
  return { at: j.at, size: j.size };
}

/** Download, decrypt and restore. The code is kept, so this phone continues backing up to the same place. */
export async function restoreCloud(code: string) {
  const id = await codeId(code);
  const m = await fetch(`${BACKUP_URL}?id=${id}`, { signal: AbortSignal.timeout(20_000) });
  if (m.status === 404) throw new Error('לא נמצא גיבוי עם הקוד הזה. בדוק את הקוד.');
  if (!m.ok) throw new Error('לא הצלחתי להגיע לשרת — בדוק אינטרנט ונסה שוב.');
  const { parts } = await m.json();
  const chunks: Bytes[] = [];
  for (let i = 0; i < parts; i++) {
    const r = await fetch(`${BACKUP_URL}?id=${id}&part=${i}`, { signal: AbortSignal.timeout(60_000) });
    if (!r.ok) throw new Error('ההורדה נקטעה — נסה שוב.');
    chunks.push(new Uint8Array(await r.arrayBuffer()));
  }
  const all = new Uint8Array(chunks.reduce((s, c) => s + c.length, 0));
  let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
  const r = await importAll(await open(all, code));
  if (!r.ok) throw new Error(r.error ?? 'השחזור נכשל.');
  if (r.settings?.theme) setMode(r.settings.theme);
  await setCloud({ code: normCodeDisplay(code), on: true, last: Date.now(), error: undefined });
  return r;
}

const normCodeDisplay = (c: string) => normCode(c).match(/.{4}/g)!.join('-');
