/**
 * Build a restaurant dish part by part: a camera can't see what is inside a burger, but the person who ate it knows.
 * Everything here runs on the phone: no AI, no quota, no waiting.
 */
import { DISHES, DISH_BY_ID, PARTS, type Dish, type Group, type Part } from '../content/restaurant';
import type { Macros } from '../engine/nutrition';
import { getMeta, setMeta } from '../data/db';
import { norm } from './foodSearch';
import type { PlateItem } from './foodAI';

export interface Amount { g: number; n: number }
/** `group:part` → how much of it. */
export type Picks = Record<string, Amount>;
export interface Extra { name: string; per100: Macros; g: number; foodId?: string }
export interface Draft { dish: string; picks: Picks; extras: Extra[]; name?: string }
export interface SavedBuild extends Draft { id: string; name: string; kcal: number }

/** Meat loses about 28% of its weight on the grill (USDA cooking yields for beef are about 70–75%). */
const SERVED = 0.72;
const MAIN_GROUPS = new Set(['patty', 'meat', 'main', 'base', 'protein', 'egg']);
const r1 = (n: number) => Math.round(n * 10) / 10;
const short = (he: string) => he.split(' / ')[0].replace(/\s*\(.*\)$/, '');

export const splitKey = (k: string): [string, string] => { const i = k.indexOf(':'); return [k.slice(0, i), k.slice(i + 1)]; };
export const amountOf = (p: Part, n = 1, g = p.g): Amount => ({ g, n });

function parseDef(def: string): [string, Amount] {
  const m = def.match(/^([^@*]+)(?:@(\d+))?(?:\*(\d+))?$/)!;
  const part = PARTS[splitKey(m[1])[1]];
  return [m[1], amountOf(part, m[3] ? +m[3] : 1, m[2] ? +m[2] : part.g)];
}
export const defaults = (d: Dish): Picks => Object.fromEntries(d.def.map(parseDef));

export function partMacros(p: Part, a: Amount): Macros {
  const k = (a.g * a.n) / 100;
  return { kcal: p.per100.kcal * k, p: p.per100.p * k, c: p.per100.c * k, f: p.per100.f * k };
}
const add = (a: Macros, b: Macros): Macros => ({ kcal: a.kcal + b.kcal, p: a.p + b.p, c: a.c + b.c, f: a.f + b.f });
const ZERO: Macros = { kcal: 0, p: 0, c: 0, f: 0 };
const extraMacros = (x: Extra): Macros => { const k = x.g / 100; return { kcal: x.per100.kcal * k, p: x.per100.p * k, c: x.per100.c * k, f: x.per100.f * k }; };

/** Only picks that still exist in the content (a saved build survives a content update). */
function valid(d: Draft): { group: Group; part: Part; a: Amount }[] {
  const dish = DISH_BY_ID[d.dish];
  if (!dish) return [];
  const out: { group: Group; part: Part; a: Amount }[] = [];
  for (const group of dish.groups) for (const id of group.parts) {
    const a = d.picks[`${group.id}:${id}`];
    if (a && a.n > 0 && a.g > 0 && PARTS[id]) out.push({ group, part: PARTS[id], a });
  }
  return out;
}
export function draftTotal(d: Draft): Macros {
  return d.extras.reduce((t, x) => add(t, extraMacros(x)), valid(d).reduce((t, x) => add(t, partMacros(x.part, x.a)), ZERO));
}

const round = (m: Macros) => ({ kcal: Math.round(m.kcal), p: r1(m.p), c: r1(m.c), f: r1(m.f) });
const times = (n: number) => (n === 1 ? '' : n === 0.5 ? 'חצי ' : ` ×${n}`);
const withN = (he: string, n: number) => (n === 0.5 ? `חצי ${he}` : `${he}${times(n)}`);

/** The diary lines: the dish itself as one line that says what was in it, then each side, drink and dessert on its own. */
export function draftItems(d: Draft): PlateItem[] {
  const dish = DISH_BY_ID[d.dish];
  if (!dish) return [];
  const all = valid(d);
  const main = all.filter((x) => x.group.line === 'main');
  const items: PlateItem[] = [];
  if (main.length || d.extras.length) {
    const m = d.extras.reduce((t, x) => add(t, extraMacros(x)), main.reduce((t, x) => add(t, partMacros(x.part, x.a)), ZERO));
    const grams = main.reduce((t, x) => t + x.a.g * x.a.n * (x.part.raw ? SERVED : 1), 0) + d.extras.reduce((t, x) => t + x.g, 0);
    items.push({ name: d.name || draftName(d), grams: Math.round(grams), ...round(m), confidence: 'medium' });
  }
  for (const x of all.filter((y) => y.group.line !== 'main')) {
    items.push({ name: withN(short(x.part.he), x.a.n), grams: Math.round(x.a.g * x.a.n), ...round(partMacros(x.part, x.a)), confidence: x.group.line === 'drink' ? 'high' : 'medium' });
  }
  return items;
}

