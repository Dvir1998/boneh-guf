// The camera coach: turns pose landmarks (MediaPipe, 33 points) into reps, green/red body segments and spoken cues.
// Angles come from the 3D world landmarks (metres, hip-centred), so they hold up when the camera is not perfectly
// square to the body; visibility and drawing use the image landmarks. Everything here is pure and testable.

export interface P { x: number; y: number; z: number; visibility?: number }
export interface PoseFrame {
  img: P[]; world: P[]; t: number; /** video width ÷ height */ aspect: number;
  /** brightness of the picture (0–255) and its contrast (standard deviation), measured by the camera screen */
  light?: { mean: number; std: number };
  /** how far the phone is tilted sideways, degrees (when the phone reports it) */
  roll?: number;
}

// MediaPipe pose landmark indices
export const L = { nose: 0, lSh: 11, rSh: 12, lEl: 13, rEl: 14, lWr: 15, rWr: 16, lHip: 23, rHip: 24, lKn: 25, rKn: 26, lAn: 27, rAn: 28 } as const;
type Side = 'L' | 'R';
const J = (s: Side) => (s === 'L'
  ? { sh: L.lSh, el: L.lEl, wr: L.lWr, hip: L.lHip, kn: L.lKn, an: L.lAn }
  : { sh: L.rSh, el: L.rEl, wr: L.rWr, hip: L.rHip, kn: L.rKn, an: L.rAn });

/* ---------- geometry ---------- */
const sub = (a: P, b: P) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => a.x * b.x + a.y * b.y + a.z * b.z;
const len = (a: { x: number; y: number; z: number }) => Math.hypot(a.x, a.y, a.z) || 1e-9;
/** Angle at b, in degrees, between b→a and b→c. */
export function angle(a: P, b: P, c: P): number {
  const u = sub(a, b), v = sub(c, b);
  return (Math.acos(Math.max(-1, Math.min(1, dot(u, v) / (len(u) * len(v))))) * 180) / Math.PI;
}
const mid = (a: P, b: P): P => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });
/** Angle of the vector from→to away from straight up (world y points down). 0 = vertical. */
export function fromVertical(from: P, to: P): number {
  const v = sub(to, from);
  return (Math.acos(Math.max(-1, Math.min(1, -v.y / len(v)))) * 180) / Math.PI;
}
const vis = (p?: P) => (p?.visibility ?? 1);

/* ---------- exercise specs ---------- */
export type View = 'side' | 'front' | 'any';
interface Ctx { w: P[]; img: P[]; aspect: number; s: Side; view: 'side' | 'front'; /** trunk tilt change from the person's own standing posture (degrees) */ dTrunk: number; /** the person's own upright, in the picture: unit vector hips → shoulders */ up?: V2 }
interface V2 { x: number; y: number }
/** Where the body should be, drawn over the live picture: the joint to move, its right place, and the limb as it should look. */
export interface Guide { joint: number; to: V2; /** the corrected limb: landmarks, with 'T' standing for the right place */ path: (number | 'T')[]; /** a fault to fix now, or a depth to reach */ kind: 'fix' | 'reach' }
type GuideOf = (c: Ctx) => Omit<Guide, 'kind'> | null;
interface Check {
  id: string;
  cue: string;
  /** Segments (landmark pairs) painted red while this is wrong. */
  segs: (s: Side) => [number, number][];
  /** True while the form is wrong (checked every frame, debounced). */
  live?: (c: Ctx) => boolean;
  /** The right place for the part that is wrong. */
  guide?: GuideOf;
}
interface EndCheck { cue: string; bad: (r: RepStats) => boolean }
export interface RepStats { min: number; max: number; ms: number; trunkMin: number; trunkMax: number; /** the spec's own extra measure */ mMin: number; mMax: number }
export interface FormSpec {
  id: string; he: string; view: View; setup: string;
  /** 'each' = arms counted separately (alternating curls); 'best' = the clearer side; 'both' = sides averaged. */
  sides: 'each' | 'best' | 'both';
  need: (s: Side) => number[];
  primary: (c: Ctx) => number;
  /** An extra measure tracked over each rep (e.g. how high the wrist got). */
  metric?: (c: Ctx) => number;
  /** Rest and work zones of the primary angle: a rep is rest → work → rest. */
  rest: number; work: number; restIsHigh: boolean;
  checks: Check[];
  end: EndCheck[];
  /** Segments drawn for this exercise. */
  draw: (s: Side) => [number, number][];
}

const arm = (s: Side): [number, number][] => { const j = J(s); return [[j.sh, j.el], [j.el, j.wr]]; };
const torso = (s: Side): [number, number][] => { const j = J(s); return [[j.sh, j.hip]]; };
const leg = (s: Side): [number, number][] => { const j = J(s); return [[j.hip, j.kn], [j.kn, j.an]]; };
const trunk = (c: Ctx) => fromVertical(mid(c.w[L.lHip], c.w[L.rHip]), mid(c.w[L.lSh], c.w[L.rSh]));
/** Elbow angle. The 3D estimate is unsure when the forearm points at the camera (a curl seen from the front), but
 *  the picture is not: the wrist rising past the elbow is plain to see. Take the more bent of the two, as long as
 *  the forearm is long enough in the picture to trust its direction. */
const elbowAng = (c: Ctx) => {
  const j = J(c.s);
  const a3 = angle(c.w[j.sh], c.w[j.el], c.w[j.wr]);
  const px = (p: P) => ({ x: p.x * c.aspect, y: p.y, z: 0 });
  const sh = px(c.img[j.sh]), el = px(c.img[j.el]), wr = px(c.img[j.wr]);
  const upper = Math.hypot(sh.x - el.x, sh.y - el.y), fore = Math.hypot(wr.x - el.x, wr.y - el.y);
  if (fore < upper * 0.35) return a3;
  return Math.min(a3, angle(sh, el, wr));
};
const abduction = (c: Ctx) => { const j = J(c.s); return angle(c.w[j.hip], c.w[j.sh], c.w[j.el]); };
const kneeAng = (c: Ctx) => { const j = J(c.s); return angle(c.w[j.hip], c.w[j.kn], c.w[j.an]); };
const hipAng = (c: Ctx) => { const j = J(c.s); return angle(c.w[j.sh], c.w[j.hip], c.w[j.kn]); };
const upperArmFromVertical = (c: Ctx) => { const j = J(c.s); return fromVertical(c.w[j.sh], c.w[j.el]); };

/* ---------- the right place for a joint, in the picture ---------- */
const px2 = (c: Ctx, i: number): V2 => ({ x: c.img[i].x * c.aspect, y: c.img[i].y });
const back = (c: Ctx, p: V2): V2 => ({ x: p.x / c.aspect, y: p.y });
const unit = (a: V2, b: V2): V2 => { const d = Math.hypot(b.x - a.x, b.y - a.y) || 1e-6; return { x: (b.x - a.x) / d, y: (b.y - a.y) / d }; };
const gap = (a: V2, b: V2) => Math.hypot(b.x - a.x, b.y - a.y);
const go = (a: V2, d: V2, l: number): V2 => ({ x: a.x + d.x * l, y: a.y + d.y * l });
const turn = (d: V2, deg: number): V2 => { const r = (deg * Math.PI) / 180; return { x: d.x * Math.cos(r) - d.y * Math.sin(r), y: d.x * Math.sin(r) + d.y * Math.cos(r) }; };
/** back to the person's own upright; `allow` = how far the exercise itself lets the trunk lean */
const trunkBack = (allow = 0): GuideOf => (c) => {
  const j = J(c.s), hip = px2(c, j.hip), sh = px2(c, j.sh), now = unit(hip, sh), up = c.up ?? { x: 0, y: -1 };
  const side = Math.sign(up.x * now.y - up.y * now.x) || 1;
  return { joint: j.sh, to: back(c, go(hip, allow ? turn(up, side * allow) : up, gap(hip, sh))), path: [j.hip, 'T'] };
};
/** the elbow next to the ribs: the upper arm along the trunk */
const elbowIn: GuideOf = (c) => { const j = J(c.s), sh = px2(c, j.sh); return { joint: j.el, to: back(c, go(sh, unit(sh, px2(c, j.hip)), gap(sh, px2(c, j.el)))), path: [j.sh, 'T'] }; };
/** the hip on the straight line from shoulder to ankle */
const hipInLine: GuideOf = (c) => {
  const j = J(c.s), sh = px2(c, j.sh), an = px2(c, j.an), hip = px2(c, j.hip), d = unit(sh, an), l = (hip.x - sh.x) * d.x + (hip.y - sh.y) * d.y;
  return { joint: j.hip, to: back(c, go(sh, d, l)), path: [j.sh, 'T', j.an] };
};

