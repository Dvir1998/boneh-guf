// "My 90-day process": a personal plan built from the user's own aim, data and obstacles,
// and an app that notices — absences, hard weeks, milestones, check-ins.
import type { MuscleId } from '../content/types';
import { isTeen, rateRange, type Goal } from './nutrition';

export type Aim = 'grow' | 'lean' | 'strength' | 'tone' | 'health';
export type Area = 'chest' | 'arms' | 'shoulders' | 'back' | 'legs' | 'glutes' | 'core';
export type Blocker = 'time' | 'eating' | 'consistency' | 'motivation' | 'knowledge' | 'sleep';
export type Track = 'bulk' | 'recomp' | 'cut' | 'maintain';

export const AIMS: Record<Aim, { he: string; icon: string; sub: string }> = {
  grow: { he: 'לגדול ולבנות שריר', icon: '💪', sub: 'יותר מסה, גוף גדול ומלא' },
  lean: { he: 'להוריד שומן', icon: '🔥', sub: 'בטן שטוחה יותר, להירזות בלי לאבד שריר' },
  tone: { he: 'להיראות חטוב ומעוצב', icon: '✨', sub: 'פחות שומן, יותר צורה — בלי להיות "ענק"' },
  strength: { he: 'להיות חזק יותר', icon: '🏋️', sub: 'להרים יותר, לשבור שיאים' },
  health: { he: 'בריאות וכושר', icon: '❤️', sub: 'להרגיש טוב, אנרגיה, גוף שמחזיק לאורך שנים' },
};

export const AREAS: Record<Area, { he: string; icon: string; muscles: MuscleId[] }> = {
  chest: { he: 'חזה', icon: '🛡️', muscles: ['chest'] },
  arms: { he: 'ידיים', icon: '💪', muscles: ['biceps', 'triceps', 'forearms'] },
  shoulders: { he: 'כתפיים', icon: '🏔️', muscles: ['sideDelt', 'frontDelt', 'rearDelt'] },
  back: { he: 'גב', icon: '🦅', muscles: ['lats', 'upperBack'] },
  legs: { he: 'רגליים', icon: '🦵', muscles: ['quads', 'hamstrings', 'calves'] },
  glutes: { he: 'ישבן', icon: '🍑', muscles: ['glutes'] },
  core: { he: 'בטן', icon: '🎯', muscles: ['abs'] },
};

export const BLOCKERS: Record<Blocker, { he: string; icon: string }> = {
  time: { he: 'אין לי זמן', icon: '⏳' },
  eating: { he: 'לא אוכל מסודר / מספיק', icon: '🍽️' },
  consistency: { he: 'מתחיל ומפסיק, מחליף תוכניות', icon: '🔁' },
  motivation: { he: 'המוטיבציה נעלמת', icon: '🪫' },
  knowledge: { he: 'לא בטוח מה לעשות באימון', icon: '❓' },
  sleep: { he: 'ישן מעט', icon: '😴' },
};

export const TRACKS: Record<Track, { he: string; sub: string; goal: Goal }> = {
  bulk: { he: 'מסה מבוקרת', sub: 'עודף קלורי קטן — לגדול בשריר בלי לצבור הרבה שומן', goal: 'bulk' },
  recomp: { he: 'בניית שריר + הורדת שומן', sub: 'קלוריות שמירה, הרבה חלבון ואימוני כוח — המשקל כמעט לא זז, הגוף משתנה', goal: 'maintain' },
  cut: { he: 'חיטוב', sub: 'גירעון מתון — מורידים שומן ושומרים על השריר', goal: 'cut' },
  maintain: { he: 'שמירה ובריאות', sub: 'משקל יציב, כוח וכושר עולים', goal: 'maintain' },
};

export const PLAN_DAYS = 90;
const DAY = 864e5;

