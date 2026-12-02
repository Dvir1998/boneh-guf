/** Nutrition math per spec §8. Pure functions — unit tested. */

export interface Macros { kcal: number; p: number; c: number; f: number }

export interface NutriProfile {
  sex: 'male' | 'female';
  age: number;
  heightCm: number;
  weightKg: number;
  /** grams of protein per kg body weight (1.6–2.2). */
  proteinPerKg: number;
  /** Manual adjustment on top of TDEE + surplus, accepted from weekly check-ins. */
  kcalAdjust: number;
  /** Bulk (default), maintain or cut. */
  goal?: Goal;
}

export type Goal = 'bulk' | 'maintain' | 'cut';
export const GOAL_HE: Record<Goal, string> = { bulk: 'מסה (לגדול)', maintain: 'שמירה', cut: 'חיטוב (להוריד שומן)' };
/** Daily kcal offset from maintenance per goal. */
export const GOAL_KCAL: Record<Goal, number> = { bulk: 300, maintain: 0, cut: -400 };

export const ACTIVITY = 1.6;
export const SURPLUS = 300;
export const FAT_PER_KG = 0.9;
/** Target gain range in kg/week (≈ lean bulk). */
export const GAIN_RANGE: [number, number] = [0.15, 0.3];

/** Healthy weekly weight change (kg/week) for each goal. */
export function rateRange(goal: Goal = 'bulk'): [number, number] {
  return goal === 'cut' ? [-0.7, -0.25] : goal === 'maintain' ? [-0.2, 0.2] : GAIN_RANGE;
}

export function bmr(p: Pick<NutriProfile, 'sex' | 'age' | 'heightCm' | 'weightKg'>): number {
  return 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'male' ? 5 : -161);
}

export function targets(p: NutriProfile): Macros {
  const kcal = Math.round((bmr(p) * ACTIVITY + GOAL_KCAL[p.goal ?? 'bulk'] + p.kcalAdjust) / 10) * 10;
  const protein = Math.round(p.weightKg * p.proteinPerKg);
  const fat = Math.round(p.weightKg * FAT_PER_KG);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, p: protein, c: carbs, f: fat };
}

export function sum(items: Macros[]): Macros {
  return items.reduce((a, b) => ({ kcal: a.kcal + b.kcal, p: a.p + b.p, c: a.c + b.c, f: a.f + b.f }), { kcal: 0, p: 0, c: 0, f: 0 });
}

/** Macros for `grams` of a food given per-100g values. */
export function portion(per100: Macros, grams: number): Macros {
  const k = grams / 100;
  return { kcal: Math.round(per100.kcal * k), p: +(per100.p * k).toFixed(1), c: +(per100.c * k).toFixed(1), f: +(per100.f * k).toFixed(1) };
}

export const dayKey = (t: number | Date = Date.now()) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const keyToTime = (k: string) => new Date(`${k}T12:00:00`).getTime();

export interface WeightEntry { date: string; kg: number }

/** 7-day moving average per weigh-in (uses all entries within the 7 days ending that date). */
export function movingAvg(entries: WeightEntry[]): { date: string; avg: number; kg: number }[] {
  const s = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  return s.map((e) => {
    const t = keyToTime(e.date);
    const win = s.filter((x) => keyToTime(x.date) <= t && keyToTime(x.date) > t - 7 * 864e5);
    return { date: e.date, kg: e.kg, avg: +(win.reduce((a, b) => a + b.kg, 0) / win.length).toFixed(2) };
  });
}

/**
 * Weekly rate of change (kg/week) comparing the average of the last 7 days to the 7 days before.
 * Returns null when there are not enough weigh-ins (≥2 in each window).
 */
export function weeklyRate(entries: WeightEntry[], now = Date.now()): number | null {
  const win = (from: number, to: number) => entries.filter((e) => { const t = keyToTime(e.date); return t > from && t <= to; });
  const a = win(now - 7 * 864e5, now);
  const b = win(now - 14 * 864e5, now - 7 * 864e5);
  if (a.length < 2 || b.length < 2) return null;
  const avg = (x: WeightEntry[]) => x.reduce((s, e) => s + e.kg, 0) / x.length;
  return +(avg(a) - avg(b)).toFixed(2);
}

export interface Suggestion { delta: number; text: string }

/** Weekly check: suggest a calorie change (user approves) based on the weight trend and the goal. */
export function suggestAdjust(rate: number | null, goal: Goal = 'bulk'): Suggestion | null {
  if (rate === null) return null;
  const [lo, hi] = rateRange(goal);
  const r = `${rate > 0 ? '+' : ''}${rate}`;
  if (goal === 'bulk') {
    if (rate < lo) return { delta: rate < 0 ? 200 : 150, text: `עלית ${rate >= 0 ? rate : 0} ק״ג בשבוע — פחות מהיעד (${lo}–${hi}). כדי לגדול צריך עוד קצת אוכל.` };
    if (rate > hi + 0.1) return { delta: -100, text: `עלית ${rate} ק״ג בשבוע — מהר מהיעד, חלק מזה שומן. מורידים מעט.` };
    return null;
  }
  if (goal === 'maintain') {
    if (rate > hi) return { delta: -150, text: `המשקל עלה ${r} ק״ג בשבוע — במטרת שמירה מורידים מעט.` };
    if (rate < lo) return { delta: 150, text: `המשקל ירד ${r} ק״ג בשבוע — במטרת שמירה מוסיפים מעט.` };
    return null;
  }
  // cut
  if (rate > hi) return { delta: rate >= 0 ? -200 : -150, text: `קצב ${r} ק״ג בשבוע — לאט מהיעד (${lo} עד ${hi}). כדי לרדת בשומן מורידים עוד קצת.` };
  if (rate < lo - 0.2) return { delta: 150, text: `ירדת ${r} ק״ג בשבוע — מהר מדי, ככה מאבדים גם שריר. מוסיפים מעט.` };
  return null;
}

/** Whole weeks until the target weight at the current weekly rate; null if moving the wrong way/not at all. */
export function weeksToTarget(current: number, target: number, rate: number | null): number | null {
  const diff = target - current;
  if (Math.abs(diff) < 0.3) return 0;
  if (!rate || Math.sign(rate) !== Math.sign(diff)) return null;
  return Math.ceil(diff / rate);
}

/** Consecutive days (ending today or yesterday) that appear in `days`. */
export function streak(days: string[], now = Date.now()): number {
  const set = new Set(days);
  let t = now;
  if (!set.has(dayKey(t))) t -= 864e5;
  let n = 0;
  while (set.has(dayKey(t))) { n++; t -= 864e5; }
  return n;
}

/** Daily water target in ml: ~35 ml per kg, rounded to whole glasses, +500 ml on a training day. */
export function waterTarget(weightKg: number, trainedToday: boolean): number {
  return Math.round((35 * weightKg) / 250) * 250 + (trainedToday ? 500 : 0);
}
export const GLASS_ML = 250;
