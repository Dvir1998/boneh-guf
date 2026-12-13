/**
 * The shared barcode database on our server: a product one person taught (from a label photo or by hand)
 * is recognised on every phone after that. Only the product's name and values are sent — nothing about the person.
 */
import type { FoodCat, FoodItem } from '../content/foods';

export const PRODUCTS_URL = 'https://boneh-guf-server.vercel.app/api/products';
export type ShareSource = 'label' | 'known' | 'guess' | 'manual';

interface Shared { code: string; name: string; cat: FoodCat; per100: { kcal: number; p: number; c: number; f: number }; size: number; unitName?: string; source: ShareSource }

export function fromShared(s: Shared): FoodItem {
  const liquid = s.cat === 'drinks' || s.cat === 'alcohol';
  return {
    id: `com-${s.code}`, he: s.name, cat: s.cat, src: 'community', barcode: s.code, per100: s.per100,
    unit: s.size > 0 ? { he: s.unitName || (liquid ? (s.size <= 355 ? 'פחית / בקבוק קטן' : 'בקבוק') : 'אריזה'), g: s.size } : undefined,
  };
}

export async function sharedLookup(code: string): Promise<FoodItem | null> {
  try {
    const r = await fetch(`${PRODUCTS_URL}?code=${encodeURIComponent(code)}`, { signal: AbortSignal.timeout(9000) }); // a cold server start can take a few seconds
    if (!r.ok) return null;
    return fromShared(await r.json());
  } catch { return null; }
}

/** Fire-and-forget: teach the shared database. Failures are silent — the product is saved on the phone anyway. */
export async function shareProduct(f: FoodItem, source: ShareSource): Promise<boolean> {
  if (!f.barcode) return false;
  try {
    const r = await fetch(PRODUCTS_URL, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15000),
      body: JSON.stringify({ code: f.barcode, name: f.he, cat: f.cat, per100: f.per100, size: f.unit?.g ?? 0, unitName: f.unit?.he ?? '', source }),
    });
    return r.ok;
  } catch { return false; }
}
