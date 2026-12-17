import { describe, expect, it } from 'vitest';
import { setsSummary } from '../src/engine/home';
import { MUSCLE_IDS, MUSCLES } from '../src/content/muscles';
import type { MuscleId } from '../src/content/types';

const zero = () => Object.fromEntries(MUSCLE_IDS.map((m) => [m, 0])) as Record<MuscleId, number>;

describe('setsSummary', () => {
  it('nothing trained: every muscle missing, biggest gap first', () => {
    const s = setsSummary(zero());
    expect(s.inRange).toBe(0);
    expect(s.total).toBe(MUSCLE_IDS.length);
    expect(s.missing.length).toBe(MUSCLE_IDS.length);
    for (let i = 1; i < s.missing.length; i++) expect(s.missing[i - 1].left).toBeGreaterThanOrEqual(s.missing[i].left);
    expect(s.rows.every((r) => r.state === 'zero')).toBe(true);
  });
  it('counts a muscle at the bottom of its range as on target, above the top as over', () => {
    const w = zero();
    const [lo, hi] = MUSCLES.chest.weekly;
    w.chest = lo; w.lats = MUSCLES.lats.weekly[1] + 3; w.biceps = 4;
    const s = setsSummary(w);
    expect(s.inRange).toBe(2);
    expect(s.rows.find((r) => r.m === 'chest')!.state).toBe('in');
    expect(s.rows.find((r) => r.m === 'lats')!.state).toBe('over');
    const b = s.rows.find((r) => r.m === 'biceps')!;
    expect(b.state).toBe('low');
    expect(s.missing.find((x) => x.m === 'biceps')!.left).toBe(MUSCLES.biceps.weekly[0] - 4);
    expect(s.missing.some((x) => x.m === 'chest')).toBe(false);
    expect(hi).toBeGreaterThan(lo);
  });
  it('rounds fractional sets (secondary muscles count half)', () => {
    const w = zero(); w.forearms = 5.6;
    expect(setsSummary(w).rows.find((r) => r.m === 'forearms')!.v).toBe(6);
  });
  it('rows come highest priority first', () => {
    const r = setsSummary(zero()).rows;
    for (let i = 1; i < r.length; i++) expect(MUSCLES[r[i - 1].m].priority).toBeGreaterThanOrEqual(MUSCLES[r[i].m].priority);
  });
});