const CURL: FormSpec = {
  id: 'curl', he: 'כפיפת מרפקים', view: 'any', sides: 'each',
  setup: 'עמוד מול המצלמה או בצד, 2–3 מטר ממנה, שיראו אותך מהראש עד הברכיים.',
  need: (s) => { const j = J(s); return [j.sh, j.el, j.wr, j.hip]; },
  primary: elbowAng, rest: 140, work: 70, restIsHigh: true,
  // wrist below the shoulder, in upper-arm lengths (picture): ~1.9 arm down, ~0.3 at a full curl — readable from any side
  metric: (c) => { const j = J(c.s), sh = c.img[j.sh], el = c.img[j.el], wr = c.img[j.wr]; return (wr.y - sh.y) / (Math.hypot((el.x - sh.x) * c.aspect, el.y - sh.y) || 1e-6); },
  checks: [
    { id: 'elbowFwd', cue: 'המרפק בורח קדימה — הצמד אותו לגוף', segs: (s) => [[J(s).sh, J(s).el]], live: (c) => abduction(c) > 55, guide: elbowIn },
    { id: 'swing', cue: 'בלי להתנדנד עם הגב — רק המרפק זז', segs: torso, live: (c) => c.dTrunk > 15, guide: trunkBack() },
  ],
  end: [
    { cue: 'עלה עד הסוף — כווץ את היד למעלה', bad: (r) => r.mMin > 0.75 },
    { cue: 'ישר את היד כמעט עד הסוף למטה', bad: (r) => r.max < 128 },
    { cue: 'לאט יותר, במיוחד בירידה', bad: (r) => r.ms < 1100 },
  ],
  draw: (s) => [...arm(s), ...torso(s)],
};

const SQUAT: FormSpec = {
  id: 'squat', he: 'סקוואט', view: 'any', sides: 'both',
  setup: 'הצב את הטלפון בצד, בגובה המותניים, 2–3 מטר ממך — שיראו את כל הגוף כולל כפות הרגליים.',
  need: (s) => { const j = J(s); return [j.sh, j.hip, j.kn, j.an]; },
  primary: kneeAng, rest: 155, work: 118, restIsHigh: true,
  checks: [
    { id: 'chest', cue: 'חזה למעלה, גב ישר', segs: torso, live: (c) => c.dTrunk > 52, guide: trunkBack(36) },
    {
      id: 'valgus', cue: 'דחוף את הברכיים החוצה, בכיוון האצבעות', segs: (s) => [[J(s).hip, J(s).kn], [J(s).kn, J(s).an]],
      live: (c) => {
        if (c.view !== 'front') return false;
        const kn = Math.abs(c.img[L.lKn].x - c.img[L.rKn].x), an = Math.abs(c.img[L.lAn].x - c.img[L.rAn].x);
        return kneeAng(c) < 140 && an > 0.05 && kn < an * 0.75;
      },
      guide: (c) => { const j = J(c.s); return { joint: j.kn, to: { x: c.img[j.an].x + Math.sign(c.img[j.an].x - (c.img[L.lAn].x + c.img[L.rAn].x) / 2) * 0.01, y: c.img[j.kn].y }, path: [j.hip, 'T', j.an] }; },
    },
  ],
  end: [
    { cue: 'רד עמוק יותר — עד שהירך מקבילה לרצפה', bad: (r) => r.min > 100 },
    { cue: 'קום עד הסוף, ישר את הברכיים', bad: (r) => r.max < 150 },
    { cue: 'לאט יותר בירידה — שליטה', bad: (r) => r.ms < 1300 },
  ],
  draw: (s) => [...leg(s), ...torso(s)],
};

const PUSHUP: FormSpec = {
  id: 'pushup', he: 'שכיבות סמיכה', view: 'side', sides: 'best',
  setup: 'הנח את הטלפון על הרצפה בצד שלך, 1.5–2 מטר ממך, שיראו אותך מהראש עד הקרסוליים.',
  need: (s) => { const j = J(s); return [j.sh, j.el, j.wr, j.hip, j.an]; },
  primary: elbowAng, rest: 150, work: 110, restIsHigh: true,
  checks: [
    {
      id: 'sag', cue: 'הדק בטן — האגן נופל', segs: (s) => [[J(s).sh, J(s).hip], [J(s).hip, J(s).an]],
      live: (c) => { const j = J(c.s); return angle(c.w[j.sh], c.w[j.hip], c.w[j.an]) < 150 && hipBelowLine(c); }, guide: hipInLine,
    },
    {
      id: 'pike', cue: 'האגן גבוה מדי — יישר את הגוף לקו אחד', segs: (s) => [[J(s).sh, J(s).hip], [J(s).hip, J(s).an]],
      live: (c) => { const j = J(c.s); return angle(c.w[j.sh], c.w[j.hip], c.w[j.an]) < 140 && !hipBelowLine(c); }, guide: hipInLine,
    },
  ],
  end: [
    { cue: 'רד נמוך יותר — חזה קרוב לרצפה', bad: (r) => r.min > 100 },
    { cue: 'ישר את הידיים עד הסוף למעלה', bad: (r) => r.max < 138 },
  ],
  draw: (s) => [...arm(s), [J(s).sh, J(s).hip], [J(s).hip, J(s).an]],
};
/** Is the hip below the straight line from shoulder to ankle (in the picture)? */
function hipBelowLine(c: Ctx): boolean {
  const j = J(c.s), sh = c.img[j.sh], hip = c.img[j.hip], an = c.img[j.an];
  const t = (hip.x - sh.x) / ((an.x - sh.x) || 1e-6);
  return hip.y > sh.y + t * (an.y - sh.y);
}

const LATERAL: FormSpec = {
  id: 'lateral', he: 'הרחקה לצדדים', view: 'front', sides: 'each',
  setup: 'עמוד מול המצלמה, 2–3 מטר ממנה, שיראו אותך מהראש עד הברכיים.',
  need: (s) => { const j = J(s); return [j.sh, j.el, j.wr, j.hip]; },
  primary: abduction, rest: 30, work: 70, restIsHigh: false,
  checks: [
    { id: 'tooHigh', cue: 'עד גובה הכתפיים, לא מעל', segs: (s) => [[J(s).sh, J(s).el]], live: (c) => abduction(c) > 135,
      guide: (c) => { const j = J(c.s), sh = px2(c, j.sh), el = px2(c, j.el), l = gap(sh, el); const out = Math.sign(el.x - sh.x) || Math.sign(sh.x - px2(c, L.nose).x) || 1; return { joint: j.el, to: back(c, { x: sh.x + out * l * 0.99, y: sh.y + l * 0.1 }), path: [j.sh, 'T'] }; } },
    { id: 'swing', cue: 'בלי תנופה מהגב — הידיים עושות את העבודה', segs: torso, live: (c) => c.dTrunk > 14, guide: trunkBack() },
  ],
  end: [
    { cue: 'הרם עד גובה הכתפיים', bad: (r) => r.max < 68 },
    { cue: 'לאט יותר — שתי שניות בירידה', bad: (r) => r.ms < 1100 },
  ],
  draw: (s) => [...arm(s), ...torso(s)],
};

const PRESS: FormSpec = {
  id: 'press', he: 'לחיצת כתפיים', view: 'front', sides: 'each',
  setup: 'עמוד או שב מול המצלמה, 2–3 מטר ממנה, שיראו אותך מהראש עד המותניים וגם את הידיים למעלה.',
  need: (s) => { const j = J(s); return [j.sh, j.el, j.wr, j.hip]; },
  primary: elbowAng, rest: 105, work: 150, restIsHigh: false,
  checks: [
    { id: 'arch', cue: 'בלי להתקמר אחורה — בטן אסופה', segs: torso, live: (c) => c.dTrunk > 15, guide: trunkBack() },
  ],
  end: [
    { cue: 'ישר את הידיים עד הסוף למעלה', bad: (r) => r.max < 142 },
    { cue: 'רד עד גובה הכתפיים', bad: (r) => r.min > 105 },
  ],
  draw: (s) => [...arm(s), ...torso(s)],
};

