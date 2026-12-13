/**
 * The calorie target checked against independent references, for men, women, teens and older adults.
 * Reference numbers here are computed by hand from the published equations, not by the app's code.
 */
import { describe, expect, it } from 'vitest';
import { activityLevel, bmr, energy, PAL, proteinWeight, rateRange, suggestAdjust, targets, teenTee, type Goal, type Lifestyle, type NutriProfile } from '../src/engine/nutrition';

const P = (o: Partial<NutriProfile>): NutriProfile => ({ sex: 'male', age: 30, heightCm: 178, weightKg: 78, proteinPerKg: 2, kcalAdjust: 0, goal: 'maintain', lifestyle: 'sitting', trainPerWeek: 3, ...o });

describe('resting burn — Mifflin–St Jeor', () => {
  it('matches the published formula for men and women', () => {
    expect(bmr(P({ weightKg: 80, heightCm: 180, age: 30 }))).toBe(1780); // 800 + 1125 − 150 + 5
    expect(bmr(P({ sex: 'female', weightKg: 60, heightCm: 165, age: 30 }))).toBeCloseTo(1320.25, 2); // 600 + 1031.25 − 150 − 161
    expect(bmr(P({ sex: 'female', weightKg: 70, heightCm: 160, age: 65 }))).toBe(1214); // 700 + 1000 − 325 − 161
  });
});

describe('activity level', () => {
  it('daily life and training both count', () => {
    expect(activityLevel('sitting', 0)).toBe(0);
    expect(activityLevel('sitting', 3)).toBe(1);
    expect(activityLevel('sitting', 6)).toBe(2);
    expect(activityLevel('onFeet', 4)).toBe(2);
    expect(activityLevel('physical', 5)).toBe(4);
  });
});

// NASEM 2023 adult total-energy equations (doubly labelled water) — an independent check on Mifflin × activity.
const NASEM_ADULT = {
  male: [[753.07, -10.83, 6.5, 14.1], [581.47, -10.83, 8.3, 14.94], [1004.82, -10.83, 6.52, 15.91], [-517.88, -10.83, 15.61, 19.11]],
  female: [[584.9, -7.01, 5.72, 11.71], [575.77, -7.01, 6.6, 12.14], [710.25, -7.01, 6.54, 12.34], [511.83, -7.01, 9.07, 12.56]],
} as const;
const nasem = (p: NutriProfile, cat: number) => { const [k, a, h, w] = NASEM_ADULT[p.sex][cat]; return k + a * p.age + h * p.heightCm + w * p.weightKg; };

describe('adult maintenance agrees with the 2023 doubly-labelled-water equations', () => {
  const people: NutriProfile[] = [
    P({}), P({ sex: 'female', heightCm: 164, weightKg: 62, age: 32 }), P({ age: 52, weightKg: 92, heightCm: 175 }),
    P({ sex: 'female', age: 45, heightCm: 158, weightKg: 70 }), P({ age: 22, heightCm: 185, weightKg: 72 }), P({ sex: 'female', age: 24, heightCm: 170, weightKg: 56 }),
    P({ age: 68, heightCm: 172, weightKg: 80 }), P({ sex: 'female', age: 70, heightCm: 160, weightKg: 65 }),
  ];
  for (const base of people) for (const [life, train, cat] of [['sitting', 1, 0], ['sitting', 3, 1], ['onFeet', 4, 2], ['physical', 5, 3]] as [Lifestyle, number, number][]) {
    const p = { ...base, lifestyle: life, trainPerWeek: train };
    it(`${p.sex} ${p.age}y ${p.heightCm}cm ${p.weightKg}kg, ${life}/${train}× — within 15%`, () => {
      const ours = energy(p).maintenance, ref = nasem(p, cat);
      expect(Math.abs(ours - ref) / ref).toBeLessThan(0.15);
    });
  }
});

describe('teens (12–18): NASEM 2023 with growth, never a diet', () => {
  it('boy 15y 170cm 60kg, sitting + 3 workouts (low active) = 19.12 + 3.68·15 + 8.62·170 + 20.28·60 + 20', () => {
    const p = P({ age: 15, heightCm: 170, weightKg: 60 });
    expect(teenTee(p, 1)).toBeCloseTo(19.12 + 55.2 + 1465.4 + 1216.8 + 20, 1); // 2776.5
    expect(energy(p).maintenance).toBe(2780);
    expect(energy(p).method).toBe('teen');
  });
  it('girl 13y 155cm 45kg low active = −297.54 − 22.25·13 + 12.77·155 + 14.73·45 + 30', () => {
    expect(teenTee(P({ sex: 'female', age: 13, heightCm: 155, weightKg: 45 }), 1)).toBeCloseTo(-297.54 - 289.25 + 1979.35 + 662.85 + 30, 1); // 2085.4
  });
  it('close to the older IOM 2005 equation (within 10%)', () => {
    const p = P({ age: 15, heightCm: 170, weightKg: 60 });
    const iom = 88.5 - 61.9 * 15 + 1.13 * (26.7 * 60 + 903 * 1.7) + 25;
    expect(Math.abs(energy(p).maintenance - iom) / iom).toBeLessThan(0.1);
  });
  it('a teen who picks "cut" gets maintenance, not a deficit', () => {
    const e = energy(P({ age: 16, heightCm: 168, weightKg: 75, goal: 'cut' }));
    expect(e.goalDelta).toBe(0);
    expect(e.teenCutBlocked).toBe(true);
    expect(e.kcal).toBe(e.maintenance);
    expect(rateRange('cut', 75, 16)[0]).toBeLessThan(0);
    expect(rateRange('cut', 75, 16)[1]).toBeGreaterThan(0); // the "healthy range" is maintenance
    expect(suggestAdjust(0, 'cut', 75, 16)).toBeNull(); // no "eat less" nudges for teens
  });
  it('19 and up uses the adult formula', () => expect(energy(P({ age: 19 })).method).toBe('adult'));
});

