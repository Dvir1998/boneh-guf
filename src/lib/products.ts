/**
 * The shared barcode database on our server: a product one person taught (from a label photo or by hand)
 * is recognised on every phone after that. Only the product's name and values are sent — nothing about the person.
 */
import type { FoodCat, FoodItem } from '../content/foods';
import { pieceWords } from './pieces';

export const PRODUCTS_URL = 'https://boneh-guf-server.vercel.app/api/products';
export type ShareSource = 'label' | 'known' | 'guess' | 'manual';

interface Shared { code: string; name: string; cat: FoodCat; per100: { kcal: number; p: number; c: number; f: number }; size: number; unitName?: string; source: ShareSource; pieceG?: number | null }

export function fromShared(s: Shared): FoodItem {
  const liquid = s.cat === 'drinks' || s.cat === 'alcohol';
  const [he, pl] = pieceWords({ he: s.name, cat: s.cat });
  return {
    ...(s.pieceG ? { piece: { he, pl, g: s.pieceG, src: 'taught' as const } } : {}),
    id: `com-${s.code}`, he: s.name, cat: s.cat, src: 'community', barcode: s.code, per100: s.per100,
    unit: s.size > 0 ? { he: s.unitName || (liquid ? (s.size <= 355 ? 'פחית / בקבוק קטן' : 'בקבוק') : 'אריזה'), g: s.size } : undefined,
  };
}

/** A product the chains' public price files know by barcode — name and package size, values only if someone taught them. */
export interface CatalogHit { code: string; name: string; brand?: string | null; size?: number | null; chains?: number; per100?: Shared['per100'] | null; cat?: FoodCat | null; unitName?: string | null; source?: ShareSource | null; pieceG?: number | null }

/** Shared database first (full values); otherwise the catalog name, which the AI completes on the phone. */
export async function sharedLookup(code: string): Promise<{ food?: FoodItem; catalog?: CatalogHit } | null> {
  try {
    const r = await fetch(`${PRODUCTS_URL}?code=${encodeURIComponent(code)}`, { signal: AbortSignal.timeout(9000) }); // a cold server start can take a few seconds
    if (r.ok) return { food: fromShared(await r.json()) };
    if (r.status === 404) { const j = await r.json().catch(() => null); return j?.catalog ? { catalog: j.catalog as CatalogHit } : null; }
    return null;
  } catch { return null; }
}

/** Every supermarket product by name. */
export async function catalogSearch(q: string, signal?: AbortSignal): Promise<CatalogHit[]> {
  const r = await fetch(`${PRODUCTS_URL}?q=${encodeURIComponent(q.trim())}`, { signal: signal ?? AbortSignal.timeout(8000) });
  if (!r.ok) return [];
  const j = await r.json();
  return Array.isArray(j) ? j : [];
}

/** A catalog hit that already has values → a food, straight away. */
export function fromCatalog(h: CatalogHit): FoodItem | null {
  if (!h.per100 || !h.cat) return null;
  return fromShared({ code: h.code, name: h.name, cat: h.cat, per100: h.per100, size: h.size ?? 0, unitName: h.unitName ?? undefined, source: h.source ?? 'guess', pieceG: h.pieceG });
}

const CAT_WORDS: [FoodCat, RegExp][] = [
  ['alcohol', /בירה|יין|וודקה|ערק|ויסקי|ליקר|רום|ג'ין|סיידר/],
  // "מים" only as a word of its own: "טונה במים" / "תירס במים" are canned food, not water
  ['drinks', /משקה|מיץ|קולה|סודה|(?:^|\s)מים(?:\s|$)|תה |קפה|נקטר|לימונדה|שוקו|פריגת|ספרייט|פאנטה|אנרגיה/],
  ['dairy', /חלב|יוגורט|גבינ|קוטג|שמנת|לבן|לבנה|מעדן|יופלה|דנונה|מילקי|חמאה/],
  ['snacks', /חטיף|שוקולד|במבה|ביסלי|עוגי|וופל|ופל|צ'יפס|ממתק|עוגה|סוכרי|גלידה|קרקר|בייגלה|פריכי|מסטיק|דובונים/],
  ['grains', /לחם|פיתה|קמח|אורז|פסטה|ספגטי|דגני|קורנפלקס|לחמני|באגט|טורטיה|קוסקוס|פתיתים|שיבולת|גרנולה/],
  ['protein', /עוף|בקר|הודו|טונה|דג|ביצ|נקניק|שניצל|קבב|המבורגר|סלמון|פסטרמה|טופו|חזה/],
  ['legumes', /חומוס|שעועית|עדשים|אפונה|פול/],
  ['fats', /שמן|טחינה|מיונז|אגוז|שקדים|בוטנים|חמאת/],
  ['fruit', /תפוח|בננה|ענבים|תות|פירות|מנגו|אפרסק|תמרים/],
  ['veg', /ירקות|עגבני|מלפפון|חסה|גזר|תירס|פטריות|כרוב|פלפל/],
];
const SOLID = new Set<FoodCat>(['protein', 'grains', 'legumes', 'fats', 'fruit', 'veg', 'snacks']);
export function catFromName(name: string, liquid: boolean): FoodCat {
  const hit = CAT_WORDS.find(([, rx]) => rx.test(name))?.[0];
  if (hit === 'alcohol') return 'alcohol';
  // a solid food named in the title wins over a "liquid" guess (tuna in water, corn in brine, fruit in syrup)
  if (hit && SOLID.has(hit)) return hit;
  if (liquid) return 'drinks';
  return hit ?? 'dishes';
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

/** Teach everyone what one unit of this product weighs (counted from the package). Fire-and-forget. */
export async function sharePiece(code: string, g: number): Promise<boolean> {
  try {
    const r = await fetch(PRODUCTS_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15000), body: JSON.stringify({ code, pieceG: g }) });
    return r.ok;
  } catch { return false; }
}
