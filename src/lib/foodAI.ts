/**
 * Photo of a plate → components with grams and macros, plus up to 3 questions that sharpen the estimate.
 * The AI call goes through our own small server (server/api/analyze.js): the Gemini key never reaches the phone.
 */
import type { Macros } from '../engine/nutrition';
import { useLiveQuery } from 'dexie-react-hooks';
import { getMeta, setMeta } from '../data/db';
import { portion } from '../engine/nutrition';
import { norm } from './foodSearch';

export const FOOD_AI_URL = 'https://boneh-guf-server.vercel.app/api/analyze';
export const DAILY_LIMIT = 20;

export interface PlateAlt { name: string; kcal: number; p: number; c: number; f: number }
export interface PlateItem { name: string; grams: number; kcal: number; p: number; c: number; f: number; confidence?: 'low' | 'medium' | 'high'; alts?: PlateAlt[]; foodId?: string }
export interface PlateOption { label: string; scale: { item: number; factor: number }[]; extra: { name: string; kcal: number; p: number; c: number; f: number } | null }
export interface PlateQuestion { q: string; options: PlateOption[] }
export interface PlateResult { notFood: boolean; dish: string; items: PlateItem[]; questions: PlateQuestion[]; note: string }

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Apply the chosen answers (index per question; -1 = not answered → best guess, option 0). Pure, so it is tested. */
export function applyAnswers(res: PlateResult, answers: number[]): PlateItem[] {
  const factor = res.items.map(() => 1);
  const extras: PlateItem[] = [];
  res.questions.forEach((q, qi) => {
    const o = q.options[answers[qi] >= 0 ? answers[qi] : 0];
    if (!o) return;
    for (const s of o.scale) if (s.item >= 0 && s.item < factor.length) factor[s.item] *= s.factor;
    if (o.extra && o.extra.kcal > 0) extras.push({ name: o.extra.name, grams: 0, kcal: o.extra.kcal, p: o.extra.p, c: o.extra.c, f: o.extra.f });
  });
  return [...res.items.map((it, i) => scaleItem(it, factor[i])), ...extras];
}

export function scaleItem(it: PlateItem, k: number): PlateItem {
  return { ...it, grams: Math.round(it.grams * k), kcal: Math.round(it.kcal * k), p: r1(it.p * k), c: r1(it.c * k), f: r1(it.f * k) };
}

export function totals(items: PlateItem[]): Macros {
  return items.reduce((a, x) => ({ kcal: a.kcal + x.kcal, p: r1(a.p + x.p), c: r1(a.c + x.c), f: r1(a.f + x.f) }), { kcal: 0, p: 0, c: 0, f: 0 });
}

/** Per-100 values of an item, so a fix learned at one portion fits the next one. Null when the item has no weight. */
export function per100Of(it: Pick<PlateItem, 'grams' | 'kcal' | 'p' | 'c' | 'f'>): Macros | null {
  if (!(it.grams > 0)) return null;
  const k = 100 / it.grams;
  return { kcal: Math.round(it.kcal * k), p: r1(it.p * k), c: r1(it.c * k), f: r1(it.f * k) };
}

/** Swap what an item IS, keeping how much of it there is: the user knows it was quinoa, the photo still shows the amount. */
export function swapItem(it: PlateItem, name: string, per100: Macros, foodId?: string): PlateItem {
  const m = portion(per100, it.grams);
  return { ...it, name, kcal: m.kcal, p: m.p, c: m.c, f: m.f, foodId, alts: undefined, confidence: 'high' };
}

/** Swap to one of the AI's own alternatives: its values are already for the same grams. */
export function swapToAlt(it: PlateItem, a: PlateAlt): PlateItem {
  return { ...it, name: a.name, kcal: a.kcal, p: a.p, c: a.c, f: a.f, foodId: undefined, alts: undefined, confidence: 'high' };
}

