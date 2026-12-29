/**
 * "זזתי היום": turns what a person writes or dictates about movement that wasn't a planned workout
 * ("3 סטים שכיבות 12, מתח 5 ו־5, הלכתי 40 דקות") into exercises, sets and activity minutes.
 * Pure and offline. Everything it returns is shown for review before it is saved.
 * No regex lookbehind here: older iPhones can't parse it and the whole app would fail to load.
 */
import { EX_BY_ID } from '../content/exercises';
import { CARDIO_BY_ID } from './cardio';
import { matchExercise } from './program';
import { type Session, type SessionExercise } from './model';

export interface MoveItem {
  type: 'move';
  exerciseId: string;
  /** Reps per set (seconds for holds). */
  sets: number[];
  weight?: number;
  /** The amount is the app's guess. */
  est?: boolean;
  /** Close alternatives, for one-tap correction. */
  swap: string[];
  /** The words fit more than one exercise, so ask. */
  ask?: boolean;
}
export interface ActItem { type: 'act'; kind: string; minutes: number; level: 1 | 2 | 3; est?: boolean }
export interface Parsed { items: (MoveItem | ActItem)[]; steps?: number; unknown: string[] }

/* ─────────── text → digits and plain separators ─────────── */

const UNITS: Record<string, number> = {
  אחד: 1, אחת: 1, שתיים: 2, שניים: 2, שתי: 2, שני: 2, שלוש: 3, שלושה: 3, שלושת: 3, ארבע: 4, ארבעה: 4, חמש: 5, חמישה: 5, חמשה: 5,
  ארבעת: 4, חמשת: 5, ששת: 6, שבעת: 7, שמונת: 8, תשעת: 9, עשרת: 10,
  שש: 6, שישה: 6, ששה: 6, שבע: 7, שבעה: 7, שמונה: 8, תשע: 9, תשעה: 9, עשר: 10, עשרה: 10,
};
const TEEN: Record<string, number> = { אחת: 11, אחד: 11, שתים: 12, שתיים: 12, שנים: 12, שלוש: 13, ארבע: 14, חמש: 15, שש: 16, שבע: 17, שמונה: 18, תשע: 19 };
const TENS: Record<string, number> = { עשרים: 20, שלושים: 30, ארבעים: 40, חמישים: 50, שישים: 60, ששים: 60, שבעים: 70, שמונים: 80, תשעים: 90 };

function wordsToDigits(words: string[]): string[] {
  const out: string[] = [];
  const bare = (w: string | undefined) => (w && w.length > 2 && w[0] === 'ו' && (w.slice(1) in UNITS || w.slice(1) in TENS) ? w.slice(1) : null);
  for (let i = 0; i < words.length; i++) {
    let w = words[i];
    if (words[i - 1] === 'יום') { out.push(w); continue; } // "יום שני" is Monday
    const v = bare(w);
    if (v) { out.push('ו'); w = v; }
    const next = words[i + 1];
    if (w in TEEN && (next === 'עשרה' || next === 'עשר')) { out.push(String(TEEN[w])); i++; continue; }
    if (w in TENS) {
      const u = bare(next);
      if (u && u in UNITS && UNITS[u] < 10) { out.push(String(TENS[w] + UNITS[u])); i++; } else out.push(String(TENS[w]));
      continue;
    }
    if (w === 'מאה') { out.push('100'); continue; }
    if (w === 'אלף') { const p = Number(out[out.length - 1]); if (p > 0 && p < 100) out[out.length - 1] = String(p * 1000); else out.push('1000'); continue; }
    if (w === 'אלפים') { const p = Number(out[out.length - 1]); if (p > 0 && p < 100) out[out.length - 1] = String(p * 1000); continue; }
    if (w === 'אלפיים') { out.push('2000'); continue; }
    if (w === 'פעמיים') { out.push('2', 'פעמים'); continue; }
    if (w === 'שעתיים') { out.push('2', 'שעות'); continue; }
    if (w in UNITS) { out.push(String(UNITS[w])); continue; }
    out.push(w);
  }
  return out;
}

