/** Weekly view + report (Sunday–Saturday, the Israeli week). Pure — unit tested. */
import { doneSets, isWorkout, type Session } from './model';
import { MOVE_MIN } from './recovery';
import { dayKey, isTeen, rateRange, type Goal, type Macros } from './nutrition';

export interface DayCell { date: string; dow: number; trained: boolean; cardio: boolean; /** Some free movement, less than a workout. */ moved: boolean; planned: boolean; today: boolean; future: boolean }

export interface WeekReport {
  start: string;
  days: DayCell[];
  workouts: number;
  sets: number;
  minutes: number;
  cardioMin: number;
  cardioKcal: number;
  /** Averages over the days that have food logged. */
  avgKcal: number | null;
  avgProtein: number | null;
  foodDays: number;
  /** Planned training days so far this week (up to today) that were done. */
  plannedDone: number;
  plannedSoFar: number;
}

/** Sunday 00:00 of the week containing t, shifted by `offset` weeks. */
export function weekStart(t: number, offset = 0): Date {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - d.getDay() + offset * 7);
  return d;
}

export function weekReport(input: {
  sessions: Session[];
  cardio: { date: string; minutes: number; kcal: number; steps?: number }[];
  food: { date: string; macros: Macros }[];
  trainDays?: number[];
  now: number;
  offset?: number;
}): WeekReport {
  const s0 = weekStart(input.now, input.offset ?? 0);
  const todayKey = dayKey(input.now);
  const days: DayCell[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(s0); d.setDate(s0.getDate() + i);
    const key = dayKey(d);
    days.push({
      date: key, dow: i, today: key === todayKey, future: key > todayKey,
      trained: input.sessions.some((s) => dayKey(s.start) === key && isWorkout(s)),
      cardio: input.cardio.some((c) => c.date === key && c.steps === undefined),
      moved: input.sessions.some((s) => dayKey(s.start) === key && doneSets(s) > 0) || input.cardio.some((c) => c.date === key && (c.steps ?? 0) >= MOVE_MIN.steps),
      planned: !!input.trainDays?.includes(i),
    });
  }
  const keys = new Set(days.map((d) => d.date));
  const ws = input.sessions.filter((s) => keys.has(dayKey(s.start)) && s.exercises.some((e) => e.sets.some((x) => x.done)));
  const cw = input.cardio.filter((c) => keys.has(c.date));
  const byDay = new Map<string, Macros>();
  for (const f of input.food) {
    if (!keys.has(f.date)) continue;
    const m = byDay.get(f.date) ?? { kcal: 0, p: 0, c: 0, f: 0 };
    byDay.set(f.date, { kcal: m.kcal + f.macros.kcal, p: m.p + f.macros.p, c: m.c + f.macros.c, f: m.f + f.macros.f });
  }
  const fd = [...byDay.values()];
  const soFar = days.filter((d) => d.planned && !d.future);
  return {
    start: days[0].date, days,
    workouts: ws.filter(isWorkout).length,
    sets: ws.reduce((a, s) => a + s.exercises.reduce((b, e) => b + e.sets.filter((x) => x.done).length, 0), 0),
    minutes: ws.reduce((a, s) => a + (s.end ? Math.round((s.end - s.start) / 60000) : 0), 0),
    cardioMin: cw.reduce((a, c) => a + c.minutes, 0),
    cardioKcal: cw.reduce((a, c) => a + c.kcal, 0),
    avgKcal: fd.length ? Math.round(fd.reduce((a, m) => a + m.kcal, 0) / fd.length) : null,
    avgProtein: fd.length ? Math.round(fd.reduce((a, m) => a + m.p, 0) / fd.length) : null,
    foodDays: fd.length,
    plannedSoFar: soFar.length,
    plannedDone: soFar.filter((d) => d.trained || d.cardio).length,
  };
}

export interface WeightVerdict { tone: 'good' | 'off'; text: string }

/** Did the weekly weight change (week average vs the week before) fit the goal's healthy range? */
export function weightVerdict(change: number | null, goal: Goal, weightKg: number, age: number): WeightVerdict | null {
  if (change === null) return null;
  const [lo, hi] = rateRange(goal, weightKg, age);
  const c = Math.round(change * 100) / 100;
  const s = `${c > 0 ? '+' : ''}${c}`;
  const range = `${lo > 0 ? '+' : ''}${lo} עד ${hi > 0 ? '+' : ''}${hi}`;
  const effective: Goal = goal === 'cut' && isTeen(age) ? 'maintain' : goal;
  if (c >= lo && c <= hi) return { tone: 'good', text: `המשקל זז ${s} ק״ג — בדיוק בטווח של היעד (${range}).` };
  if (effective === 'cut') return c > hi
    ? { tone: 'off', text: `המשקל זז ${s} ק״ג — לאט מהיעד (${range}). אם זה נמשך שבועיים, הבדיקה השבועית תציע להוריד קצת.` }
    : { tone: 'off', text: `ירדת ${s} ק״ג — מהר מהיעד (${range}). ככה מאבדים גם שריר; אל תוריד עוד.` };
  if (effective === 'bulk') return c < lo
    ? { tone: 'off', text: `המשקל זז ${s} ק״ג — פחות מהיעד (${range}). כדי לגדול צריך עוד קצת אוכל.` }
    : { tone: 'off', text: `עלית ${s} ק״ג — מהר מהיעד (${range}); חלק מזה שומן.` };
  return { tone: 'off', text: `המשקל זז ${s} ק״ג — מחוץ לטווח השמירה (${range}).` };
}