/** Fixes the user made, keyed by what the AI called the food: next time the same mistake is offered its fix right away. */
export interface PlateFix { name: string; per100: Macros; foodId?: string }
const FIX_KEY = 'sn-plate-fix';
function fixes(): Record<string, PlateFix> {
  try { return JSON.parse(localStorage.getItem(FIX_KEY) || '{}') ?? {}; } catch { return {}; }
}
export function fixFor(aiName: string): PlateFix | null {
  const f = fixes()[norm(aiName)];
  return f && f.name && norm(f.name) !== norm(aiName) ? f : null;
}
export function rememberFix(aiName: string, fix: PlateFix) {
  const all = fixes();
  all[norm(aiName)] = fix;
  const keys = Object.keys(all);
  if (keys.length > 200) delete all[keys[0]]; // a bounded list: the oldest fix goes first
  try { localStorage.setItem(FIX_KEY, JSON.stringify(all)); } catch { /* storage full or blocked: the fix just isn't remembered */ }
}
export function forgetFix(aiName: string) {
  const all = fixes();
  delete all[norm(aiName)];
  try { localStorage.setItem(FIX_KEY, JSON.stringify(all)); } catch { /* ignore */ }
}

/** Shrink to ~1024px JPEG: ~150 KB instead of a 4 MB phone photo — faster, cheaper, and enough to see the food. */
export async function photoToJpeg(file: Blob, max = 1024): Promise<{ b64: string; url: string }> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const cv = document.createElement('canvas');
  cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
  cv.getContext('2d')!.drawImage(bmp, 0, 0, cv.width, cv.height);
  bmp.close?.();
  const url = cv.toDataURL('image/jpeg', 0.82);
  return { b64: url.slice(url.indexOf(',') + 1), url };
}

/** How many AI photo analyses are left today (the counter resets at midnight). Live — updates as photos are used. */
export function useAiLeft(): number {
  return useLiveQuery(async () => Math.max(0, DAILY_LIMIT - (await usesToday())), []) ?? DAILY_LIMIT;
}
export const aiLeftText = (n: number) => (n <= 0 ? 'נגמרו הצילומים להיום — מחר מתחדש' : n === 1 ? 'נשאר צילום אחד היום' : `נשארו ${n} צילומים היום`);

export async function usesToday(): Promise<number> {
  const u = await getMeta<{ day: string; n: number }>('aiUses');
  return u && u.day === new Date().toDateString() ? u.n : 0;
}

const ERR: Record<string, string> = {
  rate: 'הרבה צילומים בזמן קצר — נסה שוב בעוד כמה דקות.',
  daily: 'הגעתם למכסה היומית של צילומי AI ברשת הזו — מחר היא מתאפסת. בינתיים אפשר להוסיף ידנית.',
  quota: 'הניתוח עמוס כרגע — נסה שוב מאוחר יותר, או הוסף ידנית.',
  not_configured: 'ניתוח התמונות עוד לא הופעל בשרת.',
  timeout: 'הניתוח לקח יותר מדי זמן — נסה שוב.',
  image: 'התמונה לא תקינה — נסה לצלם שוב.',
  url: 'הקישור לא נראה כמו קישור לתפריט. בדקו שהעתקתם אותו במלואו.',
  menu_fetch: 'האתר לא ענה. אפשר לנסות שוב עוד רגע.',
  menu_big: 'קובץ התפריט גדול מדי. צלמו את העמודים שאתם צריכים.',
  menu_type: 'הקישור לא מוביל לתפריט שאפשר לקרוא. צלמו את התפריט במקום.',
  menu_spa: 'פתחתי את האתר אבל לא מצאתי בו רשימת מנות.',
  menu_blocked: 'האתר הזה חוסם פתיחה משרתים, ורק טלפון של אדם נכנס אליו.',
  menu_closed: 'המסעדה סגורה כרגע, והאתר שלה לא מציג תפריט כשהיא סגורה.',
  order: 'כתבו מה הזמנתם, או בחרו מנה מהתפריט.',
};

