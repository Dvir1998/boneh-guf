import { describe, expect, it } from 'vitest';
import { weekReport, weekStart } from '../src/engine/week';
import { dayKey } from '../src/engine/nutrition';
import type { Session } from '../src/engine/model';

const NOW = new Date('2026-12-02T20:00:00').getTime(); // Wednesday
const at = (iso: string) => new Date(iso).getTime();
const sess = (iso: string, sets: number): Session => ({
  id: iso, start: at(iso), end: at(iso) + 50 * 60000, place: 'gym',
  exercises: [{ exerciseId: 'benchPress', sets: Array.from({ length: sets }, () => ({ weight: 50, reps: 8, done: true })) }],
});

describe('week report', () => {
  it('weeks start on Sunday', () => {
    expect(dayKey(weekStart(NOW))).toBe('2026-11-29');
    expect(dayKey(weekStart(NOW, -1))).toBe('2026-11-22');
  });
  it('counts this week only and marks trained / cardio / planned days', () => {
    const r = weekReport({
      sessions: [sess('2026-11-29T18:00:00', 12), sess('2026-12-01T18:00:00', 10), sess('2026-11-27T18:00:00', 9)],
      cardio: [{ date: '2026-11-30', minutes: 25, kcal: 150 }],
      food: [{ date: '2026-11-29', macros: { kcal: 2600, p: 120, c: 300, f: 70 } }, { date: '2026-11-29', macros: { kcal: 200, p: 20, c: 10, f: 5 } }, { date: '2026-11-30', macros: { kcal: 2400, p: 110, c: 250, f: 60 } }],
      trainDays: [0, 2, 3, 5], now: NOW,
    });
    expect(r.workouts).toBe(2);
    expect(r.sets).toBe(22);
    expect(r.minutes).toBe(100);
    expect(r.cardioMin).toBe(25);
    expect(r.days.map((d) => d.trained)).toEqual([true, false, true, false, false, false, false]);
    expect(r.days[1].cardio).toBe(true);
    expect(r.days[3].today).toBe(true);
    expect(r.days[5].future).toBe(true);
    expect(r.avgKcal).toBe(2600);
    expect(r.avgProtein).toBe(125);
    // planned so far: Sun, Tue, Wed(today) → done Sun, Tue
    expect(r.plannedSoFar).toBe(3);
    expect(r.plannedDone).toBe(2);
  });
  it('no food logged → averages are null', () => {
    const r = weekReport({ sessions: [], cardio: [], food: [], now: NOW });
    expect(r.avgKcal).toBeNull();
    expect(r.workouts).toBe(0);
  });
});

import { weightVerdict } from '../src/engine/week';
describe('weekly weight verdict', () => {
  it('in range for each goal', () => {
    expect(weightVerdict(-0.4, 'cut', 80, 30)?.tone).toBe('good'); // range −0.8…−0.28
    expect(weightVerdict(0.2, 'bulk', 70, 30)?.tone).toBe('good'); // 0.14…0.32
    expect(weightVerdict(0.1, 'maintain', 70, 30)?.tone).toBe('good');
  });
  it('explains what is off', () => {
    expect(weightVerdict(0, 'cut', 80, 30)?.text).toMatch(/לאט/);
    expect(weightVerdict(-1.5, 'cut', 80, 30)?.text).toMatch(/מהר/);
    expect(weightVerdict(0, 'bulk', 70, 30)?.text).toMatch(/פחות/);
    expect(weightVerdict(0.8, 'bulk', 70, 30)?.text).toMatch(/מהר/);
  });
  it('a teen on "cut" is judged against maintenance', () => {
    expect(weightVerdict(0, 'cut', 70, 15)?.tone).toBe('good');
  });
  it('no weigh-ins → no verdict', () => expect(weightVerdict(null, 'bulk', 70, 30)).toBeNull());
});
