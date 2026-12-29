// סט נעים — shared barcode database. One product a scanner didn't know is taught once (from a label photo or by hand)
// and every phone recognises it from then on. Stored as public JSON blobs p/<barcode>.json: product name and
// per-100 values only — nothing about who added it. Optionally also sent to Open Food Facts (label reads only).
// Since Dec 2026 the products live in Supabase (table products: no monthly write cap). The old Vercel Blob copy
// is read only as a fallback, and anything found there is copied over on first use.
import { head, BlobNotFoundError } from '@vercel/blob';
import { RANK, cleanProduct, validCode } from '../lib/product.js';
import { rpc, sbReady } from '../lib/sb.js';

const ORIGINS = new Set(['https://dvir1998.github.io', 'http://localhost:4173', 'http://localhost:5173']);
const READY = () => sbReady();
const hits = new Map();
function limited(ip, max = 60) {
  const now = Date.now(), list = (hits.get(ip) || []).filter((t) => now - t < 3600_000);
  if (list.length >= max) { hits.set(ip, list); return true; }
  list.push(now); hits.set(ip, list); if (hits.size > 5000) hits.clear();
  return false;
}

async function readBlob(code) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return null;
  try {
    const meta = await head(`p/${code}.json`);
    const r = await fetch(`${meta.url}?v=${encodeURIComponent(meta.etag)}`, { cache: 'no-store' });
    return r.ok ? await r.json() : null;
  } catch (e) {
    if (e instanceof BlobNotFoundError) return null;
    return null; // the old store is only a fallback: never let it break a lookup
  }
}

/** The database decides: validates, and keeps the better source (label > manual > known > guess). */
const save = (p) => rpc('product_save', { p });

async function read(code) {
  const row = await rpc('product_get', { p_code: code });
  if (row) return row;
  const old = await readBlob(code);
  if (old) await save(old).catch(() => {});
  return old;
}

/** Open Food Facts write API — only for values copied from a real label, and only when OFF lacks them. */
async function sendToOff(p) {
  const user = process.env.OFF_USER, pass = process.env.OFF_PASS;
  if (!user || !pass || p.source !== 'label') return 'skipped';
  const ua = 'SetNaim/1.0 (https://dvir1998.github.io/boneh-guf/)';
  try {
    const cur = await fetch(`https://world.openfoodfacts.org/api/v2/product/${p.code}.json?fields=nutriments`, { headers: { 'User-Agent': ua }, signal: AbortSignal.timeout(6000) }).then((r) => r.json()).catch(() => ({}));
    if (cur?.product?.nutriments?.['energy-kcal_100g'] !== undefined) return 'exists';
    const form = new URLSearchParams({
      code: p.code, user_id: user, password: pass, lc: 'he', product_name_he: p.name, nutrition_data_per: '100g',
      'nutriment_energy-kcal': String(p.per100.kcal), 'nutriment_energy-kcal_unit': 'kcal',
      nutriment_proteins: String(p.per100.p), nutriment_carbohydrates: String(p.per100.c), nutriment_fat: String(p.per100.f),
      countries: 'Israel', comment: 'Values read from the package label in the Set Naim app',
      ...(p.size ? { quantity: `${p.size} ${p.cat === 'drinks' || p.cat === 'alcohol' ? 'ml' : 'g'}` } : {}),
    });
    const r = await fetch('https://world.openfoodfacts.org/cgi/product_jqm2.pl', { method: 'POST', headers: { 'User-Agent': ua, 'Content-Type': 'application/x-www-form-urlencoded' }, body: form, signal: AbortSignal.timeout(10000) });
    return r.ok ? 'sent' : `off_${r.status}`;
  } catch { return 'off_error'; }
}

export default async function handler(req, res) {
  const origin = req.headers.origin || '';
  if (ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS'); res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') return res.status(ORIGINS.has(origin) ? 204 : 403).end();
  if (!READY()) return res.status(503).json({ error: 'not_configured' });
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';

  if (req.method === 'GET' && req.query?.q !== undefined) {
    // name search across every supermarket product (public price files), with values where someone already taught them
    const q = String(req.query.q).slice(0, 60);
    if (limited(`s${ip}`, 900)) return res.status(429).json({ error: 'rate' });
    const rows = await rpc('catalog_search', { p_q: q, p_limit: 30 }).catch(() => null);
    if (!rows) return res.status(502).json({ error: 'store' });
    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.status(200).json(rows);
  }
  if (req.method === 'GET') {
    const code = String(req.query?.code ?? '');
    if (!validCode(code)) return res.status(400).json({ error: 'code' });
    if (limited(`g${ip}`, 600)) return res.status(429).json({ error: 'rate' });
    const p = await read(code).catch(() => undefined);
    if (p === undefined) return res.status(502).json({ error: 'store' });
    res.setHeader('Cache-Control', 'public, max-age=60');
    if (p) return res.status(200).json(p);
    // not taught yet, but the chains' price files know its name — sent on a 404 so older app versions ignore it
    const cat = await rpc('catalog_get', { p_code: code }).catch(() => null);
    return res.status(404).json(cat ? { error: 'not_found', catalog: cat } : { error: 'not_found' });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  if (!ORIGINS.has(origin)) return res.status(403).json({ error: 'origin' });
  if (limited(`p${ip}`, 60)) return res.status(429).json({ error: 'rate' });
  if (req.body?.pieceG !== undefined) { // what one unit weighs, counted by someone holding the package
    const code = String(req.body.code ?? ''), g = Number(req.body.pieceG);
    if (!validCode(code) || !(g >= 0.5 && g <= 1500)) return res.status(400).json({ error: 'piece' });
    const r = await rpc('piece_save', { p_code: code, p_g: Math.round(g * 10) / 10 }).catch(() => null);
    return r ? res.status(r.error ? 400 : 200).json(r) : res.status(502).json({ error: 'store' });
  }
  const { product, error } = cleanProduct(req.body || {});
  if (error) return res.status(400).json({ error });
  const cur = await read(product.code).catch(() => null);
  // a label read beats a hand entry beats a recognised product beats a guess; equal sources keep the first
  if (cur && RANK[cur.source] >= RANK[product.source]) return res.status(200).json({ saved: false, reason: 'kept', product: cur });
  const r = await save(product);
  if (r?.error) return res.status(400).json({ error: 'values' });
  if (!r?.saved) return res.status(200).json({ saved: false, reason: 'kept', product: r.product });
  const off = await sendToOff(product);
  return res.status(200).json({ saved: true, off, product });
}
