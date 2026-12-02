import { describe, expect, it } from 'vitest';
import { CARDIO, cardioKcal } from '../src/engine/cardio';
import { EXTRA_TABLES } from '../src/data/backup';

describe('cardio', () => {
  it('30 min moderate elliptical at 65 kg ≈ 146 kcal (net of rest)', () => {
    expect(cardioKcal('elliptical', 2, 30, 65)).toBe(Math.round(4.5 * 65 * 0.5));
  });
  it('harder level always burns more', () => {
    for (const c of CARDIO) {
      expect(c.met[1]).toBeGreaterThan(c.met[0]);
      expect(c.met[2]).toBeGreaterThan(c.met[1]);
    }
  });
  it('unknown machine or 0 minutes → 0', () => {
    expect(cardioKcal('nope', 2, 30, 65)).toBe(0);
    expect(cardioKcal('bike', 2, 0, 65)).toBe(0);
  });
  it('cardio is part of backups', () => expect(EXTRA_TABLES).toContain('cardio'));
});
