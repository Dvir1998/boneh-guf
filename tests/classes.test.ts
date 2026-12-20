import { describe, expect, it } from 'vitest';
import { bookUrl, calendarUrl, clashText, classify, fitClasses, spot, spotHe, title, type FitContext, type NaimClass } from '../src/engine/classes';
// @ts-expect-error plain JS server module
import { cleanClasses } from '../server/api/classes.js';

// every class name on the studio's timetable in the week of 20.12.2026
const NAMES: string[] = ["Cardio Hiphop", "Core &  More", "Hands in Dance", "MAX BURN", "Skills", "TRX פילאטיס | TRX Pilates", "l Flexibility גמישות", "איינגר יוגה | Iyengar Yoga", "אימון כוח | Strength", "אימון פאשייה", "אימון פונקציונלי", "אימפרוביזציה | Impro", "אקרו-יוגה | AcroYoga", "אשטנגה יוגה |Ashtanga Yoga", "אשטנגה רכה", "באר פילאטיס | Barre Pilates", "בלט | Ballet A", "בלט | Ballet AB", "בלט | Ballet B", "בלט | Ballet BC", "בלט | Ballet C", "בלט יסודות", "ג'אז לירי |  Jazz", "ג'אז מודרני  Modern Jazz BC", "ג'אז מודרני | Modern Jazz", "ג'אז מיוזיקל B", "ג'אז מיוזיקל Musical", "גאגא | Gaga", "גאם קונטקט | Contact Jam", "דאנסהול | Dancehall", "דאנסהול נשי | Female", "האתה יוגה|Hatha Yoga", "היפ הופ | Hip Hop AB", "היפ הופ | Hiphop", "ויניאסה יוגה |Vinyasa Yoga", "זומבה | Zumba", "חיזוק עצם | Bone Strength", "טוורקינג | Twerking", "טראנספורטינג | Tranceporting", "יוגה ברוח האיינגר", "יוגה טנטרה", "יוגה יסודות | Yoga Foundations", "יוגה לנשים | Yoga for Women", "יוגה רכה", "יוגה תרפיה | Therapy", "יוגילאטיס", "ין יוגה | Yin Yoga", "ין יוגה וצלילים | Yin yoga Sound", "כוח מתחילים", "כוח שיקומי", "מדיטציה | Meditation", "מוביליטי | Mobility", "מובמנט | Movement", "מודרני | Modern A", "מודרני | Modern AB", "מודרני | Modern Dance BC", "מודרני |Modern Dance", "מחול אפריקאי | African dance", "מתיחות | Stretch", "ניה | NIA", "סאונד הילינג Sound Healing I", "עבודת רצפה | Floorwork", "עיצוב | Shape & Tone", "עכשווי | Contemporary", "ערסלים | Aerial", "ערסלים| Aerial A", "ערסלים| Aerial B", "ערסלים| Aerial C", "פ.מכשירים Reformer I", "פ.מכשירים גבירול | Reformer", "פ.מכשירים חיפה | Reformer", "פ.מכשירים יפו | Reformer", "פ.מכשירים יפו | Reformer A", "פ.מכשירים יפו | Reformer C", "פ.מכשירים מזא״ה | Reformer", "פ.מכשירים מזא״ה | Reformer A", "פ.מכשירים מנדלי | Reformer", "פ.מכשירים פאוור", "פ.מכשירים פרנקל | Reformer", "פ.מכשירים פרנקל | Reformer A", "פ.מכשירים פרנקל | Reformer C", "פ.מכשירים|Reformer A", "פ.מכשירים|Reformer B", "פ.מכשירים|Reformer C", "פאוור יוגה | Power Yoga", "פאוור פילאטיס | Power Pilates", "פילאטיס | Pilates BC", "פילאטיס מזרן | Mat Pilates", "פילאטיס נשי Pilates", "פלדנקרייז | 'Feldenk", "קונדליני יוגה | Kundalini Yoga", "קונטקט | Contact", "קיק-אסנה| Kick-Asana", "קליסטניקס", "ריברסינג |Rebirthing", "ריקודי בטן | Belly Dance", "ריקודים לטיניים | Latin dances"];
const at = (iso: string) => new Date(iso).getTime(); // Israel is UTC+2 in December
const cls = (o: Partial<NaimClass>): NaimClass => ({ id: 1, name: 'ויניאסה יוגה |Vinyasa Yoga', date: '2026-12-21', start: '18:00', end: '19:15', coach: 'נועה', max: 30, booked: 5, wait: 0, cancelled: false, branch: 'פתח תקווה - ארלוזורוב', ...o });

