// Daily: keeps the free Supabase project awake (it sleeps after 7 idle days), clears per-network counters older
// than 2 days, and runs a health check of every server feature. Results show at the top of /api/stats.
import { bump, rpc, sbReady } from '../lib/sb.js';

const BASE = 'https://boneh-guf-server.vercel.app/api';
const ORIGIN = { Origin: 'https://dvir1998.github.io' };

async function check(name, fn) {
  try { const ok = await fn(); await bump(`health-${ok ? 'ok' : 'fail'}:${name}`); return [name, ok]; }
  catch { await bump(`health-fail:${name}`); return [name, false]; }
}

export async function healthChecks() {
  return Object.fromEntries(await Promise.all([
    check('ai', async () => {
      const r = await fetch(`${BASE}/analyze`, { method: 'POST', headers: { ...ORIGIN, 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'name', hint: 'במבה אסם 80 גרם | 7290000066318' }), signal: AbortSignal.timeout(60_000) });
      const j = await r.json(); return r.ok && Number(j?.per100?.kcal) > 300;
    }),
    check('barcodes', async () => {
      const r = await fetch(`${BASE}/products?code=7290000066318`, { headers: ORIGIN, signal: AbortSignal.timeout(20_000) });
      const j = await r.json(); return r.ok && /במבה/.test(j?.name ?? '');
    }),
    check('backup', async () => {
      const id = 'f'.repeat(63) + '0', ver = String(Date.now());
      const ok = await rpc('backup_put', { p_id: id, p_ver: ver, p_part: 0, p_parts: 1, p_data: Buffer.from('health').toString('base64') });
      const size = Number(await rpc('backup_commit', { p_id: id, p_ver: ver, p_parts: 1 }));
      const back = Buffer.from((await rpc('backup_part', { p_id: id, p_part: 0 })) || '', 'base64').toString();
      await rpc('backup_delete', { p_id: id });
      return ok && size === 6 && back === 'health';
    }),
  ]));
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!sbReady()) return res.status(503).json({ error: 'not_configured' });
  const removed = await rpc('housekeep').catch(() => null);
  const health = await healthChecks();
  return res.status(200).json({ ok: removed !== null && Object.values(health).every(Boolean), removed, health });
}
