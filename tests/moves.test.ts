import { describe, expect, it } from 'vitest';
import { EXERCISES, EX_BY_ID, LOG_ONLY } from '../src/content/exercises';
import { BASE_STEPS, CARDIO_BY_ID, stepsActivity } from '../src/engine/cardio';
import { available } from '../src/engine/generator';
import { badges, countPRs, totalXP, XP, type GameData } from '../src/engine/gamify';
import { isWorkout, type Session } from '../src/engine/model';
import { addLoose, amount, mergeItems, parseMoves, swapsOf, toExercises, type MoveItem } from '../src/engine/moves';
import { exerciseHistory, nextTarget } from '../src/engine/progression';
import { consecutiveDays, moveDays, moveStreak, readiness, weeklySets } from '../src/engine/recovery';
import { personalRecords, weekStats } from '../src/engine/stats';
import { weekReport } from '../src/engine/week';
import { readSteps, shortcutUrl } from '../src/lib/health';

/** Compact view: "pushup 12,12,12 | walk 40m" ("~" = guessed, "?" = asks). */
const say = (t: string) => { const p = parseMoves(t); return p.items.map((i) => (i.type === 'move' ? `${i.exerciseId} ${i.sets.join()}${i.weight ? `@${i.weight}` : ''}${i.est ? '~' : ''}${i.ask ? '?' : ''}` : `${i.kind} ${i.minutes}m${i.est ? '~' : ''}`)).join(' | ') + (p.steps ? ` steps${p.steps}` : ''); };

