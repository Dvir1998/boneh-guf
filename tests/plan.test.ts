import { describe, expect, it } from 'vitest';
import { careMessage, checkinDue, planDay, planTargets, suggestTrack, weekSteps, type Plan } from '../src/engine/plan';
import { sampleDay } from '../src/engine/sampleDay';

const DAY = 864e5;
const t = (k: string) => new Date(`${k}T12:00:00`).getTime();
const plan = (over: Partial<Plan> = {}): Plan => ({ start: '2026-12-01', aim: 'grow', areas: ['chest', 'arms'], blockers: ['eating'], track: 'bulk', startKg: 65, milestones: [66.5, 67.5], unit: 'kg', checkins: [], ...over });

describe('which track', () => {
  it('Dvir: 165 cm, 65 kg, wants to grow — waist decides', () => {
    expect(suggestTrack({ aim: 'grow', sex: 'male', heightCm: 165, weightKg: 65, waistCm: 76, age: 28 }).track).toBe('bulk');
    expect(suggestTrack({ aim: 'grow', sex: 'male', heightCm: 165, weightKg: 65, waistCm: 82, age: 28 }).track).toBe('recomp');
    expect(suggestTrack({ aim: 'grow', sex: 'male', heightCm: 165, weightKg: 65, waistCm: 90, age: 28 }).track).toBe('cut');
  });
  it('the reason quotes the person\'s own numbers', () => {
    expect(suggestTrack({ aim: 'grow', sex: 'male', heightCm: 165, weightKg: 65, waistCm: 82, age: 28 }).why).toContain('50%');
    expect(suggestTrack({ aim: 'grow', sex: 'male', heightCm: 165, weightKg: 65, age: 28 }).why).toContain('BMI');
  });
  it('different aims, different tracks', () => {
    const base = { sex: 'female' as const, heightCm: 165, weightKg: 62, waistCm: 74, age: 30 };
    expect(suggestTrack({ ...base, aim: 'tone' }).track).toBe('recomp');
    expect(suggestTrack({ ...base, aim: 'lean' }).track).toBe('cut');
    expect(suggestTrack({ ...base, aim: 'health' }).track).toBe('maintain');
    expect(suggestTrack({ ...base, aim: 'health', waistCm: 90 }).track).toBe('cut');
  });
  it('BMI 30+ always starts with fat loss; teenagers never diet', () => {
    expect(suggestTrack({ aim: 'grow', heightCm: 170, weightKg: 92, age: 30 }).track).toBe('cut');
    const teen = suggestTrack({ aim: 'lean', heightCm: 170, weightKg: 80, age: 16 });
    expect(teen.track).toBe('recomp');
    expect(teen.why).toContain('16');
  });
});

describe('targets', () => {
  it('bulk: two weight milestones at a healthy pace', () => {
    const r = planTargets('bulk', 65, 28);
    expect(r.unit).toBe('kg');
    expect(r.milestones[0]).toBeGreaterThan(65);
    expect(r.milestones[1]).toBeGreaterThan(r.milestones[0]);
    expect(r.milestones[1]).toBeLessThanOrEqual(69);
    expect(r.monthly[0]).toBeGreaterThan(0.4);
  });
  it('recomp with a waist measure tracks the waist, not the scale', () => {
    expect(planTargets('recomp', 65, 28, 82)).toMatchObject({ unit: 'cm', milestones: [80.5, 79] });
  });
  it('cut goes down', () => {
    const r = planTargets('cut', 90, 35);
    expect(r.milestones[1]).toBeLessThan(r.milestones[0]);
  });
});

