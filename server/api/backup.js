// סט נעים — encrypted cloud backup. The phone encrypts everything with a recovery code that never leaves it;
// this server only stores opaque bytes under an id derived from that code, so it cannot read anything.
// Big backups arrive in parts (≤ 3.5 MB each — Vercel caps a request/response at 4.5 MB).
import { del, head, list, put, BlobNotFoundError } from '@vercel/blob';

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

async function manifest(id) {
  try {
    const meta = await head(`b/${id}/manifest.json`);
    const r = await fetch(`${meta.url}?v=${encodeURIComponent(meta.etag)}`, { cache: 'no-store' });
    return r.ok ? await r.json() : null;
  } catch (e) { if (e instanceof BlobNotFoundError) return null; throw e; }
}

export const config = { api: { bodyParser: false } };

export default async function handler(req, res) {
  const origin = req.headers.origin || '';
  if (ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, POST, DELETE, OPTIONS'); res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') return res.status(ORIGINS.has(origin) ? 204 : 403).end();
  if (!process.env.BLOB_READ_WRITE_TOKEN) return res.status(503).json({ error: 'not_configured' });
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
      const r = await fetch(m.urls[i], { cache: 'no-store' });
      if (!r.ok) return res.status(502).json({ error: 'store' });
      res.setHeader('Content-Type', 'application/octet-stream');
      return res.status(200).send(Buffer.from(await r.arrayBuffer()));
    }

    if (req.method === 'PUT') { // one encrypted part
      if (limited(`p${ip}`, 120)) return res.status(429).json({ error: 'rate' });
      const ver = String(q.ver ?? ''), i = Number(q.part), n = Number(q.parts);
      if (!VER.test(ver) || !Number.isInteger(i) || !Number.isInteger(n) || n < 1 || n > MAX_PARTS || i < 0 || i >= n) return res.status(400).json({ error: 'part' });
      const body = await rawBody(req);
      if (!body.length || body.length > PART_MAX) return res.status(413).json({ error: 'size' });
      await put(`b/${id}/${ver}-${i}.bin`, body, { access: 'public', allowOverwrite: true, addRandomSuffix: false, contentType: 'application/octet-stream', cacheControlMaxAge: 60 });
      return res.status(200).json({ ok: true });
    }

    if (req.method === 'POST') { // commit: all parts are up → point the manifest at them, drop older versions
      if (limited(`c${ip}`, 60)) return res.status(429).json({ error: 'rate' });
      const ver = String(q.ver ?? ''), n = Number(q.parts);
      if (!VER.test(ver) || !Number.isInteger(n) || n < 1 || n > MAX_PARTS) return res.status(400).json({ error: 'part' });
      const { blobs } = await list({ prefix: `b/${id}/`, limit: 1000 });
      const mine = blobs.filter((b) => b.pathname.startsWith(`b/${id}/${ver}-`));
      const urls = Array.from({ length: n }, (_, i) => mine.find((b) => b.pathname === `b/${id}/${ver}-${i}.bin`)?.url);
      if (urls.some((u) => !u)) return res.status(409).json({ error: 'missing_parts' });
      const size = mine.reduce((s, b) => s + b.size, 0);
      await put(`b/${id}/manifest.json`, JSON.stringify({ ver, parts: n, size, urls, at: Date.now() }), { access: 'public', allowOverwrite: true, addRandomSuffix: false, contentType: 'application/json', cacheControlMaxAge: 60 });
      const old = blobs.filter((b) => b.pathname !== `b/${id}/manifest.json` && !b.pathname.startsWith(`b/${id}/${ver}-`)).map((b) => b.url);
      if (old.length) await del(old);
      return res.status(200).json({ ok: true, size });
    }

    if (req.method === 'DELETE') { // "delete my cloud backup"
      if (limited(`d${ip}`, 30)) return res.status(429).json({ error: 'rate' });
      const { blobs } = await list({ prefix: `b/${id}/`, limit: 1000 });
      if (blobs.length) await del(blobs.map((b) => b.url));
      return res.status(200).json({ ok: true, deleted: blobs.length });
    }
    return res.status(405).json({ error: 'method' });
  } catch (e) {
    if (e?.message === 'too_big') return res.status(413).json({ error: 'size' });
    return res.status(502).json({ error: 'store' });
  }
}