const ROW: FormSpec = {
  id: 'row', he: 'חתירה', view: 'side', sides: 'best',
  setup: 'הצב את הטלפון בצד, בגובה המותניים, 2–3 מטר ממך — שיראו את הגוף והיד שמושכת.',
  need: (s) => { const j = J(s); return [j.sh, j.el, j.wr, j.hip]; },
  primary: elbowAng, rest: 140, work: 105, restIsHigh: true,
  checks: [
    { id: 'upright', cue: 'התכופף קדימה יותר — גב כמעט מקביל לרצפה', segs: torso, live: (c) => trunk(c) < 22,
      guide: (c) => { const j = J(c.s), hip = px2(c, j.hip), sh = px2(c, j.sh), face = Math.sign(c.img[L.nose].x - c.img[j.sh].x) || 1; const r = (58 * Math.PI) / 180; return { joint: j.sh, to: back(c, go(hip, { x: face * Math.sin(r), y: -Math.cos(r) }, gap(hip, sh))), path: [j.hip, 'T'] }; } },
  ],
  end: [
    { cue: 'משוך את המרפק גבוה יותר, צמוד לגוף', bad: (r) => r.min > 102 },
    { cue: 'בלי להרים את הגוף — רק היד מושכת', bad: (r) => r.trunkMax - r.trunkMin > 22 },
    { cue: 'שחרר את היד עד הסוף למטה', bad: (r) => r.max < 138 },
  ],
  draw: (s) => [...arm(s), ...torso(s)],
};

const OVERHEAD_EXT: FormSpec = {
  id: 'overheadExt', he: 'פשיטת מרפקים מעל הראש', view: 'any', sides: 'best',
  setup: 'עמוד בצד למצלמה, 2–3 מטר ממנה, שיראו אותך מהראש עד המותניים וגם את המשקולת למעלה.',
  need: (s) => { const j = J(s); return [j.sh, j.el, j.wr, j.hip]; },
  primary: elbowAng, rest: 145, work: 85, restIsHigh: true,
  checks: [
    { id: 'elbowsMove', cue: 'המרפקים זזים — כוון אותם לתקרה', segs: (s) => [[J(s).sh, J(s).el]], live: (c) => upperArmFromVertical(c) > 45,
      guide: (c) => { const j = J(c.s), sh = px2(c, j.sh); return { joint: j.el, to: back(c, go(sh, unit(px2(c, j.hip), sh), gap(sh, px2(c, j.el)))), path: [j.sh, 'T'] }; } },
  ],
  end: [
    { cue: 'ישר את הידיים עד הסוף למעלה', bad: (r) => r.max < 138 },
    { cue: 'רד עמוק יותר מאחורי הראש', bad: (r) => r.min > 92 },
  ],
  draw: (s) => [...arm(s), ...torso(s)],
};

const RDL: FormSpec = {
  id: 'rdl', he: 'דדליפט רומני', view: 'side', sides: 'best',
  setup: 'הצב את הטלפון בצד, בגובה המותניים, 2–3 מטר ממך — שיראו את כל הגוף.',
  need: (s) => { const j = J(s); return [j.sh, j.hip, j.kn, j.an]; },
  primary: hipAng, rest: 148, work: 125, restIsHigh: true,
  checks: [
    { id: 'squatting', cue: 'ברכיים כמעט ישרות — זה לא סקוואט, הישבן הולך אחורה', segs: leg, live: (c) => kneeAng(c) < 110,
      guide: (c) => { const j = J(c.s), h = px2(c, j.hip), a = px2(c, j.an), k = px2(c, j.kn), m = { x: (h.x + a.x) / 2, y: (h.y + a.y) / 2 }; return { joint: j.kn, to: back(c, { x: m.x + (k.x - m.x) * 0.3, y: m.y + (k.y - m.y) * 0.3 }), path: [j.hip, 'T', j.an] }; } },
  ],
  end: [
    { cue: 'רד נמוך יותר — ישבן אחורה עד שמרגישים מתיחה', bad: (r) => r.min > 118 },
    { cue: 'סיים כל חזרה בעמידה מלאה, ישבן מכווץ', bad: (r) => r.max < 140 },
  ],
  draw: (s) => [...leg(s), ...torso(s)],
};

const clone = (base: FormSpec, patch: Partial<FormSpec>): FormSpec => ({ ...base, ...patch });
const SIDE_ON = 'הצב את הטלפון בצד, 1.5–2.5 מטר ממך, בגובה המותניים — שיראו את הכתף, המרפק והיד שעובדים.';

