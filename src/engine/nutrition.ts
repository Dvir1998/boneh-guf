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
  /** What the day looks like outside training. Default: sitting (desk, studies, driving). */
  lifestyle?: Lifestyle;
  /** Strength/sport sessions per week. Default 3. */
  trainPerWeek?: number;
}

export type Goal = 'bulk' | 'maintain' | 'cut';
export const GOAL_HE: Record<Goal, string> = { bulk: 'מסה (לגדול)', maintain: 'שמירה', cut: 'חיטוב (להוריד שומן)' };

export type Lifestyle = 'sitting' | 'onFeet' | 'physical';
export const LIFESTYLE_HE: Record<Lifestyle, string> = { sitting: 'רוב היום בישיבה', onFeet: 'הרבה על הרגליים', physical: 'עבודה פיזית' };

/** Below this age the adult equations don't apply: teens still grow, and a diet can stunt that. */
export const ADULT_AGE = 19;
export const isTeen = (age: number) => age > 0 && age < ADULT_AGE;

/** Healthy weekly change for each goal as a share of body weight, then in kg (lighter people move slower in kg). */
export function rateRange(goal: Goal = 'bulk', weightKg?: number, age?: number): [number, number] {
  if (age !== undefined && isTeen(age) && goal === 'cut') goal = 'maintain';
  if (!weightKg) return goal === 'cut' ? [-0.7, -0.25] : goal === 'maintain' ? [-0.2, 0.2] : [0.15, 0.3];
  const pct: [number, number] = goal === 'cut' ? [-0.01, -0.0035] : goal === 'maintain' ? [-0.003, 0.003] : [0.002, 0.0045];
  return [Math.round(pct[0] * weightKg * 100) / 100, Math.round(pct[1] * weightKg * 100) / 100];
}

/** Resting energy, Mifflin–St Jeor (1990) — the best-validated adult equation (within ±10% for most people). */
export function bmr(p: Pick<NutriProfile, 'sex' | 'age' | 'heightCm' | 'weightKg'>): number {
  return 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'male' ? 5 : -161);
}

/** 0 = least active … 4 = most: daily life (0–2) + training sessions a week (0–1: 0, 2–4: 1, 5+: 2). */
export function activityLevel(lifestyle: Lifestyle = 'sitting', trainPerWeek = 3): number {
  const life = lifestyle === 'physical' ? 2 : lifestyle === 'onFeet' ? 1 : 0;
  const train = trainPerWeek >= 5 ? 2 : trainPerWeek >= 2 ? 1 : 0;
  return life + train;
}
/** Physical activity level (TDEE ÷ BMR) per level, inside the FAO/WHO 2001 ranges (sedentary 1.40–1.69, active 1.70–1.99, vigorous 2.0–2.4). */
export const PAL = [1.4, 1.55, 1.7, 1.85, 2.0] as const;
export const LEVEL_HE = ['פעילות נמוכה', 'פעילות קלה–בינונית', 'פעילות בינונית', 'פעילות גבוהה', 'פעילות גבוהה מאוד'];

type Cat = 0 | 1 | 2 | 3;
/** NASEM 2023 total-energy equations for ages 3–18 (doubly-labelled-water data), kcal/day; height cm, weight kg. */
const KIDS: Record<'male' | 'female', [number, number, number, number][]> = {
  //            const     age     height  weight   (inactive, low active, active, very active)
  male: [[-447.51, 3.68, 13.01, 13.15], [19.12, 3.68, 8.62, 20.28], [-388.19, 3.68, 12.66, 20.46], [-671.75, 3.68, 15.38, 23.25]],
  female: [[55.59, -22.25, 8.43, 17.07], [-297.54, -22.25, 12.77, 14.73], [-189.55, -22.25, 11.74, 18.34], [-709.59, -22.25, 18.22, 14.25]],
};
/** Energy for growth on top of what the body burns (NASEM 2023, Table S-2). */
export const growthKcal = (sex: 'male' | 'female', age: number) => (age < 14 ? (sex === 'male' ? 25 : 30) : 20);

export function teenTee(p: Pick<NutriProfile, 'sex' | 'age' | 'heightCm' | 'weightKg'>, cat: Cat): number {
  const [k, a, h, w] = KIDS[p.sex][cat];
  return k + a * p.age + h * p.heightCm + w * p.weightKg + growthKcal(p.sex, p.age);
}

export interface Energy {
  method: 'adult' | 'teen';
  /** Resting burn (Mifflin; shown for teens too, for reference). */
  bmr: number;
  level: number;
  /** Calories that keep the weight stable (teens: including growth). */
  maintenance: number;
  /** Planned change for the goal, before the weekly-check adjustment. */
  goalDelta: number;
  adjust: number;
  /** The lowest the target may go. */
  floor: number;
  kcal: number;
  /** For teens the cut goal is replaced by maintenance. */
  teenCutBlocked: boolean;
}

const r10 = (x: number) => Math.round(x / 10) * 10;

/** Daily calories, step by step — every screen and the explanation card read this. */
export function energy(p: NutriProfile): Energy {
  const goal = p.goal ?? 'bulk';
  const level = activityLevel(p.lifestyle, p.trainPerWeek);
  const b = bmr(p);
  const teen = isTeen(p.age);
  let maintenance: number, goalDelta: number, floor: number;
  if (teen) {
    maintenance = teenTee(p, Math.min(3, level) as Cat);
    // no deficit while growing; a modest surplus for a young athlete who wants size
    goalDelta = goal === 'bulk' ? Math.min(250, Math.round(maintenance * 0.08)) : 0;
    floor = maintenance * 0.9;
  } else {
    maintenance = b * PAL[level];
    goalDelta = goal === 'cut'
      ? -Math.min(750, Math.max(300, 5.5 * p.weightKg), 0.25 * maintenance) // ≈0.5% of body weight a week, never more than a quarter of the burn
      : goal === 'bulk' ? Math.min(400, Math.max(200, 0.1 * maintenance)) : 0;
    floor = Math.max(b, p.sex === 'male' ? 1500 : 1200); // never below resting burn
  }
  const kcal = r10(Math.max(floor, maintenance + goalDelta + p.kcalAdjust));
  return { method: teen ? 'teen' : 'adult', bmr: Math.round(b), level, maintenance: r10(maintenance), goalDelta: Math.round(goalDelta), adjust: p.kcalAdjust, floor: r10(floor), kcal, teenCutBlocked: teen && goal === 'cut' };
}

/** Protein is set by the weight the muscle needs, not by body fat: with BMI 30+ we use the weight at BMI 25. */
export function proteinWeight(p: Pick<NutriProfile, 'heightCm' | 'weightKg'>): number {
  const m = p.heightCm / 100;
  return p.weightKg / (m * m) >= 30 ? Math.round(25 * m * m) : p.weightKg;
}

export function targets(p: NutriProfile): Macros {
  const { kcal } = energy(p);
  const refW = proteinWeight(p);
  const perKg = isTeen(p.age) ? Math.min(p.proteinPerKg, 1.8) : p.proteinPerKg;
  const protein = Math.round(Math.min(refW * perKg, (kcal * 0.35) / 4));
  const fat = Math.round(Math.max(0.6 * refW, (kcal * 0.25) / 9));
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
export function suggestAdjust(rate: number | null, goal: Goal = 'bulk', weightKg?: number, age?: number): Suggestion | null {
  if (rate === null) return null;
  if (age !== undefined && isTeen(age) && goal === 'cut') goal = 'maintain';
  const [lo, hi] = rateRange(goal, weightKg);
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
