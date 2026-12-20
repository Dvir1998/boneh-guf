import { describe, expect, it } from 'vitest';
import { atOn, dayCutoff, drinkBudget, entryFeedback, mealAt, mealProtein, nutritionDay, occasions, timingAdvice, toMin, typicalTime, type TimingInput } from '../src/engine/timing';

const at = (day: string, t: string) => new Date(`${day}T${t}:00`).getTime();
const D = '2026-12-18';
const T = { kcal: 2600, p: 140, c: 300, f: 80 };
const e = (time: string, kcal: number, p: number, extra: Partial<{ f: number; alc: number; name: string; day: string }> = {}) =>
  ({ at: at(extra.day ?? D, time), macros: { kcal, p, c: 0, f: extra.f ?? 0 }, name: extra.name ?? 'אוכל', alc: extra.alc });
const base = (now: number, entries: TimingInput['entries'] = [], more: Partial<TimingInput> = {}): TimingInput =>
  ({ now, entries, targets: T, weightKg: 70, goal: 'bulk', wake: '07:30', sleep: '23:30', ...more });

describe('day boundary', () => {
  it('food after midnight counts for the evening before', () => {
    expect(nutritionDay(at('2026-12-19', '00:21'), 240)).toBe('2026-12-18');
    expect(nutritionDay(at('2026-12-19', '03:59'), 240)).toBe('2026-12-18');
    expect(nutritionDay(at('2026-12-19', '04:00'), 240)).toBe('2026-12-19');
  });
  it('cutoff follows a late bedtime but stays before waking', () => {
    expect(dayCutoff('07:30', '23:30')).toBe(240);
    expect(dayCutoff('09:00', '02:00')).toBe(toMin('04:00', 0));
    expect(dayCutoff('10:00', '04:00')).toBe(360);
    expect(dayCutoff('05:00', '01:30')).toBe(240);
    expect(dayCutoff('04:30', '21:00')).toBe(210);
  });
  it('a time before the cutoff lands after midnight of the same nutrition day', () => {
    expect(atOn(D, '00:30', 240)).toBe(at('2026-12-19', '00:30'));
    expect(atOn(D, '13:00', 240)).toBe(at(D, '13:00'));
  });
});

describe('meal by the clock of your own day', () => {
  it('regular day', () => {
    expect(mealAt(at(D, '08:00'))).toBe('breakfast');
    expect(mealAt(at(D, '13:00'))).toBe('lunch');
    expect(mealAt(at(D, '19:30'))).toBe('dinner');
    expect(mealAt(at(D, '23:00'))).toBe('snacks');
    expect(mealAt(at('2026-12-19', '00:21'))).toBe('snacks');
  });
  it('a late riser has breakfast at noon', () => {
    expect(mealAt(at(D, '12:00'), '10:30', '02:00')).toBe('breakfast');
    expect(mealAt(at(D, '22:30'), '10:30', '02:00')).toBe('dinner');
  });
  it('typical times', () => {
    expect(typicalTime('breakfast', '07:30')).toBe('08:30');
    expect(typicalTime('dinner')).toBe('19:30');
  });
});

describe('protein per meal and occasions', () => {
  it('~0.4 g/kg in steps of 5, 25–45', () => {
    expect(mealProtein(70)).toBe(30);
    expect(mealProtein(45)).toBe(25);
    expect(mealProtein(140)).toBe(45);
  });
  it('entries within 45 minutes are one meal', () => {
    const o = occasions([e('13:00', 400, 30), e('13:30', 100, 5), e('16:00', 200, 10)]);
    expect(o.length).toBe(2);
    expect(o[0].m.p).toBe(35);
  });
});

describe('what to eat now', () => {
  it('cereal at 00:21 with protein left → light protein before sleep, says it is past bedtime', () => {
    const a = timingAdvice(base(at('2026-12-19', '00:21'), [e('08:30', 600, 30), e('13:00', 900, 45), e('19:30', 800, 40)]));
    expect(a.id).toBe('night-protein');
    expect(a.text).toContain('אחרי שעת השינה');
  });
  it('over target at night → honest, weekly average matters', () => {
    const a = timingAdvice(base(at(D, '22:45'), [e('09:00', 1200, 60), e('14:00', 1200, 60), e('20:00', 600, 30)]));
    expect(a.id).toBe('night-over');
    expect(a.title).toContain('400');
  });
  it('lots left in the evening → eat dinner now, not at bedtime', () => {
    expect(timingAdvice(base(at(D, '21:15'), [e('09:00', 500, 30)])).id).toBe('dinner-now');
  });
  it('bulking, still short right before sleep → easy-to-digest calories; on a cut it does not push food', () => {
    expect(timingAdvice(base(at(D, '23:00'), [e('09:00', 500, 30)])).id).toBe('night-short');
    expect(timingAdvice(base(at(D, '23:00'), [e('09:00', 500, 30)], { goal: 'cut' })).id).toBe('night-protein');
  });
  it('five hours without protein → protein meal', () => {
    expect(timingAdvice(base(at(D, '14:00'), [e('08:30', 400, 30)])).id).toBe('gap');
  });
  it('no food yet in the morning → breakfast advice', () => {
    expect(timingAdvice(base(at(D, '08:00'))).id).toBe('morning');
  });
  it('recently ate protein → next meal time', () => {
    const a = timingAdvice(base(at(D, '13:30'), [e('08:30', 400, 30), e('13:00', 700, 40)]));
    expect(a.id).toBe('next');
    expect(a.title).toContain('16:30');
  });
  it('workout planned in two hours → pre-workout meal; in 40 minutes → something small', () => {
    expect(timingAdvice(base(at(D, '16:00'), [e('08:30', 400, 30), e('13:00', 700, 40)], { workout: { plannedAt: at(D, '18:00') } })).id).toBe('pre');
    expect(timingAdvice(base(at(D, '17:20'), [e('08:30', 400, 30), e('13:00', 700, 40)], { workout: { plannedAt: at(D, '18:00') } })).id).toBe('pre-short');
  });
  it('just trained and no protein since → post-workout meal, until protein is logged', () => {
    const w = { lastEnd: at(D, '19:00') };
    expect(timingAdvice(base(at(D, '19:20'), [e('13:00', 700, 40)], { workout: w })).id).toBe('post');
    expect(timingAdvice(base(at(D, '19:50'), [e('13:00', 700, 40), e('19:40', 600, 40)], { workout: w })).id).not.toBe('post');
  });
  it('during a workout → water', () => {
    expect(timingAdvice(base(at(D, '18:20'), [], { workout: { activeSince: at(D, '18:00') } })).id).toBe('during');
  });
});

