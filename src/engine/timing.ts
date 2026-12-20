// Meal timing: which day a meal belongs to, which meal it is, and what is smart to eat right now.
// The evidence this follows (kept honest on purpose):
// - Total calories over the day/week decide weight change; the clock alone does not make food fattening.
// - Muscle building responds best to protein spread over 3–5 meals of ~0.4 g/kg every 3–5 hours,
//   and 30–40 g of slow protein before sleep helps overnight recovery.
// - A large, fatty or spicy meal in the last 2–3 hours before sleep hurts sleep quality and can cause reflux.
// - Before training: carbs + protein 1–3 h ahead, little fat; after training: a protein meal within ~2 h (the window is wide).
// - Alcohol is 7 kcal/g, does not fill you up, blunts muscle repair after training and disturbs sleep; the liver clears
//   about one standard drink (~14 g alcohol) an hour. There is no healthy amount — only smarter choices.
import { dayKey, type Macros } from './nutrition';

export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snacks';

export const DEFAULT_WAKE = '07:30';
export const DEFAULT_SLEEP = '23:30';
const MIN = 60_000;

/** "HH:MM" → minutes after midnight (fallback when missing or malformed). */
export function toMin(hhmm: string | undefined, fallback: number): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm ?? '');
  if (!m || +m[1] > 23 || +m[2] > 59) return fallback;
  return +m[1] * 60 + +m[2];
}
export const hhmm = (min: number) => {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
export const clockOf = (ts: number) => { const d = new Date(ts); return hhmm(d.getHours() * 60 + d.getMinutes()); };

/** Minutes after midnight before which food still belongs to the previous day:
 *  two hours past a bedtime after midnight, at least 04:00, never later than an hour before waking or 07:00. */
export function dayCutoff(wake?: string, sleep?: string): number {
  const w = toMin(wake, toMin(DEFAULT_WAKE, 450));
  const s = toMin(sleep, toMin(DEFAULT_SLEEP, 1410));
  const c = Math.max(240, s < 720 ? s + 120 : 240);
  return Math.min(c, Math.max(120, w - 60), 420);
}

let CUTOFF = dayCutoff();
let CLOCK: { wake?: string; sleep?: string } = {};
/** Set from the profile (wake/sleep); every "today" for food, water and creatine, and the default meal, follow it. */
export function setDayClock(wake?: string, sleep?: string) { CLOCK = { wake, sleep }; CUTOFF = dayCutoff(wake, sleep); }
export const getDayClock = () => CLOCK;
export const getDayCutoff = () => CUTOFF;

/** The nutrition day a moment belongs to: a snack at 00:30 is still the evening before. */
export function nutritionDay(ts: number = Date.now(), cutoff: number = CUTOFF): string {
  const d = new Date(ts);
  if (d.getHours() * 60 + d.getMinutes() < cutoff) d.setDate(d.getDate() - 1);
  return dayKey(d);
}

/** Timestamp of a clock time on a nutrition day — times before the cutoff are after midnight (the same day). */
export function atOn(day: string, time: string, cutoff: number = CUTOFF): number {
  const m = toMin(time, 720);
  const d = new Date(`${day}T00:00:00`);
  d.setMinutes(m + (m < cutoff ? 1440 : 0));
  return d.getTime();
}

/** Which meal a moment is, relative to the person's own day (a late riser's 12:00 is still breakfast). */
export function mealAt(ts: number, wake?: string, sleep?: string): MealSlot {
  const d = new Date(ts);
  let m = d.getHours() * 60 + d.getMinutes();
  const w = toMin(wake, 450);
  let s = toMin(sleep, 1410);
  if (s < 720) s += 1440;
  if (m < w - 90) m += 1440; // after midnight, before waking → the end of the evening
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  if (m < clamp(w + 210, 600, 780)) return 'breakfast';
  if (m < clamp(w + 510, 930, 1080)) return 'lunch';
  if (m < clamp(s - 75, 1170, 1440)) return 'dinner';
  return 'snacks';
}

/** A usual clock time for a meal — used when logging for a past day. */
export function typicalTime(meal: MealSlot, wake?: string): string {
  const w = toMin(wake, 450);
  return hhmm({ breakfast: Math.max(w + 60, 480), lunch: 780, dinner: 1170, snacks: 1290 }[meal]);
}

/** Protein worth aiming for in one meal: ~0.4 g/kg, rounded to 5, between 25 and 45 g. */
export const mealProtein = (kg: number) => Math.min(45, Math.max(25, Math.round((kg * 0.4) / 5) * 5));

export interface TimedEntry { at: number; macros: Macros; name: string; alc?: number }
export interface Occasion { start: number; end: number; m: Macros; alc: number }

/** Entries within 45 minutes of each other are one eating occasion. */
export function occasions(entries: TimedEntry[]): Occasion[] {
  const out: Occasion[] = [];
  for (const e of [...entries].sort((a, b) => a.at - b.at)) {
    const last = out[out.length - 1];
    if (last && e.at - last.end <= 45 * MIN) {
      last.end = e.at;
      last.m = { kcal: last.m.kcal + e.macros.kcal, p: last.m.p + e.macros.p, c: last.m.c + e.macros.c, f: last.m.f + e.macros.f };
      last.alc += e.alc ?? 0;
    } else out.push({ start: e.at, end: e.at, m: { ...e.macros }, alc: e.alc ?? 0 });
  }
  return out;
}

/** Standard drinks (14 g alcohol each). */
export const stdDrinks = (alcG: number) => Math.round((alcG / 14) * 10) / 10;
/** "משקה אחד" / "3 משקאות" — whole drinks read better than 0.9. */
export const drinksHe = (n: number) => (n < 1.5 ? 'משקה אחד' : `${Math.round(n)} משקאות`);

export interface TimingInput {
  now: number;
  wake?: string;
  sleep?: string;
  /** Everything logged on the current nutrition day. */
  entries: TimedEntry[];
  targets: Macros;
  weightKg: number;
  goal?: string;
  workout?: { activeSince?: number; lastEnd?: number; plannedAt?: number };
  /** Going out tonight; leaveAt is when. */
  nightOut?: { leaveAt: number } | null;
  /** Went out (and drank) last night. */
  outYesterday?: boolean;
}

export interface Advice {
  id: string;
  icon: string;
  title: string;
  text: string;
  tone: 'go' | 'info' | 'warn';
  /** Concrete options, a few words each. */
  ideas?: string[];
}

const IDEAS = {
  protein: ['קוטג׳ או יוגורט חלבון', 'חזה עוף / טונה + פחמימה', 'חביתה משתי ביצים + לחם'],
  night: ['קוטג׳ 5%', 'יוגורט חלבון', 'כוס־שתיים חלב', 'פודינג חלבון'],
  pre: ['בננה + יוגורט', 'פרוסות לחם עם קוטג׳ או חזה הודו', 'שיבולת שועל עם חלב'],
  preShort: ['בננה', 'תמר או שניים', 'כלום — גם זה בסדר'],
  post: ['עוף + אורז', 'טונה + פיתה', 'שייק חלבון + פרי', 'חביתה + לחם'],
  before: ['שניצל / המבורגר + תוספת', 'פסטה עם עוף או טונה', 'שקשוקה + לחם'],
  after: ['ביצים + לחם', 'יוגורט + פרי', 'הרבה מים'],
};

/** Kcal available for drinks tonight: what is left after the meals the day still needs, protecting protein.
 *  Capped low on a cut, and never negative. */
export function drinkBudget(i: Pick<TimingInput, 'targets' | 'entries' | 'goal' | 'now'>, mealBeforeLeft: boolean): number {
  const eaten = i.entries.reduce((a, e) => a + e.macros.kcal, 0);
  const left = i.targets.kcal - eaten - (mealBeforeLeft ? 550 : 0);
  const cap = i.goal === 'cut' ? 450 : 700;
  return Math.max(0, Math.min(cap, Math.round(left / 10) * 10));
}

/** The one thing that is smart to eat (or not) right now, by priority. */
export function timingAdvice(i: TimingInput): Advice {
  const day = nutritionDay(i.now);
  const sleepTs = atOn(day, i.sleep ?? DEFAULT_SLEEP);
  const wakeTs = atOn(day, i.wake ?? DEFAULT_WAKE);
  const toSleep = (sleepTs - i.now) / MIN;
  const sinceWake = (i.now - wakeTs) / MIN;
  const eaten = i.entries.reduce((a, e) => ({ kcal: a.kcal + e.macros.kcal, p: a.p + e.macros.p, c: a.c + e.macros.c, f: a.f + e.macros.f }), { kcal: 0, p: 0, c: 0, f: 0 });
  const left = { kcal: Math.round(i.targets.kcal - eaten.kcal), p: Math.round(i.targets.p - eaten.p) };
  const per = mealProtein(i.weightKg);
  const occ = occasions(i.entries);
  const last = occ[occ.length - 1];
  const lastProtein = [...occ].reverse().find((o) => o.m.p >= 15);
  const alc = i.entries.reduce((a, e) => a + (e.alc ?? 0), 0);
  const w = i.workout ?? {};

  if (w.activeSince) {
    return { id: 'during', icon: '🏋️', tone: 'info', title: 'באמצע אימון', text: `עכשיו רק מים. אחרי האימון — ארוחה עם ${per}–${per + 10} ג׳ חלבון ופחמימה, בשעתיים שאחרי.` };
  }

  if (i.nightOut) {
    const drinks = stdDrinks(alc);
    const mealSoon = !last || i.now - last.end > 3 * 60 * MIN;
    if (alc === 0 && i.now < i.nightOut.leaveAt + 60 * MIN) {
      const budget = drinkBudget(i, mealSoon);
      const beers = Math.floor(budget / 150);
      return {
        id: 'out-before', icon: '🍻', tone: 'info', title: `יוצא הערב ב־${clockOf(i.nightOut.leaveAt)}`,
        text: `${mealSoon ? 'לפני שיוצאים: ארוחה עם חלבון ופחמימה — על בטן מלאה שותים פחות ומרגישים טוב יותר מחר. ' : ''}`
          + (budget > 0 ? `תקציב שתייה בתוך היעד: כ־${budget} קק״ל${beers > 0 ? ` (${beers === 1 ? 'בירה אחת' : `עד ${beers} בירות`})` : ''}. ` : 'היום כבר אין מקום לשתייה בתוך היעד — כל משקה יהיה מעל. ')
          + (beers > 3 ? 'אבל התקציב הוא לא המלצה: מעבר ל־2–3 משקאות הפגיעה בשינה ובשריר גדלה מהר. ' : '')
          + 'כוס מים בין משקה למשקה.',
        ideas: mealSoon ? IDEAS.before : undefined,
      };
    }
    // tonight's budget is set by the food (drinks are not food), then each drink spends it
    const food = i.entries.filter((e) => !(e.alc ?? 0));
    const drunkKcal = i.entries.filter((e) => (e.alc ?? 0) > 0).reduce((a, e) => a + e.macros.kcal, 0);
    const budget = Math.max(0, drinkBudget({ ...i, entries: food }, false) - Math.round(drunkKcal / 10) * 10);
    if (toSleep < 150 && drinks > 0) {
      return { id: 'out-late', icon: '🌙', tone: drinks >= 4 ? 'warn' : 'info', title: `${drinksHe(drinks)} הערב`, text: 'לפני שינה: 2 כוסות מים. אם רעב — משהו חלבוני וקטן, לא מנה שמנה של אמצע הלילה (היא בדרך כלל הקלוריות הגדולות של הערב).', ideas: ['טוסט עם גבינה', 'יוגורט', 'מים, מים, מים'] };
    }
    return {
      id: 'out-during', icon: '🍻', tone: drinks >= 3 ? 'warn' : 'info', title: `${drinksHe(drinks)} עד עכשיו`,
      text: drinks >= 3
        ? 'זה המקום לעבור למים. הגוף מפרק בערך משקה אחד בשעה — מכאן כל משקה פוגע בשינה ובהתאוששות של השריר.'
        : budget > 0 ? `נשאר בתקציב: כ־${budget} קק״ל. כוס מים עכשיו ובין כל משקה.` : 'התקציב של הערב נגמר — מכאן כל משקה מעל היעד. זה הזמן למים.',
    };
  }

  if (w.lastEnd && i.now - w.lastEnd <= 150 * MIN) {
    const since = i.entries.filter((e) => e.at >= w.lastEnd!).reduce((a, e) => a + e.macros.p, 0);
    if (since < 20) {
      const mins = Math.round((i.now - w.lastEnd) / MIN);
      return { id: 'post', icon: '💪', tone: 'go', title: 'אחרי אימון', text: `סיימת לפני ${mins < 60 ? `${mins} דקות` : `כשעה${mins >= 105 ? ' וחצי' : ''}`}. ארוחה עם ${per}–${per + 10} ג׳ חלבון ופחמימה — עכשיו או בשעה הקרובה.`, ideas: IDEAS.post };
    }
  }

  if (w.plannedAt && w.plannedAt > i.now && w.plannedAt - i.now <= 180 * MIN) {
    const mins = Math.round((w.plannedAt - i.now) / MIN);
    const ateRecently = last && i.now - last.end < 90 * MIN && last.m.kcal >= 250;
    if (mins >= 75 && !ateRecently) {
      return { id: 'pre', icon: '⚡', tone: 'go', title: `אימון ב־${clockOf(w.plannedAt)}`, text: 'זה הזמן לארוחה לפני אימון: פחמימה וחלבון, מעט שומן וסיבים (הם מאטים עיכול). כך תגיע עם אנרגיה ובלי כובד.', ideas: IDEAS.pre };
    }
    if (mins < 75) {
      return { id: 'pre-short', icon: '⚡', tone: 'info', title: `אימון בעוד ${mins} דקות`, text: ateRecently ? 'אכלת לא מזמן — מספיק. מים ולצאת לדרך.' : 'רעב? משהו קטן וקל שמתעכל מהר. לא ארוחה כבדה עכשיו.', ideas: ateRecently ? undefined : IDEAS.preShort };
    }
  }

  if (i.outYesterday && sinceWake >= 0 && sinceWake < 300) {
    return { id: 'morning-after', icon: '🌅', tone: 'info', title: 'בוקר אחרי ערב בחוץ', text: 'קודם מים, הרבה. ארוחת בוקר עם חלבון (ביצים עושות פה עבודה טובה). אם ישנת מעט — אימון קל יותר היום זו החלטה חכמה, לא חולשה.', ideas: IDEAS.after };
  }

  if (toSleep <= 150) {
    const late = toSleep < 0 ? 'כבר אחרי שעת השינה שלך. ' : '';
    if (left.kcal < -150) {
      return { id: 'night-over', icon: '🌙', tone: 'info', title: `עברת את היעד היום ב־${-left.kcal} קק״ל`, text: `${late}אם רעב — חלבון קל וקטן. לא נורא: מה שקובע זה הממוצע של השבוע, לא יום אחד.`, ideas: ['יוגורט חלבון', 'קוטג׳', 'כוס חלב'] };
    }
    if (left.kcal >= 600 && toSleep >= 75) {
      return { id: 'dinner-now', icon: '🍽️', tone: 'go', title: 'עוד יש מקום לארוחת ערב', text: `נשארו ${left.kcal} קק״ל ו־${Math.max(0, left.p)} ג׳ חלבון. עדיף לאכול עכשיו ולא סמוך לשינה — ארוחה רגילה, לא שמנה במיוחד.`, ideas: IDEAS.protein };
    }
    if (left.kcal >= 600 && i.goal !== 'cut') {
      return { id: 'night-short', icon: '🌙', tone: 'info', title: `חסרות היום ${left.kcal} קק״ל`, text: left.kcal > 1100
        ? `${late}אל תנסה להשלים את הכול עכשיו — זה רק יפגע בשינה. משהו קל לעיכול, ומחר מתחילים מחדש. אם זה חוזר על עצמו, כדאי להוסיף ארוחה באמצע היום.`
        : `${late}כדי לגדול צריך להשלים, אבל בלי לסחוב ארוחה כבדה למיטה: משהו קל לעיכול — שייק של חלב, בננה וחלבון, או יוגורט עם גרנולה.`, ideas: ['שייק חלב + בננה + חלבון', 'יוגורט + גרנולה', 'קוטג׳ + פרוסה'] };
    }
    if (left.p >= 15) {
      const g = Math.min(left.p, 40);
      return { id: 'night-protein', icon: '🌙', tone: 'go', title: 'לפני שינה: חלבון קל', text: `${late}נשארו לך ${left.p} ג׳ חלבון. כ־${g} ג׳ עכשיו, ממשהו שמתעכל לאט, עוזרים לשריר להתאושש בלילה. ארוחה גדולה ושמנה עכשיו — פחות: היא פוגעת בשינה.`, ideas: IDEAS.night };
    }
    return { id: 'night-done', icon: '🌙', tone: 'go', title: 'היום סגור ✓', text: `${late}הגעת ליעד החלבון${left.kcal >= 0 ? ` ונשארו ${left.kcal} קק״ל` : ''}. רעב? משהו קטן וקל — ארוחה כבדה קרוב לשינה פוגעת בשינה.` };
  }

  if (!occ.length && sinceWake < 150) {
    return { id: 'morning', icon: '☀️', tone: 'info', title: 'בוקר טוב', text: `ארוחת בוקר עם חלבון (כ־${per} ג׳) מתחילה את היום נכון. לא רעב בבוקר? זה בסדר להתחיל מאוחר יותר — מה שקובע זה סך היום.`, ideas: ['ביצים + לחם', 'יוגורט חלבון + גרנולה', 'קוטג׳ + פרוסות'] };
  }

  const gap = lastProtein ? (i.now - lastProtein.end) / MIN : sinceWake;
  if (gap >= 270) {
    const h = Math.floor(gap / 60);
    return {
      id: 'gap', icon: '🍗', tone: 'go', title: 'הגיע הזמן לארוחה עם חלבון',
      text: lastProtein ? `עברו ${h === 1 ? 'שעה' : `${h} שעות`} מהחלבון האחרון. ארוחה עם כ־${per} ג׳ חלבון שומרת על בניית השריר לאורך היום.` : `עוד לא אכלת חלבון היום. ארוחה עם כ־${per} ג׳ חלבון — זה הצעד הכי משמעותי עכשיו.`,
      ideas: IDEAS.protein,
    };
  }

  const base = last ? last.end + 210 * MIN : i.now;
  const nextAt = Math.min(Math.max(i.now, base), sleepTs - 90 * MIN);
  const meals = Math.max(1, Math.floor((sleepTs - 60 * MIN - nextAt) / (210 * MIN)) + 1);
  const g = Math.min(60, Math.max(per, Math.round(Math.max(0, left.p) / meals / 5) * 5));
  return {
    id: 'next', icon: '🕐', tone: 'info', title: nextAt - i.now < 20 * MIN ? 'זמן טוב לארוחה' : `הארוחה הבאה בסביבות ${clockOf(nextAt)}`,
    text: left.p > 0 ? `כ־${g} ג׳ חלבון בה. עוד ${left.p} ג׳ חלבון ו־${Math.max(0, left.kcal)} קק״ל עד סוף היום, בערך ${meals} ${meals === 1 ? 'ארוחה' : 'ארוחות'}.` : `הגעת ליעד החלבון ✓ נשארו ${Math.max(0, left.kcal)} קק״ל.`,
  };
}

/** Concrete ways to add protein to what was just eaten. */
function addOn(name: string): string {
  if (/קורנפלקס|צ'?יריוס|דגני|גרנולה|שיבולת|כריות|פיטנס/.test(name)) return 'עוד כוס חלב ≈ ‎+8 ג׳ חלבון, או כף־שתיים יוגורט חלבון.';
  if (/לחם|פית|טוסט|לחמני|בגט|פרוס/.test(name)) return 'עם ביצה, טונה או קוטג׳ זה הופך לארוחה עם חלבון.';
  if (/פסטה|אורז|קוסקוס|פתיתים|ספגטי|תפו"?א|צ'?יפס/.test(name)) return 'להוסיף עוף, טונה או קטניות — וזו ארוחה שלמה.';
  if (/תפוח|בננה|ענבים|פרי|תמר|מנגו|אבטיח/.test(name)) return 'עם יוגורט חלבון זה נשנוש שמחזיק.';
  return 'יוגורט חלבון ≈ ‎+15 ג׳ חלבון.';
}

/** One or two sentences right after logging — judged by the time it was eaten, not when it was typed. */
export function entryFeedback(entry: TimedEntry, i: TimingInput): string {
  const day = nutritionDay(entry.at);
  const sleepTs = atOn(day, i.sleep ?? DEFAULT_SLEEP);
  const toSleep = (sleepTs - entry.at) / MIN;
  const per = mealProtein(i.weightKg);
  const m = entry.macros;
  const eaten = i.entries.reduce((a, e) => ({ kcal: a.kcal + e.macros.kcal, p: a.p + e.macros.p }), { kcal: 0, p: 0 });
  const kcalLeft = Math.round(i.targets.kcal - eaten.kcal), pLeft = Math.round(i.targets.p - eaten.p);
  const parts: string[] = [];
  if (Math.abs(i.now - entry.at) > 30 * MIN) parts.push(`נרשם ל־${clockOf(entry.at)}.`);
  const w = i.workout ?? {};

  if ((entry.alc ?? 0) > 0) {
    const total = i.entries.reduce((a, e) => a + (e.alc ?? 0), 0);
    const n = stdDrinks(total);
    const count = i.entries.filter((e) => (e.alc ?? 0) > 0).length;
    parts.push(`🍺 ${drinksHe(n)} היום (לפי כמות האלכוהול).`);
    if (n >= 4) parts.push('מכאן כל משקה פוגע בשינה ובהתאוששות — זה הזמן לעבור למים.');
    else if (count % 2 === 0) parts.push('זה הזמן לכוס מים 💧');
    if (w.lastEnd && entry.at - w.lastEnd < 6 * 60 * MIN) parts.push('התאמנת היום — אלכוהול מאט את בניית השריר; לפחות תדאג לחלבון הערב.');
  } else if (toSleep <= 150) {
    if (m.kcal >= 650 || m.f >= 30) parts.push('🌙 ארוחה גדולה קרוב לשינה. ביעד היא נספרת כרגיל, אבל היא עלולה לפגוע באיכות השינה — בפעם הבאה: להקדים או להקטין.');
    else if (m.p >= 20) parts.push('🌙 חלבון לפני שינה — מצוין להתאוששות בלילה ✓');
    else parts.push(`🌙 נשנוש לילה קטן — בסדר גמור. ${addOn(entry.name)}`);
  } else if (w.lastEnd && entry.at >= w.lastEnd && entry.at - w.lastEnd <= 150 * MIN && m.p >= 20) {
    parts.push('💪 ארוחה אחרי אימון ✓');
  } else if (w.plannedAt && w.plannedAt > entry.at && w.plannedAt - entry.at < 60 * MIN && (m.f >= 25 || m.kcal >= 700)) {
    parts.push('⚠️ ארוחה כבדה פחות משעה לפני אימון — עלולה להכביד. בפעם הבאה: להקדים, או משהו קל יותר.');
  } else if (m.kcal >= 350 && m.p < per / 2) {
    parts.push(`חלבון נמוך בארוחה הזאת. ${addOn(entry.name)}`);
  } else if (m.p >= per - 5) {
    parts.push('✓ ארוחה עם חלבון כמו שצריך.');
  }

  parts.push(kcalLeft < 0 ? `עברת את יעד הקלוריות ב־${-kcalLeft} — לא נורא, הממוצע השבועי הוא שקובע.` : `נשארו ${kcalLeft} קק״ל${pLeft > 0 ? ` ו־${pLeft} ג׳ חלבון` : ' · יעד החלבון הושג 💪'}.`);
  return parts.join(' ');
}