export interface PlanCheckin { week: number; date: string; kg?: number; waist?: number; feel?: 1 | 2 | 3 | 4 | 5; note?: string; delta?: number }
export interface Plan {
  start: string;
  aim: Aim;
  areas: Area[];
  blockers: Blocker[];
  why?: string;
  track: Track;
  startKg: number;
  startWaist?: number;
  /** Two milestones — kg, or waist cm when the weight should hardly move (recomp/maintain with a waist measure). */
  milestones: number[];
  unit: 'kg' | 'cm';
  checkins: PlanCheckin[];
  /** Milestone indexes already celebrated. */
  celebrated?: number[];
}

export const bmiOf = (kg: number, cm: number) => Math.round((kg / (cm / 100) ** 2) * 10) / 10;

/** Pick the track that gets this person to their aim fastest and safest — and say why, with their numbers.
 *  Body fat is judged by waist ÷ height when measured (≥ 0.5 is the common health cut-off), otherwise by BMI. */
export function suggestTrack(i: { aim: Aim; sex?: 'male' | 'female'; heightCm: number; weightKg: number; waistCm?: number; age: number }): { track: Track; why: string } {
  const bmi = bmiOf(i.weightKg, i.heightCm);
  const whtr = i.waistCm ? Math.round((i.waistCm / i.heightCm) * 100) / 100 : null;
  const hiCut = i.sex === 'female' ? 0.52 : 0.53;
  const level: 'high' | 'mid' | 'low' = bmi >= 30 ? 'high'
    : whtr !== null ? (whtr >= hiCut ? 'high' : whtr >= 0.48 ? 'mid' : 'low')
    : bmi >= 27 ? 'high' : bmi >= 24 ? 'mid' : 'low';
  const measure = whtr !== null ? `היקף המותניים הוא ${Math.round(whtr * 100)}% מהגובה` : `ה־BMI שלך ${bmi}`;
  let track: Track;
  let why: string;
  switch (i.aim) {
    case 'grow':
    case 'strength':
      if (level === 'high') { track = 'cut'; why = `${measure} — קודם חיטוב קצר. כשהמותניים יורדים מתחת לחצי מהגובה, קל יותר לגדול בשריר ולא בשומן.`; }
      else if (level === 'mid') { track = 'recomp'; why = `${measure} — יש מקום גם לבנות שריר וגם להוריד קצת שומן באותו זמן. מסה עכשיו תוסיף בעיקר לבטן.`; }
      else { track = 'bulk'; why = `${measure} — אתה רזה מספיק כדי לגדול. עודף קטן ומבוקר בונה שריר עם מינימום שומן.`; }
      break;
    case 'lean':
      if (level === 'low' && bmi < 21) { track = 'recomp'; why = `${measure} — אין הרבה מה להוריד. מה שייתן את המראה זה עוד שריר, באותו משקל.`; }
      else { track = 'cut'; why = `${measure} — גירעון מתון של כחצי עד אחוז ממשקל הגוף בשבוע, עם הרבה חלבון ואימוני כוח כדי לשמור על השריר.`; }
      break;
    case 'tone':
      if (level === 'high') { track = 'cut'; why = `${measure} — קודם מורידים שומן, ואז הצורה של השריר מתגלה.`; }
      else { track = 'recomp'; why = `${measure} — "חטוב" זה בעיקר עוד שריר ופחות שומן באותו משקל. בדיוק בשביל זה בונים שריר תוך הורדת שומן.`; }
      break;
    default:
      if (level === 'high') { track = 'cut'; why = `${measure} — לבריאות, הצעד הכי משמעותי הוא להוריד מעט שומן, בקצב נוח.`; }
      else { track = 'maintain'; why = `${measure} — המשקל שלך תקין. המטרה: כוח, כושר ושגרה שמחזיקה.`; }
  }
  if (isTeen(i.age) && track === 'cut') {
    track = 'recomp';
    why = `בגיל ${i.age} הגוף עוד גדל ודיאטה עלולה לפגוע בזה — במקום חיטוב: אוכל מסודר, חלבון ואימוני כוח. המשקל יתייצב והגוף ישתנה.`;
  }
  return { track, why };
}

