import { describe, expect, it } from 'vitest';
import { EXERCISES } from '../src/content/exercises';
import { DAY, type Session } from '../src/engine/model';
import { exerciseSeries, groupSets, isLivePR, personalRecords, trainedDays, weekStats } from '../src/engine/stats';

const bench = EXERCISES.find((e) => e.primary[0] === 'chest' && e.track === 'weight')!;
const now = new Date(2026, 11, 2, 12).getTime();
const s = (daysAgo: number, sets: [number, number][], id = bench.id): Session => ({
  id: 'x' + daysAgo + id, start: now - daysAgo * DAY, end: now - daysAgo * DAY + 3600e3, place: 'gym',
  exercises: [{ exerciseId: id, sets: sets.map(([w, r]) => ({ weight: w, reps: r, done: true })) }],
} as Session);

describe('progress stats', () => {
  const hist = [s(20, [[40, 8], [40, 8]]), s(13, [[42.5, 8]]), s(9, [[42.5, 6]]), s(2, [[45, 8], [45, 7]])];
  it('series is chronological and marks PRs (not the first session)', () => {
    const p = exerciseSeries(hist, bench.id);
    expect(p.map((x) => x.weight)).toEqual([40, 42.5, 42.5, 45]);
    expect(p.map((x) => x.pr)).toEqual([false, true, false, true]);
    expect(p[0].volume).toBe(640);
    expect(p[3].reps).toBe(8);
  });
  it('personal records: best set, flagged new when set this week', () => {
    const [pr] = personalRecords(hist, now);
    expect(pr.weight).toBe(45); expect(pr.reps).toBe(8); expect(pr.isNew).toBe(true); expect(pr.sessions).toBe(4);
    const [old] = personalRecords(hist, now + 30 * DAY);
    expect(old.isNew).toBe(false);
  });
  it('live PR only when beating history and earlier sets today', () => {
    const history = [[{ weight: 45, reps: 8, done: true }]];
    expect(isLivePR(history, [], { weight: 47.5, reps: 8, done: true })).toBe(true);
    expect(isLivePR(history, [], { weight: 45, reps: 8, done: true })).toBe(false);
    expect(isLivePR(history, [{ weight: 50, reps: 8, done: true }], { weight: 47.5, reps: 8, done: true })).toBe(false);
    expect(isLivePR([], [], { weight: 100, reps: 5, done: true })).toBe(false);
  });
  it('week totals and comparison window', () => {
    const w = weekStats(hist, now);
    expect(w.workouts).toBe(1); expect(w.sets).toBe(2); expect(w.volume).toBe(45 * 8 + 45 * 7);
    expect(weekStats(hist, now, 1).workouts).toBe(2);
  });
  it('calendar days and muscle groups', () => {
    const days = trainedDays(hist, 2026, 10); // November
    expect([...days].sort((a, b) => a - b)).toEqual([12, 19, 23, 30]);
    const g = groupSets(hist, now);
    expect(g.chest).toBe(2);
  });
});
