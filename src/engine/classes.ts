// Studio Na'im's classes, made personal: what each class is, whether you can still get in, and which one fits
// today — a rest day, after a workout, your aim, your hours and the classes you like.
import type { Aim, Area } from './plan';

export interface NaimClass {
  id: number; name: string; date: string; start: string; end: string; coach: string;
  max: number; booked: number; wait: number; cancelled: boolean; branch: string;
}

export type ClassKind = 'recovery' | 'yoga' | 'pilates' | 'strength' | 'cardio' | 'dance' | 'aerial' | 'other';
export const KIND_HE: Record<ClassKind, { he: string; icon: string }> = {
  recovery: { he: 'גמישות והתאוששות', icon: '🧘' },
  yoga: { he: 'יוגה', icon: '🕉️' },
  pilates: { he: 'פילאטיס', icon: '🤸' },
  strength: { he: 'כוח', icon: '🏋️' },
  cardio: { he: 'קרדיו ופונקציונלי', icon: '🔥' },
  dance: { he: 'מחול', icon: '💃' },
  aerial: { he: 'ערסלים', icon: '🪢' },
  other: { he: 'שיעור', icon: '✨' },
};

/** Kind and effort (1 easy · 2 moderate · 3 hard) from the class name. Order matters: specific before general. */
const RULES: [RegExp, ClassKind, 1 | 2 | 3][] = [
  [/ין יוגה|yin|יוגה רכה|יוגה תרפיה|therapy|איינגר|iyengar|האתה|hatha|יוגה יסודות|foundations|יוגה לנשים|טנטרה|קונדליני|kundalini|אשטנגה רכה/i, 'recovery', 1],
  [/מתיחות|stretch|גמישות|flexibility|מוביליטי|mobility|פלדנקרייז|feldenk|מדיטציה|meditation|ריברסינג|rebirthing|סאונד|sound|פאשייה|כוח שיקומי/i, 'recovery', 1],
  [/פאוור יוגה|power yoga|קיק.?אסנה|kick/i, 'yoga', 3],
  [/ויניאסה|vinyasa|אשטנגה|ashtanga|אקרו|acro|יוגה|yoga/i, 'yoga', 2],
  [/פאוור פילאטיס|power pilates|פ\.?מכשירים פאוור|trx/i, 'pilates', 3],
  [/פילאטיס|pilates|reformer|מכשירים|באר|barre|יוגילאטיס|core|עיצוב|shape/i, 'pilates', 2],
  [/כוח מתחילים|חיזוק עצם|bone/i, 'strength', 2],
  [/כוח|strength|קליסטניקס|calisthen/i, 'strength', 3],
  [/פונקציונלי|functional|max burn|burn|זומבה|zumba|cardio|skills/i, 'cardio', 3],
  [/ערסלים|aerial/i, 'aerial', 2],
  [/בלט|ballet|מודרני|modern|ג'אז|jazz|היפ.?הופ|hip.?hop|דאנס|dance|ריקוד|גאגא|gaga|nia|ניה|אימפרו|impro|עכשווי|contemporary|רצפה|floorwork|מובמנט|movement|קונטקט|contact|מחול|טוורקינג|twerk|טראנספורטינג/i, 'dance', 2],
];
export function classify(name: string): { kind: ClassKind; effort: 1 | 2 | 3 } {
  for (const [rx, kind, effort] of RULES) if (rx.test(name)) return { kind, effort };
  return { kind: 'other', effort: 2 };
}

/** "פילאטיס מכשירים (Reformer I)" → a clean Hebrew title. */
export function title(name: string): string {
  let n = name.replace(/^l\s+/i, '').replace(/פ\.\s?מכשירים/, 'פילאטיס מכשירים').trim();
  const [he, en] = n.split('|').map((x) => x.trim());
  n = he || en || n;
  // "גמישות" written after its English twin: keep the Hebrew
  const heOnly = n.replace(/[A-Za-z'&.]+/g, '').replace(/\s+/g, ' ').trim();
  return heOnly.length >= 3 ? heOnly : n;
}

const toMin = (hm: string) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
const ilNow = (now: number) => {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(now));
  const g = (t: string) => p.find((x) => x.type === t)!.value;
  return { date: `${g('year')}-${g('month')}-${g('day')}`, min: Number(g('hour')) * 60 + Number(g('minute')) };
};
export const ilToday = (now = Date.now()) => ilNow(now).date;

export type Spot = 'cancelled' | 'past' | 'started' | 'full' | 'few' | 'open';
/** Can you still get in — and how soon does it start (minutes, negative once started). */
export function spot(c: NaimClass, now = Date.now()): { state: Spot; left: number; inMin: number } {
  const t = ilNow(now);
  const day = Math.round((new Date(`${c.date}T12:00:00Z`).getTime() - new Date(`${t.date}T12:00:00Z`).getTime()) / 864e5);
  const inMin = day * 1440 + toMin(c.start) - t.min;
  const left = Math.max(0, c.max - c.booked);
  if (c.cancelled) return { state: 'cancelled', left, inMin };
  if (day * 1440 + toMin(c.end) - t.min <= 0) return { state: 'past', left, inMin };
  if (inMin <= 0) return { state: 'started', left, inMin };
  if (c.max > 0 && left === 0) return { state: 'full', left, inMin };
  if (c.max > 0 && left <= 3) return { state: 'few', left, inMin };
  return { state: 'open', left, inMin };
}
export function spotHe(s: ReturnType<typeof spot>, c: NaimClass): string {
  switch (s.state) {
    case 'cancelled': return 'בוטל';
    case 'past': return 'הסתיים';
    case 'started': return 'כבר התחיל';
    case 'full': return c.wait ? `מלא · ${c.wait} בהמתנה` : 'מלא · אפשר להיכנס להמתנה';
    case 'few': return s.left === 1 ? 'נשאר מקום אחד' : `נשארו ${s.left} מקומות`;
    default: return c.max ? `${s.left} מקומות פנויים` : 'פתוח להרשמה';
  }
}

export const classKey = (c: Pick<NaimClass, 'name' | 'coach'>) => `${title(c.name)}|${c.coach}`;

/** What this kind of gentle class gives a lifter, in one phrase. */
function gift(name: string): string {
  if (/מוביליטי|mobility/i.test(name)) return 'מוביליטי משפר טווחי תנועה — סקוואט עמוק יותר, כתפיים חופשיות יותר';
  if (/גמישות|flexibility|מתיחות|stretch/i.test(name)) return 'מתיחות משחררות שרירים תפוסים ומקצרות את הכאב שאחרי אימון';
  if (/ין|yin|רכה|תרפיה|therapy/i.test(name)) return 'יוגה איטית ועמוקה — מרגיעה את מערכת העצבים ומשחררת רקמות';
  if (/איינגר|iyengar|האתה|hatha|יסודות/i.test(name)) return 'יוגה מדויקת ומתונה — יציבה, נשימה ושחרור בלי עומס';
  if (/פלדנקרייז|feldenk|מדיטציה|meditation|ריברסינג|sound|סאונד/i.test(name)) return 'שקט לגוף ולראש — שינה טובה יותר היא חלק מההתאוששות';
  return 'תנועה רכה מאיצה התאוששות';
}

export interface FitContext {
  now: number;
  /** Training weekdays (0 = Sunday); empty means "every day is possible". */
  trainDays: number[];
  /** Days (YYYY-MM-DD) with a finished workout. */
  trainedDates: string[];
  /** Usual workout time HH:MM. */
  workoutAt?: string;
  wakeAt?: string; sleepAt?: string;
  aim?: Aim; areas?: Area[];
  /** Saved favourites (classKey) and how often each kind was booked from the app. */
  favorites: string[]; booked: Partial<Record<ClassKind, number>>;
  /** Days covered: today, or today and tomorrow. */
  days?: 1 | 2;
}
export interface Fit { c: NaimClass; score: number; why: string; flag?: string; when: 'today' | 'tomorrow' }

const AIM_LIKES: Record<Aim, ClassKind[]> = {
  grow: ['recovery', 'yoga'], strength: ['recovery', 'yoga'], tone: ['pilates', 'strength'], lean: ['cardio', 'strength', 'pilates'], health: ['yoga', 'recovery', 'pilates'],
};

/** The classes worth going to — today (and tomorrow), best first, each with the reason in plain words. */
export function fitClasses(list: NaimClass[], x: FitContext): Fit[] {
  const t = ilNow(x.now);
  const tomorrow = ilToday(x.now + 864e5);
  const wake = x.wakeAt ? toMin(x.wakeAt) : 6 * 60 + 30;
  let sleep = x.sleepAt ? toMin(x.sleepAt) : 23 * 60;
  if (sleep < wake) sleep += 1440;
  const out: Fit[] = [];
  for (const c of list) {
    const when = c.date === t.date ? 'today' : c.date === tomorrow && x.days === 2 ? 'tomorrow' : null;
    if (!when) continue;
    const s = spot(c, x.now);
    if (s.state === 'cancelled' || s.state === 'past' || s.state === 'started') continue;
    if (s.inMin < 25) continue; // too late to get there
    const st = toMin(c.start), en = toMin(c.end);
    if (st < wake + 45 || en > sleep - 45) continue; // outside the person's own day
    const { kind, effort } = classify(c.name);
    const wd = new Date(`${c.date}T12:00:00Z`).getUTCDay();
    const trainDay = x.trainDays.length ? x.trainDays.includes(wd) : false;
    const trained = x.trainedDates.includes(c.date);
    const fav = x.favorites.includes(classKey(c));
    let score = 0;
    let why = '';
    if (trained) {
      if (kind === 'recovery') { score += 4; why = `התאמנת היום — ${gift(c.name)}.`; }
      else if (effort === 1 || kind === 'yoga' && effort < 3) { score += 2.5; why = 'אחרי אימון — תנועה רכה שמשחררת את הגוף.'; }
      else { score -= 3; why = 'כבר התאמנת היום — עדיף לא להעמיס עוד אימון קשה.'; }
    } else if (trainDay) {
      const w = x.workoutAt ? toMin(x.workoutAt) : null;
      if (effort === 3) { score -= 3; why = 'היום יום אימון שלך — שיעור קשה על זה יפגע באימון.'; }
      else if (kind === 'recovery' && w !== null && st >= w + 90) { score += 2.5; why = `אחרי האימון של היום — ${gift(c.name)}.`; }
      else if (kind === 'recovery') { score += 1; why = 'גמישות ביום אימון לא מעייפת — רק עוזרת.'; }
      else { score += 0.3; why = 'יום אימון שלך — שיעור מתון, בלי להגזים.'; }
    } else {
      if (kind === 'recovery') { score += 3; why = `יום מנוחה — ${gift(c.name)}.`; }
      else if (kind === 'yoga' || kind === 'pilates') { score += 2.5; why = `יום מנוחה מאימוני כוח — ${KIND_HE[kind].he} מחזק בלי להעמיס על אותם שרירים.`; }
      else { score += 1.2; why = 'יום מנוחה מהתוכנית — אפשר לגוון בשיעור.'; }
    }
    if (x.aim && AIM_LIKES[x.aim].includes(kind)) score += 1.5;
    if (x.areas?.includes('core') && kind === 'pilates') score += 1;
    if (fav) { score += 3; why = `השיעור האהוב עליך. ${why}`; }
    score += Math.min(2, (x.booked[kind] ?? 0) * 0.5);
    let flag = clashText(c, x);
    if (flag) score -= 2;
    if (s.state === 'full') { score -= 2; flag = flag ?? 'מלא — אפשר להיכנס להמתנה'; }
    else if (s.state === 'few') flag = flag ?? spotHe(s, c);
    if (when === 'tomorrow') score -= 0.8;
    out.push({ c, score, why, flag, when });
  }
  return out.filter((f) => f.score > 0).sort((a, b) => b.score - a.score || (a.c.date + a.c.start).localeCompare(b.c.date + b.c.start));
}

/** "מתנגש עם האימון שלך ב־18:30" when a class overlaps the usual workout on a training day not trained yet. */
export function clashText(c: NaimClass, x: Pick<FitContext, 'trainDays' | 'trainedDates' | 'workoutAt'>): string | undefined {
  if (!x.workoutAt || x.trainedDates.includes(c.date)) return undefined;
  const wd = new Date(`${c.date}T12:00:00Z`).getUTCDay();
  if (!x.trainDays.includes(wd)) return undefined;
  const w = toMin(x.workoutAt), st = toMin(c.start), en = toMin(c.end);
  return st < w + 75 && en > w - 15 ? `מתנגש עם האימון שלך ב־${x.workoutAt}` : undefined;
}

/** Booking links in Arbox (the studio's system): members book the class itself; everyone else a trial class. */
export const ARBOX = 'https://studionaim.web.arboxapp.com';
export const bookUrl = (c: Pick<NaimClass, 'id'>, member: boolean) =>
  member ? `${ARBOX}/group/${c.id}?whitelabel=Studio-Naim&lang=he` : `${ARBOX}/group/trial/${c.id}?whitelabel=Studio-Naim&referrer=SITE&lang=he`;

/** Google Calendar event for a class (Israel time). */
export function calendarUrl(c: NaimClass, address = ''): string {
  const d = c.date.replace(/-/g, '');
  const q = new URLSearchParams({
    action: 'TEMPLATE', text: `${title(c.name)} · נעים`, dates: `${d}T${c.start.replace(':', '')}00/${d}T${c.end.replace(':', '')}00`,
    ctz: 'Asia/Jerusalem', details: c.coach ? `עם ${c.coach}` : '', location: address || c.branch,
  });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}
