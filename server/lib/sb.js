// Thin Supabase client for the סט נעים server (no SDK: plain REST, so cold starts stay fast).
// The key below is the project's *publishable* key: it is meant to be public. It can't read or write any table —
// the database only lets it call a few validated functions (product_get/save, backup_*, bump, stats, housekeep).
import { createHash } from 'node:crypto';

const URL_ = () => process.env.SUPABASE_URL || 'https://jxeudkxezavwwgaqihzp.supabase.co';
const KEY = () => process.env.SUPABASE_KEY || 'sb_publishable_qB1psnhUoeZev0bz3F--KA_w7RIfTSl';
export const sbReady = () => !!(URL_() && KEY());

export async function rpc(name, args = {}, timeout = 8000) {
  const r = await fetch(`${URL_()}/rest/v1/rpc/${name}`, {
    method: 'POST', headers: { apikey: KEY(), 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(timeout),
  });
  if (!r.ok) throw new Error(`sb ${r.status}`);
  return r.json();
}

// ---- durable limits (survive cold starts and many instances) ----
/** Per-person key without storing the IP: a one-way hash that also changes every day. Rows are deleted after 2 days. */
export const ipKey = (ip, what) => `ip:${createHash('sha256').update(`setnaim:${new Date().toISOString().slice(0, 10)}:${ip}`).digest('hex').slice(0, 24)}:${what}`;

/** Count one more; returns the new count, or 0 if the database could not be reached (callers then fail open). */
export async function bump(k, by = 1) {
  if (!sbReady()) return 0;
  try { return Number(await rpc('bump', { k, by })) || 0; } catch { return 0; }
}