/** "המבורגר 240 ג׳: צ׳דר מעושן, ריבת בצל" — short enough for a diary row. */
export function draftName(d: Draft): string {
  const dish = DISH_BY_ID[d.dish];
  const main = valid(d).filter((x) => x.group.line === 'main');
  const core = main.filter((x) => MAIN_GROUPS.has(x.group.id));
  const bread = main.find((x) => x.group.id === 'bread');
  const plainMain = splitKey(dish.def.find((k) => MAIN_GROUPS.has(splitKey(k)[0])) ?? ':')[1].replace(/[@*].*/, '');
  let head = dish.he.split(' / ')[0];
  if (['shawarma', 'falafel', 'sabich', 'schnitzel'].includes(dish.id) && bread && bread.part.id !== 'lettuceWrap') head += ` ב${short(bread.part.he)}`;
  const c = core[0];
  if (c && ['burger', 'grill'].includes(dish.id)) {
    const weight = c.part.u ? '' : ` ${c.a.n > 1 ? `${c.a.n}×` : ''}${c.a.g} ג׳`;
    head = dish.id === 'grill' ? `${short(c.part.he)}${weight}` : `${head}${c.part.id === plainMain ? '' : ` ${short(c.part.he)}`}${weight}`;
  }
  const rest = main.filter((x) => x !== bread && !(x === c && (['burger', 'grill'].includes(dish.id) || x.part.id === plainMain)))
    .map((x) => ({ he: withN(short(x.part.he), x.part.u && !x.part.sizes ? x.a.n : 1), kcal: partMacros(x.part, x.a).kcal }))
    .concat(d.extras.map((x) => ({ he: x.name, kcal: extraMacros(x).kcal })))
    .sort((a, b) => b.kcal - a.kcal);
  let out = head;
  for (const [i, x] of rest.entries()) {
    const next = `${out}${i ? ', ' : ': '}${x.he}`;
    if (next.length > 62 || i >= 4) break;
    out = next;
  }
  return out;
}

/** The biggest thing people forget to mention. Null when nothing is missing. */
export function forgotten(d: Draft): string | null {
  const dish = DISH_BY_ID[d.dish];
  const has = (g: string) => valid(d).some((x) => x.group.id === g);
  if (dish?.groups.some((g) => g.id === 'sauce') && !has('sauce')) return 'לא סימנתם רוטב. כף מיונז או איולי היא כ־110 קלוריות, אז אם היה, כדאי לסמן.';
  if (!has('drink')) return 'שתיתם משהו? פחית קולה היא כ־140 קלוריות, זירו זה 0.';
  return null;
}

// ---------- understanding words ----------

const NUMS: Record<string, number> = { חצי: 0.5, שתי: 2, שני: 2, שתיימ: 2, זוג: 2, שלוש: 3, שלושה: 3, ארבע: 4, ארבעה: 4, חמש: 5, חמישה: 5, שש: 6, שישה: 6, שמונה: 8, עשר: 10, עשרה: 10 };
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const clean = (t: string) => ` ${norm(t).replace(/\.(?!\d)/g, ' ').replace(/ +/g, ' ').trim().replace(/שוו?ארמה|שוורמה/g, 'שווארמה').replace(/לחמניה/g, 'לחמנייה').replace(/עגבניה/g, 'עגבנייה').replace(/גרמימ/g, 'גרמ')} `;
const UNIT_WORDS = 'פרוסות|פרוסת|פרוסה|כדורי|כדור|פחיות|פחית|רצועות|רצועת|כוסות|כוס|יחידות|יחידת|בקבוק|בקבוקי|מנת|קערת|כף|כפות';

interface Hit { at: number; end: number; cands: [Group, Part][]; weak: boolean; neg: boolean; pre: string }