const CURL_SUPPORTED: FormSpec = clone(CURL, {
  id: 'curlSupported', setup: 'הצב את הטלפון בצד, 1.5–2 מטר ממך — שיראו את הכתף, המרפק וכף היד.', metric: undefined, checks: [],
  end: [
    { cue: 'עלה עד הסוף — כווץ את היד למעלה', bad: (r) => r.min > 75 },
    { cue: 'ישר את היד כמעט עד הסוף', bad: (r) => r.max < 128 },
    { cue: 'לאט יותר, במיוחד בירידה', bad: (r) => r.ms < 1100 },
  ],
});
const CHEST_PRESS: FormSpec = {
  id: 'chestPress', he: 'לחיצת חזה', view: 'side', sides: 'best', setup: SIDE_ON,
  need: (s) => { const j = J(s); return [j.sh, j.el, j.wr]; },
  primary: elbowAng, rest: 150, work: 100, restIsHigh: true, checks: [],
  end: [
    { cue: 'רד עד הסוף — המרפקים מעט מתחת לקו הגוף', bad: (r) => r.min > 108 },
    { cue: 'ישר את הידיים עד הסוף', bad: (r) => r.max < 138 },
    { cue: 'לאט יותר בירידה — שתי שניות', bad: (r) => r.ms < 1000 },
  ],
  draw: (s) => [...arm(s), ...torso(s)],
};
const ELBOW_PRESS: FormSpec = clone(CHEST_PRESS, { id: 'elbowPress', he: 'לחיצה' });
// the floor stops the elbows: only the lockout is judged
const FLOOR_PRESS: FormSpec = clone(CHEST_PRESS, { id: 'floorPress', he: 'לחיצת רצפה', end: [{ cue: 'ישר את הידיים עד הסוף', bad: (r) => r.max < 138 }] });
const PULLDOWN: FormSpec = {
  id: 'pulldown', he: 'משיכה מלמעלה', view: 'front', sides: 'both',
  setup: 'הצב את הטלפון מולך, 2–3 מטר, שיראו אותך מהידיים למעלה ועד המותניים.',
  need: (s) => { const j = J(s); return [j.sh, j.el, j.wr]; },
  primary: elbowAng, rest: 135, work: 100, restIsHigh: true,
  checks: [{ id: 'leanBack', cue: 'בלי להישען אחורה — רק נטייה קלה', segs: torso, live: (c) => c.dTrunk > 30, guide: trunkBack(8) }],
  end: [
    { cue: 'משוך עד הסוף — מרפקים למטה, ליד הגוף', bad: (r) => r.min > 85 },
    { cue: 'ישר את הידיים למעלה בכל חזרה', bad: (r) => r.max < 130 },
    { cue: 'לאט יותר בעלייה — שליטה', bad: (r) => r.ms < 900 },
  ],
  draw: (s) => [...arm(s), ...torso(s)],
};
const SEATED_ROW: FormSpec = {
  id: 'seatedRow', he: 'חתירה', view: 'side', sides: 'best', setup: SIDE_ON,
  need: (s) => { const j = J(s); return [j.sh, j.el, j.wr, j.hip]; },
  primary: elbowAng, rest: 140, work: 100, restIsHigh: true,
  checks: [{ id: 'swing', cue: 'בלי להתנדנד עם הגוף — הגב יציב, הידיים מושכות', segs: torso, live: (c) => c.dTrunk > 18, guide: trunkBack() }],
  end: [
    { cue: 'משוך עד הבטן — מרפקים אחורה', bad: (r) => r.min > 105 },
    { cue: 'שחרר את הידיים קדימה עד הסוף', bad: (r) => r.max < 135 },
  ],
  draw: (s) => [...arm(s), ...torso(s)],
};
const PUSHDOWN: FormSpec = {
  id: 'pushdown', he: 'פשיטת מרפקים', view: 'side', sides: 'best', setup: SIDE_ON,
  need: (s) => { const j = J(s); return [j.sh, j.el, j.wr]; },
  primary: elbowAng, rest: 100, work: 150, restIsHigh: false,
  checks: [{ id: 'elbowsMove', cue: 'המרפקים צמודים לגוף — רק האמה זזה', segs: (s) => [[J(s).sh, J(s).el]], live: (c) => { const j = J(c.s); return 180 - fromVertical(c.w[j.sh], c.w[j.el]) > 32; }, guide: elbowIn }],
  end: [{ cue: 'ישר את הידיים עד הסוף למטה', bad: (r) => r.max < 145 }],
  draw: (s) => [...arm(s), ...torso(s)],
};
const frontKnee = (c: Ctx) => {
  const kl = angle(c.w[L.lHip], c.w[L.lKn], c.w[L.lAn]), kr = angle(c.w[L.rHip], c.w[L.rKn], c.w[L.rAn]);
  // rear foot up on a bench (Bulgarian): judge the knee over the foot on the floor; otherwise the more bent knee
  const dy = c.img[L.lAn].y - c.img[L.rAn].y;
  return Math.abs(dy) > 0.06 ? (dy > 0 ? kl : kr) : Math.min(kl, kr);
};
const LUNGE: FormSpec = {
  id: 'lunge', he: 'מכרעים', view: 'side', sides: 'best',
  setup: 'הצב את הטלפון בצד, 2–3 מטר ממך, בגובה המותניים — שיראו את כל הגוף כולל כפות הרגליים.',
  need: (s) => { const j = J(s); return [j.sh, j.hip, j.kn, j.an]; },
  primary: frontKnee, rest: 138, work: 112, restIsHigh: true,
  checks: [{ id: 'chest', cue: 'גב זקוף — חזה למעלה', segs: torso, live: (c) => c.dTrunk > 35, guide: trunkBack(8) }],
  end: [{ cue: 'רד עמוק יותר — הברך האחורית קרוב לרצפה', bad: (r) => r.min > 108 }],
  draw: (s) => [...leg(s), ...torso(s)],
};
const LEG_PRESS: FormSpec = {
  id: 'legPress', he: 'לחיצת רגליים', view: 'side', sides: 'best',
  setup: 'הצב את הטלפון בצד המכונה, 1.5–2.5 מטר — שיראו ירך, ברך וקרסול.',
  need: (s) => { const j = J(s); return [j.hip, j.kn, j.an]; },
  primary: kneeAng, rest: 118, work: 92, restIsHigh: true, checks: [],
  end: [
    { cue: 'רד עמוק יותר — ברכיים לכיוון החזה', bad: (r) => r.min > 90 },
    { cue: 'ישר כמעט עד הסוף — בלי לנעול את הברכיים', bad: (r) => r.max < 125 },
    { cue: 'לאט יותר בירידה', bad: (r) => r.ms < 1100 },
  ],
  draw: (s) => [...leg(s), ...torso(s)],
};
const LEG_EXT: FormSpec = {
  id: 'legExt', he: 'פשיטת ברכיים', view: 'side', sides: 'best', setup: 'הצב את הטלפון בצד המכונה, 1.5–2 מטר — שיראו ירך, ברך וקרסול.',
  need: (s) => { const j = J(s); return [j.hip, j.kn, j.an]; },
  primary: kneeAng, rest: 120, work: 138, restIsHigh: false, checks: [],
  end: [{ cue: 'ישר את הרגל עד הסוף', bad: (r) => r.max < 132 }, { cue: 'לאט יותר — החזק רגע למעלה', bad: (r) => r.ms < 1100 }],
  draw: (s) => [...leg(s)],
};
const LEG_CURL: FormSpec = clone(LEG_EXT, {
  id: 'legCurl', he: 'כפיפת ברכיים', rest: 125, work: 100, restIsHigh: true,
  end: [{ cue: 'כופף עד הסוף', bad: (r) => r.min > 108 }, { cue: 'לאט יותר בחזרה', bad: (r) => r.ms < 800 }],
});
const HIP_THRUST: FormSpec = {
  id: 'hipThrust', he: 'הרמת אגן', view: 'side', sides: 'best', setup: 'הצב את הטלפון בצד, על הרצפה, 1.5–2 מטר — שיראו כתף, אגן וברך.',
  need: (s) => { const j = J(s); return [j.sh, j.hip, j.kn]; },
  primary: hipAng, rest: 152, work: 160, restIsHigh: false, checks: [],
  end: [{ cue: 'דחוף את האגן עד הסוף — קו ישר מהברכיים לכתפיים', bad: (r) => r.max < 158 }, { cue: 'החזק רגע למעלה וכווץ את הישבן', bad: (r) => r.ms < 900 }],
  draw: (s) => [[J(s).sh, J(s).hip], [J(s).hip, J(s).kn], [J(s).kn, J(s).an]],
};
const DIPS: FormSpec = clone(CHEST_PRESS, {
  id: 'dips', he: 'מקבילים', rest: 128, work: 105,
  end: [{ cue: 'רד עד שהמרפקים בזווית ישרה', bad: (r) => r.min > 102 }, { cue: 'ישר את הידיים עד הסוף למעלה', bad: (r) => r.max < 125 }],
});
const FRONT_RAISE: FormSpec = clone(LATERAL, {
  id: 'frontRaise', he: 'הרחקה קדמית', view: 'side', sides: 'best', setup: SIDE_ON,
});
// one leg goes back and the standing knee bends a little: no knee rule, a lower standing angle
const RDL_SINGLE: FormSpec = clone(RDL, { id: 'rdlSingle', he: 'דדליפט רומני ברגל אחת', rest: 140, checks: [], end: [{ cue: 'רד נמוך יותר — הגוף והרגל האחורית כמעט מקבילים לרצפה', bad: (r) => r.min > 118 }] });
const SKULL: FormSpec = clone(OVERHEAD_EXT, { id: 'skull', he: 'לחיצה צרפתית', view: 'side', checks: [], setup: SIDE_ON });

export const SPECS: Record<string, FormSpec> = {
  curl: CURL, squat: SQUAT, pushup: PUSHUP, lateral: LATERAL, press: PRESS, row: ROW, overheadExt: OVERHEAD_EXT, rdl: RDL,
  curlSupported: CURL_SUPPORTED, chestPress: CHEST_PRESS, elbowPress: ELBOW_PRESS, pulldown: PULLDOWN, seatedRow: SEATED_ROW, pushdown: PUSHDOWN,
  lunge: LUNGE, legPress: LEG_PRESS, floorPress: FLOOR_PRESS, rdlSingle: RDL_SINGLE, legExt: LEG_EXT, legCurl: LEG_CURL, hipThrust: HIP_THRUST, dips: DIPS, frontRaise: FRONT_RAISE, skull: SKULL,
};

/** Which camera-coach spec fits an exercise of the app. */
const BY_EXERCISE: Record<string, string> = {
  dbCurl: 'curl', hammerCurl: 'curl', bbCurl: 'curl', cableCurl: 'curl',
  preacherCurl: 'curlSupported', inclineCurl: 'curlSupported', concentrationCurl: 'curlSupported', machineBicepsCurl: 'curlSupported',
  gobletSquat: 'squat', squat: 'squat', kbGoblet: 'squat', smithSquat: 'squat', hackSquat: 'squat',
  pushup: 'pushup', diamondPushup: 'pushup', pushupDecline: 'pushup', pushupArcher: 'pushup', trxPushup: 'pushup',
  benchPress: 'chestPress', dbBenchPress: 'chestPress', inclineDbPress: 'chestPress', inclineBench: 'chestPress', smithIncline: 'chestPress',
  closeBench: 'chestPress', dbFloorPress: 'floorPress', machineChestPress: 'chestPress',
  pikePushup: 'elbowPress', pikePushupElevated: 'elbowPress',
  lateralRaise: 'lateral', bandLateral: 'lateral', cableLateral: 'lateral', machineLateral: 'lateral', leanLateral: 'lateral',
  frontRaise: 'frontRaise',
  dbOhp: 'press', bbOhp: 'press', bandShoulderPress: 'press', machineShoulderPress: 'press', kbPress: 'press',
  dbRow: 'row', dbBentRow: 'row', bbRow: 'row', kbRow: 'row', rearDeltRow: 'row',
  cableRow: 'seatedRow', machineRow: 'seatedRow', trxRow: 'seatedRow',
  latPulldown: 'pulldown', closePulldown: 'pulldown', assistedPullup: 'pulldown', pullup: 'pulldown', chinup: 'pulldown', bandAssistedPullup: 'pulldown', pullupNegative: 'pulldown',
  dbOverheadExt: 'overheadExt', bandOverheadTri: 'overheadExt', kbOverheadTri: 'overheadExt', cableOverheadExt: 'overheadExt',
  pushdown: 'pushdown',
  dips: 'dips', chairDips: 'dips', barDips: 'dips', assistedDip: 'dips',
  dbLunge: 'lunge', bulgarian: 'lunge', stepUp: 'lunge',
  legPress: 'legPress', legExtension: 'legExt', legCurl: 'legCurl',
  hipThrust: 'hipThrust', dbHipThrust: 'hipThrust', gluteBridge: 'hipThrust',
  dbRdl: 'rdl', bbRdl: 'rdl', singleLegRdl: 'rdlSingle', kbSingleLegRdl: 'rdlSingle', backExtension: 'rdl', bandGoodMorning: 'rdl',
};
export const specFor = (exerciseId: string): FormSpec | undefined => SPECS[BY_EXERCISE[exerciseId]];

