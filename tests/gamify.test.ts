import { describe, expect, it } from 'vitest';
import { badges, challengeXP, countPRs, level, longestRun, totalXP, weeklyChallenges, weekStart, xpForLevel, type GameData } from '../src/engine/gamify';
import { change, series, vTaper } from '../src/engine/body';
import { waterTarget } from '../src/engine/nutrition';
import type { Session } from '../src/engine/model';

const NOW = new Date('2026-12-02T18:00:00').getTime(); // Wednesday
const DAY = 864e5;
const ses = (daysAgo: number, ex: string, w: number, reps = 10, n = 3): Session => ({
  id: `s${daysAgo}${ex}`, start: NOW - daysAgo * DAY, end: NOW - daysAgo * DAY + 3600e3, place: 'gym',
  exercises: [{ exerciseId: ex, sets: Array.from({ length: n }, () => ({ weight: w, reps, done: true })) }],
});
const empty: GameData = { sessions: [], proteinDays: [], creatineDays: [], waterDays: [], measureDays: [], photoDays: [] };

describe('gamification', () => {
  it('counts a PR only when a later session beats the earlier best', () => {
    expect(countPRs([ses(10, 'benchPress', 40), ses(5, 'benchPress', 42.5), ses(1, 'benchPress', 40)])).toBe(1);
    expect(countPRs([ses(1, 'benchPress', 40)])).toBe(0);
  });

  it('levels grow with XP and report progress to the next level', () => {
    expect(level(0).n).toBe(1);
    expect(level(xpForLevel(2)).n).toBe(2);
    expect(level(xpForLevel(5) - 1).n).toBe(4);
    const l = level(450);
    expect(l.progress).toBeGreaterThan(0);
    expect(l.progress).toBeLessThan(1);
    expect(l.toNext).toBe(xpForLevel(l.n + 1) - 450);
  });

  it('XP adds sets, workouts and PRs', () => {
    const d = { ...empty, sessions: [ses(10, 'benchPress', 40), ses(5, 'benchPress', 42.5)] };
    expect(totalXP(d, NOW)).toBeGreaterThanOrEqual(6 * 10 + 2 * 50 + 100);
  });

  it('finds the longest run of consecutive days', () => {
    expect(longestRun(['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-05'])).toBe(3);
    expect(longestRun([])).toBe(0);
  });

  it('awards badges from data', () => {
    const d = { ...empty, sessions: [ses(3, 'benchPress', 40), ses(2, 'benchPress', 45)], measureDays: ['2026-12-01'], taper: 1.52 };
    const got = badges(d, NOW).filter((b) => b.earned).map((b) => b.id);
    expect(got).toEqual(expect.arrayContaining(['first', 'pr1', 'measure', 'vtaper']));
    expect(got).not.toContain('w10');
  });

  it('weekly challenges start on Sunday and count only this week', () => {
    expect(new Date(weekStart(NOW)).getDay()).toBe(0);
    const d = { ...empty, sessions: [ses(1, 'benchPress', 40), ses(2, 'latPulldown', 40), ses(9, 'squat', 60)] };
    const ch = weeklyChallenges(d, NOW);
    expect(ch).toHaveLength(3);
    expect(ch[0].id).toBe('workouts');
    expect(ch[0].value).toBe(2);
    for (const c of ch) expect(c.value).toBeLessThanOrEqual(c.goal);
  });

  it('completed weekly challenges add bonus XP', () => {
    const four = [1, 2, 3, 4].map((i) => ses(i + 4, 'benchPress', 40)); // Tue–Fri of last week
    expect(challengeXP({ ...empty, sessions: four }, NOW)).toBeGreaterThanOrEqual(150);
  });
});

describe('body & water', () => {
  it('computes V-taper and changes', () => {
    expect(vTaper({ date: '2026-12-01', shoulders: 115, waist: 76 })).toBe(1.51);
    expect(vTaper({ date: '2026-12-01', waist: 76 })).toBeNull();
    const list = [{ date: '2026-11-01', arm: 31 }, { date: '2026-12-01', arm: 32.5 }, { date: '2026-11-15', waist: 76 }];
    expect(series(list, 'arm').map((p) => p.y)).toEqual([31, 32.5]);
    expect(change(list, 'arm')).toBe(1.5);
    expect(change(list, 'waist')).toBeNull();
  });

  it('water target ≈ 35 ml/kg in whole glasses, more on training days', () => {
    expect(waterTarget(65, false)).toBe(2250);
    expect(waterTarget(65, true)).toBe(2750);
  });
});
