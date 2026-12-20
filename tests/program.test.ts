import { describe, expect, it } from 'vitest';
import { matchExercise, parseProgram, programToday, programVolume, programWorkout, toProgram } from '../src/engine/program';
import type { Profile, Session } from '../src/engine/model';

// the program from the coach-style document (tabs between columns, as copied from a table)
const DOC = `🟢 יום ראשון

תרגיל	סטים	חזרות
לחיצת חזה במשקולות	4	8 עד 12
מתח	3	6 עד 12
לחיצת רגליים במכונה	3	10 עד 12
כפיפת ברכיים במכונה	3	10 עד 15
הרחקת כתפיים לצדדים	3	12 עד 15
כפיפת מרפקים ליד קדמית	3	10 עד 12
פשיטת מרפקים בחבל ליד אחורית	3	10 עד 15

🔵 יום שלישי

תרגיל	סטים	חזרות
לחיצת חזה בשיפוע חיובי	3	8 עד 12
חתירה במכונה לגב	4	8 עד 12
סקוואט	3	8 עד 12
דדליפט רומני	3	8 עד 12
לחיצת כתפיים	3	8 עד 12
כפיפת מרפקים פטישים	3	10 עד 12
תאומים במכונה	3	12 עד 20

🟠 יום חמישי

תרגיל	סטים	חזרות
פרפר חזה במכונה	3	10 עד 15
משיכת פולי עליון	3	8 עד 12
פשיטת ברכיים במכונה	4	10 עד 15
כפיפת ברכיים במכונה	3	10 עד 15
הרחקת כתפיים לצדדים	3	12 עד 15
יד קדמית במכונה	3	10 עד 12
יד אחורית בכבל מעל הראש	3	10 עד 15
כפיפות בטן בכבל	3	12 עד 15
אם אתה לא רגיל לנפח כזה, בשבועיים הראשונים תתחיל בשני סטים`;

describe('reading a pasted program', () => {
  const days = parseProgram(DOC);
  it('finds the three days with their weekdays', () => {
    expect(days.map((d) => d.weekday)).toEqual([0, 2, 4]);
    expect(days.map((d) => d.items.length)).toEqual([7, 7, 8]);
    expect(days[0].name).toBe('יום ראשון');
  });
  it('reads sets and rep ranges', () => {
    expect(days[0].items[0]).toMatchObject({ sets: 4, repLo: 8, repHi: 12 });
    expect(days[1].items[6]).toMatchObject({ sets: 3, repLo: 12, repHi: 20 });
  });
  it('matches every exercise of the document to the right one in the app', () => {
    expect(days.flatMap((d) => d.items.map((i) => i.exerciseId))).toEqual([
      'dbBenchPress', 'pullup', 'legPress', 'legCurl', 'lateralRaise', 'dbCurl', 'pushdown',
      'inclineDbPress', 'machineRow', 'squat', 'bbRdl', 'dbOhp', 'hammerCurl', 'machineCalfRaise',
      'pecDeckFly', 'latPulldown', 'legExtension', 'legCurl', 'lateralRaise', 'machineBicepsCurl', 'cableOverheadExt', 'cableCrunch',
    ]);
  });
  it('other ways people write it', () => {
    const d = parseProgram('אימון A\n1. בנץ׳ פרס 4x6-8\nפולי עליון – 3 סטים של 10\nסקוואט 5×5\nDay B\nleg press 3 x 12\nlateral raise 4*15-20');
    expect(d.length).toBe(2);
    expect(d[0].items.map((i) => [i.exerciseId, i.sets, i.repLo, i.repHi])).toEqual([['benchPress', 4, 6, 8], ['latPulldown', 3, 10, 10], ['squat', 5, 5, 5]]);
    expect(d[1].items.map((i) => i.exerciseId)).toEqual(['legPress', 'lateralRaise']);
  });
  it('no day heading → one day; unknown names stay unmatched with suggestions', () => {
    const d = parseProgram('חתירה ביד אחת 3x10\nתרגיל מומצא לגמרי 3x10');
    expect(d.length).toBe(1);
    expect(d[0].items[0].exerciseId).toBe('dbRow');
    expect(d[0].items[1].exerciseId).toBeNull();
  });
  it('matcher falls back to shared words', () => {
    expect(matchExercise('כפיפת ריכוז').id).toBe('concentrationCurl');
    expect(matchExercise('גוד מורנינג בגומייה').id).toBe('bandGoodMorning');
  });
});