describe('what a class is', () => {
  it('every real class name gets a kind, few fall to "other"', () => {
    const other = NAMES.filter((n) => classify(n).kind === 'other');
    expect(other.length).toBeLessThanOrEqual(2);
  });
  it('known names', () => {
    expect(classify('ין יוגה | Yin Yoga')).toEqual({ kind: 'recovery', effort: 1 });
    expect(classify('פ.מכשירים Reformer I').kind).toBe('pilates');
    expect(classify('פאוור יוגה | Power Yoga')).toEqual({ kind: 'yoga', effort: 3 });
    expect(classify('אימון פונקציונלי')).toEqual({ kind: 'cardio', effort: 3 });
    expect(classify('אימון כוח | Strength')).toEqual({ kind: 'strength', effort: 3 });
    expect(classify('l Flexibility גמישות').kind).toBe('recovery');
    expect(classify('בלט | Ballet A').kind).toBe('dance');
    expect(classify('ערסלים| Aerial A').kind).toBe('aerial');
  });
  it('clean Hebrew titles', () => {
    expect(title('פ.מכשירים Reformer I')).toBe('פילאטיס מכשירים');
    expect(title('l Flexibility גמישות')).toBe('גמישות');
    expect(title('ויניאסה יוגה |Vinyasa Yoga')).toBe('ויניאסה יוגה');
    expect(title('MAX BURN')).toBe('MAX BURN');
  });
});

describe('can I still get in', () => {
  const now = at('2026-12-21T17:00:00+02:00');
  it('states', () => {
    expect(spot(cls({}), now)).toMatchObject({ state: 'open', left: 25, inMin: 60 });
    expect(spot(cls({ booked: 28 }), now).state).toBe('few');
    expect(spot(cls({ booked: 30, wait: 2 }), now).state).toBe('full');
    expect(spotHe(spot(cls({ booked: 30, wait: 2 }), now), cls({ wait: 2 }))).toBe('מלא · 2 בהמתנה');
    expect(spot(cls({ cancelled: true }), now).state).toBe('cancelled');
    expect(spot(cls({ start: '16:30' }), now).state).toBe('started');
    expect(spot(cls({ start: '15:00', end: '16:00' }), now).state).toBe('past');
    expect(spot(cls({ date: '2026-12-22', start: '08:00' }), now).inMin).toBe(15 * 60);
  });
});