const r05 = (x: number) => Math.round(x * 2) / 2;

/** Two milestones (6 weeks, 13 weeks) and the monthly pace, from the same healthy ranges the weekly check-in uses. */
export function planTargets(track: Track, weightKg: number, age: number, waistCm?: number): { milestones: number[]; unit: 'kg' | 'cm'; monthly: [number, number] } {
  const [lo, hi] = rateRange(TRACKS[track].goal, weightKg, age);
  const monthly: [number, number] = [Math.round(lo * 4.3 * 10) / 10, Math.round(hi * 4.3 * 10) / 10];
  if (track === 'recomp' || track === 'maintain') {
    if (waistCm) return { milestones: [r05(waistCm - 1.5), r05(waistCm - 3)], unit: 'cm', monthly };
    return { milestones: [r05(weightKg), r05(weightKg)], unit: 'kg', monthly };
  }
  const mid = (lo + hi) / 2;
  return { milestones: [r05(weightKg + mid * 6), r05(weightKg + mid * 13)], unit: 'kg', monthly };
}

const toTime = (key: string) => new Date(`${key}T12:00:00`).getTime();

/** Where the person is in the 90 days. */
export function planDay(plan: Pick<Plan, 'start'>, now = Date.now()): { day: number; week: number; phase: string; left: number; done: boolean } {
  const day = Math.max(1, Math.floor((now - toTime(plan.start)) / DAY) + 1);
  const week = Math.min(13, Math.ceil(day / 7));
  const phase = week <= 2 ? 'יסודות' : week <= 6 ? 'בנייה' : week <= 10 ? 'העמסה' : 'שיא וסיכום';
  return { day: Math.min(day, PLAN_DAYS), week, phase, left: Math.max(0, PLAN_DAYS - day), done: day > PLAN_DAYS };
}

/** One clear step per week; the person's own obstacles come first. */
export function weekSteps(plan: Pick<Plan, 'blockers' | 'track' | 'areas'>, trainPerWeek = 3): string[] {
  const t = trainPerWeek;
  const first = `${t} אימונים השבוע, 2 סטים לתרגיל — לומדים את התנועות ומתרגלים לשגרה. ותמונה ראשונה: מלפנים, מהצד ומאחור.`;
  const byBlocker: Record<Blocker, string> = {
    eating: plan.track === 'bulk' ? 'שייק מסה ביתי באמצע היום (חלב, בננה, שיבולת שועל, חמאת בוטנים) — בכל יום עבודה עמוס.' : 'לרשום כל מה שאוכלים 5 ימים — בלי לשנות כלום, רק לראות.',
    time: 'אימונים של 45 דקות: מפעילים סופרסטים בהגדרות, ובונים אימון לפי הזמן שיש.',
    consistency: `לקבוע ${t} ימי אימון קבועים ותזכורת — ולא להחליף תוכנית עד סוף 90 הימים.`,
    motivation: 'לכתוב את ה"למה" שלך בתהליך ולקרוא אותו לפני כל אימון. על מוטיבציה לא סומכים — סומכים על שגרה.',
    knowledge: 'לפני כל תרגיל חדש — לצפות בהדגמה באפליקציה, ולבקש ממדריך לבדוק טכניקה בתרגילים הגדולים.',
    sleep: 'שעת שינה קבועה ו־7.5 שעות לפחות 5 לילות — השריר נבנה בשינה, לא באימון.',
  };
  const base = [
    'לשקול 4 בקרים בשבוע (אחרי השירותים, לפני האוכל) — ממוצע שבועי, לא שקילה אחת.',
    'להגיע ליעד החלבון לפחות 5 ימים מתוך 7.',
    `3 סטים לתרגיל. בכל תרגיל מרכזי — לנסות חזרה אחת יותר מהפעם הקודמת.`,
    'למדוד היקף מותניים בגובה הטבור, פעם בשבוע באותו יום.',
    plan.areas.length ? `תשומת לב ל${plan.areas.slice(0, 2).map((a) => AREAS[a].he).join(' ול')}: להתחיל בהם את האימון, כשאתה הכי רענן.` : 'להתחיל כל אימון בתרגיל הכי חשוב לך, כשאתה הכי רענן.',
    'חצי הדרך: צ\'ק־אין, תמונה חדשה והשוואה לתמונה של יום 1.',
    'להעלות משקל בתרגיל שבו הגעת לראש טווח החזרות בכל הסטים.',
    'שבוע של שגרה מלאה: כל האימונים, חלבון, שינה. בלי חידושים.',
    'אם הביצועים יורדים והעייפות מצטברת — שבוע קל: חצי מהסטים, אותם משקלים.',
    'לבדוק את טבלת ההתאמה: האם הקלוריות עדיין מתאימות לקצב?',
    'שבוע שיא: לנסות לשבור שיא אישי בתרגיל אחד או שניים.',
    'סיכום 90 יום: תמונות, מידות, משקלים — ולהחליט על התהליך הבא.',
  ];
  const own = plan.blockers.map((b) => byBlocker[b]);
  // the person's obstacles come right after week 1; the last two weeks are always peak and summary
  const head = [first, ...own, ...base.slice(0, -2)].slice(0, 11);
  return [...head, ...base.slice(-2)];
}

