import { parseOff } from '../src/lib/off';
import { describe, expect, it } from 'vitest';
import { bmr, dayKey, movingAvg, portion, rateRange, streak, suggestAdjust, targets, weeksToTarget, weeklyRate } from '../src/engine/nutrition';

const me = { sex: 'male' as const, age: 28, heightCm: 165, weightKg: 65, proteinPerKg: 2, kcalAdjust: 0 };
const NOW = new Date('2026-12-15T20:00:00').getTime();
const d = (daysAgo: number) => dayKey(NOW - daysAgo * 864e5);

describe('nutrition targets', () => {
  it('Mifflin-St Jeor BMR for a 28y, 165cm, 65kg male', () => {
    expect(bmr(me)).toBeCloseTo(10 * 65 + 6.25 * 165 - 5 * 28 + 5, 5); // 1546.25
  });
  it('targets = BMR × activity (sitting + 3 workouts = 1.55) + 10% for bulk; protein 2 g/kg; fat 25% of calories; carbs the rest', () => {
    const t = targets(me);
    expect(t.kcal).toBe(Math.round((1546.25 * 1.55 * 1.1) / 10) * 10); // 2640
    expect(t.p).toBe(130);
    expect(t.f).toBe(73);
    expect(t.p * 4 + t.c * 4 + t.f * 9).toBeGreaterThan(t.kcal - 10);
    expect(t.p * 4 + t.c * 4 + t.f * 9).toBeLessThan(t.kcal + 10);
  });
  it('accepted adjustments move the calorie target', () => {
    expect(targets({ ...me, kcalAdjust: 150 }).kcal - targets(me).kcal).toBe(150);
  });
  it('portion scales per-100g values', () => {
    expect(portion({ kcal: 165, p: 31, c: 0, f: 3.6 }, 150)).toEqual({ kcal: 248, p: 46.5, c: 0, f: 5.4 });
  });
});

describe('weight trend', () => {
  const flat = [13, 12, 11, 10, 6, 5, 4, 3].map((n) => ({ date: d(n), kg: 65 }));
  it('needs two weigh-ins in each week', () => {
    expect(weeklyRate([{ date: d(1), kg: 65 }], NOW)).toBeNull();
  });
  it('flat weight → suggests +150 kcal', () => {
    expect(weeklyRate(flat, NOW)).toBe(0);
    expect(suggestAdjust(0)?.delta).toBe(150);
  });
  it('losing weight → suggests +200 kcal', () => expect(suggestAdjust(-0.2)?.delta).toBe(200));
  it('on target → no change', () => expect(suggestAdjust(0.2)).toBeNull());
  it('gaining too fast → −100 kcal', () => expect(suggestAdjust(0.6)?.delta).toBe(-100));
  it('rate compares week averages', () => {
    const e = [...[13, 12].map((n) => ({ date: d(n), kg: 65 })), ...[3, 2].map((n) => ({ date: d(n), kg: 65.3 }))];
    expect(weeklyRate(e, NOW)).toBe(0.3);
  });
  it('moving average smooths daily noise', () => {
    const m = movingAvg([{ date: d(2), kg: 65 }, { date: d(1), kg: 66 }, { date: d(0), kg: 65.5 }]);
    expect(m[2].avg).toBe(65.5);
  });
});

describe('streak', () => {
  it('counts consecutive days ending today', () => expect(streak([d(0), d(1), d(2), d(4)], NOW)).toBe(3));
  it('a streak that ended yesterday still counts until tonight', () => expect(streak([d(1), d(2)], NOW)).toBe(2));
  it('broken streak', () => expect(streak([d(3)], NOW)).toBe(0));
});


describe('Open Food Facts parsing', () => {
  it('reads per-100g nutrients and the Hebrew name', () => {
    const r = parseOff('7290000', { status: 1, product: { product_name: 'Cottage', product_name_he: 'קוטג׳', serving_quantity: 250, nutriments: { 'energy-kcal_100g': 98, proteins_100g: 11, carbohydrates_100g: 2.5, fat_100g: 5 } } });
    expect(r?.food.he).toBe('קוטג׳');
    expect(r?.food.per100).toEqual({ kcal: 98, p: 11, c: 2.5, f: 5 });
    expect(r?.food.unit).toEqual({ he: 'מנה', g: 250 });
    expect(r?.complete).toBe(true);
  });
  it('converts kJ when kcal is missing and flags missing protein', () => {
    const r = parseOff('1', { status: 1, product: { product_name: 'X', nutriments: { energy_100g: 418.4, carbohydrates_100g: 10, fat_100g: 1 } } });
    expect(r?.food.per100.kcal).toBe(100);
    expect(r?.complete).toBe(false);
  });
  it('product not found → null', () => expect(parseOff('1', { status: 0 })).toBeNull());
});

describe('goals', () => {
  it('maintain = no surplus, cut = −(5.5 × kg, at least 300), bulk is the default', () => {
    const bulk = targets(me).kcal;
    const maint = targets({ ...me, goal: 'maintain' }).kcal;
    expect(targets({ ...me, goal: 'bulk' }).kcal).toBe(bulk);
    expect(maint).toBe(Math.round((1546.25 * 1.55) / 10) * 10); // 2400
    expect(targets({ ...me, goal: 'cut' }).kcal).toBe(Math.round((1546.25 * 1.55 - 357.5) / 10) * 10); // 65 kg × 5.5
  });
  it('cut keeps carbs non-negative and protein unchanged', () => {
    const t = targets({ ...me, goal: 'cut' });
    expect(t.p).toBe(130);
    expect(t.c).toBeGreaterThanOrEqual(0);
  });
  it('rate ranges follow the goal', () => {
    expect(rateRange('bulk')).toEqual([0.15, 0.3]);
    expect(rateRange('maintain')[0]).toBeLessThan(0);
    expect(rateRange('cut')[1]).toBeLessThan(0);
  });
  it('maintain: stable weight → no change; gaining → less food', () => {
    expect(suggestAdjust(0, 'maintain')).toBeNull();
    expect(suggestAdjust(0.4, 'maintain')?.delta).toBeLessThan(0);
    expect(suggestAdjust(-0.4, 'maintain')?.delta).toBeGreaterThan(0);
  });
  it('cut: not losing → eat less; losing too fast → eat more; on pace → nothing', () => {
    expect(suggestAdjust(0, 'cut')?.delta).toBeLessThan(0);
    expect(suggestAdjust(-1.2, 'cut')?.delta).toBeGreaterThan(0);
    expect(suggestAdjust(-0.4, 'cut')).toBeNull();
  });
  it('weeks to a target weight at the current pace', () => {
    expect(weeksToTarget(65, 70, 0.25)).toBe(20);
    expect(weeksToTarget(65, 70, -0.2)).toBeNull();
    expect(weeksToTarget(65, 65, 0.2)).toBe(0);
  });
});
