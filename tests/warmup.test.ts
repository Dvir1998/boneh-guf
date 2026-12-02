import { describe, expect, it } from 'vitest';
import { warmupSets } from '../src/engine/warmup';

const barbell = { equip: ['barbell'] as const, kind: 'compound' as const, track: 'weight' as const };
const machine = { equip: ['machine'] as const, kind: 'compound' as const, track: 'weight' as const };

describe('warm-up sets', () => {
  it('none for light work, isolation or reps-only exercises', () => {
    expect(warmupSets(15, machine as never)).toEqual([]);
    expect(warmupSets(50, { ...machine, kind: 'isolation' } as never)).toEqual([]);
    expect(warmupSets(50, { ...machine, track: 'reps' } as never)).toEqual([]);
    expect(warmupSets(undefined, machine as never)).toEqual([]);
  });
  it('two ramp sets for 20–40 kg', () => {
    expect(warmupSets(30, machine as never)).toEqual([{ weight: 15, reps: 8 }, { weight: 22.5, reps: 4 }]);
  });
  it('three sets for 60 kg barbell, rounded to 2.5', () => {
    expect(warmupSets(60, barbell as never)).toEqual([{ weight: 25, reps: 8 }, { weight: 35, reps: 5 }, { weight: 47.5, reps: 3 }]);
  });
  it('barbell never under the empty bar, and stays below the work weight', () => {
    const w = warmupSets(40, barbell as never);
    expect(w[0].weight).toBe(20);
    for (const x of w) expect(x.weight).toBeLessThan(40);
    for (let i = 1; i < w.length; i++) expect(w[i].weight).toBeGreaterThan(w[i - 1].weight);
  });
  it('a single at 90% for heavy lifts', () => {
    expect(warmupSets(100, barbell as never).slice(-1)[0]).toEqual({ weight: 90, reps: 1 });
  });
});
