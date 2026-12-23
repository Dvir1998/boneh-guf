/**
 * "I ate at a restaurant": read the menu (photos, a QR-code link, or a menu someone already read), pick what you ordered,
 * and get the same editable item list a plate photo gives. Menus are public information, so read menus are shared
 * (on our server, by link or restaurant name) — the next person at that restaurant doesn't need to photograph it again.
 */
import { FOOD_AI_URL, photoToJpeg, postAI, type PlateItem, type PlateResult } from './foodAI';
import { norm } from './foodSearch';

export interface Dish { name: string; section: string; desc: string; price: number; grams: number; kcal: number; p: number; c: number; f: number; stated: boolean; inc: string[] }
export interface Menu { name: string; cuisine: string; dishes: Dish[]; key?: string; cached?: boolean }
export interface MenuHit { k: string; name: string; n: number }
export interface Picked { dish: Dish; qty: number }

const n = (v: unknown, max: number) => { const x = Number(v); return Number.isFinite(x) ? Math.min(max, Math.max(0, x)) : 0; };
const s = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

/** Whatever the server or the cache returns, the app only ever sees well-formed dishes. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function toMenu(j: any): Menu {
  const dishes: Dish[] = (Array.isArray(j?.dishes) ? j.dishes : []).map((d: any) => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
    name: s(d?.name, 60), section: s(d?.section, 30), desc: s(d?.desc, 90), price: n(d?.price, 2000), grams: n(d?.grams, 3000),
    kcal: Math.round(n(d?.kcal, 4000)), p: n(d?.p, 250), c: n(d?.c, 400), f: n(d?.f, 250), stated: !!d?.stated,
    inc: Array.isArray(d?.inc) ? d.inc.filter((x: unknown) => typeof x === 'string').slice(0, 3) : [],
  })).filter((d: Dish) => d.name);
  return { name: s(j?.name, 50), cuisine: s(j?.cuisine, 30), dishes, key: typeof j?.key === 'string' ? j.key : undefined, cached: !!j?.cached };
}

export type Sort = 'menu' | 'protein' | 'light';
/** Search, section and sort over a menu. "protein" ranks by protein per 100 kcal: lean dishes first, not just big ones. */
export function viewDishes(dishes: Dish[], q: string, section: string, sort: Sort): Dish[] {
  const words = norm(q).split(' ').filter(Boolean);
  let out = dishes.filter((d) => (!section || d.section === section) && words.every((w) => norm(`${d.name} ${d.desc} ${d.section}`).includes(w)));
  if (sort === 'protein') out = [...out].filter((d) => d.kcal > 0).sort((a, b) => b.p / b.kcal - a.p / a.kcal || b.p - a.p);
  if (sort === 'light') out = [...out].filter((d) => d.kcal > 0).sort((a, b) => a.kcal - b.kcal);
  return out;
}
export const sections = (dishes: Dish[]) => [...new Set(dishes.map((d) => d.section).filter(Boolean))];

/** Instant first answer from the menu alone (no AI): the picked dishes × quantity. The AI then refines it with the person's words. */
export function quickItems(picked: Picked[]): PlateItem[] {
  return picked.filter((x) => x.qty > 0).map(({ dish: d, qty }) => ({
    name: qty > 1 ? `${d.name} ×${qty}` : d.name, grams: Math.round(d.grams * qty), kcal: Math.round(d.kcal * qty),
    p: Math.round(d.p * qty * 10) / 10, c: Math.round(d.c * qty * 10) / 10, f: Math.round(d.f * qty * 10) / 10, confidence: d.stated ? 'high' : 'medium',
  }));
}

// ---------- server ----------

const b64Of = (f: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = () => no(new Error('הקובץ לא נקרא. נסו שוב.')); r.readAsDataURL(f); });

/** One picked file → readable pages. A long "full page" screenshot is cut into pieces, so the small print survives shrinking. */
async function pagesOf(f: File): Promise<string[]> {
  const bmp = await createImageBitmap(f).catch(() => null);
  const tall = bmp && bmp.height > bmp.width * 3;
  if (!bmp || !tall) { bmp?.close(); return [(await photoToJpeg(f, 1600)).b64]; }
  const parts = Math.min(3, Math.ceil(bmp.height / (bmp.width * 2.4))), h = Math.ceil(bmp.height / parts), out: string[] = [];
  for (let i = 0; i < parts; i++) {
    const cv = document.createElement('canvas'), k = Math.min(1, 900 / bmp.width);
    const y = i * h, ph = Math.min(h, bmp.height - y);
    cv.width = Math.round(bmp.width * k); cv.height = Math.round(ph * k);
    cv.getContext('2d')!.drawImage(bmp, 0, y, bmp.width, ph, 0, 0, cv.width, cv.height);
    out.push(cv.toDataURL('image/jpeg', 0.75).split(',')[1]);
  }
  bmp.close();
  return out;
}

