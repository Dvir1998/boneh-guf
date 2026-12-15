// One-time: copy the shared products from the old Vercel Blob store into Supabase. Removed after the move.
import { createHash } from 'node:crypto';
import { list } from '@vercel/blob';
import { rpc } from '../lib/sb.js';

const TOKEN_SHA = 'da60630aee26a9649d645f61123eaa0d3b9a933e9664dcd2d1a126742b3deb0d';

export default async function handler(req, res) {
  const t = String(req.headers.authorization || '').replace(/^Bearer /, '');
  if (createHash('sha256').update(t).digest('hex') !== TOKEN_SHA) return res.status(403).json({ error: 'no' });
  let cursor, copied = 0, kept = 0, failed = 0;
  do {
    const r = await list({ prefix: 'p/', limit: 1000, cursor });
    for (const b of r.blobs) {
      try {
        const p = await (await fetch(b.url, { cache: 'no-store' })).json();
        const s = await rpc('product_save', { p });
        if (s?.saved) copied++; else if (s?.error) failed++; else kept++;
      } catch { failed++; }
    }
    cursor = r.cursor;
  } while (cursor);
  return res.status(200).json({ copied, kept, failed });
}
