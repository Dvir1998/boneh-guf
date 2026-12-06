import { describe, expect, it } from 'vitest';
import { forecast, planRate } from '../src/engine/forecast';
import { dayKey } from '../src/engine/nutrition';

const NOW = new Date('2026-12-15T20:00:00').getTime();
const DAY = 864e5;
/** n weigh-ins over `span` days ending today, moving `perWeek` kg/week, with ±noise. */
const series = (start: number, perWeek: number, span = 21, every = 3, noise = 0.3) =>
  Array.from({ length: Math.floor(span / every) + 1 }, (_, i) => {
    const daysAgo = span - i * every;
    return { date: dayKey(NOW - daysAgo * DAY), kg: +(start + (perWeek / 7) * (span - daysAgo) + (i % 2 ? noise : -noise)).toFixed(1) };
  });

describe('goal forecast', () => {
  it('asks for a target when none is set', () => {
    expect(forecast(series(65, 0.25), undefined, 65, NOW).status).toBe('noTarget');
  });
  it('needs at least 5 weigh-ins over 10 days before it predicts, and says what is missing', () => {
    const f = forecast(series(65, 0.25, 6, 2), 70, 65, NOW);
    expect(f.status).toBe('needData');
    expect(f.needWeighIns).toBe(1);
    expect(f.needDays).toBe(4);
    // still shows what the recommended pace would give
    expect(f.planEta).toBeGreaterThan(NOW);
  });
  it('a steady lean bulk of 0.25 kg/week to a 5 kg goal lands about 20 weeks out', () => {
    const f = forecast(series(65, 0.25), 70.75, 65, NOW);
    expect(f.status).toBe('ok');
    expect(f.rate!).toBeGreaterThan(0.18);
    expect(f.rate!).toBeLessThan(0.32);
    const weeks = (f.eta! - NOW) / (7 * DAY);
    expect(weeks).toBeGreaterThan(15);
    expect(weeks).toBeLessThan(28);
    expect(f.early!).toBeLessThan(f.eta!);
    expect(f.late == null || f.late > f.eta!).toBe(true);
    expect(f.pace).toBe('good');
  });
  it('works for losing weight too, and flags a crash diet', () => {
    const f = forecast(series(90, -1.2), 84, 90, NOW);
    expect(f.status).toBe('ok');
    expect(f.pace).toBe('tooFast');
  });
  it('moving away from the target gives no date', () => {
    expect(forecast(series(65, -0.3), 70, 65, NOW).status).toBe('wrongWay');
  });
  it('noisy flat weight does not invent a date years away', () => {
    expect(forecast(series(65, 0, 21, 3, 0.4), 70, 65, NOW).status).toBe('wrongWay');
  });
  it('reached when within 0.3 kg', () => {
    expect(forecast(series(70, 0), 70.2, 70, NOW).status).toBe('reached');
  });
  it('recommended pace: +0.25 to gain, −0.5 to lose', () => {
    expect(planRate(3)).toBe(0.25);
    expect(planRate(-3)).toBe(-0.5);
  });
  it('ignores weigh-ins older than 4 weeks', () => {
    const old = [{ date: dayKey(NOW - 60 * DAY), kg: 50 }];
    const f = forecast([...old, ...series(65, 0.25)], 70.75, 65, NOW);
    expect(f.weighIns).toBe(8);
  });
});