/** Tick the parts a sentence or a menu description mentions: "240 גרם, צ׳דר מעושן, ריבת בצל, צ׳יפס ופחית קולה, בלי עגבנייה". */
export function readWords(dish: Dish, text: string): { picks: Picks; found: number } {
  let t = clean(text);
  const noSauce = / (בלי|ללא) (רטבימ|רוטב|רוטבימ) /.test(t);
  const noVeg = / (בלי|ללא) (ירקות|סלטימ) /.test(t);
  t = t.replace(/ (בלי|ללא) (רטבימ|רוטב|רוטבימ|ירקות|סלטימ) /g, ' ');

  const byAlias = new Map<string, [Group, Part][]>();
  for (const g of dish.groups) for (const id of g.parts) {
    const part = PARTS[id];
    for (const name of new Set([part.he, ...part.he.split(' / '), ...part.al].map((x) => clean(x).trim()).filter((x) => x.length > 1))) {
      byAlias.set(name, [...(byAlias.get(name) ?? []), [g, part]]);
    }
  }
  const words = new Set(dish.words.map((w) => clean(w).trim()));
  const hits: Hit[] = [];
  let left = t;
  for (const [name, cands] of [...byAlias].sort((a, b) => b[0].length - a[0].length)) {
    const re = new RegExp(`(?<= )([ובהלמכש]{0,2})(${esc(name)})(?= )`, 'g');
    left = left.replace(re, (all: string, pre: string, _n: string, at: number) => {
      hits.push({ at, end: at + all.length, cands, weak: words.has(name), neg: false, pre });
      return '\u0000'.repeat(all.length);
    });
  }
  hits.sort((a, b) => a.at - b.at);

  const picks: Picks = {}, dropped = new Set<string>();
  const gapAfter = (i: number) => t.slice(hits[i].end, hits[i + 1]?.at ?? t.length);
  const GRAMS = '(\\d{2,4}) ?(?:גרמ|גר|ג|מל)';
  let tookAfter = -1; // the hit that already took the weight written after it
  const given: number[] = []; // weights in the text that already belong to a part
  let mainWeighed = false;
  const mainHit = () => Object.keys(picks).some((k) => MAIN_GROUPS.has(splitKey(k)[0]));
  const strong = new Set<string>();
  hits.forEach((h, i) => {
    const before = t.slice(i ? hits[i - 1].end : 0, h.at);
    h.neg = /(^| )(בלי|ללא|לא|חוצ מ)( |$)/.test(before) || (i > 0 && hits[i - 1].neg && !before.trim() && h.pre.startsWith('ו'));
    if (h.neg) { for (const [g, part] of h.cands) dropped.add(`${g.id}:${part.id}`); return; }
    // the same word can mean something inside or next to the dish ("צ׳יפס"), or a second main ("אסאדו" on a burger)
    let c = h.cands[0];
    if (h.cands.length > 1) {
      if (dish.sideFirst) c = h.cands.find(([g]) => g.line === 'side' && g.id === 'side') && !h.cands.some(([g]) => MAIN_GROUPS.has(g.id)) ? h.cands.find(([g]) => g.id === 'side')! : c;
      if (MAIN_GROUPS.has(c[0].id) && mainHit()) c = h.cands.find(([g]) => !MAIN_GROUPS.has(g.id)) ?? c;
      const key = `${c[0].id}:${c[1].id}`;
      if (picks[key]) c = h.cands.find(([g, p]) => !picks[`${g.id}:${p.id}`] && p.id === c[1].id) ?? c;
    }
    const [g, part] = c;
    const key = `${g.id}:${part.id}`;
    let { g: grams, n } = amountOf(part);
    const pre = before.match(new RegExp(`${GRAMS}(?: של)? $`)), post = gapAfter(i).match(new RegExp(`^ ?(?:של )?${GRAMS} `));
    // "240 גרם, צ׳דר" is the weight of the patty, not of the cheese; a weight between two parts belongs to the one before it if it fits
    const fits = (m: RegExpMatchArray | null) => (m && +m[1] >= 10 && (MAIN_GROUPS.has(g.id) || +m[1] <= part.g * 4) ? m : null);
    const w = fits(post) ?? (i > 0 && tookAfter === i - 1 && new RegExp(`^ ?${GRAMS} ?$`).test(before) ? null : fits(pre));
    if (w) { grams = Math.min(2000, +w[1]); given.push(+w[1]); if (MAIN_GROUPS.has(g.id)) mainWeighed = true; if (w === post) tookAfter = i; }
    if (part.sizes && / חצי ליטר /.test(` ${before.trim()} ${gapAfter(i).trim()} `) && g.id === 'drink') grams = 500;
    else {
      const cnt = before.match(new RegExp(`(?:^| )(\\d{1,2}|${Object.keys(NUMS).join('|')})(?: (?:${UNIT_WORDS}))? $`));
      const v = cnt ? NUMS[cnt[1]] ?? +cnt[1] : 0;
      if (v > 0 && v <= 20) { if (part.u || part.sizes) n = v; else if (v <= 3) grams = Math.round(part.g * v); }
    }
    if (g.one) for (const k of Object.keys(picks)) if (splitKey(k)[0] === g.id && k !== key) delete picks[k];
    const had = picks[key]; // the same part named twice ("קלאסי 250 גרם, קציצת בקר") keeps the amount it was given
    picks[key] = had && grams === part.g && n === 1 ? had : { g: grams, n };
    if (!h.weak) strong.add(key);
  });
  // "בורגר עוף": the word for the dish itself also names its usual main — a specific main wins
  for (const g of dish.groups) if (MAIN_GROUPS.has(g.id)) {
    const inG = Object.keys(picks).filter((k) => splitKey(k)[0] === g.id);
    if (inG.some((k) => strong.has(k))) for (const k of inG) if (!strong.has(k)) delete picks[k];
  }

  const groupsHit = new Set(Object.keys(picks).map((k) => splitKey(k)[0]));
  // once the text lists what is inside, the usual fillings are no longer assumed
  const detailed = [...groupsHit].some((id) => { const g = dish.groups.find((x) => x.id === id)!; return g.line === 'main' && !g.one && !MAIN_GROUPS.has(id); });
  const out: Picks = {};
  for (const [k, a] of Object.entries(defaults(dish))) {
    const [gid] = splitKey(k), g = dish.groups.find((x) => x.id === gid)!;
    if (!groupsHit.has(gid) && (g.one || MAIN_GROUPS.has(gid) || !detailed)) out[k] = a;
  }
  Object.assign(out, picks);
  for (const k of dropped) if (!picks[k]) delete out[k];
  for (const k of Object.keys(out)) if ((noSauce && splitKey(k)[0] === 'sauce') || (noVeg && splitKey(k)[0] === 'veg')) delete out[k];

  const mainKey = Object.keys(out).find((k) => MAIN_GROUPS.has(splitKey(k)[0]));
  if (mainKey) {
    const part = PARTS[splitKey(mainKey)[1]];
    // a weight that fits nothing else ("היה בה 240 גרם") is the weight of the main thing
    const loose = [...t.matchAll(new RegExp(`(?<= )${GRAMS}(?= )`, 'g'))].map((m) => +m[1]).find((v) => { const i = given.indexOf(v); if (i >= 0) { given.splice(i, 1); return false; } return v >= 60; });
    if (loose && !mainWeighed && part.sizes) out[mainKey] = { ...out[mainKey], g: Math.min(2000, loose) };
    if (/ (דאבל|כפול|כפולה) /.test(t)) out[mainKey] = { ...out[mainKey], n: 2 };
    if (/ (טריפל|משולשת) /.test(t)) out[mainKey] = { ...out[mainKey], n: 3 };
  }
  if (dish.id === 'burger' && / ציזבורגר /.test(t) && !Object.keys(out).some((k) => k.startsWith('cheese:'))) out['cheese:cheddar'] = amountOf(PARTS.cheddar);
  return { picks: out, found: Object.keys(picks).length };
}