describe('days, steps, check-ins', () => {
  it('day and phase', () => {
    expect(planDay(plan(), t('2026-12-01'))).toMatchObject({ day: 1, week: 1, phase: 'יסודות' });
    expect(planDay(plan(), t('2026-12-23'))).toMatchObject({ day: 23, week: 4, phase: 'בנייה' });
    expect(planDay(plan(), t('2027-03-15')).done).toBe(true);
  });
  it('13 steps, own obstacles first, summary last', () => {
    const s = weekSteps(plan({ blockers: ['eating', 'time'] }));
    expect(s.length).toBe(13);
    expect(s[1]).toContain('שייק');
    expect(s[2]).toContain('45 דקות');
    expect(s[12]).toContain('סיכום 90 יום');
  });
  it('check-in due at the end of each week, once', () => {
    expect(checkinDue(plan(), t('2026-12-05'))).toBeNull();
    expect(checkinDue(plan(), t('2026-12-07'))).toBe(1);
    expect(checkinDue(plan({ checkins: [{ week: 1, date: '2026-12-07' }] }), t('2026-12-08'))).toBeNull();
    expect(checkinDue(plan({ checkins: [{ week: 1, date: '2026-12-07' }] }), t('2026-12-14'))).toBe(2);
  });
});

describe('the app cares', () => {
  const base = { name: 'דביר ביטון', trainPerWeek: 3, prsThisWeek: 0, proteinDays: 0 };
  it('day 1 greets by first name with the first step', () => {
    const c = careMessage({ ...base, now: t('2026-12-01'), plan: plan(), workouts: [] });
    expect(c.id).toBe('day1');
    expect(c.title).toContain('דביר');
    expect(c.title).not.toContain('ביטון');
  });
  it('notices five days without training — warmly, no guilt', () => {
    const c = careMessage({ ...base, now: t('2026-12-12'), plan: plan({ checkins: [{ week: 1, date: '2026-12-07' }] }), workouts: [t('2026-12-07')] });
    expect(c.id).toBe('miss');
    expect(c.text).toContain('לא צריך להשלים');
  });
  it('after ten days: welcome back, not a reproach', () => {
    expect(careMessage({ ...base, now: t('2026-12-20'), plan: plan(), workouts: [t('2026-12-09')] }).id).toBe('comeback');
  });
  it('celebrates a milestone once', () => {
    const c = careMessage({ ...base, now: t('2026-12-20'), plan: plan(), workouts: [t('2026-12-19')], currentKg: 66.6 });
    expect(c.id).toBe('milestone');
    expect(careMessage({ ...base, now: t('2026-12-20'), plan: plan({ celebrated: [0] }), workouts: [t('2026-12-19')], currentKg: 66.6 }).id).not.toBe('milestone');
  });
  it('asks for the weekly check-in, then softens after a hard week', () => {
    expect(careMessage({ ...base, now: t('2026-12-07'), plan: plan(), workouts: [t('2026-12-06')] }).id).toBe('checkin');
    const hard = plan({ checkins: [{ week: 1, date: '2026-12-07', feel: 2 }] });
    expect(careMessage({ ...base, now: t('2026-12-09'), plan: hard, workouts: [t('2026-12-08')] }).id).toBe('hard-week');
  });
  it('praises a full week', () => {
    const p = plan({ checkins: [{ week: 1, date: '2026-12-07' }] });
    const c = careMessage({ ...base, now: t('2026-12-11'), plan: p, workouts: [t('2026-12-08'), t('2026-12-09'), t('2026-12-11')], prsThisWeek: 2 });
    expect(c.id).toBe('great-week');
    expect(c.text).toContain('2 שיאים');
  });
});

describe('sample day adds up', () => {
  it.each([
    [{ kcal: 2500, p: 130, c: 330, f: 70 }, true],
    [{ kcal: 2000, p: 120, c: 220, f: 62 }, false],
    [{ kcal: 3000, p: 150, c: 400, f: 85 }, true],
    [{ kcal: 1700, p: 110, c: 170, f: 55 }, false],
  ])('%o shake=%s', (targets, shake) => {
    const d = sampleDay({ targets, wake: '07:30', sleep: '23:30', shake });
    expect(Math.abs(d.total.kcal - targets.kcal) / targets.kcal).toBeLessThan(0.07);
    expect(d.total.p).toBeGreaterThanOrEqual(targets.p * 0.93);
    expect(d.meals.map((m) => m.time)).toEqual([...d.meals.map((m) => m.time)].sort());
  });
  it('times follow the person\'s day', () => {
    const d = sampleDay({ targets: { kcal: 2500, p: 130, c: 330, f: 70 }, wake: '07:30', sleep: '23:30', shake: true });
    expect(d.meals[0].time).toBe('08:45');
    expect(d.meals[1].time).toBe('13:30');
    expect(d.meals[3].time).toBe('20:30');
  });
});