/** " | " = a new statement; "," stays; numbers are digits; times are minutes or seconds. */
export function tidy(text: string): string {
  let s = ` ${text} `
    .replace(/[\u0591-\u05C7\u200e\u200f\u2066-\u2069]/g, (c) => (c === '\u05be' ? ' ' : ''))
    .replace(/[״"׳'`´’‘]/g, '')
    .replace(/(\d)[,](\d{3})(?!\d)/g, '$1$2')
    .replace(/(\d) ?[x×*X] ?(\d)/g, '$1 x $2')
    .replace(/(\d)\.(\d)/g, '$1_$2')
    .replace(/[.;:\n\r!?()]+/g, (m) => (m.includes(':') && m.length === 1 ? ' ' : ' | '))
    .replace(/_/g, '.')
    .replace(/(\d) ?[-–—/+] ?(?=\d)/g, '$1 - ')
    .replace(/ ו[-–— ]*(?=\d)/g, ' ו ')
    .replace(/[-–—/+]/g, (m, i: number, all: string) => (all[i - 1] === ' ' && /\d/.test(all[i - 2] ?? '') ? m : ' '))
    .replace(/,/g, ' , ')
    .replace(/(\d)([א-ת])/g, '$1 $2').replace(/([א-ת])(\d)/g, '$1 $2')
    .replace(/\s+/g, ' ').toLowerCase();
  s = ` ${wordsToDigits(s.trim().split(' ')).join(' ')} `;
  s = s
    .replace(/ (?:ועוד|עוד) (?=\d)/g, ' , ')
    .replace(/ (\d+) קומות /g, (_, n) => ` ${Math.max(1, Math.round(Number(n) / 3))} דקות `) // about 20 seconds a floor
    .replace(/ (?:ואז|אחר כך|ואחר כך|אחרי זה|ואחרי זה|אחרי כן|וגם|ועוד|בנוסף|אבל|עשיתי|ועשיתי) /g, ' | ')
    .replace(/ (?:3 רבעי שעה) /g, ' 45 דקות ')
    .replace(/ (?:ו)?(?:חצי שעה) /g, ' 30 דקות ').replace(/ רבע שעה /g, ' 15 דקות ')
    .replace(/ (\d+(?:\.\d+)?) שעות וחצי /g, (_, h) => ` ${Number(h) * 60 + 30} דקות `)
    .replace(/ (?:כ|ל)?(?:1 )?שעה וחצי /g, ' 90 דקות ').replace(/ (?:כ|ל)?(?:1 )?שעה ורבע /g, ' 75 דקות ')
    .replace(/ (\d+(?:\.\d+)?) שעות(?: ו (\d+)(?: דקות| דק))? /g, (_, h, m) => ` ${Math.round(Number(h) * 60) + Number(m ?? 0)} דקות `)
    .replace(/ (?:כ|ל|ב)?שעה(?: 1)?(?: ו (\d+)(?: דקות| דק)?)? /g, (_, m) => ` ${60 + Number(m ?? 0)} דקות `)
    .replace(/ דקה וחצי /g, ' 90 שניות ').replace(/ חצי דקה /g, ' 30 שניות ').replace(/ דקה /g, ' 1 דקות ');
  return s.replace(/\s+/g, ' ');
}

/* ─────────── what counts as a mention ─────────── */

type Hit = { at: number; end: number; ex?: string; act?: string; grip?: 'pullup' | 'chinup' };
// `(?= )` keeps the trailing space so neighbouring matches still see a word boundary
const P = '(?: |^)(?:ו|ה|ב|ל|של )?';
const rx = (body: string) => new RegExp(`${P}(?:${body})(?= )`, 'g');
const DEFS: { rx: RegExp; ex?: string; act?: string; grip?: 'pullup' | 'chinup' }[] = [
  { rx: rx('שכיבות? (?:ה)?(?:סמיכה|שמיכה|צמיחה|סמיכות|שמיכות|תמיכה)|שכיבות|שכיבה|פוש ?אפים|פושאפס|פוש ?אפס?|push ?ups?'), ex: 'pushup' },
  { rx: rx('הרמות? רגליים (?:ישרות )?(?:בתלייה|בתליה|על (?:ה)?מתח|במתח)|הרמות? ברכיים (?:בתלייה|בתליה|על (?:ה)?מתח|במתח)'), ex: 'hangingLegRaise' },
  { rx: rx('הרמות? רגליים'), ex: 'lyingLegRaise' },
  { rx: rx('מתחים|מתח|פול ?אפים|פול ?אפס?|pull ?ups?'), ex: 'pullup' },
  { rx: rx('צין ?אפס?|צין ?אפס?|chin ?ups?'), ex: 'chinup' },
  { rx: rx('(?:באופן |אחיזה |באחיזה |צורה |בצורה )?(?:קדמית?|רחבה?|רגילה?)'), grip: 'pullup' },
  { rx: rx('(?:באופן |אחיזה |באחיזה |צורה |בצורה )?(?:אחורית?|הפוכה?|הפוך|סופינציה|תחתית|תחתונה)'), grip: 'chinup' },
  { rx: rx('(?:תרגיל )?(?:יד|ידיים|זרוע) (?:אחורית|אחוריות)|טרייספס|טריצפס|טריספס|triceps?'), ex: 'chairDips' },
  { rx: rx('(?:יד|ידיים) (?:קדמית|קדמיות)|כפיפות? מרפקי?ם?|בייספס|biceps?'), ex: 'dbCurl' },
  { rx: rx('מקבילים|דיפים|דיפס|dips?'), ex: 'barDips' },
  { rx: rx('כפיפות? בטן|סיט ?אפס?|בטן|קראנצ(?:ים)?|sit ?ups?|crunch(?:es)?'), ex: 'crunch' },
  { rx: rx('פלאנק|פלנק|קרש|plank'), ex: 'plank' },
  { rx: rx('ישיבת קיר|ישיבה על (?:ה)?קיר|כיסא קיר|wall ?sit'), ex: 'wallSit' },
  { rx: rx('תלייה|תליה|נתליתי|נתלתי'), ex: 'deadHang' },
  { rx: rx('סקוואטים|סקוואט|סקווטים|סקווט|סקואטים|סקואט|squats?'), ex: 'bwSquat' },
  { rx: rx('מכרעים|לאנגים|לאנג|לנגים|lunges?'), ex: 'bwLunge' },
  { rx: rx('ברפיז|ברפי|ברפים|burpees?'), ex: 'burpee' },
  { rx: rx('(?:הרמות? )?(?:עקבים|תאומים)'), ex: 'singleCalfRaise' },
  { rx: rx('גשר(?: ישבן)?|הרמות? אגן'), ex: 'gluteBridge' },
  { rx: rx('חתירה הפוכה'), ex: 'invertedRow' },
  { rx: rx('(?:מכונת|מכשיר) חתירה'), act: 'rower' },
  { rx: rx('הליכון|מסילה'), act: 'treadmillWalk' },
  { rx: rx('הלכתי|הולך|הולכת|הליכות|הליכה|צעדתי|צעידה|סיבוב ברגל|ברגל'), act: 'walk' },
  { rx: rx('רצתי|ריצות|ריצה|ריצת|ג׳?וגינג|גוגינג'), act: 'run' },
  { rx: rx('אופניים נייחים|אופני כושר'), act: 'bike' },
  { rx: rx('ספינינג'), act: 'spin' },
  { rx: rx('אופניים|רכבתי|רכיבה'), act: 'cycle' },
  { rx: rx('אליפטיקל'), act: 'elliptical' },
  { rx: rx('שחיתי|שחייה|שחיה|בריכה'), act: 'swim' },
  { rx: rx('מדרגות'), act: 'climb' },
  { rx: rx('כדורגל|כדורסל|קט ?רגל'), act: 'ball' },
  { rx: rx('טניס|פאדל|פדל'), act: 'racket' },
  { rx: rx('רקדתי|ריקודים|ריקוד|זומבה'), act: 'dance' },
  { rx: rx('יוגה|פילאטיס|מתיחות'), act: 'yoga' },
  { rx: rx('טיול|טיילתי|מסלול'), act: 'hike' },
  { rx: rx('(?:קפצתי |קפיצות |קפיצה )?(?:ב|על )?חבל|דילגתי'), act: 'jumpRope' },
];
/** Words that belong to another activity and must not turn into an extra one ("הלכתי ברגל", "טיול אופניים"). */
const SAME: Record<string, string[]> = { walk: ['hike', 'climb', 'treadmillWalk'], hike: ['walk', 'cycle'], cycle: ['hike'], run: ['treadmillWalk'], treadmillWalk: ['walk', 'run'] };

const PUSH = ['pushup', 'pushupDecline', 'pushupIncline', 'pushupKnee', 'diamondPushup', 'pikePushup'];
const SWAPS: string[][] = [
  PUSH, ['pullup', 'chinup', 'pullupNegative', 'bandAssistedPullup'], ['chairDips', 'barDips', 'diamondPushup', 'dbOverheadExt', 'bandOverheadTri'],
  ['bwSquat', 'gobletSquat', 'bwLunge', 'stepUp'], ['bwLunge', 'dbLunge', 'bulgarian'], ['crunch', 'lyingLegRaise', 'deadBug', 'plank'],
  ['hangingLegRaise', 'hangingKneeRaise'], ['dbCurl', 'hammerCurl'],
];
export const swapsOf = (id: string) => (SWAPS.find((g) => g.includes(id)) ?? []).filter((x) => x !== id && EX_BY_ID[x]);

/** Narrow a mention by the words around it: which push-up, which dips. */
function refine(id: string, near: string): { id: string; ask?: boolean } {
  const has = (r: RegExp) => r.test(near);
  const seat = has(/כיסא|כסא|ספסל|ספה|מדרגה|שולחן|אדן|ארגז/);
  if (id === 'pushup') {
    if (has(/ברכיים/)) return { id: 'pushupKnee' };
    if (has(/יהלום|צרות|צרה|צמוד/)) return { id: 'diamondPushup' };
    if (has(/פייק/)) return { id: 'pikePushup' };
    if (has(/ידיים (?:על|מוגבה|למעלה)|ידיים ב?(?:כיסא|ספסל)/)) return { id: 'pushupIncline' };
    if (has(/רגליים (?:על|מוגבה|למעלה|מורמ)|רגליים ב?(?:כיסא|ספסל)|שיפוע שלילי/)) return { id: 'pushupDecline' };
    if (seat || has(/מוגבה|בהגבהה|שיפוע/)) return { id: 'pushupDecline', ask: true };
  }
  if (id === 'chairDips') {
    if (has(/גומי/)) return { id: 'bandOverheadTri' };
    if (has(/משקולת|משקולות|קג|קילו /)) return { id: 'dbOverheadExt' };
  }
  if (id === 'barDips' && seat) return { id: 'chairDips' };
  if (id === 'bwSquat') { if (has(/משקולת|משקולות|קג|קילו |גביע/)) return { id: 'gobletSquat' }; if (has(/בולגרי/)) return { id: 'bulgarian' }; }
  if (id === 'bwLunge' && has(/משקולת|משקולות|קג|קילו /)) return { id: 'dbLunge' };
  if (id === 'hangingLegRaise' && has(/ברכיים/)) return { id: 'hangingKneeRaise' };
  if (id === 'pullup') { if (has(/גומי/)) return { id: 'bandAssistedPullup' }; if (has(/שלילי|ירידה איטית/)) return { id: 'pullupNegative' }; }
  if (id === 'dbCurl' && has(/פטיש/)) return { id: 'hammerCurl' };
  return { id };
}

/* ─────────── amounts ─────────── */

interface Amount { sets: number[]; weight?: number; minutes?: number; seconds?: number; km?: number; steps?: number; setCount?: number }

export function amount(region: string): Amount {
  const out: Amount = { sets: [] };
  let s = ` ${region.replace(/[|,]/g, ' , ')} `.replace(/\s+/g, ' ');
  const take = (r: RegExp, f: (m: RegExpMatchArray) => void) => { s = s.replace(r, (...m) => { f(m as unknown as RegExpMatchArray); return ' '; }); };
  take(/ (\d+(?:\.\d+)?) (?:קמ|קילומטר(?:ים)?|km) /g, (m) => { out.km = (out.km ?? 0) + Number(m[1]); });
  take(/ (\d+) צעדים /g, (m) => { out.steps = (out.steps ?? 0) + Number(m[1]); });
  take(/ (?:עם |של |ב)?(\d+(?:\.\d+)?) (?:קג|קילו(?:גרם)?|kg) /g, (m) => { out.weight = Number(m[1]); });
  take(/ (\d+(?:\.\d+)?) (?:דקות|דק|min) /g, (m) => { out.minutes = (out.minutes ?? 0) + Number(m[1]); });
  take(/ (\d+) (?:שניות|שנ|שניה|שנייה) /g, (m) => { out.seconds = Number(m[1]); });
  // "10 - 12" is a range (keep the low end); "10 - 8 - 6" or "5 - 5" is a list
  s = s.replace(/ (\d+(?: - \d+)+) /g, (_, g: string) => { const n = g.split(' - ').map(Number); return n.length === 2 && n[1] > n[0] && n[1] - n[0] <= 5 ? ` ${n[0]} ` : ` ${n.join(' , ')} `; });
  const list: number[] = [];
  const many = (n: number, reps: number) => { for (let i = 0; i < Math.min(n, 20); i++) list.push(reps); };
  take(/ (\d+) (?:x|על|כפול) (\d+) /g, (m) => { const a = Number(m[1]), b = Number(m[2]); if (a > 6 && b <= 6) many(b, a); else many(a, b); });
  take(/ (\d+) פעמים (?=[^\d]*$)/g, (m) => { const n = Number(m[1]); if (n > 6 || out.setCount) list.push(n); else out.setCount = n; });
  take(/ (\d+) (?:סטים|סט|סבבים|סיבובים|סבב|פעמים|sets?)(?: (?:של|x|על|כל|פעם|,))* (\d+)(?=((?: (?:,|ו) \d+(?! (?:סטים|סט|סבבים|פעמים)))*) )/g, (m) => {
    const n = Number(m[1]); const more = (m[3].match(/\d+/g) ?? []).length;
    if (more && more + 1 === n) list.push(Number(m[2])); else many(n, Number(m[2]));
  });
  take(/ (\d+) (?:סטים|סבבים|סיבובים|סט|סבב|פעמים|sets?) /g, (m) => { out.setCount = Number(m[1]); });
  for (const m of s.match(/\d+(?:\.\d+)?/g) ?? []) { const n = Number(m); if (Number.isInteger(n) && n > 0 && n <= 500) list.push(n); }
  if (out.setCount && list.length === 1) { const r = list[0]; list.length = 0; many(out.setCount, r); }
  out.sets = list.slice(0, 20);
  return out;
}

const hasNum = (s: string) => /\d/.test(s);

/** One huge number ("100 שכיבות היום") was surely not one set: split it so it doesn't become a false record. */
function split(total: number, typical: number): number[] {
  const per = Math.max(8, Math.min(20, typical));
  const n = Math.min(12, Math.ceil(total / per));
  return Array.from({ length: n }, (_, i) => Math.floor(total / n) + (i < total % n ? 1 : 0));
}

const PACE: Record<string, number> = { walk: 5, run: 9, cycle: 18, swim: 2, hike: 4, treadmillWalk: 5, treadmillRun: 9, bike: 20, rower: 9 };

/**
 * @param typical usual reps for an exercise (from the person's own history), used only when no amount was given
 */
export function parseMoves(text: string, typical: (id: string) => number = (id) => EX_BY_ID[id]?.repRange[0] ?? 10): Parsed {
  const s = tidy(text);
  const raw: Hit[] = [];
  for (const d of DEFS) for (const m of s.matchAll(d.rx)) raw.push({ at: m.index!, end: m.index! + m[0].length, ex: d.ex, act: d.act, grip: d.grip });
  // earliest first, longest wins, no overlaps; a bare grip word only means something next to pull-ups
  raw.sort((a, b) => a.at - b.at || Number(!!a.grip) - Number(!!b.grip) || b.end - a.end);
  const hits: (Hit & { gripped?: boolean })[] = [];
  let edge = 0;
  for (const h of raw) {
    if (h.at < edge) continue;
    const prev = hits[hits.length - 1];
    if (h.grip) {
      if (!prev || (prev.ex !== 'pullup' && prev.ex !== 'chinup')) continue;
      if (!prev.gripped) { prev.ex = h.grip; prev.gripped = true; prev.end = Math.max(prev.end, hasNum(s.slice(prev.end, h.at)) ? prev.end : h.end); edge = h.end; continue; }
      hits.push({ ...h, ex: h.grip, gripped: true }); edge = h.end; continue;
    }
    if (h.act && prev?.act && !s.slice(prev.end, h.at).includes('|') && (h.act === prev.act || SAME[prev.act]?.includes(h.act)) && !(hasNum(s.slice(prev.end, h.at)))) {
      // the same outing described twice: keep the more specific word
      if (prev.act === 'walk' || (prev.act === 'run' && h.act === 'treadmillWalk')) prev.act = prev.act === 'run' ? 'treadmillRun' : h.act;
      else if (prev.act === 'hike' && h.act === 'cycle') prev.act = 'cycle';
      prev.end = h.end; edge = h.end; continue;
    }
    hits.push(h); edge = h.end;
  }

  // which side of each name its numbers are on
  const lead = hits.length ? s.slice(0, hits[0].at) : '';
  const numberFirst = hits.length > 0 && hasNum(lead.slice(lead.lastIndexOf('|') + 1));
  const pre = hits.map(() => ''), post = hits.map(() => '');
  if (hits.length) pre[0] = lead.slice(lead.lastIndexOf('|') + 1);
  const strays: string[] = hits.length ? lead.split('|').slice(0, -1) : s.split('|');
  hits.forEach((h, i) => {
    const next = hits[i + 1];
    const gap = s.slice(h.end, next ? next.at + 1 : s.length);
    if (!next) { const parts = gap.split('|'); post[i] = parts[0]; strays.push(...parts.slice(1)); return; }
    const hard = gap.lastIndexOf('|');
    if (hard >= 0) { const parts = gap.split('|'); post[i] = parts[0]; pre[i + 1] = parts[parts.length - 1]; strays.push(...parts.slice(1, -1)); return; }
    if (!hasNum(gap)) { post[i] = gap; return; }
    const mine = pre[i] && hasNum(pre[i]) ? amount(pre[i]) : null;
    const full = !!mine && (mine.sets.length > 0 || !!mine.minutes || !!mine.km || !!mine.seconds || !!mine.steps);
    const cut = Math.max(gap.lastIndexOf(' ,'), gap.lastIndexOf(' ו '));
    const tail = cut >= 0 ? gap.slice(cut + 2) : '';
    const after = s.slice(next.end, hits[i + 2] ? hits[i + 2].at + 1 : s.length).split('|')[0];
    const nextServed = hasNum(after.split(',')[0]);
    if (/\d+ (?:סטים|סט|סבבים) (?:של )?(?:ה)?$/.test(gap.trimEnd() + ' ') || / \d+ (?:סטים|סט|סבבים)(?: של)?(?: \d+)? $/.test(gap)) {
      const m = gap.match(/ \d+ (?:סטים|סט|סבבים)(?: של)?(?: \d+)? $/); const at = m ? m.index! : 0; post[i] = gap.slice(0, at); pre[i + 1] = gap.slice(at); return;
    }
    if (full) { pre[i + 1] = gap; return; }
    if (cut >= 0 && hasNum(tail) && !(nextServed && !numberFirst)) { post[i] = gap.slice(0, cut); pre[i + 1] = tail; return; }
    if (numberFirst && mine && !full && cut < 0) { post[i] = gap; return; }
    post[i] = gap;
  });

  const out: Parsed = { items: [], unknown: [] };
  hits.forEach((h, i) => {
    const region = `${pre[i]} ${post[i]}`;
    // "לא הלכתי", "בלי ריצה"
    if (/(?: |^)(?:לא|בלי|ולא)(?: [א-ת]+){0,2} ?$/.test(pre[i].trimEnd()) || / (?:לא|בלי|ולא)$/.test(s.slice(0, h.at + 1).trimEnd())) return;
    const a = amount(region);
    const little = / קצת | טיפה | כמה /.test(` ${region} `);
    if (h.act) {
      if (a.steps && ['walk', 'hike', 'run'].includes(h.act) && !a.minutes && !a.km) { out.steps = (out.steps ?? 0) + a.steps; return; }
      if (a.steps) out.steps = (out.steps ?? 0) + a.steps;
      const known = a.minutes ?? (a.km ? Math.round((a.km / (PACE[h.act] ?? 5)) * 60) : a.sets.length === 1 && a.sets[0] >= 5 && a.sets[0] <= 300 ? a.sets[0] : undefined);
      // "הלכתי לישון", "הלכתי לעבודה": going somewhere, not a walk
      if (known === undefined && h.act === 'walk' && /^ ל[א-ת]+/.test(post[i]) && !/ברגל|הרבה/.test(s.slice(h.at) + region)) return;
      const near = ` ${region} `;
      const level: 1 | 2 | 3 = / (?:ב)?(?:עלייה|עליה|עליות|הר|קשה|חזק|אינטרוולים|אינטרוול|ספרינטים) /.test(near) ? 3 : / (?:ב)?(?:מהיר|מהירה|מהר|נמרצת|נמרץ|זריז|זריזה) /.test(near) ? 2 : / (?:רגוע|רגועה|קל|קלה|לאט|איטי|איטית) /.test(near) ? 1 : h.act === 'walk' || h.act === 'yoga' ? 1 : 2;
      out.items.push({ type: 'act', kind: h.act, minutes: Math.min(600, known ?? (little ? 15 : 30)), level, ...(known === undefined ? { est: true } : {}) });
      return;
    }
    const { id, ask } = refine(h.ex!, ` ${s.slice(h.at, h.end)} ${region} `);
    const ex = EX_BY_ID[id];
    if (!ex) return;
    const usual = Math.max(1, Math.round(typical(id)));
    let sets = a.sets, est = false;
    if (ex.hold) {
      const sec = a.seconds ?? (a.minutes ? Math.round(a.minutes * 60) : undefined);
      if (sec) sets = Array.from({ length: Math.min(a.setCount ?? (a.sets.length === 1 && a.sets[0] <= 6 ? a.sets[0] : 1), 20) }, () => sec);
    }
    if (!sets.length) { sets = Array.from({ length: Math.min(a.setCount ?? 2, 20) }, () => usual); est = true; }
    else if (!ex.hold && sets.length === 1 && sets[0] > 40) { sets = split(sets[0], usual); est = true; }
    out.items.push({ type: 'move', exerciseId: id, sets, weight: a.weight, swap: swapsOf(id), ...(est ? { est } : {}), ...(ask ? { ask } : {}) });
  });

  // whatever had numbers but no known name: try the full exercise list, otherwise say so
  for (const part of strays.flatMap((x) => (hasNum(x) ? x.split(',').reduce<string[]>((acc, p) => { if (/[א-ת]{2}/.test(p) || !acc.length) acc.push(p); else acc[acc.length - 1] += `,${p}`; return acc; }, []) : []))) {
    const a = amount(part);
    if (a.steps) { out.steps = (out.steps ?? 0) + a.steps; continue; }
    const name = part.replace(/\d+(?:\.\d+)?/g, ' ').replace(/ (?:סטים|סט|של|חזרות|x|קג|קילו|עם|ו|על|פעמים|דקות) /g, ' ').replace(/[,|-]/g, ' ').replace(/\s+/g, ' ').trim();
    if (name.length < 3) continue;
    const m = matchExercise(name);
    if (m.id && a.sets.length) out.items.push({ type: 'move', exerciseId: m.id, sets: a.sets, weight: a.weight, swap: m.candidates.filter((x) => x !== m.id).slice(0, 4) });
    else out.unknown.push(part.replace(/\s+/g, ' ').trim());
  }
  out.items = mergeItems(out.items);
  return out;
}

/** The same exercise twice in one telling is one exercise with more sets. */
export function mergeItems(items: Parsed['items']): Parsed['items'] {
  const out: Parsed['items'] = [];
  for (const it of items) {
    const same = out.find((o) => (o.type === 'move' && it.type === 'move' ? o.exerciseId === it.exerciseId && o.weight === it.weight && !!o.est === !!it.est : false)) as MoveItem | undefined;
    if (same && it.type === 'move') same.sets = [...same.sets, ...it.sets].slice(0, 30); else out.push(it.type === 'move' ? { ...it, sets: [...it.sets] } : { ...it });
  }
  return out;
}

/* ─────────── saving ─────────── */

export const toExercises = (items: MoveItem[]): SessionExercise[] => items.filter((i) => i.sets.some((r) => r > 0)).map((i) => ({
  exerciseId: i.exerciseId, ...(i.est ? { est: true } : {}),
  sets: i.sets.filter((r) => r > 0).map((reps) => ({ reps, done: true, ...(i.weight ? { weight: i.weight } : {}) })),
}));

/** One loose session a day: a second log adds to the first, so scattered sets add up to what they are. */
export function addLoose(sessions: Session[], at: number, exercises: SessionExercise[], id: string): Session {
  const day = new Date(at).toDateString();
  const old = sessions.find((s) => s.loose && new Date(s.start).toDateString() === day);
  if (!old) return { id, start: at, place: 'home', loose: true, exercises };
  const merged = old.exercises.map((e) => ({ ...e, sets: [...e.sets] }));
  for (const e of exercises) {
    const same = merged.find((m) => m.exerciseId === e.exerciseId && !!m.est === !!e.est);
    if (same) same.sets.push(...e.sets); else merged.push(e);
  }
  return { ...old, start: Math.max(old.start, at), exercises: merged };
}

/** Rough length of the strength part, for apps that insist on a duration: about 2 minutes a set with rest. */
export const looseMinutes = (sets: number) => Math.max(1, Math.round(sets * 2));
export const actName = (k: string) => CARDIO_BY_ID[k]?.he ?? k;
