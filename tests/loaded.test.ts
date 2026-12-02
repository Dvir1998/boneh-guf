import { describe, expect, it } from 'vitest';
import { EX_BY_ID } from '../src/content/exercises';
import type { Session } from '../src/engine/model';
import { e1rm, isLoadable, nextTarget } from '../src/engine/progression';
import { exerciseSeries, isLivePR, personalRecords } from '../src/engine/stats';
import { fmtSet } from '../src/lib/setFormat';

const pull = EX_BY_ID.pullup, dips = EX_BY_ID.dips, assisted = EX_BY_ID.assistedPullup, push = EX_BY_ID.pushup ?? Object.values(EX_BY_ID).find((x) => x.track === 'reps' && !isLoadable(x))!;
const S = (id: string, d: number, sets: [number | undefined, number][]): Session => ({
  id: `${id}${d}`, start: d * 86400000, end: d * 86400000 + 1, place: 'gym',
  exercises: [{ exerciseId: id, sets: sets.map(([w, r]) => ({ weight: w, reps: r, done: true })) }],
});

describe('pull-ups and dips with a belt (+) or the Gravitron (−)', () => {
  it('pull-ups and dips can be loaded; push-ups cannot', () => {
    expect(isLoadable(pull)).toBe(true);
    expect(isLoadable(dips)).toBe(true);
    expect(isLoadable(push)).toBe(false);
  });

  it('less Gravitron help is stronger; more belt weight is stronger; bodyweight sits between', () => {
    const help30 = e1rm({ weight: -30, reps: 8, done: true }, pull);
    const help15 = e1rm({ weight: -15, reps: 8, done: true }, pull);
    const bw = e1rm({ reps: 8, done: true }, pull);
    const belt10 = e1rm({ weight: 10, reps: 8, done: true }, pull);
    expect(help15).toBeGreaterThan(help30);
    expect(bw).toBeGreaterThan(help15);
    expect(belt10).toBeGreaterThan(bw);
    // more reps at the same help is also stronger
    expect(e1rm({ weight: -15, reps: 10, done: true }, pull)).toBeGreaterThan(help15);
  });

  it('on the assisted machine, more help (higher number) is NOT a record', () => {
    const history = [[{ weight: 30, reps: 8, done: true }]];
    expect(isLivePR(history, [], { weight: 40, reps: 8, done: true }, assisted)).toBe(false);
    expect(isLivePR(history, [], { weight: 25, reps: 8, done: true }, assisted)).toBe(true);
  });

  it('Gravitron sessions: progress chart and records count dropping the help', () => {
    const ss = [S('pullup', 1, [[-30, 8]]), S('pullup', 4, [[-20, 8]]), S('pullup', 8, [[-25, 8]])];
    const pts = exerciseSeries(ss, 'pullup');
    expect(pts.map((p) => p.pr)).toEqual([false, true, false]);
    const [pr] = personalRecords(ss, 9 * 86400000);
    expect(pr.weight).toBe(-20);
  });

  it('next target: all reps hit with help → 5 kg less help; with a belt → +2.5 kg', () => {
    const [lo, hi] = pull.repRange;
    const help = nextTarget(pull, [[{ weight: -20, reps: hi, done: true }, { weight: -20, reps: hi, done: true }]], { place: 'gym', dumbbells: [] });
    expect(help.weight).toBe(-15); expect(help.reps).toBe(lo);
    const last = nextTarget(pull, [[{ weight: -5, reps: hi, done: true }]], { place: 'gym', dumbbells: [] });
    expect(last.weight).toBe(0);
    const belt = nextTarget(pull, [[{ weight: 5, reps: hi, done: true }]], { place: 'gym', dumbbells: [] });
    expect(belt.weight).toBe(7.5);
  });

  it('formats signed loads', () => {
    expect(fmtSet({ weight: -20, reps: 8 }, pull)).toBe('−20×8');
    expect(fmtSet({ weight: 5, reps: 6 }, dips)).toBe('+5×6');
    expect(fmtSet({ reps: 12 }, pull)).toBe('12');
    expect(fmtSet({ weight: 30, reps: 8 }, assisted)).toBe('−30×8');
    expect(fmtSet({ reps: 15 }, push)).toBe('15');
  });
});
