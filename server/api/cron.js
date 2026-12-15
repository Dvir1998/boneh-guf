// Daily: keeps the free Supabase project awake (it sleeps after 7 idle days) and clears per-network counters older than 2 days.
import { rpc, sbReady } from '../lib/sb.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!sbReady()) return res.status(503).json({ error: 'not_configured' });
  const removed = await rpc('housekeep').catch(() => null);
  return res.status(removed === null ? 502 : 200).json({ ok: removed !== null, removed });
}