import { planLength, MAX_WEEKS } from '../src/engine/plan';
describe('personal length', () => {
  const base = { heightCm: 178, age: 30, now: new Date('2026-12-21T12:00:00').getTime() };
  it('a small cut is short, a big cut is split into chapters', () => {
    const small = planLength({ ...base, aim: 'lean', track: 'cut', weightKg: 80, goalKg: 77 });
    expect(small.weeks).toBeGreaterThanOrEqual(4); expect(small.weeks).toBeLessThanOrEqual(7); expect(small.totalWeeks).toBeUndefined();
    const big = planLength({ ...base, aim: 'lean', track: 'cut', weightKg: 110, goalKg: 85 });
    expect(big.weeks).toBe(12); expect(big.totalWeeks!).toBeGreaterThan(30); expect(big.why).toContain('פרק 1');
  });
  it('blocks by aim: strength 8, bulk 16, recomp 12, health 8', () => {
    expect(planLength({ ...base, aim: 'strength', track: 'bulk', weightKg: 70 }).weeks).toBe(8);
    expect(planLength({ ...base, aim: 'grow', track: 'bulk', weightKg: 70 }).weeks).toBe(16);
    expect(planLength({ ...base, aim: 'tone', track: 'recomp', weightKg: 75 }).weeks).toBe(12);
    expect(planLength({ ...base, aim: 'health', track: 'maintain', weightKg: 75 }).weeks).toBe(8);
  });
  it('a date sets the length, and an unsafe goal for it is said honestly', () => {
    const r = planLength({ ...base, aim: 'lean', track: 'cut', weightKg: 90, goalKg: 78, eventDate: '2027-02-08' });
    expect(r.weeks).toBe(7); expect(r.warn).toMatch(/1\.71 ק״ג בשבוע/); expect(r.goalKg!).toBeGreaterThan(85);
    expect(planLength({ ...base, aim: 'lean', track: 'cut', weightKg: 90, goalKg: 88, eventDate: '2027-02-08' }).warn).toBeUndefined();
    expect(planLength({ ...base, aim: 'health', track: 'maintain', weightKg: 75, eventDate: '2026-12-28' }).weeks).toBe(3);
  });
  it('every length gets a step a week, with peak and summary last', () => {
    for (const weeks of [3, 6, 8, 12, MAX_WEEKS]) {
      const s = weekSteps({ blockers: ['sleep'], track: 'cut', areas: [], weeks });
      expect(s).toHaveLength(weeks); expect(s[weeks - 1]).toContain('סיכום'); expect(s.every(Boolean)).toBe(true);
      if (weeks >= 5) expect(s[weeks - 2]).toContain('שיא');
    }
    expect(weekSteps({ blockers: [], track: 'cut', areas: [], weeks: 12, chapter: 1, totalWeeks: 30 })[11]).toContain('הפרק הבא');
  });
  it('plan day, check-in and milestones follow the length', () => {
    const p = { start: '2026-12-01', weeks: 6, checkins: [] };
    expect(planDay(p, new Date('2027-01-11T12:00:00').getTime())).toMatchObject({ total: 42, done: false, day: 42 });
    expect(planDay(p, new Date('2027-01-12T12:00:00').getTime()).done).toBe(true);
    expect(planTargets('cut', 80, 30, undefined, 6, 77).milestones).toEqual([78.5, 77]);
  });
});
