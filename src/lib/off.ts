import type { FoodItem } from '../content/foods';

/** Converts an Open Food Facts product response into our food format. Pure — unit tested. */
export function parseOff(code: string, json: unknown): { food: FoodItem; complete: boolean } | null {
  const j = json as { status?: number; product?: Record<string, unknown> };
  if (!j || j.status !== 1 || !j.product) return null;
  const p = j.product;
  const n = (p.nutriments ?? {}) as Record<string, number | string | undefined>;
  const num = (k: string) => {
    const v = Number(n[k]);
    return Number.isFinite(v) && v >= 0 ? v : undefined;
  };
  let kcal = num('energy-kcal_100g');
  const kj = num('energy_100g') ?? num('energy-kj_100g');
  if (kcal === undefined && kj !== undefined) kcal = kj / 4.184;
  const pr = num('proteins_100g');
  const c = num('carbohydrates_100g');
  const f = num('fat_100g');
  const name = String(p.product_name_he || p.product_name || p.generic_name || '').trim() || `מוצר ${code}`;
  const serving = Number(p.serving_quantity);
  const food: FoodItem = {
    id: `off-${code}`, he: name, cat: 'snacks', src: 'off', barcode: code,
    per100: { kcal: Math.round(kcal ?? 0), p: pr ?? 0, c: c ?? 0, f: f ?? 0 },
    unit: Number.isFinite(serving) && serving > 0 ? { he: 'מנה', g: serving } : undefined,
  };
  return { food, complete: kcal !== undefined && pr !== undefined && c !== undefined && f !== undefined };
}

export async function lookupBarcode(code: string): Promise<{ food: FoodItem; complete: boolean } | null> {
  const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,product_name_he,generic_name,nutriments,serving_quantity`);
  if (!res.ok) return null;
  return parseOff(code, await res.json());
}
