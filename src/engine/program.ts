// "I have my own program": the person's own days, exercises, sets and rep ranges — typed in or pasted from anywhere
// (a coach's PDF, WhatsApp, notes) — run by the app with the same logging and double progression as built workouts.
import { EXERCISES, EX_BY_ID } from '../content/exercises';
import type { Exercise } from '../content/types';
import type { Plan as WorkoutPlan, Profile, Session, SetLog } from './model';
import { nextTarget } from './progression';

export interface ProgramItem { exerciseId: string; sets: number; repLo: number; repHi: number; /** The line as the person wrote it. */ raw?: string }
export interface ProgramDay { name: string; /** 0 = Sunday … 6 = Saturday, when the day is tied to a weekday. */ weekday?: number; items: ProgramItem[] }
export interface Program { name: string; days: ProgramDay[]; active: boolean; created: number }

export const WEEKDAYS_HE = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];

/* ─────────── matching a written exercise name to the app's exercises ─────────── */

const norm = (s: string) => s
  .replace(/[\u0591-\u05C7]/g, '')            // niqqud
  .replace(/[׳']/g, '').replace(/[״"]/g, '')
  .replace(/[()[\]{}.,:;!?|/\\*•·–—_-]/g, ' ')
  .replace(/\s+/g, ' ').trim().toLowerCase();

/** Hebrew one-letter prefixes (ב, ה, ל, ו, מ, ש) — "במכונה" and "מכונה" are the same word here. */
const stem = (w: string) => (w.length > 3 && /^[בהלומש]/.test(w) ? w.slice(1) : w);
const tokens = (s: string) => norm(s).split(' ').filter((w) => w.length > 1).map(stem);

/** How people (and coaches) actually write exercise names → the app's exercise. Longest phrase wins. */
const SYNONYMS: [RegExp, string][] = [
  [/פשיט\S* מרפק\S* (?:ב)?חבל|יד אחורית (?:ב)?חבל|פושדאון|push ?down/, 'pushdown'],
  [/יד אחורית (?:ב)?כבל מעל|פשיט\S* מעל (?:ה)?ראש (?:ב)?כבל|overhead (?:cable )?ext/, 'cableOverheadExt'],
  [/יד אחורית (?:ב)?משקול\S* מעל|פשיט\S* מרפק\S* מעל (?:ה)?ראש/, 'dbOverheadExt'],
  [/יד אחורית (?:ב)?כבל|פשיט\S* מרפק\S* (?:ב)?כבל|tricep pushdown/, 'pushdown'],
  [/לחיצה צרפתית|skull ?crusher/, 'dbSkullcrusher'],
  [/יד קדמית (?:ב)?מכונה|כפיפ\S* מרפק\S* (?:ב)?מכונה/, 'machineBicepsCurl'],
  [/יד קדמית (?:ב)?כבל|כפיפ\S* מרפק\S* (?:ב)?כבל/, 'cableCurl'],
  [/יד קדמית (?:ב)?מוט|כפיפ\S* מרפק\S* (?:ב)?מוט|barbell curl/, 'bbCurl'],
  [/פטיש|hammer/, 'hammerCurl'],
  [/ספסל כומר|preacher/, 'preacherCurl'],
  [/יד קדמית|כפיפ\S* מרפק\S*|bicep curl|^curls?$/, 'dbCurl'],
  [/לחיצת חזה (?:ב)?שיפוע (?:חיובי )?(?:ב)?מוט|incline (?:barbell )?bench/, 'inclineBench'],
  [/לחיצת חזה (?:ב)?שיפוע|שיפוע חיובי|incline (?:db |dumbbell )?press/, 'inclineDbPress'],
  [/לחיצת חזה (?:ב)?מכונה|chest press machine/, 'machineChestPress'],
  [/לחיצת חזה (?:ב)?משקול|db bench|dumbbell bench/, 'dbBenchPress'],
  [/לחיצת חזה צרה|close grip bench/, 'closeBench'],
  [/לחיצת חזה|בנץ ?פרס|bench ?press/, 'benchPress'],
  [/פרפר (?:חזה )?(?:ב)?מכונה|פק ?דק|pec ?deck/, 'pecDeckFly'],
  [/פרפר (?:ב)?כבל|קרוס ?אובר|cable fly|crossover/, 'cableFly'],
  [/פרפר הפוך (?:ב)?מכונה|reverse pec/, 'reversePecDeck'],
  [/פרפר הפוך|reverse fly/, 'reverseFly'],
  [/פרפר (?:ב)?משקול|db fly|dumbbell fly/, 'dbFlyBench'],
  [/פולי עליון (?:ב)?אחיזה צרה|close grip pulldown/, 'closePulldown'],
  [/פולי עליון|משיכ\S* פולי|lat ?pull ?down|pulldown/, 'latPulldown'],
  [/מתח (?:ב)?עזר|assisted pull/, 'assistedPullup'],
  [/מתח (?:ב)?אחיזה הפוכה|chin ?up/, 'chinup'],
  [/^מתח$|^מתחים$|pull ?ups?$/, 'pullup'],
  [/חתירה (?:ב)?מכונה|t-?bar|machine row/, 'machineRow'],
  [/חתירה (?:ב)?כבל|חתירה (?:ב)?ישיבה|seated (?:cable )?row/, 'cableRow'],
  [/חתירה (?:ב)?מוט|barbell row|bent over row/, 'bbRow'],
  [/חתירה (?:ב)?יד אחת|one arm row|db row/, 'dbRow'],
  [/חתירה אנכית|upright row/, 'dbUprightRow'],
  [/פייס ?פול|face ?pull/, 'facePull'],
  [/לחיצת כתפיים (?:ב)?מכונה|shoulder press machine/, 'machineShoulderPress'],
  [/לחיצת כתפיים (?:ב)?מוט|לחיצה צבאית|military|ohp/, 'bbOhp'],
  [/לחיצת כתפיים|shoulder press/, 'dbOhp'],
  [/הרחק\S* (?:כתפיים )?(?:ל)?צד\S* (?:ב)?כבל|cable lateral/, 'cableLateral'],
  [/הרחק\S* (?:כתפיים )?(?:ל)?צד\S* (?:ב)?מכונה/, 'machineLateral'],
  [/הרחק\S* (?:כתפיים )?(?:ל)?צד|lateral raise|side raise/, 'lateralRaise'],
  [/הרחקה קדמית|front raise/, 'frontRaise'],
  [/משיכת כתפיים|shrug/, 'dbShrug'],
  [/האק ?סקוואט|hack/, 'hackSquat'],
  [/סקוואט (?:ב)?סמית|smith squat/, 'smithSquat'],
  [/סקוואט גביע|goblet/, 'gobletSquat'],
  [/(?:סקוואט )?בולגרי|bulgarian/, 'bulgarian'],
  [/^סקוואט|squat/, 'squat'],
  [/לחיצת רגליים|leg ?press/, 'legPress'],
  [/פשיטת ברכיים|leg ?extension/, 'legExtension'],
  [/כפיפת ברכיים|leg ?curl|hamstring curl/, 'legCurl'],
  [/דדליפט רומני (?:ב)?משקול|db rdl/, 'dbRdl'],
  [/דדליפט רומני|rdl|romanian/, 'bbRdl'],
  [/מכרעים|לאנג'?ים|lunges?/, 'dbLunge'],
  [/הרמת אגן|היפ ?תראסט|hip ?thrust/, 'hipThrust'],
  [/גשר ישבן|glute bridge/, 'gluteBridge'],
  [/תאומים (?:ב)?ישיבה|seated calf/, 'seatedCalfRaise'],
  [/תאומים|הרמ\S* עקבים|calf/, 'machineCalfRaise'],
  [/הרחקת ירכיים|abduct/, 'hipAbduction'],
  [/קירוב ירכיים|adduct/, 'hipAdduction'],
  [/כפיפות בטן (?:ב)?כבל|cable crunch/, 'cableCrunch'],
  [/כפיפות בטן (?:ב)?מכונה|ab machine/, 'absMachine'],
  [/הרמת רגליים (?:ב)?תלי|hanging leg/, 'hangingLegRaise'],
  [/הרמת ברכיים (?:ב)?תלי|hanging knee/, 'hangingKneeRaise'],
  [/גלגלת בטן|ab ?roll/, 'abRollout'],
  [/כפיפות בטן|crunch/, 'crunch'],
  [/פשיטת גב|היפראקסטנשן|back extension|hyperextension/, 'backExtension'],
  [/מקבילים (?:ב)?עזר|assisted dip/, 'assistedDip'],
  [/מקבילים|dips?$/, 'dips'],
  [/שכיבות סמיכה|push ?ups?/, 'pushup'],
  [/פול ?אובר|pullover/, 'dbPullover'],
  [/סווינג|swing/, 'kbSwing'],
];

const EX_TOKENS = EXERCISES.map((e) => ({ id: e.id, t: tokens(e.he) }));

/** Best matches for a written name: exact phrases first, then shared words with the app's names. */
export function matchExercise(name: string): { id: string | null; candidates: string[] } {
  const n = norm(name);
  if (!n) return { id: null, candidates: [] };
  const hit = SYNONYMS.find(([rx]) => rx.test(n));
  const q = tokens(name);
  const scored = EX_TOKENS.map(({ id, t }) => {
    const shared = q.filter((w) => t.some((x) => x === w || (w.length >= 4 && (x.startsWith(w) || w.startsWith(x))))).length;
    return { id, s: shared / Math.max(q.length, t.length) + shared * 0.05 };
  }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
  const candidates = [...new Set([...(hit ? [hit[1]] : []), ...scored.slice(0, 6).map((x) => x.id)])].slice(0, 6);
  if (hit) return { id: hit[1], candidates };
  return { id: scored[0] && scored[0].s >= 0.5 ? scored[0].id : null, candidates };
}

/* ─────────── reading a pasted program ─────────── */

export interface ParsedItem { raw: string; name: string; exerciseId: string | null; candidates: string[]; sets: number; repLo: number; repHi: number }
export interface ParsedDay { name: string; weekday?: number; items: ParsedItem[] }

const DAY_RX = /^(?:[^\p{L}\d]*)(?:יום|אימון|day|workout)\s+([\p{L}\d׳']+)/iu;
const LETTER_DAYS: Record<string, number> = { א: 0, ב: 1, ג: 2, ד: 3, ה: 4, ו: 5, ש: 6 };

function weekdayOf(word: string): number | undefined {
  const w = word.replace(/[׳']/g, '');
  const i = WEEKDAYS_HE.indexOf(w);
  if (i >= 0) return i;
  if (w.length === 1 && w in LETTER_DAYS) return LETTER_DAYS[w];
  return undefined;
}

/** Sets and reps written any common way: "4\t8 עד 12", "4x8-12", "3 סטים של 10", "3×12", "4 * 10-15". */
function setsReps(line: string): { sets: number; lo: number; hi: number; rest: string } | null {
  const l = line.replace(/[–—]/g, '-');
  const forms: [RegExp, (m: RegExpMatchArray) => [number, number, number]][] = [
    [/(\d{1,2})\s*(?:x|×|\*|סטים של|סטים|סט)\s*(\d{1,2})\s*(?:-|עד)\s*(\d{1,2})/i, (m) => [+m[1], +m[2], +m[3]]],
    [/(\d{1,2})\s*(?:x|×|\*|סטים של|סטים|סט)\s*(\d{1,2})/i, (m) => [+m[1], +m[2], +m[2]]],
    [/(\d{1,2})\s+(\d{1,2})\s*(?:-|עד)\s*(\d{1,2})(?:\s*חזרות)?\s*$/, (m) => [+m[1], +m[2], +m[3]]],
    [/(\d{1,2})\s+(\d{1,2})(?:\s*חזרות)?\s*$/, (m) => [+m[1], +m[2], +m[2]]],
  ];
  for (const [rx, f] of forms) {
    const m = l.match(rx);
    if (!m) continue;
    const [sets, a, b] = f(m);
    const lo = Math.min(a, b), hi = Math.max(a, b);
    if (sets < 1 || sets > 10 || lo < 1 || hi > 50) continue;
    return { sets, lo, hi, rest: l.slice(0, m.index).trim() };
  }
  return null;
}

/** Read a program pasted as text (tables, lists, WhatsApp). Lines that are not exercises are ignored. */
export function parseProgram(text: string): ParsedDay[] {
  const days: ParsedDay[] = [];
  let cur: ParsedDay | null = null;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/\t+/g, '  ').trim();
    if (!line) continue;
    const sr = setsReps(line);
    const d = !sr && line.match(DAY_RX);
    if (d) {
      const wd = weekdayOf(d[1]);
      cur = { name: line.replace(/^[^\p{L}\d]+/u, '').trim().slice(0, 30), weekday: wd, items: [] };
      days.push(cur);
      continue;
    }
    if (!sr) continue;
    const name = sr.rest.replace(/^\d+[.)]\s*/, '').replace(/[:\-–|]+$/, '').trim();
    if (!name || /^(תרגיל|exercise)$/i.test(name)) continue;
    if (!cur) { cur = { name: 'אימון A', items: [] }; days.push(cur); }
    const m = matchExercise(name);
    cur.items.push({ raw: rawLine.trim(), name, exerciseId: m.id, candidates: m.candidates, sets: sr.sets, repLo: sr.lo, repHi: sr.hi });
  }
  const kept = days.filter((x) => x.items.length);
  // days named only "A/B/C" or numbers get a clean name
  return kept.map((x, i) => ({ ...x, name: x.name || `אימון ${String.fromCharCode(65 + i)}` }));
}

export const toProgram = (days: ParsedDay[], name = 'התוכנית שלי'): Program => ({
  name, active: true, created: Date.now(),
  days: days.map((d) => ({ name: d.name, weekday: d.weekday, items: d.items.filter((i) => i.exerciseId).map((i) => ({ exerciseId: i.exerciseId!, sets: i.sets, repLo: i.repLo, repHi: i.repHi, raw: i.name || undefined })) })).filter((d) => d.items.length),
});

/* ─────────── running it ─────────── */

/** Which day is next: the day tied to today's weekday (today), else the nearest upcoming tied day (a rest day today),
 *  else — days without weekdays — the one after the last program day done (rotation). */
export function programNext(p: Program, sessions: Session[], now = Date.now()): { idx: number; when: 'today' | 'upcoming' | 'rotation' } {
  const wd = new Date(now).getDay();
  const tied = p.days.map((d, i) => ({ i, w: d.weekday })).filter((x) => x.w !== undefined) as { i: number; w: number }[];
  if (tied.length) {
    const t = tied.find((x) => x.w === wd);
    if (t) return { idx: t.i, when: 'today' };
    const next = [...tied].sort((a, b) => ((a.w - wd + 7) % 7) - ((b.w - wd + 7) % 7))[0];
    return { idx: next.i, when: 'upcoming' };
  }
  const last = [...sessions].filter((s) => s.programDay !== undefined && s.exercises.some((e) => e.sets.some((x) => x.done))).sort((a, b) => b.start - a.start)[0];
  return { idx: !last || last.programDay === undefined ? 0 : (last.programDay + 1) % p.days.length, when: 'rotation' };
}
export const programToday = (p: Program, sessions: Session[], now = Date.now()) => programNext(p, sessions, now).idx;

function history(sessions: Session[], id: string): SetLog[][] {
  return [...sessions].sort((a, b) => b.start - a.start).map((s) => s.exercises.filter((e) => e.exerciseId === id).flatMap((e) => e.sets)).filter((h) => h.length);
}

/** One program day as a workout: the person's sets and rep range, with double progression inside that range. */
export function programWorkout(p: Program, dayIdx: number, profile: Profile, sessions: Session[]): WorkoutPlan {
  const day = p.days[dayIdx];
  return {
    focus: [], programDay: dayIdx, programName: `${p.name} · ${day.name}`,
    items: day.items.filter((i) => EX_BY_ID[i.exerciseId]).map((i) => {
      const base: Exercise = EX_BY_ID[i.exerciseId];
      const ex: Exercise = { ...base, repRange: [i.repLo, i.repHi] };
      const place = base.places.includes('gym') ? 'gym' : 'home';
      return { exerciseId: i.exerciseId, sets: i.sets, range: [i.repLo, i.repHi] as [number, number], target: nextTarget(ex, history(sessions, i.exerciseId), { place, dumbbells: profile.dumbbells, known: profile.known[i.exerciseId] }) };
    }),
  };
}

/** Weekly direct sets per muscle in the program — to show what it covers and what it misses. */
export function programVolume(p: Program): Record<string, number> {
  const out: Record<string, number> = {};
  for (const d of p.days) for (const i of d.items) {
    const ex = EX_BY_ID[i.exerciseId]; if (!ex) continue;
    for (const m of ex.primary) out[m] = (out[m] ?? 0) + i.sets;
    for (const m of ex.secondary) out[m] = (out[m] ?? 0) + i.sets / 2;
  }
  return out;
}

/** Days read from a photo (names as written) → the same shape as pasted text, matched to the app's exercises. */
export function fromPhoto(days: { name: string; items: { name: string; sets: number; repLo: number; repHi: number }[] }[]): ParsedDay[] {
  return days.map((d, k) => {
    const m = d.name.match(DAY_RX);
    return {
      name: d.name.trim().slice(0, 30) || `אימון ${String.fromCharCode(65 + k)}`,
      weekday: m ? weekdayOf(m[1]) : undefined,
      items: d.items.map((i) => { const x = matchExercise(i.name); return { raw: i.name, name: i.name, exerciseId: x.id, candidates: x.candidates, sets: i.sets, repLo: i.repLo, repHi: i.repHi }; }),
    };
  }).filter((d) => d.items.length);
}
