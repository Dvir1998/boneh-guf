// סט נעים — encrypted cloud backup. The phone encrypts everything with a recovery code that never leaves it;
// this server only stores opaque bytes under an id derived from that code, so it cannot read anything.
// Big backups arrive in parts (≤ 3.5 MB each — Vercel caps a request/response at 4.5 MB).
// Since Dec 2026 the bytes live in Supabase (table backup_parts, reached only through backup_* functions):
// no monthly write cap. Backups made before the move are still read from Vercel Blob until the phone's next backup.
import { del, head, list, BlobNotFoundError } from '@vercel/blob';
import { rpc, sbReady } from '../lib/sb.js';

const ORIGINS = new Set(['https://dvir1998.github.io', 'http://localhost:4173', 'http://localhost:5173']);
const PART_MAX = 3_600_000;
const MAX_PARTS = 14; // ≈ 50 MB per person
const ID = /^[0-9a-f]{64}$/;
const VER = /^\d{10,16}$/;

const hits = new Map();
function limited(key, max) {
  const now = Date.now(), list_ = (hits.get(key) || []).filter((t) => now - t < 3600_000);
  if (list_.length >= max) { hits.set(key, list_); return true; }
  list_.push(now); hits.set(key, list_); if (hits.size > 5000) hits.clear();
  return false;
}

async function rawBody(req) {
  if (Buffer.isBuffer(req.body)) return req.body;
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > PART_MAX + 1024) throw new Error('too_big'); chunks.push(c); }
  return Buffer.concat(chunks);
}

/** A backup from before the move (Vercel Blob), or null. */
async function oldManifest(id) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return null;
  try {
    const meta = await head(`b/${id}/manifest.json`);
    const r = await fetch(`${meta.url}?v=${encodeURIComponent(meta.etag)}`, { cache: 'no-store' });
    return r.ok ? { ...(await r.json()), old: true } : null;
  } catch (e) { if (e instanceof BlobNotFoundError) return null; return null; }
}

async function manifest(id) {
  const [row] = await rpc('backup_info', { p_id: id });
  if (row) return { ver: row.ver, parts: row.parts, size: Number(row.size), at: Number(row.at) };
  return oldManifest(id);
}

export const config = { api: { bodyParser: false } };

export default async function handler(req, res) {
  const origin = req.headers.origin || '';
  if (ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, POST, DELETE, OPTIONS'); res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') return res.status(ORIGINS.has(origin) ? 204 : 403).end();
  if (!sbReady()) return res.status(503).json({ error: 'not_configured' });
  if (!ORIGINS.has(origin)) return res.status(403).json({ error: 'origin' });
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  const q = req.query || {};
  const id = String(q.id ?? '');
  if (!ID.test(id)) return res.status(400).json({ error: 'id' });
  res.setHeader('Cache-Control', 'no-store');

  try {
    if (req.method === 'GET') {
      if (limited(`g${ip}`, 300)) return res.status(429).json({ error: 'rate' });
      const m = await manifest(id);
      if (!m) return res.status(404).json({ error: 'not_found' });
      if (q.part === undefined) return res.status(200).json({ ver: m.ver, parts: m.parts, size: m.size, at: m.at });
      const i = Number(q.part);
      if (!Number.isInteger(i) || i < 0 || i >= m.parts) return res.status(400).json({ error: 'part' });
      let bytes;
      if (m.old) {
        const r = await fetch(m.urls[i], { cache: 'no-store' });
        bytes = r.ok ? Buffer.from(await r.arrayBuffer()) : null;
      } else {
        const b64 = await rpc('backup_part', { p_id: id, p_part: i }, 30_000);
        bytes = b64 ? Buffer.from(b64, 'base64') : null;
      }
      if (!bytes) return res.status(502).json({ error: 'store' });
      res.setHeader('Content-Type', 'application/octet-stream');
      return res.status(200).send(bytes);
    }

    if (req.method === 'PUT') { // one encrypted part
      if (limited(`p${ip}`, 120)) return res.status(429).json({ error: 'rate' });
      const ver = String(q.ver ?? ''), i = Number(q.part), n = Number(q.parts);
      if (!VER.test(ver) || !Number.isInteger(i) || !Number.isInteger(n) || n < 1 || n > MAX_PARTS || i < 0 || i >= n) return res.status(400).json({ error: 'part' });
      const body = await rawBody(req);
      if (!body.length || body.length > PART_MAX) return res.status(413).json({ error: 'size' });
      const ok = await rpc('backup_put', { p_id: id, p_ver: ver, p_part: i, p_parts: n, p_data: body.toString('base64') }, 60_000);
      if (!ok) return res.status(507).json({ error: 'store_full' });
      return res.status(200).json({ ok: true });
    }

    if (req.method === 'POST') { // commit: all parts are up → point the manifest at them, drop older versions
      if (limited(`c${ip}`, 60)) return res.status(429).json({ error: 'rate' });
      const ver = String(q.ver ?? ''), n = Number(q.parts);
      if (!VER.test(ver) || !Number.isInteger(n) || n < 1 || n > MAX_PARTS) return res.status(400).json({ error: 'part' });
      const size = Number(await rpc('backup_commit', { p_id: id, p_ver: ver, p_parts: n }));
      if (size < 0) return res.status(409).json({ error: 'missing_parts' });
      return res.status(200).json({ ok: true, size });
    }

    if (req.method === 'DELETE') { // "delete my cloud backup" — everywhere, the old store included
      if (limited(`d${ip}`, 30)) return res.status(429).json({ error: 'rate' });
      const n = Number(await rpc('backup_delete', { p_id: id })) || 0;
      let oldCount = 0;
      if (process.env.BLOB_READ_WRITE_TOKEN) {
        const { blobs } = await list({ prefix: `b/${id}/`, limit: 1000 }).catch(() => ({ blobs: [] }));
        if (blobs.length) { await del(blobs.map((b) => b.url)); oldCount = blobs.length; }
      }
      return res.status(200).json({ ok: true, deleted: n + oldCount });
    }
    return res.status(405).json({ error: 'method' });
  } catch (e) {
    if (e?.message === 'too_big') return res.status(413).json({ error: 'size' });
    return res.status(502).json({ error: 'store' });
  }
}