/* ---------- the coach ---------- */
export type SegState = 'good' | 'bad' | 'idle';
export interface CoachOut {
  status: 'noPerson' | 'partial' | 'wrongView' | 'lowQuality' | 'tracking';
  /** How far the coach trusts what it sees: judge = green/red and corrections; count = reps only; none = neither. */
  confidence?: 'judge' | 'count' | 'none';
  /** What stops it from judging (light, distance, shaking, tilted phone). */
  issue?: string;
  reps: number; repsL: number; repsR: number;
  segs: { a: number; b: number; state: SegState }[];
  /** A new thing to say (already throttled). */
  cue?: { text: string; kind: 'fix' | 'good' | 'rep' | 'setup'; /** the rep just counted, said before the words */ n?: number };
  /** What is wrong right now, for the screen. */
  now?: string;
  good: number; total: number;
  /** The primary angle per side, for tuning. */
  angles?: Partial<Record<'L' | 'R', number>>;
  /** Where the moving joint is between the rest and the work zone: 0 = rest, 1 = reached the depth that counts. */
  progress?: number;
  /** The side being followed (its joints get the angle arc). */
  side?: 'L' | 'R';
  /** Set on the frame a rep was counted. */
  rep?: RepRec;
  /** Where the coach's hand leads: the right place for the part that is wrong, or the depth to reach after a short rep. */
  guide?: Guide;
  /** Set on the frame a mistake of the last rep was put right: the cue that worked. */
  fixed?: string;
}

/** One counted rep, for the screen and the end-of-set card. */
export interface RepRec {
  n: number;
  /** null = counted but not judged (the picture wasn't good enough to judge) */
  clean: boolean | null;
  /** seconds, rest → rest */
  sec: number;
  /** how far into the range: 100 = exactly the depth that counts */
  depth: number;
}

/** What the end-of-set card shows. */
export interface SetSummary {
  reps: number; good: number; total: number;
  /** clean reps out of `reps` (each arm is judged on its own, so good/total can count arms, not reps) */
  clean: number | null;
  avgDepth: number | null; avgSec: number | null;
  topFix: string | null;
  /** reps that came back before reaching the depth that counts (not counted) */
  partials: number;
  /** mistakes that were put right during the set, by their cue */
  fixed?: string[];
}

/** Clean reps out of the reps counted: judged arms scaled to reps, so "2 reps · 2/2 clean", never "2 reps · 4/4". null = nothing judged. */
export const cleanReps = (reps: number, good: number, total: number): number | null => (total > 0 ? Math.min(reps, Math.round((reps * good) / total)) : null);

const PRAISE = ['מצוין, בדיוק ככה', 'טכניקה נקייה', 'יפה מאוד', 'ככה זה נראה', 'חזק ונקי'];
/** A word of praise that changes from one time to the next, never the same twice in a row. */
export const praiseFor = (n: number) => PRAISE[Math.floor(n / 3) % PRAISE.length];

/** 0 at the rest zone, 1 at the work zone, a little past 1 when going deeper. */
export function progressOf(a: number, sp: Pick<FormSpec, 'rest' | 'work' | 'restIsHigh'>): number {
  const span = sp.rest - sp.work;
  const p = span === 0 ? 0 : (sp.rest - a) / span;
  return Math.max(0, Math.min(1.25, p));
}

export function summarize(reps: number, good: number, total: number, recs: RepRec[], fixes: Map<string, number>, partials = 0): SetSummary {
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const d = avg(recs.map((r) => r.depth)), sc = avg(recs.map((r) => r.sec));
  let topFix: string | null = null, most = 0;
  for (const [k, v] of fixes) if (v > most) { most = v; topFix = k; }
  return { reps, good, total, clean: cleanReps(reps, good, total), avgDepth: d === null ? null : Math.round(d), avgSec: sc === null ? null : Math.round(sc * 10) / 10, topFix: most >= 2 ? topFix : null, partials };
}

/** After a rep that stopped short: where the moving part has to get to. Squats and lunges: the hips down to knee height.
 *  A limb seen from the side: the forearm (or shin) at the angle that counts. */
export function reachGuide(sp: FormSpec, c: Ctx, a: number): Omit<Guide, 'kind'> | null {
  const j = J(c.s);
  if (sp.id === 'squat' || sp.id === 'lunge') return c.img[j.hip].y < c.img[j.kn].y - 0.01 ? { joint: j.hip, to: { x: c.img[j.hip].x, y: c.img[j.kn].y }, path: ['T', j.kn] } : null;
  if (c.view !== 'side') return null;
  const [p, q] = sp.draw(c.s); if (!p || !q || p[1] !== q[0]) return null;
  const goal = sp.work + (sp.restIsHigh ? -12 : 8); // a little past the line that counts, so a clean rep is clearly in
  const A = px2(c, p[0]), B = px2(c, p[1]), C = px2(c, q[1]), u = unit(B, A), w = unit(B, C), cr = u.x * w.y - u.y * w.x;
  if (Math.abs(cr) < 0.2 || (sp.restIsHigh ? a <= goal : a >= goal)) return null; // straight arm: which way it bends isn't clear yet
  return { joint: q[1], to: back(c, go(B, turn(u, Math.sign(cr) * goal), gap(B, C))), path: [p[1], 'T'] };
}

interface SideState { phase: 'rest' | 'work'; stats: RepStats | null; started: number; reps: number; ema?: number; /** furthest point of the rest position before this rep */ peak?: number;
  /** the last turning point, which way it is going now, and the one before: for reps that never reach one of the ends */
  ext?: number; dir?: 1 | -1; turn?: number; misses?: number }

/** The words for a movement that keeps turning back too early: before the depth that counts ('short'), or before the start position ('ret'). */
export function missCue(sp: FormSpec, kind: 'short' | 'ret'): string {
  const ideal = { ms: 99999, trunkMin: 0, trunkMax: 0 }, far = 999;
  const r: RepStats = kind === 'short'
    ? { ...ideal, min: sp.restIsHigh ? sp.rest : -far, max: sp.restIsHigh ? far : sp.rest, mMin: far, mMax: far }
    : { ...ideal, min: sp.restIsHigh ? -far : sp.work, max: sp.restIsHigh ? sp.work : far, mMin: -far, mMax: -far };
  return sp.end.find((e) => e.bad(r))?.cue ?? PARTIAL;
}
const PARTIAL = 'חזרה חלקית — לא נספרה. תעשה טווח תנועה מלא';

export class FormCoach {
  private side: Record<Side, SideState> = { L: { phase: 'rest', stats: null, started: 0, reps: 0 }, R: { phase: 'rest', stats: null, started: 0, reps: 0 } };
  private bad = new Map<string, number>();
  private active = new Set<string>();
  private lastSaid = new Map<string, number>();
  private lastCueAt = -1e9;
  private reps = 0;
  private good = 0;
  private total = 0;
  private viewBad = 0;
  private missing = 0;
  private repFaults = new Set<string>();
  private trunkBase?: number;
  private bestSide?: Side;
  // trust: the picture's own steadiness, the body's size in it, light and phone tilt
  private prev: { x: number; y: number }[][] = [];
  private jit?: number;
  private size?: number;
  private level: 0 | 1 | 2 = 1;
  private pending = 0;
  private lastCount = -1e9;
  private recs: RepRec[] = [];
  private fixes = new Map<string, number>();

  constructor(readonly spec: FormSpec) {}

  private partials = 0;
  private upBase?: V2;
  private trunkDir?: { x: number; y: number; z: number };
  /** what was wrong in the last judged rep, and whether the last rep stopped short */
  private lastWrong: string | null = null;
  private stopped = false;
  private corrected: string[] = [];
  summary(): SetSummary { return { ...summarize(this.reps, this.good, this.total, this.recs, this.fixes, this.partials), fixed: [...this.corrected] }; }

  /** Say something — at most every 2.5 s, the same words at most every 7 s; fixes beat counting. */
  private say(text: string, kind: NonNullable<CoachOut['cue']>['kind'], t: number): CoachOut['cue'] {
    const gap = kind === 'rep' || kind === 'good' ? 900 : 2500;
    if (t - this.lastCueAt < gap) return undefined;
    if (kind !== 'rep' && t - (this.lastSaid.get(text) ?? -1e9) < 7000) return undefined;
    this.lastCueAt = t; this.lastSaid.set(text, t);
    if (kind === 'fix') this.fixes.set(text, (this.fixes.get(text) ?? 0) + 1);
    return { text, kind };
  }