describe('reading movement from free text', () => {
  it.each([
    ['3 סטים שכיבות שמיכה 12, מתח 5 ו־5, הלכתי 40 דקות', 'pushup 12,12,12 | pullup 5,5 | walk 40m'],
    ['30 שכיבות סמיכה ו-10 מתח ו-20 כפיפות בטן', 'pushup 30 | pullup 10 | crunch 20'],
    ['שכיבות סמיכה 12, 10, 8, מתח 5, 4', 'pushup 12,10,8 | pullup 5,4'],
    ['שכיבות סמיכה 12, 10 מתח', 'pushup 12 | pullup 10'],
    ['שלוש סטים של שתים עשרה שכיבות סמיכה ואז שני סטים של חמש מתח הפוך', 'pushup 12,12,12 | chinup 5,5'],
    ['מתח קדמי 5 ואחורי 4', 'pullup 5 | chinup 4'],
    ['מתח 5 ו-5 שכיבות 12 ו-12', 'pullup 5,5 | pushup 12,12'],
    ['עשיתי היום 3 סטים שכיבות סמיכה 12 מתח 5 5 5', 'pushup 12,12,12 | pullup 5,5,5'],
    ['מתח 3 סטים: 6, 5, 4', 'pullup 6,5,4'],
    ['לא הלכתי לחדר כושר אבל עשיתי 3x15 סקוואטים', 'bwSquat 15,15,15'],
    ['3 סטים של 10 כפיפות מרפק עם 12.5 קילו', 'dbCurl 10,10,10@12.5'],
    ['הרחקה לצדדים 3 סטים 12 עם 5 ק״ג', 'lateralRaise 12,12,12@5'],
    ['שכיבות עם רגליים על כיסא 10-12 שלושה סטים', 'pushupDecline 10,10,10'],
    ['שכיבות סמיכה עם ידיים על ספסל 3 סטים 15', 'pushupIncline 15,15,15'],
    ['4 סטים של 8 מקבילים על כיסא, 2 סטים של 20 סקוואטים, חצי שעה אופניים', 'chairDips 8,8,8,8 | bwSquat 20,20 | cycle 30m'],
    ['25 שכיבות 5 מתח 40 דקות הליכה', 'pushup 25 | pullup 5 | walk 40m'],
    ['פלאנק דקה, 3 פעמים', 'plank 60,60,60'],
    ['3 פעמים פלאנק 45 שניות', 'plank 45,45,45'],
    ['20 פוש אפס בבוקר ועוד 20 בערב', 'pushup 20,20'],
    ['הלכתי שעה וחצי מהר ורצתי 5 ק״מ', 'walk 90m | run 33m'],
    ['הלכתי שעה ועשרים, שחיתי 40 דקות', 'walk 80m | swim 40m'],
    ['הלכתי לעבודה ברגל 20 דקות', 'walk 20m'],
    ['רכבתי על אופניים 10 קילומטר', 'cycle 33m'],
    ['הלכתי 8,000 צעדים', ' steps8000'],
    ['שמונת אלפים צעדים', ' steps8000'],
    ['סתם יום בבית', ''],
    ['לא עשיתי כלום', ''],
  ])('%s', (t, want) => { expect(say(t)).toBe(want); });

  it('reads the way Dvir told it: no amounts, dictation mistakes, two grips, a chair and a bench', () => {
    const p = parseMoves('עשיתי שכיבות צמיחה קצת, גם שעליתי על איזה כיסא והתכופפתי, עשיתי קצת מתח, גם באופן קדמי וגם באופן אחורי, עשיתי קצת יד אחורית כזה עם ספסל. אני הולך הרבה');
    const ids = p.items.map((i) => (i.type === 'move' ? i.exerciseId : i.kind));
    expect(ids).toEqual(['pushupDecline', 'pullup', 'chinup', 'chairDips', 'walk']);
    expect(p.items.every((i) => i.est)).toBe(true); // nothing was counted, so nothing pretends to be
    expect((p.items[0] as MoveItem).ask).toBe(true); // feet or hands on the chair? ask
  });
  it('one huge number is split and marked as a guess, total kept', () => {
    const it0 = parseMoves('100 שכיבות סמיכה במהלך היום').items[0] as MoveItem;
    expect(it0.est).toBe(true);
    expect(it0.sets.reduce((a, b) => a + b, 0)).toBe(100);
    expect(Math.max(...it0.sets)).toBeLessThanOrEqual(20);
  });
  it('says what it did not understand', () => expect(parseMoves('עשיתי 50 ג׳אמפינג ג׳קס').unknown).toHaveLength(1));
  it('amounts', () => {
    expect(amount('3 על 12').sets).toEqual([12, 12, 12]);
    expect(amount('12 x 3').sets).toEqual([12, 12, 12]);
    expect(amount('10 - 8 - 6').sets).toEqual([10, 8, 6]);
    expect(amount('2 סטים של 10 ו 2 סטים של 8').sets.sort()).toEqual([10, 10, 8, 8].sort());
  });
  it('survives junk', () => {
    for (const t of ['', '   ', ',,,|||', '9999999 שכיבות', 'שכיבות '.repeat(200), '-1 מתח', '🤸🤸', 'x'.repeat(5000)]) expect(() => parseMoves(t)).not.toThrow();
    expect(mergeItems(parseMoves('שכיבות 10 '.repeat(100)).items)).toHaveLength(1);
  });
  it('no lookbehind in shipped regexes (older iPhones cannot load them)', async () => {
    const fs = await import('node:fs');
    for (const f of ['src/engine/moves.ts', 'src/lib/health.ts']) expect(fs.readFileSync(f, 'utf8')).not.toMatch(/\(\?<[=!]/);
  });
});

const NOW = new Date('2026-12-30T20:00:00').getTime();
const mv = (exerciseId: string, sets: number[], est = false): MoveItem => ({ type: 'move', exerciseId, sets, swap: [], ...(est ? { est } : {}) });
const loose = (daysAgo: number, items: MoveItem[]): Session => ({ id: `l${daysAgo}`, start: NOW - daysAgo * 864e5, place: 'home', loose: true, exercises: toExercises(items) });
const gym = (daysAgo: number, id: string, reps: number[]): Session => ({ id: `g${daysAgo}`, start: NOW - daysAgo * 864e5, end: NOW - daysAgo * 864e5 + 36e5, place: 'gym', exercises: [{ exerciseId: id, sets: reps.map((r) => ({ reps: r, done: true })) }] });
const game = (sessions: Session[]): GameData => ({ sessions, proteinDays: [], creatineDays: [], waterDays: [], measureDays: [], photoDays: [] });

describe('how free movement counts', () => {
  const few = loose(0, [mv('pushup', [12, 12]), mv('pullup', [5])]);
  const many = loose(0, [mv('pushup', [12, 12, 12]), mv('pullup', [5, 5, 5])]);
  it('muscles and weekly sets count it in full', () => {
    expect(weeklySets([few], NOW + 1).chest).toBe(2);
    expect(weeklySets([few], NOW + 1).triceps).toBe(1);
    expect(readiness([few], NOW + 1).chest).toBeLessThan(1);
    expect(weekStats([few], NOW + 1).sets).toBe(3);
  });
  it('is a workout only from 6 sets', () => {
    expect(isWorkout(few)).toBe(false);
    expect(isWorkout(many)).toBe(true);
    expect(weekStats([few], NOW + 1).workouts).toBe(0);
    expect(weekStats([many], NOW + 1).workouts).toBe(1);
    expect(consecutiveDays([few], NOW)).toBe(0);
    expect(consecutiveDays([many], NOW)).toBe(1);
  });
  it('no cheap badges, but a little XP', () => {
    expect(badges(game([few]), NOW).find((b) => b.id === 'first')!.earned).toBe(false);
    expect(badges(game([many]), NOW).find((b) => b.id === 'first')!.earned).toBe(true);
    expect(totalXP(game([few]), NOW)).toBe(3 * XP.set + XP.loose);
  });
  it('week view shows it as movement, and a planned workout day is not marked done by it', () => {
    const r = weekReport({ sessions: [few], cardio: [], food: [], trainDays: [3], now: NOW });
    const d = r.days.find((x) => x.today)!;
    expect([d.trained, d.moved]).toEqual([false, true]);
    expect([r.workouts, r.sets, r.minutes, r.plannedDone]).toEqual([0, 3, 0, 0]);
  });
  it('move streak: loose sets, a walk or 7,000 steps keep it; one set or 3,000 steps do not', () => {
    const day = (n: number) => new Date(NOW - n * 864e5).toISOString().slice(0, 10);
    const days = moveDays([few, loose(3, [mv('pushup', [10])])], [{ date: day(1), minutes: 40 }, { date: day(2), minutes: 30, steps: 7200 }, { date: day(4), minutes: 0, steps: 3000 }]);
    expect(moveStreak(days, NOW)).toBe(3);
    expect(moveStreak(new Set(), NOW)).toBe(0);
  });
  it('two logs on one day are one session', () => {
    const s = addLoose([few], NOW + 3600e3, toExercises([mv('pushup', [10]), mv('chairDips', [8, 8])]), 'new');
    expect(s.id).toBe(few.id);
    expect(s.exercises.map((e) => [e.exerciseId, e.sets.length])).toEqual([['pushup', 3], ['pullup', 1], ['chairDips', 2]]);
    expect(few.exercises[0].sets).toHaveLength(2); // the stored one is not mutated
    expect(isWorkout(s)).toBe(true);
    expect(addLoose([gym(0, 'pushup', [10])], NOW, toExercises([mv('pushup', [5])]), 'new').id).toBe('new');
  });
  it('can raise a target, never lower it', () => {
    const base = [gym(5, 'pushup', [15, 15, 15])];
    const ctx = { place: 'home' as const, dumbbells: [] };
    const t0 = nextTarget(EX_BY_ID.pushup, exerciseHistory(base, 'pushup'), ctx).reps;
    expect(nextTarget(EX_BY_ID.pushup, exerciseHistory([...base, loose(1, [mv('pushup', [6, 6])])], 'pushup'), ctx).reps).toBe(t0);
    expect(nextTarget(EX_BY_ID.pushup, exerciseHistory([...base, loose(1, [mv('pushup', [20, 20])])], 'pushup'), ctx).reps).toBeGreaterThan(t0);
  });
  it('real best counts as a record, a guessed amount never does', () => {
    const base = gym(5, 'pushup', [15]);
    expect(personalRecords([base, loose(1, [mv('pushup', [22])])], NOW)[0]).toMatchObject({ reps: 22, isNew: true });
    expect(personalRecords([base, loose(1, [mv('pushup', [22], true)])], NOW)[0].reps).toBe(15);
    expect(countPRs([base, loose(1, [mv('pushup', [22], true)])])).toBe(0);
  });
});

describe('moves outside the library', () => {
  it('are complete, and never enter a built workout', () => {
    const all = available('home', { homeEquip: ['bodyweight', 'chair', 'pullupBar', 'dumbbells'], gymEquip: [], dumbbells: [10] } as never);
    for (const x of LOG_ONLY) {
      expect(x.steps.length, x.id).toBeGreaterThanOrEqual(2); expect(x.mistakes.length).toBeGreaterThanOrEqual(2); expect(x.primary.length).toBeGreaterThan(0);
      expect(EXERCISES.some((e) => e.id === x.id)).toBe(false);
      expect(all.some((e) => e.id === x.id)).toBe(false);
      if (x.harder) expect(EX_BY_ID[x.harder]).toBeTruthy();
      for (const s of swapsOf(x.id)) expect(EX_BY_ID[s], s).toBeTruthy();
    }
  });
});

describe('steps', () => {
  it('an ordinary day adds nothing; more becomes walking, minus walks already logged', () => {
    expect(stepsActivity(BASE_STEPS, 65)).toEqual({ minutes: 0, kcal: 0 });
    expect(stepsActivity(8000, 65).minutes).toBe(40);
    expect(stepsActivity(8000, 65, 30).minutes).toBe(10);
    expect(stepsActivity(8000, 65, 90).minutes).toBe(0);
    expect(CARDIO_BY_ID.walk).toBeTruthy();
  });
  it('reads a pasted count', () => {
    for (const [t, n] of [['8,214', 8214], ['8214.37', 8214], ['צעדים: 8214', 8214], ['12 345', 12345], ['8214\n', 8214]] as const) expect(readSteps(t)).toBe(n);
    for (const t of ['', 'שלום', '0', '058-5777177', '9999999', '5 1200']) expect(readSteps(t), t).toBeNull();
  });
  it('shortcut link is encoded', () => expect(shortcutUrl(12)).toBe(`shortcuts://run-shortcut?name=${encodeURIComponent('סט נעים')}&input=text&text=12`));
});