async function callAI(b64: string, hint: string, kind: 'plate' | 'label' | 'name' | 'program') {
  return postAI({ image: b64, mime: 'image/jpeg', hint: hint.slice(0, 200), kind });
}

/** One AI request to our server. Counts against today's quota only when the AI actually ran (a cached menu is free). */
export async function postAI(body: Record<string, unknown>, timeoutMs = 75_000) {
  if ((await usesToday()) >= DAILY_LIMIT) throw new Error(`הגעת ל־${DAILY_LIMIT} ניתוחי AI היום. מחר אפשר שוב — בינתיים אפשר להוסיף ידנית.`);
  if (!navigator.onLine) throw new Error('אין חיבור לאינטרנט — הניתוח צריך רשת. אפשר להוסיף ידנית.');
  let res: Response;
  try {
    res = await fetch(FOOD_AI_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) });
  } catch { throw new Error('לא הצלחתי להגיע לשרת הניתוח — בדוק חיבור ונסה שוב.'); }
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((j.error === 'menu_closed' && j.detail ? `${ERR.menu_closed} באתר כתוב: "${String(j.detail).slice(0, 120)}"` : ERR[j.error]) ?? 'הניתוח נכשל — נסה שוב, או הוסף ידנית.');
  if (!j.cached) await setMeta('aiUses', { day: new Date().toDateString(), n: (await usesToday()) + 1 });
  return j;
}

export interface LabelResult { notProduct: boolean; name: string; source: 'label' | 'known' | 'guess'; liquid: boolean; per100: Macros; size: number; barcode: string; /** printed on the package, 0 when not */ pieceG: number; pieces: number }

/** Photo of a package or its nutrition table → per-100 values, so a product the barcode database lacks is added in one photo. */
export async function analyzeLabel(b64: string): Promise<LabelResult> {
  return toLabel(await callAI(b64, '', 'label'));
}

/** A product we only know by name (e.g. from Open Food Facts without values) → its usual label values. */
export async function analyzeByName(name: string, code: string): Promise<LabelResult> {
  return toLabel(await callAI('', `${name} (barcode ${code})`, 'name'));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toLabel(j: any): LabelResult {
  const n = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  return {
    notProduct: !!j.notProduct, name: String(j.name ?? ''), source: j.source === 'label' || j.source === 'known' ? j.source : 'guess', liquid: !!j.liquid,
    per100: { kcal: n(j.per100?.kcal), p: n(j.per100?.p), c: n(j.per100?.c), f: n(j.per100?.f) }, size: n(j.size), barcode: String(j.barcode ?? ''), pieceG: n(j.pieceG), pieces: n(j.pieces),
  };
}

export async function analyzePlate(b64: string, hint = ''): Promise<PlateResult> {
  const j = await callAI(b64, hint, 'plate');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const items: PlateItem[] = (j.items ?? []).map((it: any) => ({ ...it, alts: Array.isArray(it.alts) ? it.alts : [] }));
  return { notFood: !!j.notFood, dish: j.dish ?? '', items, questions: j.questions ?? [], note: j.note ?? '' };
}

let ready: Promise<{ ready: boolean; paid: boolean }> | null = null;
/** Is photo analysis switched on, and on which Google tier? Asked once per app session; hidden until the server says ready. */
export function foodAIStatus(): Promise<{ ready: boolean; paid: boolean }> {
  ready ??= fetch(FOOD_AI_URL, { method: 'GET' }).then((r) => r.json()).then((j) => ({ ready: !!j.ready, paid: !!j.paid }))
    .catch(() => { ready = null; return { ready: false, paid: false }; });
  return ready;
}

export interface ProgramPhoto { notProgram: boolean; days: { name: string; items: { name: string; sets: number; repLo: number; repHi: number }[] }[] }
/** Photo or screenshot of a training program → its days and lines, as written (names are matched in the app). */
export async function analyzeProgram(b64: string): Promise<ProgramPhoto> {
  const j = await callAI(b64, '', 'program');
  return { notProgram: !!j.notProgram, days: Array.isArray(j.days) ? j.days : [] };
}