describe('which class fits today', () => {
  const base: FitContext = { now: at('2026-12-21T12:00:00+02:00'), trainDays: [0, 2, 4], trainedDates: [], favorites: [], booked: {}, days: 1 };
  const day = [
    cls({ id: 1, name: 'מוביליטי | Mobility', start: '17:00', end: '18:00' }),
    cls({ id: 2, name: 'אימון פונקציונלי', start: '19:00', end: '19:50' }),
    cls({ id: 3, name: 'פילאטיס מזרן | Mat Pilates', start: '20:00', end: '21:00' }),
    cls({ id: 4, name: 'ין יוגה | Yin Yoga', start: '12:10', end: '13:10' }), // too soon to get there
    cls({ id: 5, name: 'האתה יוגה|Hatha Yoga', start: '18:15', end: '19:45', cancelled: true }),
    cls({ id: 6, name: 'גמישות', start: '23:30', end: '00:30' }), // after bedtime
  ];
  it('rest day: gentle classes first, never cancelled, too soon or after bedtime', () => {
    const f = fitClasses(day, base); // Monday is not a training day
    expect(f[0].c.id).toBe(1);
    expect(f[0].why).toContain('יום מנוחה');
    expect(f.map((x) => x.c.id)).not.toContain(4);
    expect(f.map((x) => x.c.id)).not.toContain(5);
    expect(f.map((x) => x.c.id)).not.toContain(6);
  });
  it('after a workout today: recovery yes, hard class no', () => {
    const f = fitClasses(day, { ...base, trainedDates: ['2026-12-21'] });
    expect(f[0].c.id).toBe(1);
    expect(f.map((x) => x.c.id)).not.toContain(2);
  });
  it('training day not done yet: no hard class, clash with the workout time is flagged', () => {
    const f = fitClasses(day, { ...base, trainDays: [1], workoutAt: '18:30' });
    expect(f.map((x) => x.c.id)).not.toContain(2);
    const m = cls({ id: 7, name: 'מוביליטי', start: '18:00', end: '19:00' });
    expect(fitClasses([m], { ...base, trainDays: [1], workoutAt: '18:30' })).toHaveLength(0);
    expect(clashText(m, { trainDays: [1], trainedDates: [], workoutAt: '18:30' })).toContain('מתנגש');
    expect(clashText(m, { trainDays: [1], trainedDates: ['2026-12-21'], workoutAt: '18:30' })).toBeUndefined();
  });
  it('aim, focus area and favourites move classes up', () => {
    const tone = fitClasses(day, { ...base, aim: 'tone', areas: ['core'] });
    expect(tone[0].c.id).toBe(3);
    const fav = fitClasses(day, { ...base, favorites: ['אימון פונקציונלי|נועה'] });
    expect(fav[0].c.id).toBe(2); expect(fav[0].why).toContain('האהוב');
  });
  it('tomorrow is included only when asked, below today', () => {
    const t = [cls({ id: 8, date: '2026-12-22', name: 'מוביליטי', start: '17:00', end: '18:00' })];
    expect(fitClasses(t, base)).toHaveLength(0);
    expect(fitClasses(t, { ...base, days: 2 })[0].when).toBe('tomorrow');
  });
});

describe('links and server', () => {
  it('member books the class, others a trial; calendar in Israel time', () => {
    expect(bookUrl({ id: 77008506 }, true)).toBe('https://studionaim.web.arboxapp.com/group/77008506?whitelabel=Studio-Naim&lang=he');
    expect(bookUrl({ id: 77008506 }, false)).toContain('/group/trial/77008506');
    const u = calendarUrl(cls({}));
    expect(u).toContain('dates=20261221T180000%2F20261221T191500'); expect(u).toContain('ctz=Asia%2FJerusalem');
  });
  it('the server keeps only clean classes, in time order', () => {
    const rows = [
      { schedule_id: 2.0, session_name: ' ב ', date: '2026-12-21', start_time: '9:00', end_time: '10:00', max_participants: 10.0, registration_count: 3.0, waiting_list_count: 0.0, coach_name: 'x', is_cancelled: false, location_name: 'פ"ת' },
      { schedule_id: 1.0, session_name: 'א', date: '2026-12-21', start_time: '08:00', end_time: '09:00', max_participants: 10.0, registration_count: 10.0, is_cancelled: true },
      { schedule_id: 3.0, session_name: 'bad', date: '21/12', start_time: '08:00', end_time: '09:00' },
      null,
    ];
    const c = cleanClasses(rows);
    expect(c.map((x: NaimClass) => x.id)).toEqual([1, 2]);
    expect(c[1]).toMatchObject({ name: 'ב', start: '09:00', booked: 3, wait: 0, cancelled: false });
    expect(cleanClasses('nope')).toEqual([]);
  });
});
