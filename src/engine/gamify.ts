/** XP, levels, badges and weekly challenges — all derived from data already stored. Pure. */
import { EX_BY_ID } from '../content/exercises';
import { dayKey } from './nutrition';
import { doneSets, isWorkout, type Session } from './model';
import { bestE1rm } from './progression';
import { consecutiveDays } from './recovery';

export interface GameData {
  sessions: Session[];
  /** Days (YYYY-MM-DD) on which logged protein reached the target. */
  proteinDays: string[];
  creatineDays: string[];
  /** Days the water target was reached. */
  waterDays: string[];
  measureDays: string[];
  photoDays: string[];
  /** Latest shoulders÷waist ratio, if measured. */
  taper?: number | null;
}

export const XP = { set: 10, workout: 50, loose: 15, pr: 100, protein: 30, creatine: 5, water: 10, measure: 20, photo: 20 } as const;

/** Each time an exercise's best estimated strength beats every earlier session (first session doesn't count). */
export function countPRs(sessions: Session[]): number {
  const best: Record<string, number> = {};
  let prs = 0;
  for (const s of [...sessions].sort((a, b) => a.start - b.start)) {
    for (const e of s.exercises) {
      const done = e.sets.filter((x) => x.done);
      if (!done.length || e.est || !EX_BY_ID[e.exerciseId]) continue;
      const v = bestE1rm(done, EX_BY_ID[e.exerciseId]);
      if (best[e.exerciseId] !== undefined && v > best[e.exerciseId]) prs++;
      best[e.exerciseId] = Math.max(best[e.exerciseId] ?? 0, v);
    }
  }
  return prs;
}

export function totalXP(d: GameData, now = Date.now()): number {
  return baseXP(d) + challengeXP(d, now);
}

function baseXP(d: GameData): number {
  const sets = d.sessions.reduce((a, s) => a + doneSets(s), 0);
  return sets * XP.set + d.sessions.reduce((a, s) => a + (isWorkout(s) || !s.loose ? XP.workout : XP.loose), 0) + countPRs(d.sessions) * XP.pr
    + d.proteinDays.length * XP.protein + d.creatineDays.length * XP.creatine + d.waterDays.length * XP.water
    + d.measureDays.length * XP.measure + d.photoDays.length * XP.photo;
}

const TITLES = ['מתחיל', 'מתאמן', 'נחוש', 'חזק', 'מכונה', 'לוחם', 'אלוף', 'אגדה'];

/** Level n needs 150·n·(n−1) XP in total — level 2 at 300, level 5 at 3,000, level 10 at 13,500. */
export const xpForLevel = (n: number) => 150 * n * (n - 1);

export function level(xp: number) {
  let n = 1;
  while (xpForLevel(n + 1) <= xp) n++;
  const from = xpForLevel(n);
  const to = xpForLevel(n + 1);
  return { n, title: TITLES[Math.min(TITLES.length - 1, Math.floor((n - 1) / 2))], progress: (xp - from) / (to - from), toNext: to - xp };
}

/** Longest run of consecutive calendar days in a list of YYYY-MM-DD strings. */
export function longestRun(days: string[]): number {
  const set = [...new Set(days)].sort();
  let best = 0; let run = 0; let prev = '';
  for (const d of set) {
    const expected = prev ? dayKey(new Date(`${prev}T12:00:00`).getTime() + 864e5) : '';
    run = d === expected ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

export interface Badge { id: string; icon: string; he: string; how: string; earned: boolean }

export function badges(d: GameData, now = Date.now()): Badge[] {
  const full = d.sessions.filter((s) => !s.loose || isWorkout(s)); // free movement below a workout doesn't earn workout badges
  const n = full.length;
  const prs = countPRs(d.sessions);
  const trainDays = full.map((s) => dayKey(s.start));
  const sets = d.sessions.reduce((a, s) => a + doneSets(s), 0);
  const early = full.some((s) => !s.loose && new Date(s.start).getHours() < 7);
  const supersets = d.sessions.filter((s) => s.exercises.some((e) => e.group !== undefined)).length;
  const list: (Omit<Badge, 'earned'> & { ok: boolean })[] = [
    { id: 'first', icon: '🎬', he: 'יצאנו לדרך', how: 'אימון ראשון', ok: n >= 1 },
    { id: 'w10', icon: '🔟', he: '10 אימונים', how: 'סיים 10 אימונים', ok: n >= 10 },
    { id: 'w50', icon: '🏅', he: '50 אימונים', how: 'סיים 50 אימונים', ok: n >= 50 },
    { id: 'w100', icon: '💯', he: 'מועדון ה-100', how: 'סיים 100 אימונים', ok: n >= 100 },
    { id: 'streak7', icon: '🔥', he: 'שבוע רצוף', how: '7 ימי אימון ברצף', ok: longestRun(trainDays) >= 7 || consecutiveDays(d.sessions, now) >= 7 },
    { id: 'sets1000', icon: '🧱', he: '1,000 סטים', how: 'צבור 1,000 סטים', ok: sets >= 1000 },
    { id: 'pr1', icon: '⚡', he: 'שיא ראשון', how: 'שבור שיא אישי', ok: prs >= 1 },
    { id: 'pr25', icon: '🚀', he: 'מכונת שיאים', how: '25 שיאים אישיים', ok: prs >= 25 },
    { id: 'early', icon: '🌅', he: 'ציפור מוקדמת', how: 'אימון לפני 7 בבוקר', ok: early },
    { id: 'superset', icon: '⏱️', he: 'חוסך זמן', how: '5 אימונים עם סופרסטים', ok: supersets >= 5 },
    { id: 'protein7', icon: '🥩', he: 'חלבון שבוע', how: 'יעד חלבון 7 ימים ברצף', ok: longestRun(d.proteinDays) >= 7 },
    { id: 'creatine30', icon: '💊', he: 'קריאטין חודש', how: 'קריאטין 30 ימים ברצף', ok: longestRun(d.creatineDays) >= 30 },
    { id: 'water7', icon: '💧', he: 'שתיין', how: 'יעד מים 7 ימים ברצף', ok: longestRun(d.waterDays) >= 7 },
    { id: 'measure', icon: '📏', he: 'מודד', how: 'מדידת גוף ראשונה', ok: d.measureDays.length >= 1 },
    { id: 'photo4', icon: '📸', he: 'מתעד', how: '4 תמונות התקדמות', ok: d.photoDays.length >= 4 },
    { id: 'vtaper', icon: '🔺', he: 'מבנה V', how: 'מדד V של 1.5 ומעלה', ok: (d.taper ?? 0) >= 1.5 },
  ];
  return list.map(({ ok, ...b }) => ({ ...b, earned: ok }));
}

/** Start of the current week — Sunday 00:00, the Israeli week. */
export function weekStart(now = Date.now()): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - d.getDay());
  return d.getTime();
}