  update(f: PoseFrame): CoachOut {
    const sp = this.spec, t = f.t;
    const base = { reps: this.reps, repsL: this.side.L.reps, repsR: this.side.R.reps, good: this.good, total: this.total };
    if (!f.img?.length || !f.world?.length) {
      this.missing++;
      return { ...base, status: 'noPerson', segs: [], cue: this.missing > 20 ? this.say('לא רואה אותך — היכנס לפריים, או התקרב קצת', 'setup', t) : undefined };
    }
    const seen = (s: Side) => sp.need(s).every((i) => vis(f.img[i]) >= 0.5);
    let sides: Side[] = (['L', 'R'] as Side[]).filter(seen);
    if (!sides.length) {
      this.missing++;
      return { ...base, status: 'partial', segs: [], cue: this.missing > 15 ? this.say(sp.view === 'side' || sp.id === 'squat' || sp.id === 'rdl' ? 'התרחק קצת — צריך לראות את כל הגוף' : 'התרחק קצת — צריך לראות את הידיים והמותניים', 'setup', t) : undefined };
    }
    this.missing = 0;
    if (sp.sides === 'best') {
      // keep following the same side: switching mid-set would split reps between two counters
      const score = (s: Side) => sp.need(s).reduce((a, i) => a + vis(f.img[i]), 0);
      if (sides.length === 2) { if (!this.bestSide) this.bestSide = score('L') >= score('R') ? 'L' : 'R'; sides = [this.bestSide]; }
      else if (!this.bestSide || !this.side[this.bestSide].stats) this.bestSide = sides[0];
    }

    // ---- can the coach trust what it sees? Judging needs a steady, large enough, well lit picture;
    // the photo lab showed angle errors of 45–75° in the dark and far away, against ~3° in good conditions.
    const pts = f.img.filter((p) => vis(p) > 0.5);
    const xs = pts.map((p) => p.x * f.aspect), ys = pts.map((p) => p.y);
    const body = pts.length > 3 ? Math.max(Math.max(...ys) - Math.min(...ys), Math.max(...xs) - Math.min(...xs)) : 0;
    const needAll = [...new Set(sides.flatMap((s) => sp.need(s)))];
    const now = needAll.map((i) => ({ x: f.img[i].x * f.aspect, y: f.img[i].y }));
    // the joints followed can change (a side comes into view): start the steadiness measure over
    if (this.prev.some((q) => q.length !== now.length)) this.prev = [];
    if (this.prev.length === 2 && body > 0) {
      const [p2, p1] = this.prev;
      // shaking is measured while the body is (nearly) still — between reps, before the set — so real
      // movement, fast reps or a slow phone never count as "shaking"
      const step1 = now.reduce((a, q, k) => a + Math.hypot(q.x - p1[k].x, q.y - p1[k].y), 0) / now.length / body;
      const step2 = p1.reduce((a, q, k) => a + Math.hypot(q.x - p2[k].x, q.y - p2[k].y), 0) / p1.length / body;
      const d = now.reduce((a, q, k) => a + Math.hypot(q.x - 2 * p1[k].x + p2[k].x, q.y - 2 * p1[k].y + p2[k].y), 0) / now.length / body;
      if (step1 < 0.02 && step2 < 0.02) this.jit = this.jit === undefined ? d : this.jit * 0.85 + d * 0.15;
    }
    this.prev = [...this.prev.slice(-1), now];
    const lt = f.light;
    const veryDark = !!lt && lt.mean < 16, dark = !!lt && lt.mean < 40, flat = !!lt && lt.std < 22;
    const tilted = f.roll !== undefined && Math.abs(f.roll) > 12;
    const shaky = (this.jit ?? 0) > 0.05, veryShaky = (this.jit ?? 0) > 0.12;
    // someone crouching at the bottom of a squat is smaller in the picture, not further away: judge the distance by how big they were lately
    this.size = Math.max(body, (this.size ?? body) * 0.995);
    const far = this.size < 0.25, veryFar = this.size < 0.13;
    const raw: 0 | 1 | 2 = veryDark || veryFar || veryShaky ? 0 : dark || flat || tilted || far || shaky ? 1 : 2;
    // down quickly (6 frames), up slowly (15 frames): never green on a hunch
    if (raw === this.level) this.pending = 0;
    else if (++this.pending >= (raw < this.level ? 6 : 15)) { this.level = raw; this.pending = 0; }
    const issue = dark ? 'חשוך מדי — הדלק אור, או עמוד מול חלון או מנורה' : flat ? 'התאורה חלשה — עמוד מול האור, לא עם הגב אליו'
      : tilted ? 'הטלפון עקום — העמד אותו ישר' : far ? 'רחוק מדי — התקרב קצת למצלמה' : shaky ? 'התמונה רועדת — הנח את הטלפון על משהו יציב' : undefined;
    const confidence = this.level === 2 ? 'judge' : this.level === 1 ? 'count' : 'none';
    if (this.level === 0) {
      return { ...base, status: 'lowQuality', confidence, issue, now: issue, segs: sp.draw(sides[0]).map(([a, b]) => ({ a, b, state: 'idle' as const })), cue: issue ? this.say(issue, 'setup', t) : undefined };
    }
    const judging = this.level === 2;

    // which way the person faces: shoulder width against torso height, in the picture
    const sw = Math.abs(f.img[L.lSh].x - f.img[L.rSh].x) * f.aspect;
    const shM = mid(f.img[L.lSh], f.img[L.rSh]), hipM = mid(f.img[L.lHip], f.img[L.rHip]);
    const th = Math.hypot((shM.x - hipM.x) * f.aspect, shM.y - hipM.y) || 1e-6;
    const ratio = sw / th;
    const view: 'side' | 'front' = ratio > 0.42 ? 'front' : 'side';
    // a three-quarter angle is fine; only a clearly wrong one stops the count
    const clearlyWrong = (sp.view === 'side' && ratio > 0.8) || (sp.view === 'front' && ratio < 0.22);
    if (clearlyWrong) {
      this.viewBad++;
      if (this.viewBad > 30) {
        return { ...base, status: 'wrongView', segs: [], now: sp.view === 'side' ? 'עמוד עם הצד למצלמה' : 'עמוד מול המצלמה', cue: this.say(sp.view === 'side' ? 'סובב את הגוף — הצד שלך למצלמה' : 'עמוד מול המצלמה', 'setup', t) };
      }
    } else this.viewBad = 0;

    // the person's own posture: learned while resting between reps, so camera tilt and body build don't count as faults
    const trNow = trunk({ w: f.world, img: f.img, aspect: f.aspect, s: sides[0], view, dTrunk: 0 });
    if (sides.every((s) => this.side[s].phase === 'rest' && !this.side[s].stats)) this.trunkBase = this.trunkBase === undefined ? trNow : this.trunkBase * 0.85 + trNow * 0.15;
    // measured as the angle between the two directions, so swinging from leaning forward to leaning back counts in full
    const tv = sub(mid(f.world[L.lSh], f.world[L.rSh]), mid(f.world[L.lHip], f.world[L.rHip])), tl = len(tv), tu = { x: tv.x / tl, y: tv.y / tl, z: tv.z / tl };
    if (sides.every((s) => this.side[s].phase === 'rest' && !this.side[s].stats)) { const o = this.trunkDir ?? tu; this.trunkDir = { x: o.x * 0.85 + tu.x * 0.15, y: o.y * 0.85 + tu.y * 0.15, z: o.z * 0.85 + tu.z * 0.15 }; }
    const bd = this.trunkDir ?? tu, dTrunk = (Math.acos(Math.max(-1, Math.min(1, dot(tu, bd) / len(bd)))) * 180) / Math.PI;
    const upNow = unit({ x: hipM.x * f.aspect, y: hipM.y }, { x: shM.x * f.aspect, y: shM.y });
    if (sides.every((s) => this.side[s].phase === 'rest' && !this.side[s].stats)) { const o = this.upBase ?? upNow; this.upBase = unit({ x: 0, y: 0 }, { x: o.x * 0.85 + upNow.x * 0.15, y: o.y * 0.85 + upNow.y * 0.15 }); }
    const ctxOf = (s: Side): Ctx => ({ w: f.world, img: f.img, aspect: f.aspect, s, view, dTrunk, up: this.upBase });
    let cue: CoachOut['cue'];

    // live checks, debounced: wrong for 6 frames → red; right for 4 frames → back to green
    const nowBad = new Set<string>();
    // a verdict about a side needs its joints clearly seen, not just found
    const clear = (s: Side) => sp.need(s).every((i) => vis(f.img[i]) >= 0.7);
    for (const s of sides) for (const ch of sp.checks) {
      const key = `${ch.id}:${s}`;
      const wrong = judging && clear(s) && !!ch.live?.(ctxOf(s));
      const n = Math.max(-4, Math.min(12, (this.bad.get(key) ?? 0) + (wrong ? 1 : -1)));
      this.bad.set(key, n);
      if (n >= 6) this.active.add(key); else if (n <= 0) this.active.delete(key);
      if (this.active.has(key)) nowBad.add(key);
    }
    // only while moving: a fault seen inside a rep counts against that rep
    nowBad.forEach((k) => { if (this.side[k.split(':')[1] as Side].stats) this.repFaults.add(k); });
    const firstFault = sp.checks.find((ch) => sides.some((s) => nowBad.has(`${ch.id}:${s}`)));
    if (firstFault) cue = this.say(firstFault.cue, 'fix', t);

    // reps per side
    const prims: Partial<Record<Side, number>> = {};
    for (const s of sides) {
      const st = this.side[s];
      const raw = sp.primary(ctxOf(s));
      st.ema = st.ema === undefined ? raw : st.ema * 0.45 + raw * 0.55;
      prims[s] = st.ema;
    }
    let partial = false; let miss: 'short' | 'ret' | null = null, missed = 0;
    const step = (s: Side, a: number, tr: number, m: number) => {
      const st = this.side[s];
      // turning points: a whole swing that reached neither a counted rep nor a partial one is a miss, and two in a row get a word —
      // otherwise someone who never straightens the arm would hear nothing and see 0
      if (st.ext === undefined) { st.ext = a; }
      else if (!st.dir) { if (Math.abs(a - st.ext) > 12) { st.dir = a > st.ext ? 1 : -1; st.turn = st.ext; st.ext = a; } }
      else if (st.dir * (a - st.ext) > 0) st.ext = a;
      else if (Math.abs(a - st.ext) > 12) {
        const from = st.turn!, to = st.ext, swing = Math.abs(to - from); st.turn = to; st.dir = (-st.dir) as 1 | -1; st.ext = a;
        // count the swing that ends on the work side: where it started (rest side) and where it got to
        const towardWork = sp.restIsHigh ? to < from : to > from;
        if (towardWork && swing >= Math.max(22, 0.4 * Math.abs(sp.rest - sp.work))) {
          const gotWork = sp.restIsHigh ? to < sp.work : to > sp.work, gotRest = sp.restIsHigh ? from > sp.rest : from < sp.rest;
          const half = gotRest && !gotWork && (sp.restIsHigh ? sp.rest - to : to - sp.rest) >= 0.55 * Math.abs(sp.rest - sp.work) && Math.abs(to - sp.work) > 8; // the partial-rep rule below speaks for these
          if (gotWork && gotRest) st.misses = 0;
          else if (!half) { st.misses = (st.misses ?? 0) + 1; if (st.misses >= 2) { miss = gotWork ? 'ret' : 'short'; missed = st.misses === 2 ? 2 : 1; } }
        }
      }
      const inWork = sp.restIsHigh ? a < sp.work : a > sp.work;
      const inRest = sp.restIsHigh ? a > sp.rest : a < sp.rest;
      if (st.phase === 'rest') {
        if (inRest) {
          // came back without reaching the work zone: a partial rep, not counted — say so instead of staying silent
          if (st.stats) {
            const went = sp.restIsHigh ? sp.rest - st.stats.min : st.stats.max - sp.rest;
            const short = sp.restIsHigh ? st.stats.min - sp.work : sp.work - st.stats.max; // how far from the work zone it stopped
            if (went >= 0.55 * Math.abs(sp.rest - sp.work) && short > 8 && t - this.lastCount > 1500) partial = true;
          }
          st.peak = st.peak === undefined ? a : sp.restIsHigh ? Math.max(st.peak, a) : Math.min(st.peak, a);
          st.stats = null; st.started = 0;
        } else if (!st.stats) {
          const p = st.peak ?? a;
          st.started = t; st.stats = { min: Math.min(a, p), max: Math.max(a, p), ms: 0, trunkMin: Math.min(tr, this.trunkBase ?? tr), trunkMax: Math.max(tr, this.trunkBase ?? tr), mMin: m, mMax: m };
        }
        if (inWork) st.phase = 'work';
      }
      if (st.stats) {
        st.stats.min = Math.min(st.stats.min, a); st.stats.max = Math.max(st.stats.max, a);
        st.stats.trunkMin = Math.min(st.stats.trunkMin, tr); st.stats.trunkMax = Math.max(st.stats.trunkMax, tr);
        st.stats.mMin = Math.min(st.stats.mMin, m); st.stats.mMax = Math.max(st.stats.mMax, m);
      }
      if (st.phase === 'work' && inRest && st.stats) {
        const r = { ...st.stats, ms: t - st.started };
        st.phase = 'rest'; st.started = 0; st.reps++; st.stats = null; st.peak = a;
        return r;
      }
      return null;
    };
    const tr = trunk(ctxOf(sides[0]));
    const done: { r: RepStats; s: Side[] }[] = [];
    if (sp.sides === 'both' && sides.length === 2) {
      const a = ((prims.L ?? 0) + (prims.R ?? 0)) / 2;
      this.side.R.stats = this.side.L.stats; // one movement: faults of either leg count
      const r = step('L', a, tr, sp.metric ? (sp.metric(ctxOf('L')) + sp.metric(ctxOf('R'))) / 2 : 0); if (r) done.push({ r, s: ['L', 'R'] });
      this.side.R.reps = this.side.L.reps;
    } else {
      for (const s of sides) { const r = step(s, prims[s]!, tr, sp.metric ? sp.metric(ctxOf(s)) : 0); if (r) done.push({ r, s: [s] }); }
    }
    // reps = the arm that did more: both arms together → one count, alternating arms → reps per arm
    const before = this.reps;
    if (done.length) this.lastCount = t;
    let allClean = true;
    this.reps = Math.max(this.side.L.reps, this.side.R.reps);
    let rep: RepRec | undefined, fixed: string | undefined;
    const span = Math.abs(sp.rest - sp.work) || 1;
    for (const { r, s: who } of done) {
      const depth = Math.round(100 * (sp.restIsHigh ? sp.rest - r.min : r.max - sp.rest) / span);
      rep = { n: this.reps, clean: null, sec: Math.round(r.ms / 100) / 10, depth: Math.max(0, Math.min(150, depth)) };
      if (!judging || !who.every(clear)) { this.repFaults.clear(); this.recs.push(rep); continue; } // counted, not judged
      this.total++;
      const endBad = sp.end.find((e) => e.bad(r));
      const mine = [...this.repFaults].filter((k) => who.includes(k.split(':')[1] as Side));
      const clean = !endBad && mine.length === 0;
      if (clean) this.good++;
      mine.forEach((k) => this.repFaults.delete(k));
      if (endBad) cue = this.say(endBad.cue, 'fix', t) ?? cue;
      if (!clean) allClean = false;
      // put right: the last rep had a mistake, this one is clean
      const wrong = mine.length ? sp.checks.find((ch) => ch.id === mine[0].split(':')[0])?.cue ?? null : endBad?.cue ?? null;
      if (clean && this.lastWrong) { fixed = this.lastWrong; if (!this.corrected.includes(fixed)) this.corrected.push(fixed); }
      this.lastWrong = wrong; this.stopped = !!endBad && endBad === sp.end.find((e) => e.bad({ ...r, max: sp.restIsHigh ? 999 : r.max, min: sp.restIsHigh ? r.min : -999, ms: 99999 }));
      rep.clean = clean;
      this.recs.push(rep);
    }
    if (partial) { this.partials++; this.stopped = true; this.lastWrong = missCue(sp, 'short'); }
    // a fault in posture is said first; the early turn-back waits for a quiet moment
    if (miss && judging && !partial) { if (miss === 'short') this.stopped = true; this.partials += missed; this.lastWrong = missCue(sp, miss); if (!cue) cue = this.say(missCue(sp, miss), 'fix', t); }
    if (partial && judging && !cue) cue = this.say(PARTIAL, 'fix', t);
    if (!cue && this.reps > before) cue = judging && fixed ? this.say(PRAISE[0], 'good', t) ?? this.say(String(this.reps), 'rep', t) : judging && allClean && this.reps % 3 === 0 ? this.say(praiseFor(this.reps), 'good', t) : this.say(String(this.reps), 'rep', t);
    if (cue && this.reps > before) cue = { ...cue, n: this.reps };

    // paint: every drawn segment green while tracked, red when a live check flags it
    const segs: CoachOut['segs'] = [];
    for (const s of sides) {
      const red = new Set<string>();
      for (const ch of sp.checks) if (nowBad.has(`${ch.id}:${s}`)) ch.segs(s).forEach(([a, b]) => red.add(`${a}-${b}`));
      for (const [a, b] of sp.draw(s)) segs.push({ a, b, state: !judging ? 'idle' : red.has(`${a}-${b}`) ? 'bad' : 'good' });
      for (const k of red) { const [a, b] = k.split('-').map(Number); if (!segs.some((x) => x.a === a && x.b === b)) segs.push({ a, b, state: 'bad' }); }
    }
    // the coach's hand: first a mistake happening now, otherwise the depth the last rep missed
    let guide: Guide | undefined;
    if (judging && firstFault?.guide) { const s = sides.find((q) => nowBad.has(`${firstFault.id}:${q}`))!; const g = firstFault.guide(ctxOf(s)); if (g) guide = { ...g, kind: 'fix' }; }
    if (judging && !guide && this.stopped) { const s = sides.find((q) => this.side[q].stats) ?? sides[0], a = prims[s] ?? sp.rest; if (this.side[s].stats && progressOf(a, sp) > 0.15) { const g = reachGuide(sp, ctxOf(s), a); if (g) guide = { ...g, kind: 'reach' }; } }
    return {
      guide, fixed,
      status: 'tracking', confidence, issue: judging ? undefined : issue, reps: this.reps, repsL: this.side.L.reps, repsR: this.side.R.reps, segs,
      // a fair warning when the coach stops judging, once
      cue: cue ?? (!judging && issue ? this.say(`${issue}. עד אז אני רק סופר`, 'setup', t) : undefined),
      now: firstFault?.cue, good: this.good, total: this.total, angles: prims,
      progress: (() => { const s0 = sides[0]; const a = sp.sides === 'both' && sides.length === 2 ? ((prims.L ?? 0) + (prims.R ?? 0)) / 2 : prims[s0]; return a === undefined ? undefined : progressOf(a, sp); })(),
      side: sides[0], rep,
    };
  }
}