describe('running the program', () => {
  const prog = toProgram(parseProgram(DOC));
  const profile = { dumbbells: [], known: {} } as unknown as Profile;
  const at = (k: string) => new Date(`${k}T18:00:00`).getTime();
  it('today = the day tied to the weekday; otherwise the next in rotation', () => {
    expect(programToday(prog, [], at('2026-12-22'))).toBe(1); // Tuesday
    const noDays = { ...prog, days: prog.days.map((d) => ({ ...d, weekday: undefined })) };
    const s = (day: number): Session => ({ id: 'x', start: at('2026-12-20'), place: 'gym', programDay: day, exercises: [{ exerciseId: 'squat', sets: [{ reps: 8, weight: 60, done: true }] }] });
    expect(programToday(noDays, [], at('2026-12-21'))).toBe(0);
    expect(programToday(noDays, [s(0)], at('2026-12-21'))).toBe(1);
    expect(programToday(noDays, [s(2)], at('2026-12-21'))).toBe(0);
  });
  it('a workout keeps the person\'s sets and range, and progresses inside their range', () => {
    const w = programWorkout(prog, 0, profile, []);
    expect(w.items[0]).toMatchObject({ exerciseId: 'dbBenchPress', sets: 4, range: [8, 12] });
    expect(w.programDay).toBe(0);
    const done: Session = { id: 'a', start: at('2026-12-15'), place: 'gym', exercises: [{ exerciseId: 'dbBenchPress', sets: [12, 12, 12, 12].map((r) => ({ weight: 20, reps: r, done: true })) }] };
    expect(programWorkout(prog, 0, profile, [done]).items[0].target).toMatchObject({ weight: 22, reps: 8 });
    const mid: Session = { ...done, exercises: [{ exerciseId: 'dbBenchPress', sets: [10, 9, 9, 8].map((r) => ({ weight: 20, reps: r, done: true })) }] };
    expect(programWorkout(prog, 0, profile, [mid]).items[0].target).toMatchObject({ weight: 20, reps: 9 });
  });
  it('weekly volume per muscle', () => {
    const v = programVolume(prog);
    expect(v.chest).toBe(10); // 4 + 3 + 3 direct sets
    expect(v.triceps).toBeGreaterThan(6); // 6 direct + half of the presses
  });
});

// @ts-expect-error plain JS server module
import { cleanProgram } from '../server/api/analyze.js';
describe('program photo (server clean-up)', () => {
  it('bounds numbers, drops empty days and nameless lines', () => {
    const r = cleanProgram({ notProgram: false, days: [{ name: 'יום ראשון', items: [{ name: 'סקוואט', sets: 40, repLo: 12, repHi: 8 }, { name: '', sets: 3, repLo: 10, repHi: 10 }] }, { name: 'ריק', items: [] }] });
    expect(r.days).toEqual([{ name: 'יום ראשון', items: [{ name: 'סקוואט', sets: 10, repLo: 8, repHi: 12 }] }]);
    expect(cleanProgram({ days: [] }).notProgram).toBe(true);
  });
});

import { fromPhoto } from '../src/engine/program';
describe('program from a photo', () => {
  it('matches names and reads the weekday from the day name', () => {
    const d = fromPhoto([{ name: 'יום שלישי', items: [{ name: 'פולי עליון', sets: 3, repLo: 8, repHi: 12 }] }, { name: '', items: [{ name: 'סקוואט', sets: 4, repLo: 6, repHi: 8 }] }]);
    expect(d[0]).toMatchObject({ weekday: 2, items: [{ exerciseId: 'latPulldown' }] });
    expect(d[1].name).toBe('אימון B');
  });
});

import { programNext } from '../src/engine/program';
describe('next program day', () => {
  const prog = toProgram(parseProgram(DOC));
  it('a rest day points to the nearest upcoming day', () => {
    const mon = new Date('2026-12-21T18:00:00').getTime();
    expect(programNext(prog, [], mon)).toEqual({ idx: 1, when: 'upcoming' });
    const fri = new Date('2026-12-25T18:00:00').getTime();
    expect(programNext(prog, [], fri)).toEqual({ idx: 0, when: 'upcoming' });
    expect(programNext(prog, [], new Date('2026-12-24T18:00:00').getTime())).toEqual({ idx: 2, when: 'today' });
  });
});