export interface Challenge { id: string; icon: string; he: string; value: number; goal: number; xp: number }

const CHALLENGES: ((d: GameData, from: number, inWeek: (day: string) => boolean) => Challenge)[] = [
  (d, from) => ({ id: 'workouts', icon: '🏋️', he: '4 אימונים השבוע', goal: 4, xp: 150, value: d.sessions.filter((s) => s.start >= from && (!s.loose || isWorkout(s))).length }),
  (d, from) => ({
    id: 'wide', icon: '🦅', he: '16 סטים לגב וכתפיים צדדיות', goal: 16, xp: 150,
    value: d.sessions.filter((s) => s.start >= from).reduce((a, s) => a + s.exercises
      .filter((e) => EX_BY_ID[e.exerciseId]?.primary.some((m) => m === 'lats' || m === 'sideDelt' || m === 'upperBack'))
      .reduce((b, e) => b + e.sets.filter((x) => x.done).length, 0), 0),
  }),
  (d, from) => ({ id: 'legs', icon: '🦵', he: '12 סטים לרגליים', goal: 12, xp: 120,
    value: d.sessions.filter((s) => s.start >= from).reduce((a, s) => a + s.exercises
      .filter((e) => EX_BY_ID[e.exerciseId]?.primary.some((m) => m === 'quads' || m === 'hamstrings' || m === 'glutes'))
      .reduce((b, e) => b + e.sets.filter((x) => x.done).length, 0), 0) }),
  (d, _f, inWeek) => ({ id: 'protein', icon: '🥩', he: 'יעד חלבון ב-5 ימים', goal: 5, xp: 120, value: d.proteinDays.filter(inWeek).length }),
  (d, _f, inWeek) => ({ id: 'water', icon: '💧', he: 'יעד מים ב-5 ימים', goal: 5, xp: 100, value: d.waterDays.filter(inWeek).length }),
  (d, _f, inWeek) => ({ id: 'creatine', icon: '💊', he: 'קריאטין כל יום', goal: 7, xp: 80, value: d.creatineDays.filter(inWeek).length }),
];

/** Three challenges per week, rotating by week number so every week feels a bit different. */
export function weeklyChallenges(d: GameData, now = Date.now()): Challenge[] {
  const from = weekStart(now);
  const fromKey = dayKey(from);
  const toKey = dayKey(from + 7 * 864e5);
  const inWeek = (day: string) => day >= fromKey && day < toKey;
  const week = Math.floor(from / (7 * 864e5));
  const picks = [0, 1 + (week % 2), 3 + (week % 3)]; // always "4 workouts" + one training + one habit
  return picks.map((i) => CHALLENGES[i](d, from, inWeek)).map((c) => ({ ...c, value: Math.min(c.value, c.goal) }));
}

/** Bonus XP from every finished weekly challenge so far (back to the first logged data, max 2 years). */
export function challengeXP(d: GameData, now = Date.now()): number {
  const firstDay = [...d.sessions.map((s) => dayKey(s.start)), ...d.proteinDays, ...d.waterDays, ...d.creatineDays].sort()[0];
  if (!firstDay) return 0;
  let xp = 0;
  for (let t = weekStart(new Date(`${firstDay}T12:00:00`).getTime()), i = 0; t <= now && i < 104; t += 7 * 864e5, i++) {
    const end = t + 7 * 864e5 - 1;
    const slice: GameData = { ...d, sessions: d.sessions.filter((s) => s.start <= end) };
    for (const c of weeklyChallenges(slice, Math.min(end, now))) if (c.value >= c.goal) xp += c.xp;
  }
  return xp;
}