/** Menu photos, screenshots, or the PDF an iPhone saves for a full-page capture. */
export async function readMenuPhotos(files: File[], restaurant: string): Promise<Menu & { notMenu?: boolean }> {
  const name = restaurant.slice(0, 50), pdf = files.find((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
  if (pdf && pdf.size > 2_900_000) throw new Error('הקובץ גדול מדי. העלו צילומי מסך במקום.');
  const j = await postAI(pdf ? { kind: 'menu', pdf: await b64Of(pdf), restaurant: name } : { kind: 'menu', images: (await Promise.all(files.slice(0, 3).map(pagesOf))).flat().slice(0, 3), restaurant: name }, 150_000);
  return { ...toMenu(j), notMenu: !!j.notMenu };
}
export async function readMenuLink(url: string): Promise<Menu & { notMenu?: boolean }> {
  const j = await postAI({ kind: 'menu', url: url.slice(0, 2000) }, 200_000);
  return { ...toMenu(j), notMenu: !!j.notMenu };
}
export async function findMenus(q: string): Promise<MenuHit[]> {
  if (q.trim().length < 2 || !navigator.onLine) return [];
  try {
    const r = await fetch(`${FOOD_AI_URL}?find=${encodeURIComponent(q.trim().slice(0, 40))}`, { signal: AbortSignal.timeout(6000) });
    const j = await r.json();
    return Array.isArray(j.results) ? j.results.filter((x: MenuHit) => x && x.k && x.name) : [];
  } catch { return []; }
}
export async function loadMenu(k: string): Promise<Menu | null> {
  try {
    const r = await fetch(`${FOOD_AI_URL}?menu=${encodeURIComponent(k)}`, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    return toMenu(await r.json());
  } catch { return null; }
}

export async function analyzeOrder(o: { restaurant: string; picked: Picked[]; note: string; image?: string }): Promise<PlateResult> {
  const j = await postAI({
    kind: 'order', restaurant: o.restaurant.slice(0, 50), note: o.note.slice(0, 300), ...(o.image ? { image: o.image } : {}),
    dishes: o.picked.filter((x) => x.qty > 0).map(({ dish: d, qty }) => ({ name: d.name, desc: d.desc, grams: d.grams, kcal: d.kcal, stated: d.stated, qty })),
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const items: PlateItem[] = (j.items ?? []).map((it: any) => ({ ...it, alts: Array.isArray(it.alts) ? it.alts : [] }));
  return { notFood: !!j.notFood, dish: j.dish ?? '', items, questions: j.questions ?? [], note: j.note ?? '' };
}

// ---------- menus on this phone (work offline, and come back in one tap) ----------

const LOCAL = 'sn-menus';
export function recentMenus(): Menu[] {
  try { const a = JSON.parse(localStorage.getItem(LOCAL) || '[]'); return Array.isArray(a) ? a.map(toMenu).filter((m) => m.dishes.length) : []; } catch { return []; }
}
export function rememberMenu(m: Menu) {
  if (!m.dishes.length) return;
  const id = m.key || norm(m.name);
  const rest = recentMenus().filter((x) => (x.key || norm(x.name)) !== id);
  const list = [{ ...m, cached: false }, ...rest].slice(0, 8);
  try { localStorage.setItem(LOCAL, JSON.stringify(list)); } catch { /* storage full: the menu is still on the server */ }
}

/** A QR code on the table is usually a link; anything else is not a menu we can open. */
export function menuLinkFrom(raw: string): string | null {
  const t = raw.trim();
  const m = t.match(/https?:\/\/[^\s"'<>]+/i) ?? (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(t) ? [`https://${t}`] : null);
  if (!m) return null;
  try { const u = new URL(m[0]); return /^https?:$/.test(u.protocol) ? u.href : null; } catch { return null; }
}