/** True when this week's check-in (end of each week) has not been done yet. */
export function checkinDue(plan: Pick<Plan, 'start' | 'checkins'>, now = Date.now()): number | null {
  const d = Math.floor((now - toTime(plan.start)) / DAY) + 1;
  const week = Math.floor(d / 7);
  if (week < 1) return null;
  const w = Math.min(13, week);
  return plan.checkins.some((c) => c.week === w) ? null : w;
}

export interface CareInput {
  now: number;
  name: string;
  plan: Plan;
  /** Ends of completed workouts, any order. */
  workouts: number[];
  trainPerWeek: number;
  /** Latest weekly average weight. */
  currentKg?: number;
  latestWaist?: number;
  /** New personal records in the last 7 days. */
  prsThisWeek: number;
  /** Days in the last 7 that reached the protein target. */
  proteinDays: number;
}
export interface Care { id: string; icon: string; title: string; text: string; tone: 'go' | 'info' | 'warn'; milestone?: number; action?: 'checkin' | 'workout' | 'celebrate' }

/** What a good coach would say today — one message, by priority. */
export function careMessage(i: CareInput): Care {
  const { day, week } = planDay(i.plan, i.now);
  const steps = weekSteps(i.plan, i.trainPerWeek);
  const name = i.name.split(' ')[0] || '';
  const last = i.workouts.length ? Math.max(...i.workouts) : null;
  const sinceStartDays = Math.floor((i.now - toTime(i.plan.start)) / DAY);
  const daysOff = last ? Math.floor((i.now - last) / DAY) : sinceStartDays;
  const weekCount = i.workouts.filter((t) => i.now - t < 7 * DAY).length;

  // milestones: weight up for bulk, down for cut, waist down when measured in cm
  const val = i.plan.unit === 'cm' ? i.latestWaist : i.currentKg;
  if (val !== undefined) {
    const up = i.plan.unit === 'kg' && i.plan.track === 'bulk';
    const moving = i.plan.unit === 'cm' || i.plan.track === 'bulk' || i.plan.track === 'cut';
    const idx = i.plan.milestones.findIndex((m, k) => moving && !(i.plan.celebrated ?? []).includes(k) && (up ? val >= m : val <= m) && m !== (i.plan.unit === 'kg' ? i.plan.startKg : i.plan.startWaist));
    if (idx >= 0) {
      const m = i.plan.milestones[idx];
      return { id: 'milestone', icon: '🎉', tone: 'go', action: 'celebrate', milestone: idx, title: `${idx === 0 ? 'היעד הראשון' : 'היעד השני'} הושג${name ? `, ${name}` : ''}!`, text: `${i.plan.unit === 'cm' ? `מותניים ${m} ס״מ` : `${m} ק״ג`}. זה לא מזל — זה ${day} ימים של עבודה. תמשיך בדיוק ככה.` };
    }
  }

  if (sinceStartDays >= 5 && daysOff >= 10) {
    return { id: 'comeback', icon: '🤝', tone: 'info', action: 'workout', title: `ברוך השב${name ? `, ${name}` : ''}`, text: `${daysOff} ימים בלי אימון. לא מתחילים מאפס — השריר זוכר. היום: אימון קצר וקל, ומחר ממשיכים בתהליך כרגיל.` };
  }
  if (sinceStartDays >= 4 && daysOff >= 5) {
    return { id: 'miss', icon: '👋', tone: 'info', action: 'workout', title: `התגעגענו${name ? `, ${name}` : ''}`, text: `${daysOff} ימים בלי אימון — קורה לכולם. לא צריך להשלים את מה שפספסת: אימון של 20–30 דקות היום מחזיר את הרצף.` };
  }

  const due = checkinDue(i.plan, i.now);
  if (due) return { id: 'checkin', icon: '📋', tone: 'go', action: 'checkin', title: `סוף שבוע ${due} — צ׳ק־אין`, text: 'שתי דקות: משקל, מותניים ואיך הרגשת. לפי זה נדייק את הקלוריות לשבוע הבא.' };

  const lastC = [...i.plan.checkins].sort((a, b) => b.week - a.week)[0];
  if (lastC?.feel && lastC.feel <= 2 && week === lastC.week + 1) {
    return { id: 'hard-week', icon: '🫂', tone: 'info', title: 'אחרי שבוע קשה', text: 'השבוע מותר להוריד הילוך: 2 סטים לתרגיל במקום 3, אותם משקלים, ולשמור על השגרה. התמדה חשובה יותר מעוצמה.' };
  }
  if (day === 1) {
    return { id: 'day1', icon: '🚀', tone: 'go', title: `יום 1 מתוך ${PLAN_DAYS}${name ? `, ${name}` : ''}`, text: `הצעד של השבוע: ${steps[0]}` };
  }
  if (weekCount >= i.trainPerWeek && i.trainPerWeek > 0) {
    return { id: 'great-week', icon: '🔥', tone: 'go', title: `${weekCount}/${i.trainPerWeek} אימונים השבוע`, text: `עמדת בכל האימונים — ככה בונים גוף.${i.prsThisWeek ? ` ועוד ${i.prsThisWeek === 1 ? 'שיא אישי' : `${i.prsThisWeek} שיאים אישיים`} בדרך 💪` : ''}` };
  }
  if (i.prsThisWeek > 0) {
    return { id: 'prs', icon: '🏆', tone: 'go', title: i.prsThisWeek === 1 ? 'שיא אישי השבוע' : `${i.prsThisWeek} שיאים אישיים השבוע`, text: 'הגוף מתחזק — זה הסימן הכי אמין שהתהליך עובד, עוד לפני שרואים במראה.' };
  }
  return { id: 'step', icon: '👣', tone: 'info', title: `הצעד של שבוע ${week}`, text: steps[week - 1] ?? steps[steps.length - 1] };
}

/** The adjustment table, with the row that matches right now. */
export const RULES: { when: string; then: string; id: string }[] = [
  { id: 'slow', when: 'המשקל לא זז 2–3 שבועות (במסה)', then: 'מוסיפים 150 קק״ל ביום' },
  { id: 'ok', when: 'זז בקצב המתוכנן ומתחזק', then: 'ממשיכים בדיוק ככה' },
  { id: 'fast', when: 'עולה מהר מדי והבטן גדלה', then: 'מורידים 100–150 קק״ל ביום' },
  { id: 'recomp', when: 'המשקל יציב, מתחזק והמותניים יורדים', then: 'מצוין — לא משנים כלום' },
  { id: 'tired', when: 'עייף והביצועים יורדים', then: 'בודקים שינה ואוכל; שבוע קל באימונים' },
];