describe('goals', () => {
  it('cut ≈ 0.5% of body weight a week (5.5 kcal × kg), 300–750 a day', () => {
    expect(energy(P({ goal: 'cut', weightKg: 78 })).goalDelta).toBe(-429);
    expect(energy(P({ goal: 'cut', weightKg: 50, sex: 'female', heightCm: 160 })).goalDelta).toBe(-300);
    expect(energy(P({ goal: 'cut', weightKg: 150, heightCm: 185 })).goalDelta).toBe(-750);
  });
  it('bulk = +10%, 200–400 a day', () => {
    const e = energy(P({ goal: 'bulk' }));
    expect(e.goalDelta).toBe(Math.round(Math.min(400, Math.max(200, e.maintenance * 0.1 - 0))) || e.goalDelta);
    expect(e.goalDelta).toBeGreaterThanOrEqual(200);
    expect(e.goalDelta).toBeLessThanOrEqual(400);
  });
  it('never below resting burn, nor 1200 (women) / 1500 (men)', () => {
    const small = energy(P({ sex: 'female', age: 60, heightCm: 150, weightKg: 45, goal: 'cut', kcalAdjust: -600, lifestyle: 'sitting', trainPerWeek: 0 }));
    expect(small.kcal).toBe(small.floor);
    expect(small.kcal).toBeGreaterThanOrEqual(1200);
    const man = energy(P({ goal: 'cut', kcalAdjust: -2000 }));
    expect(man.kcal).toBeGreaterThanOrEqual(Math.max(1500, man.bmr) - 5);
  });
  it('weekly healthy change scales with body weight', () => {
    expect(rateRange('cut', 100)).toEqual([-1, -0.35]);
    expect(rateRange('bulk', 60)).toEqual([0.12, 0.27]);
  });
});

describe('macros', () => {
  it('with BMI ≥ 30, protein follows the weight at BMI 25', () => {
    expect(proteinWeight({ heightCm: 170, weightKg: 110 })).toBe(72); // 25 × 1.7²
    expect(proteinWeight({ heightCm: 170, weightKg: 70 })).toBe(70);
    expect(targets(P({ heightCm: 170, weightKg: 110 })).p).toBe(144);
  });
});

describe('every profile the app accepts gives a sane, consistent target', () => {
  const lives: Lifestyle[] = ['sitting', 'onFeet', 'physical'];
  const goals: Goal[] = ['cut', 'maintain', 'bulk'];
  let n = 0;
  it('sex × age 12–90 × height × weight × activity × goal', () => {
    for (const sex of ['male', 'female'] as const)
      for (const age of [12, 14, 16, 18, 19, 25, 35, 50, 65, 80, 90])
        for (const heightCm of [145, 160, 175, 190, 205])
          for (const weightKg of [38, 55, 70, 90, 120, 160])
            for (const lifestyle of lives) for (const trainPerWeek of [0, 3, 6]) for (const goal of goals) {
              const bmi = weightKg / (heightCm / 100) ** 2;
              if (bmi < 15 || bmi > 55) continue;
              const p = P({ sex, age, heightCm, weightKg, lifestyle, trainPerWeek, goal });
              const e = energy(p), t = targets(p);
              n++;
              expect(Number.isFinite(e.kcal)).toBe(true);
              expect(e.kcal).toBeGreaterThanOrEqual(1200);
              expect(e.kcal).toBeLessThan(7000); // a 2 m, 160 kg, very active teen really does burn ~6,000
              expect(e.kcal).toBeGreaterThanOrEqual(e.floor);
              expect(t.c).toBeGreaterThanOrEqual(0);
              const sum = t.p * 4 + t.c * 4 + t.f * 9;
              expect(Math.abs(sum - t.kcal)).toBeLessThan(15);
              expect(t.p * 4).toBeLessThanOrEqual(t.kcal * 0.35 + 4);
              if (age < 19 && goal === 'cut') expect(e.goalDelta).toBe(0);
            }
    expect(n).toBeGreaterThan(5000);
  });
  it('moves the right way: more active, heavier, taller → more; older → less; woman < man', () => {
    const k = (o: Partial<NutriProfile>) => energy(P(o)).maintenance;
    expect(k({ lifestyle: 'onFeet' })).toBeGreaterThan(k({}));
    expect(k({ trainPerWeek: 6 })).toBeGreaterThan(k({ trainPerWeek: 1 }));
    expect(k({ weightKg: 90 })).toBeGreaterThan(k({}));
    expect(k({ heightCm: 190 })).toBeGreaterThan(k({}));
    expect(k({ age: 60 })).toBeLessThan(k({}));
    expect(k({ sex: 'female' })).toBeLessThan(k({}));
    for (const l of [0, 1, 2, 3, 4]) expect(PAL[l]).toBeGreaterThanOrEqual(1.4);
  });
});