describe('night out', () => {
  it('before leaving: a meal and a drink budget inside the target', () => {
    const a = timingAdvice(base(at(D, '19:00'), [e('09:00', 600, 35), e('14:00', 800, 45)], { nightOut: { leaveAt: at(D, '21:30') } }));
    expect(a.id).toBe('out-before');
    expect(a.text).toContain('תקציב שתייה');
    expect(a.ideas?.length).toBeGreaterThan(0);
  });
  it('budget protects the meals still needed, is lower on a cut, never negative', () => {
    const entries = [e('09:00', 600, 35)];
    expect(drinkBudget({ targets: T, entries, goal: 'bulk', now: 0 }, true)).toBe(700);
    expect(drinkBudget({ targets: T, entries, goal: 'cut', now: 0 }, true)).toBe(450);
    expect(drinkBudget({ targets: T, entries: [e('09:00', 2700, 100)], goal: 'bulk', now: 0 }, false)).toBe(0);
  });
  it('after three drinks → switch to water', () => {
    const beers = [1, 2, 3].map((k) => e(`22:0${k}`, 150, 1, { alc: 14 }));
    const a = timingAdvice(base(at(D, '22:30'), [e('19:00', 800, 40), ...beers], { nightOut: { leaveAt: at(D, '21:30') }, sleep: '02:00' }));
    expect(a.id).toBe('out-during');
    expect(a.text).toContain('מים');
  });
  it('morning after', () => {
    expect(timingAdvice(base(at(D, '09:00'), [], { outYesterday: true })).id).toBe('morning-after');
  });
});

describe('feedback right after logging', () => {
  it('cereal at night: fine, with a concrete protein add-on', () => {
    const cereal = e('00:21', 280, 9, { name: 'קורנפלקס צ\'יריוס עם חלב', day: '2026-12-19' });
    const f = entryFeedback(cereal, base(at('2026-12-19', '00:22'), [e('13:00', 900, 60), cereal]));
    expect(f).toContain('נשנוש לילה');
    expect(f).toContain('כוס חלב');
  });
  it('a heavy meal close to sleep is flagged for sleep, not for calories', () => {
    const big = e('23:00', 900, 40, { f: 45 });
    expect(entryFeedback(big, base(at(D, '23:05'), [big]))).toContain('איכות השינה');
  });
  it('logged later than eaten says when it was eaten', () => {
    const lunch = e('13:00', 700, 45);
    expect(entryFeedback(lunch, base(at(D, '17:00'), [lunch]))).toContain('נרשם ל־13:00');
  });
  it('drinks: counts standard drinks and nudges water every second one', () => {
    const b1 = e('22:00', 150, 1, { alc: 14 }), b2 = e('22:40', 150, 1, { alc: 14 });
    const f = entryFeedback(b2, base(at(D, '22:41'), [b1, b2], { sleep: '02:00' }));
    expect(f).toContain('2 משקאות');
    expect(entryFeedback(b1, base(at(D, '22:01'), [b1], { sleep: '02:00' }))).toContain('משקה אחד');
    expect(f).toContain('כוס מים');
  });
  it('a low-protein main meal gets a tip; over target says so kindly', () => {
    const pasta = e('13:00', 600, 8, { name: 'פסטה ברוטב עגבניות' });
    expect(entryFeedback(pasta, base(at(D, '13:05'), [pasta]))).toContain('להוסיף עוף');
    const huge = e('20:00', 3000, 100);
    expect(entryFeedback(huge, base(at(D, '20:05'), [huge]))).toContain('עברת את יעד הקלוריות');
  });
});

describe('honest about a big shortfall at night', () => {
  it('does not push to eat it all before bed', () => {
    const a = timingAdvice(base(at(D, '23:10'), [e('13:00', 300, 20)]));
    expect(a.id).toBe('night-short');
    expect(a.text).toContain('אל תנסה להשלים את הכול');
  });
});

describe('drink budget during the night', () => {
  it('each drink spends the budget; the advice never recommends more than 2–3', () => {
    const plan = timingAdvice(base(at(D, '19:00'), [e('09:00', 600, 35), e('14:00', 800, 45)], { nightOut: { leaveAt: at(D, '21:30') } }));
    expect(plan.text).toContain('2–3');
    const beer = e('22:00', 150, 1, { alc: 13 });
    const a = timingAdvice(base(at(D, '22:10'), [e('09:00', 600, 35), e('14:00', 800, 45), e('19:30', 700, 40), beer], { nightOut: { leaveAt: at(D, '21:30') }, sleep: '02:00' }));
    expect(a.title).toBe('משקה אחד עד עכשיו');
    expect(a.text).toContain('350');
  });
});
