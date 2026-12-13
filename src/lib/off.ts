import type { FoodCat, FoodItem } from '../content/foods';

const FIELDS = 'product_name,product_name_he,generic_name,generic_name_he,brands,quantity,product_quantity,product_quantity_unit,serving_quantity,categories_tags,nutriments';

/** Converts an Open Food Facts product response into our food format. Pure — unit tested. */
export function parseOff(code: string, json: unknown): { food: FoodItem; complete: boolean } | null {
  const j = json as { status?: number; product?: Record<string, unknown> };
  if (!j || j.status !== 1 || !j.product) return null;
  const p = j.product;
  const n = (p.nutriments ?? {}) as Record<string, number | string | undefined>;
  const serving = Number(p.serving_quantity);
  const num = (k: string) => {
    const v = Number(n[`${k}_100g`]);
    if (Number.isFinite(v) && v >= 0) return v;
    // some products list only "per serving": convert when the serving size is known
    const s = Number(n[`${k}_serving`]);
    return Number.isFinite(s) && s >= 0 && serving > 0 ? (s * 100) / serving : undefined;
  };
  let kcal = num('energy-kcal');
  const kj = num('energy') ?? num('energy-kj');
  if (kcal === undefined && kj !== undefined) kcal = kj / 4.184;
  let pr = num('proteins');
  let c = num('carbohydrates');
  let f = num('fat');
  // drinks and sweets often leave the zero rows empty: if what is filled in already explains the energy, the rest is 0
  if (kcal !== undefined && [pr, c, f].some((x) => x !== undefined) && [pr, c, f].some((x) => x === undefined)) {
    const known = 4 * (pr ?? 0) + 4 * (c ?? 0) + 9 * (f ?? 0);
    if (Math.abs(known - kcal) <= Math.max(5, kcal * 0.12)) { pr ??= 0; c ??= 0; f ??= 0; }
  }
  const tags = (Array.isArray(p.categories_tags) ? p.categories_tags : []).map(String);
  const qty = String(p.quantity ?? '');
  const unitWord = String(p.product_quantity_unit ?? '');
  const liquid = tags.some((t) => /beverages|drinks|sodas|juices|waters/.test(t)) || /\b(ml|l|cl)\b|מ"ל|מ״ל|ליטר/i.test(qty) || unitWord === 'ml';
  const alcohol = tags.some((t) => /alcoholic-beverages|beers|wines|spirits/.test(t));
  const cat: FoodCat = alcohol ? 'alcohol' : liquid ? 'drinks' : 'snacks';
  const base = String(p.product_name_he || p.generic_name_he || p.product_name || p.generic_name || '').trim();
  const brand = String(p.brands ?? '').split(',')[0].trim();
  const name = base ? (brand && !base.includes(brand) && base.length < 24 ? `${base} ${brand}` : base) : brand ? `${brand}` : `מוצר ${code}`;
  const pack = Number(p.product_quantity);
  const unit = Number.isFinite(serving) && serving > 0 ? { he: 'מנה', g: serving }
    : Number.isFinite(pack) && pack > 0 && pack <= 2000 ? { he: liquid ? (pack <= 355 ? 'פחית / בקבוק קטן' : 'בקבוק') : 'אריזה', g: pack } : undefined;
  const food: FoodItem = {
    id: `off-${code}`, he: name, cat, src: 'off', barcode: code,
    per100: { kcal: Math.round(kcal ?? 0), p: round1(pr ?? 0), c: round1(c ?? 0), f: round1(f ?? 0) },
    unit,
  };
  return { food, complete: kcal !== undefined && pr !== undefined && c !== undefined && f !== undefined };
}
const round1 = (x: number) => Math.round(x * 10) / 10;

/** Is there a real product name (not just "מוצר 729…")? Then the values can be looked up by name. */
export const hasRealName = (f: FoodItem) => !!f.he && !/^מוצר \d+$/.test(f.he);

export async function lookupBarcode(code: string): Promise<{ food: FoodItem; complete: boolean } | null> {
  const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) return null;
  return parseOff(code, await res.json());
}