/* ---------- any other exercise: a mirror that counts ---------- */

const BODY_SEGS: [number, number][] = [[L.lSh, L.rSh], [L.lSh, L.lEl], [L.lEl, L.lWr], [L.rSh, L.rEl], [L.rEl, L.rWr], [L.lSh, L.lHip], [L.rSh, L.rHip], [L.lHip, L.rHip], [L.lHip, L.lKn], [L.lKn, L.lAn], [L.rHip, L.rKn], [L.rKn, L.rAn]];

/** No technique rules for this exercise: show the body and count reps from whatever moves the most —
 *  an elbow, knee or hip angle, an arm lifting, or the body rising (calf raises, shrugs). */
export class MirrorCounter {
  private hist = new Map<string, number[]>();
  private ema = new Map<string, number>();
  private chosen: string | null = null;
  private zone: 'lo' | 'hi' | null = null;
  private start: 'lo' | 'hi' | null = null;
  private away = false;
  private reps = 0;
  private lastCueAt = -1e9;
  private missing = 0;
  private recs: RepRec[] = [];
  private repAt = -1;

  summary(): SetSummary { return summarize(this.reps, 0, 0, this.recs, new Map()); }

  update(f: PoseFrame): CoachOut {
    const base = { reps: this.reps, repsL: this.reps, repsR: this.reps, good: 0, total: 0 };
    if (!f.img?.length || !f.world?.length) {
      this.missing++;
      return { ...base, status: 'noPerson', segs: [], cue: this.missing === 25 ? { text: 'לא רואה אותך — היכנס לפריים', kind: 'setup' } : undefined };
    }
    this.missing = 0;
    const w = f.world, im = f.img;
    const ok = (...i: number[]) => i.every((k) => vis(im[k]) >= 0.5);
    const c: Record<string, number> = {};
    if (ok(L.lSh, L.lEl, L.lWr)) { c.elL = angle(w[L.lSh], w[L.lEl], w[L.lWr]); }
    if (ok(L.rSh, L.rEl, L.rWr)) { c.elR = angle(w[L.rSh], w[L.rEl], w[L.rWr]); }
    if (ok(L.lHip, L.lSh, L.lEl)) c.shL = angle(w[L.lHip], w[L.lSh], w[L.lEl]);
    if (ok(L.rHip, L.rSh, L.rEl)) c.shR = angle(w[L.rHip], w[L.rSh], w[L.rEl]);
    if (ok(L.lHip, L.lKn, L.lAn)) c.knL = angle(w[L.lHip], w[L.lKn], w[L.lAn]);
    if (ok(L.rHip, L.rKn, L.rAn)) c.knR = angle(w[L.rHip], w[L.rKn], w[L.rAn]);
    if (ok(L.lSh, L.lHip, L.lKn)) c.hipL = angle(w[L.lSh], w[L.lHip], w[L.lKn]);
    if (ok(L.lSh, L.rSh, L.lHip, L.rHip)) {
      // heights in the picture, scaled so a few centimetres of rise counts like a few degrees
      const sh = (im[L.lSh].y + im[L.rSh].y) / 2, hip = (im[L.lHip].y + im[L.rHip].y) / 2, torsoLen = Math.abs(hip - sh) || 1e-6;
      c.rise = (-hip / torsoLen) * 60;
      if (ok(L.nose)) c.shrug = ((im[L.nose].y - sh) / torsoLen) * 160;
    }
    const MIN: Record<string, number> = { rise: 4.5, shrug: 9 };
    let best: { k: string; score: number; lo: number; hi: number } | null = null;
    for (const [k, raw] of Object.entries(c)) {
      const e = this.ema.has(k) ? this.ema.get(k)! * 0.5 + raw * 0.5 : raw;
      this.ema.set(k, e);
      const h = this.hist.get(k) ?? [];
      h.push(e); if (h.length > 120) h.shift();
      this.hist.set(k, h);
      const lo = Math.min(...h), hi = Math.max(...h), score = (hi - lo) / (MIN[k] ?? 28);
      if (h.length > 20 && score >= 1 && (!best || score > best.score)) best = { k, score, lo, hi };
    }
    // stick with the measure that is counting unless another moves clearly more
    if (best && (!this.chosen || (this.chosen !== best.k && best.score > 2 * this.scoreOf(this.chosen)))) {
      if (this.chosen !== best.k) { this.chosen = best.k; this.zone = null; this.start = null; this.away = false; }
    }
    let cue: CoachOut['cue'];
    let rep: RepRec | undefined, progress: number | undefined;
    if (this.chosen && this.ema.has(this.chosen)) {
      const h = this.hist.get(this.chosen)!, lo = Math.min(...h), hi = Math.max(...h), v = this.ema.get(this.chosen)!;
      // how far from where the movement started, against the range seen so far
      if (this.start && hi > lo) progress = Math.max(0, Math.min(1, this.start === 'lo' ? (v - lo) / (hi - lo) : (hi - v) / (hi - lo)));
      const z = v > lo + 0.68 * (hi - lo) ? 'hi' : v < lo + 0.32 * (hi - lo) ? 'lo' : null;
      if (z) {
        if (!this.start) this.start = z;
        if (z !== this.start) this.away = true;
        else if (this.away) {
          this.away = false; this.reps++;
          rep = { n: this.reps, clean: null, sec: this.repAt > 0 ? Math.round((f.t - this.repAt) / 100) / 10 : 0, depth: 100 };
          if (this.repAt > 0) this.recs.push(rep);
          this.repAt = f.t;
          if (f.t - this.lastCueAt > 800) { this.lastCueAt = f.t; cue = { text: String(this.reps), kind: 'rep', n: this.reps }; }
        }
        this.zone = z;
      }
    }
    return { ...base, reps: this.reps, repsL: this.reps, repsR: this.reps, status: 'tracking', segs: BODY_SEGS.filter(([a, b]) => ok(a, b)).map(([a, b]) => ({ a, b, state: 'idle' as const })), cue, rep, progress };
  }
  private scoreOf(k: string): number { const h = this.hist.get(k) ?? [0]; return (Math.max(...h) - Math.min(...h)) / (({ rise: 4.5, shrug: 9 } as Record<string, number>)[k] ?? 28); }
}
