/**
 * Food search that forgives the way people actually type: geresh or apostrophe, final letters,
 * word order, one wrong letter, and other names for the same thing ("הפוך" finds cappuccino,
 * "בירה" finds every beer). What you eat most comes first.
 */
import { CAT_HE, type FoodCat, type FoodItem } from '../content/foods';
import { CAT_WORDS } from '../content/foodsMore';

const FINALS: Record<string, string> = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' };

/** Lowercase, no niqqud, no quotes or geresh, final letters as regular ones, one space between words. */
export function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/[֑-ׇ]/g, '') // niqqud and cantillation
    .replace(/[׳״'"`´’‘]/g, '')
    .replace(/[ךםןףץ]/g, (c) => FINALS[c])
    .replace(/[^\p{L}\p{N}%.]+/gu, ' ')
    .trim();
}

/** Is the edit distance between a and b at most 1 (one letter added, removed, changed or swapped)? */
export function near(a: string, b: string): boolean {
  if (a === b) return true;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  while (i < la && i < lb && a[i] === b[i]) i++;
  if (la === lb) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return la > lb ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

interface Indexed { food: FoodItem; words: string[]; full: string }
const cache = new WeakMap<FoodItem, Indexed>();
function index(food: FoodItem): Indexed {
  let x = cache.get(food);
  if (!x) {
    const full = norm([food.he, ...(food.aliases ?? [])].join(' '));
    x = { food, full, words: full.split(' ') };
    cache.set(food, x);
  }
  return x;
}

/** How well one typed word matches a food: 3 a word starts with it, 2 it's inside, 1 one letter off (FUZZY), 0 no. */
const FUZZY = 1;
function tokenScore(t: string, ix: Indexed): number {
  const catOf = CAT_WORDS[t];
  if (catOf && ix.food.cat === catOf) return 2.5;
  if (ix.words.some((w) => w.startsWith(t))) return 3;
  if (ix.full.includes(t)) return 2;
  if (t.length >= 4 && ix.words.some((w) => near(t, w) || (w.length > t.length && near(t, w.slice(0, t.length))))) return 1;
  return 0;
}

export interface SearchOpts { freq?: Map<string, number>; cat?: FoodCat | null; limit?: number }

export function searchFoods(foods: FoodItem[], q: string, opts: SearchOpts = {}): FoodItem[] {
  const tokens = norm(q).split(' ').filter(Boolean);
  const freq = opts.freq;
  const pool = opts.cat ? foods.filter((f) => f.cat === opts.cat) : foods;
  const used = (f: FoodItem) => freq?.get(f.id) ?? 0;
  if (!tokens.length) {
    return [...pool].sort((a, b) => used(b) - used(a)).slice(0, opts.limit ?? 120);
  }
  const whole = tokens.join(' ');
  const order = new Map(pool.map((f, i) => [f, i]));
  const scored: [FoodItem, number, boolean][] = [];
  for (const food of pool) {
    const ix = index(food);
    let score = 0;
    let fuzzy = false;
    for (const t of tokens) {
      const s = tokenScore(t, ix);
      if (!s) { score = -1; break; }
      if (s === FUZZY) fuzzy = true;
      score += s;
    }
    if (score < 0) continue;
    if (ix.full.startsWith(whole)) score += 3;
    if (norm(food.he) === whole) score += 5;
    score += Math.min(3, used(food) / 2);
    scored.push([food, score, fuzzy]);
  }
  // a guess at a typo is only a fallback: when the words match something for real, show only that
  const exact = scored.filter((x) => !x[2]);
  const list = exact.length ? exact : scored;
  // ties keep the database order, which lists the everyday version first (Goldstar before Guinness)
  list.sort((a, b) => b[1] - a[1] || used(b[0]) - used(a[0]) || order.get(a[0])! - order.get(b[0])!);
  return list.slice(0, opts.limit ?? 60).map(([f]) => f);
}

/** The category chips, in a useful order, with their labels. */
export const BROWSE: FoodCat[] = ['dishes', 'protein', 'dairy', 'grains', 'drinks', 'alcohol', 'snacks', 'fruit', 'veg', 'fats', 'legumes'];
export const catLabel = (c: FoodCat) => CAT_HE[c];
