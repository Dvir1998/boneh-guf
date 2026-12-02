import { describe, expect, it } from 'vitest';
import { BACK, FRONT } from '../src/content/bodyShapes';
import { MUSCLE_IDS } from '../src/content/muscles';
import { EXERCISES } from '../src/content/exercises';
import { HOUR, type Session } from '../src/engine/model';
import { hoursUntilReady, lastTrained, readiness } from '../src/engine/recovery';
import { readyColor } from '../src/components/BodyMap';

const ex = EXERCISES.find((e) => e.primary[0] === 'chest' && e.kind === 'compound')!;
const sess = (hoursAgo: number, sets = 5): Session => {
  const now = Date.now();
  return { id: 's' + hoursAgo, start: now - hoursAgo * HOUR - HOUR, end: now - hoursAgo * HOUR, place: 'gym',
    exercises: [{ exerciseId: ex.id, sets: Array.from({ length: sets }, () => ({ weight: 40, reps: 8, done: true })) }] } as Session;
};

describe('body map shapes', () => {
  it('every muscle can be seen and tapped on at least one side', () => {
    const shown = new Set([...FRONT, ...BACK].map((p) => p.m));
    for (const m of MUSCLE_IDS) expect(shown.has(m), m).toBe(true);
  });
  it('paths are closed and stay inside the 200×420 canvas', () => {
    for (const p of [...FRONT, ...BACK]) {
      expect(p.d.trim().endsWith('Z')).toBe(true);
      const nums = p.d.match(/-?\d+(\.\d+)?/g)!.map(Number);
      for (let i = 0; i < nums.length; i += 2) {
        expect(nums[i]).toBeGreaterThanOrEqual(0); expect(nums[i]).toBeLessThanOrEqual(100);
        expect(nums[i + 1]).toBeGreaterThanOrEqual(0); expect(nums[i + 1]).toBeLessThanOrEqual(420);
      }
    }
  });
});

describe('recovery colour', () => {
  it('goes red → amber → green', () => {
    expect(readyColor(0)).toBe('#e8685a');
    expect(readyColor(0.5)).toBe('#f2a93b');
    expect(readyColor(1)).toBe('#3fb984');
    expect(readyColor(2)).toBe('#3fb984');
  });
});

describe('muscle detail', () => {
  it('a heavy chest day 6h ago → chest not ready, needs hours; fresh muscles ready now', () => {
    const s = [sess(6, 6)];
    const now = Date.now();
    expect(readiness(s, now).chest).toBeLessThan(0.8);
    const h = hoursUntilReady(s, now, 'chest');
    expect(h).toBeGreaterThan(0);
    expect(h).toBeLessThanOrEqual(72);
    expect(readiness(s, now + h * HOUR).chest).toBeGreaterThanOrEqual(0.8);
    expect(hoursUntilReady(s, now, 'calves')).toBe(0);
  });
  it('last trained finds the newest session that hit the muscle', () => {
    const s = [sess(50, 3), sess(6, 4)];
    const lt = lastTrained(s, 'chest')!;
    expect(lt.sets).toBe(4);
    expect(lastTrained(s, 'calves')).toBeNull();
  });
});