/** Which dish a menu line, a sentence or an AI answer is about. The first dish word decides ("סלט חזה עוף" is a salad). */
export function dishFor(name: string, section = ''): Dish | null {
  const look = (text: string): Dish | null => {
    const t = clean(text);
    let best: { d: Dish; at: number; len: number } | null = null;
    for (const d of DISHES) for (const w of d.words) {
      const m = t.match(new RegExp(` [ובהלמכש]?${esc(clean(w).trim())}(?= )`));
      if (!m) continue;
      if (d.id === 'burger') return d;
      if (!best || m.index! < best.at || (m.index === best.at && m[0].length > best.len)) best = { d, at: m.index!, len: m[0].length };
    }
    if (best?.d.id === 'grill' && / [בו]?(פיתה|לאפה) /.test(t)) return DISH_BY_ID.shawarma;
    if (best?.d.id === 'grill' && / [בו]?(בגט|לחמנייה|גבטה) /.test(t)) return DISH_BY_ID.sandwich;
    return best?.d ?? null;
  };
  if (/תוספות|שתי|משקאות|קינוח|רטבי|יין|בירות/.test(section)) return null;
  return look(name) ?? (section ? look(section) : null);
}

export function newDraft(dish: Dish, text = ''): Draft {
  return { dish: dish.id, picks: text.trim() ? readWords(dish, text).picks : defaults(dish), extras: [] };
}

// ---------- my builds (kept with the diary, so they are in the backup) ----------

const KEY = 'builds';
export async function savedBuilds(): Promise<SavedBuild[]> {
  const a = await getMeta<SavedBuild[]>(KEY);
  return Array.isArray(a) ? a.filter((b) => b && DISH_BY_ID[b.dish] && b.picks) : [];
}
export async function rememberBuild(d: Draft) {
  const name = d.name || draftName(d), sig = JSON.stringify([d.dish, d.picks, d.extras]);
  const rest = (await savedBuilds()).filter((b) => JSON.stringify([b.dish, b.picks, b.extras]) !== sig);
  await setMeta(KEY, [{ ...d, name, id: `${Date.now()}`, kcal: Math.round(draftTotal(d).kcal) }, ...rest].slice(0, 12));
}
export async function forgetBuild(id: string) { await setMeta(KEY, (await savedBuilds()).filter((b) => b.id !== id)); }
