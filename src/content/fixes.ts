// "The coach corrects": for every exercise the camera coach knows, how the movement looks when it is right, how each
// mistake looks, and where the coach puts a hand to fix it. Drawn by src/lib/fixScene.ts with the app's own 3D people.
import { SPECS, specFor, type FormSpec } from '../engine/form';
import type { Part, Pose } from '../lib/people';
import { EX_BY_ID } from './exercises';

type V3 = [number, number, number];
/** things around the person; each is drawn by the scene and follows the hands or feet when it has to */
export type Prop = 'db' | 'bar' | 'goblet' | 'backBar' | 'hipBar' | 'bench' | 'incline' | 'seat' | 'preacher' | 'cableRow' | 'cableHigh' | 'cableTri' | 'pullBar' | 'dipBars' | 'press' | 'sled' | 'legPad' | 'legPadCurl' | 'benchBack' | 'step';
/** where the coach stands to help, seen from the person: behind, at their far side, in front, or behind the bench at the head */
export type Spot = 'behind' | 'side' | 'front' | 'head' | 'feet';
/** a place on the person's body the coach's hand goes to: bone + offset from it */
export type Touch = [bone: string, at: V3];
export interface Move { rest: Pose; work: Pose; props: Prop[]; /** camera: degrees from straight in front toward the person's left */ az: number; /** middle of the picture (height, forward) */ at: [number, number]; size: number; sec: number; openHands?: boolean }
export interface Fix {
  cue: string;
  /** the mistake in a few words, for the red label */
  tag: string;
  part: Part;
  /** wrong in how far it goes: the part of the range actually used */
  range?: [number, number];
  /** wrong in speed: how many times too fast */
  fast?: number;
  /** wrong in posture: what to add to the right pose, by phase (0 rest → 1 work) */
  off?: (s: number) => Partial<Pose>;
  /** the phase at which the coach stops and corrects */
  hold: number;
  spot: Spot; touch: { L: Touch; R: Touch };
  az?: number;
}

const both = (a: NonNullable<Pose['armL']>) => ({ armL: a, armR: a });
const feet = (x: number, z = 0): Pick<Pose, 'footL' | 'footR'> => ({ footL: [x, .088, z], footR: [-x, .088, z] });
const hands = (x: number, y: number, z: number): Pick<Pose, 'handL' | 'handR'> => ({ handL: [x, y, z], handR: [-x, y, z] });
const poles = (x: number, y: number, z: number): Pick<Pose, 'elbowL' | 'elbowR'> => ({ elbowL: [x, y, z], elbowR: [-x, y, z] });
const pr = (d: number) => ({ prL: d, prR: d });
const stand: Pose = { hips: [0, .955, 0], lean: 0, head: 4, ...feet(.12) };

// hands of the coach
const ELBOWS: Fix['touch'] = { L: ['faL', [.045, .02, -.05]], R: ['faR', [-.045, .02, -.05]] };
/** from the far side: one hand steadies the elbow, the other leads the hand */
const ONE_ARM: Fix['touch'] = { L: ['faR', [-.045, .0, -.05]], R: ['handR', [-.05, .0, .02]] };
const WRISTS: Fix['touch'] = { L: ['handL', [.05, .03, -.03]], R: ['handR', [-.05, .03, -.03]] };
const WRISTS_IN: Fix['touch'] = { L: ['handL', [-.05, .03, .0]], R: ['handR', [.05, .03, .0]] };
const BACK_CHEST: Fix['touch'] = { L: ['chest', [-.04, -.02, -.17]], R: ['chest', [-.05, .07, .17]] };
const BACK_HIP: Fix['touch'] = { L: ['chest', [-.05, .03, -.17]], R: ['hips', [-.15, .03, .03]] };
const HIPS_BEHIND: Fix['touch'] = { L: ['hips', [.17, .02, -.02]], R: ['hips', [-.17, .02, -.02]] };
const KNEE_OUT: Fix['touch'] = { L: ['thR', [-.09, -.22, -.02]], R: ['shR', [.05, .02, .07]] };
const SHINS: Fix['touch'] = { L: ['shR', [-.07, -.03, .0]], R: ['ftR', [-.055, .07, .0]] };

const bench: Pose = { hips: [0, .53, .24], lean: -90, head: 8, ...feet(.24, .60), kneeL: [.25, 1, .6], kneeR: [-.25, 1, .6] };
const seated = (y: number, lean: number, x = .14, z = .40): Pose => ({ hips: [0, y, 0], lean, head: 0, ...feet(x, z), kneeL: [.2, 1, 1], kneeR: [-.2, 1, 1] });

export const MOVES: Record<string, Move> = {
  curl: { rest: { ...stand, ...both({ f: 2, a: 7, e: 12, pr: 78 }) }, work: { ...stand, ...both({ f: 12, a: 7, e: 136, pr: 78 }) }, props: ['db'], az: 62, at: [1.0, .02], size: 2.0, sec: 2.6 },
  curlSupported: { rest: { ...seated(.60, 16, .16, .22), hips: [0, .60, -.22], ...both({ f: 58, a: 3, e: 14, pr: 84 }) }, work: { ...seated(.60, 16, .16, .22), hips: [0, .60, -.22], ...both({ f: 58, a: 3, e: 128, pr: 84 }) }, props: ['db', 'seat', 'preacher'], az: 66, at: [.82, .02], size: 1.9, sec: 2.6 },
  squat: { rest: { ...stand, ...feet(.17), ...both({ f: 44, a: -3, e: 112, tw: -14, pr: 10 }) }, work: { hips: [0, .49, -.23], lean: 34, head: -22, ...feet(.17), ...both({ f: 44, a: -3, e: 112, tw: -14, pr: 10 }) }, props: ['goblet'], az: 58, at: [.88, 0], size: 2.05, sec: 3 },
  pushup: { rest: { hips: [0, .425, -.13], lean: 69, head: -20, ...hands(.23, .085, .36), ...poles(.8, .3, -1), ...pr(0), wrist: 78, footL: [.08, .135, -.92], footR: [-.08, .135, -.92], tipL: 62, tipR: 62 }, work: { hips: [0, .205, -.085], lean: 85, head: -26, ...hands(.23, .085, .36), ...poles(.8, .3, -1), ...pr(0), wrist: 78, footL: [.08, .135, -.92], footR: [-.08, .135, -.92], tipL: 62, tipR: 62 }, props: [], az: 66, at: [.74, -.26], size: 2.05, sec: 2.6, openHands: true },
  lateral: { rest: { ...stand, ...both({ a: 9, f: 3, e: 14 }) }, work: { ...stand, ...both({ a: 86, f: 3, e: 14 }) }, props: ['db'], az: 36, at: [1.0, 0], size: 2.05, sec: 2.8 },
  press: { rest: { ...stand, ...both({ a: 62, f: 22, e: 128, tw: 78, pr: 0 }) }, work: { ...stand, ...both({ a: 160, f: 10, e: 14, tw: 78, pr: 0 }) }, props: ['db'], az: 38, at: [1.16, 0], size: 2.35, sec: 2.8 },
  row: { rest: { hips: [0, .86, -.16], lean: 62, head: -34, ...feet(.13), ...both({ f: 62, a: 6, e: 8 }) }, work: { hips: [0, .86, -.16], lean: 62, head: -34, ...feet(.13), ...both({ f: -12, a: 14, e: 88 }) }, props: ['db'], az: 64, at: [.80, .08], size: 1.9, sec: 2.6 },
  overheadExt: { rest: { ...stand, ...both({ f: 172, a: 2, e: 14 }) }, work: { ...stand, ...both({ f: 172, a: 2, e: 118 }) }, props: ['goblet'], az: 66, at: [1.18, 0], size: 2.35, sec: 2.8 },
  rdl: { rest: { ...stand, ...both({ f: 12, a: 6, e: 4, pr: -80 }) }, work: { hips: [0, .90, -.23], lean: 74, head: -24, ...feet(.12), ...both({ f: 78, a: 6, e: 4, pr: -80 }) }, props: ['db'], az: 66, at: [.90, .05], size: 2.0, sec: 3.2 },
  rdlSingle: { rest: { ...stand, hips: [.04, .955, 0], footL: [.06, .088, 0], footR: undefined, legR: { f: 0, a: 3, k: 25 }, ...both({ f: 12, a: 6, e: 4, pr: -80 }) }, work: { hips: [.04, .90, -.10], lean: 76, head: -24, footL: [.06, .088, 0], legR: { f: -4, a: 3, k: 12 }, ...both({ f: 78, a: 6, e: 4, pr: -80 }) }, props: ['db'], az: 62, at: [.90, -.10], size: 2.1, sec: 3.2 },
  chestPress: { rest: { ...bench, ...hands(.24, 1.03, -.20), ...poles(1, -1, .6), ...pr(-88) }, work: { ...bench, ...hands(.34, .68, -.14), ...poles(1, -1, .6), ...pr(-88) }, props: ['db', 'bench'], az: 64, at: [.84, .02], size: 2.1, sec: 2.8 },
  machineChest: { rest: { ...seated(.56, -12), ...hands(.24, .98, .34), ...poles(1, -.5, -.3), ...pr(-88) }, work: { ...seated(.56, -12), ...hands(.30, .95, .05), ...poles(1, -.5, -.3), ...pr(-88) }, props: ['seat', 'press'], az: 60, at: [.80, .12], size: 1.95, sec: 2.8 },
  floorPress: { rest: { hips: [0, .115, .24], lean: -90, head: 4, ...feet(.16, .62), kneeL: [.1, 1, .2], kneeR: [-.1, 1, .2], ...hands(.24, .62, -.20), ...poles(1, -1, .6), ...pr(-88) }, work: { hips: [0, .115, .24], lean: -90, head: 4, ...feet(.16, .62), kneeL: [.1, 1, .2], kneeR: [-.1, 1, .2], ...hands(.36, .32, -.14), ...poles(1, -1, .6), ...pr(-88) }, props: ['db'], az: 60, at: [.74, .02], size: 2.05, sec: 2.8 },
  elbowPress: { rest: { hips: [0, .955, -.10], lean: 138, head: -10, ...hands(.23, .085, .46), ...poles(.8, .2, .2), ...pr(0), wrist: 70, footL: [.1, .135, -.60], footR: [-.1, .135, -.60], tipL: 52, tipR: 52 }, work: { hips: [0, .78, .0], lean: 146, head: -14, ...hands(.23, .085, .46), ...poles(.8, .2, .2), ...pr(0), wrist: 70, footL: [.1, .135, -.60], footR: [-.1, .135, -.60], tipL: 52, tipR: 52 }, props: [], az: 64, at: [.80, 0], size: 2.1, sec: 2.8, openHands: true },
  pulldown: { rest: { ...seated(.56, -6, .18, .34), ...hands(.36, 1.52, .08), ...poles(.7, -1, -.1), ...pr(-88) }, work: { ...seated(.56, -12, .18, .34), ...hands(.36, 1.07, .14), ...poles(.7, -1, -.1), ...pr(-88) }, props: ['seat', 'cableHigh'], az: 30, at: [1.02, 0], size: 2.25, sec: 2.8 },
  pullup: { rest: { hips: [0, 1.06, 0], lean: 0, head: -6, legL: { f: 8, a: 3, k: 62 }, legR: { f: 8, a: 3, k: 62 }, ...hands(.34, 2.0, .03), ...poles(.8, -.6, -.1), ...pr(-88) }, work: { hips: [0, 1.40, -.06], lean: -10, head: -10, legL: { f: 12, a: 3, k: 66 }, legR: { f: 12, a: 3, k: 66 }, ...hands(.34, 2.0, .03), ...poles(.8, -.6, -.1), ...pr(-88) }, props: ['pullBar'], az: 30, at: [1.28, 0], size: 2.5, sec: 2.8 },
  seatedRow: { rest: { ...seated(.53, 6, .13, .60), footL: [.13, .20, .66], footR: [-.13, .20, .66], tipL: -24, tipR: -24, ...both({ f: 74, a: 4, e: 6 }) }, work: { ...seated(.53, 0, .13, .60), footL: [.13, .20, .66], footR: [-.13, .20, .66], tipL: -24, tipR: -24, ...both({ f: -14, a: 10, e: 92 }) }, props: ['seat', 'cableRow'], az: 62, at: [.84, .26], size: 2.1, sec: 2.8 },
  pushdown: { rest: { ...stand, lean: 8, hips: [0, .95, -.04], ...both({ f: 10, a: 3, e: 98, pr: -80 }) }, work: { ...stand, lean: 8, hips: [0, .95, -.04], ...both({ f: 14, a: 3, e: 8, pr: -80 }) }, props: ['cableTri'], az: 62, at: [1.04, .10], size: 2.2, sec: 2.6 },
  lunge: { rest: { hips: [0, .90, -.04], lean: 3, head: 0, footL: [.09, .088, .36], footR: [-.09, .15, -.44], tipR: 42, kneeR: [-.1, -.5, 1], kneeL: [.1, .2, 1], ...both({ f: 2, a: 8, e: 8 }) }, work: { hips: [0, .52, -.02], lean: 6, head: 0, footL: [.09, .088, .36], footR: [-.09, .15, -.44], tipR: 56, kneeR: [-.1, -.5, 1], kneeL: [.1, .2, 1], ...both({ f: 5, a: 8, e: 8 }) }, props: ['db'], az: 62, at: [.84, 0], size: 2.0, sec: 3 },
  legPress: { rest: { hips: [0, .52, -.12], lean: -44, head: 30, footL: [.13, .97, .54], footR: [-.13, .97, .54], tipL: -120, tipR: -120, kneeL: [.3, 1, -.2], kneeR: [-.3, 1, -.2], ...both({ f: -4, a: 14, e: 26 }) }, work: { hips: [0, .52, -.12], lean: -44, head: 30, footL: [.13, .80, .27], footR: [-.13, .80, .27], tipL: -120, tipR: -120, kneeL: [.3, 1, -.2], kneeR: [-.3, 1, -.2], ...both({ f: -4, a: 14, e: 26 }) }, props: ['sled'], az: 66, at: [.84, .08], size: 2.1, sec: 3 },
  legExt: { rest: { hips: [0, .62, -.08], lean: -12, head: 6, legL: { f: 80, a: 4, k: 92 }, legR: { f: 80, a: 4, k: 92 }, ...both({ f: -14, a: 12, e: 12 }) }, work: { hips: [0, .62, -.08], lean: -12, head: 6, legL: { f: 80, a: 4, k: 10 }, legR: { f: 80, a: 4, k: 10 }, ...both({ f: -14, a: 12, e: 12 }) }, props: ['legPad'], az: 64, at: [.84, .12], size: 2.05, sec: 2.8 },
  legCurl: { rest: { hips: [0, .62, -.08], lean: -12, head: 6, legL: { f: 80, a: 4, k: 10 }, legR: { f: 80, a: 4, k: 10 }, ...both({ f: -14, a: 12, e: 12 }) }, work: { hips: [0, .62, -.08], lean: -12, head: 6, legL: { f: 80, a: 4, k: 104 }, legR: { f: 80, a: 4, k: 104 }, ...both({ f: -14, a: 12, e: 12 }) }, props: ['legPadCurl'], az: 64, at: [.84, .12], size: 2.05, sec: 2.8 },
  hipThrust: { rest: { hips: [0, .25, -.05], lean: -57, head: 34, ...feet(.12, .45), kneeL: [.04, 1, .6], kneeR: [-.04, 1, .6], ...hands(.27, .40, -.04), ...poles(1, .2, -.6), ...pr(-88) }, work: { hips: [0, .525, .01], lean: -91, head: 46, ...feet(.12, .45), kneeL: [.04, 1, .6], kneeR: [-.04, 1, .6], ...hands(.27, .67, -.05), ...poles(1, .2, -.6), ...pr(-88) }, props: ['benchBack', 'hipBar'], az: 62, at: [.76, -.14], size: 2.1, sec: 2.8 },
  gluteBridge: { rest: { hips: [0, .115, .02], lean: -90, head: 6, ...feet(.16, .42), kneeL: [.1, 1, .4], kneeR: [-.1, 1, .4], ...both({ f: -4, a: 18, e: 4, pr: -80 }) }, work: { hips: [0, .37, .07], lean: -121, head: 34, ...feet(.16, .42), kneeL: [.1, 1, .4], kneeR: [-.1, 1, .4], ...both({ f: -32, a: 18, e: 4, pr: -80 }) }, props: [], az: 62, at: [.74, -.10], size: 2.05, sec: 2.8, openHands: true },
  dips: { rest: { hips: [0, 1.12, -.02], lean: 8, head: 4, legL: { f: 0, a: 3, k: 74 }, legR: { f: 0, a: 3, k: 74 }, ...hands(.27, 1.10, .02), ...poles(.25, .2, -1) }, work: { hips: [0, .86, -.14], lean: 24, head: -10, legL: { f: 4, a: 3, k: 84 }, legR: { f: 4, a: 3, k: 84 }, ...hands(.27, 1.10, .02), ...poles(.25, .2, -1) }, props: ['dipBars'], az: 58, at: [1.12, 0], size: 2.3, sec: 2.8 },
  frontRaise: { rest: { ...stand, ...both({ f: 8, a: 5, e: 12, pr: -80 }) }, work: { ...stand, ...both({ f: 88, a: 5, e: 12, pr: -80 }) }, props: ['db'], az: 62, at: [1.0, .1], size: 2.05, sec: 2.8 },
  skull: { rest: { ...bench, ...both({ f: 94, a: 3, e: 8 }) }, work: { ...bench, ...both({ f: 98, a: 3, e: 108 }) }, props: ['db', 'bench'], az: 66, at: [.84, .0], size: 2.1, sec: 2.8 },
};

/* ---------- the mistakes, by the words the camera coach says ---------- */
const arms = (d: NonNullable<Pose['armL']>) => both(d);
type F = Omit<Fix, 'cue'>;
const short = (tag: string, part: Part, spot: Spot, touch: Fix['touch'], to = .52): F => ({ tag, part, range: [0, to], hold: to, spot, touch });
const noReturn = (tag: string, part: Part, spot: Spot, touch: Fix['touch'], from = .42): F => ({ tag, part, range: [from, 1], hold: from, spot, touch });
const fast = (tag: string, part: Part, spot: Spot, touch: Fix['touch']): F => ({ tag, part, fast: 2.9, hold: .5, spot, touch });

const TABLE: Record<string, Record<string, F>> = {
  curl: {
    'המרפק בורח קדימה — הצמד אותו לגוף': { tag: 'המרפק בורח קדימה', part: 'upperArm', off: (s) => arms({ f: 46 * s }), hold: .72, spot: 'behind', touch: ELBOWS },
    'בלי להתנדנד עם הגב — רק המרפק זז': { tag: 'זורקים את המשקל עם הגב', part: 'trunk', off: (s) => ({ lean: 9 - 30 * s, hips: [0, -.012, .07 * s], head: 8 * s, ...arms({ f: 14 * s }) }), hold: .7, spot: 'side', touch: BACK_CHEST },
    'עלה עד הסוף — כווץ את היד למעלה': short('עוצרים באמצע הדרך', 'foreArm', 'side', ONE_ARM),
    'ישר את היד כמעט עד הסוף למטה': noReturn('לא מיישרים למטה', 'elbow', 'behind', ELBOWS),
    'לאט יותר, במיוחד בירידה': fast('המשקל נופל למטה', 'foreArm', 'side', ONE_ARM),
  },
  curlSupported: {
    'עלה עד הסוף — כווץ את היד למעלה': short('עוצרים באמצע הדרך', 'foreArm', 'side', { L: ['faR', [-.04, .03, -.04]], R: ['handR', [-.05, .02, .03]] }),
    'ישר את היד כמעט עד הסוף': noReturn('לא מיישרים למטה', 'elbow', 'side', { L: ['faR', [-.04, .03, -.04]], R: ['handR', [-.05, .02, .03]] }),
    'לאט יותר, במיוחד בירידה': fast('המשקל נופל למטה', 'foreArm', 'side', { L: ['faR', [-.04, .03, -.04]], R: ['handR', [-.05, .02, .03]] }),
  },
  squat: {
    'חזה למעלה, גב ישר': { tag: 'הגב נופל קדימה', part: 'trunk', off: (s) => ({ lean: 36 * s, bend: 26 * s, head: 8 * s, hips: [0, .05 * s, -.05 * s] }), hold: .85, spot: 'side', touch: BACK_CHEST },
    'דחוף את הברכיים החוצה, בכיוון האצבעות': { tag: 'הברכיים קורסות פנימה', part: 'knee', off: (s) => ({ kneeL: [-.82 * s, 0, 0], kneeR: [.82 * s, 0, 0] }), hold: .8, spot: 'side', touch: KNEE_OUT, az: 22 },
    'רד עמוק יותר — עד שהירך מקבילה לרצפה': short('יורדים רק עד האמצע', 'thigh', 'behind', HIPS_BEHIND, .33),
    'קום עד הסוף, ישר את הברכיים': noReturn('לא נעמדים עד הסוף', 'knee', 'behind', HIPS_BEHIND, .36),
    'לאט יותר בירידה — שליטה': fast('צונחים למטה', 'thigh', 'behind', HIPS_BEHIND),
  },
  pushup: {
    'הדק בטן — האגן נופל': { tag: 'האגן נופל', part: 'hips', off: () => ({ hips: [0, -.115, 0], lean: -10, bend: -20, head: -4 }), hold: .15, spot: 'side', touch: { L: ['hips', [-.05, -.02, .15]], R: ['chest', [-.06, .02, .17]] } },
    'האגן גבוה מדי — יישר את הגוף לקו אחד': { tag: 'האגן למעלה', part: 'hips', off: () => ({ hips: [0, .24, .0], lean: 30, head: 6 }), hold: .15, spot: 'side', touch: { L: ['hips', [-.05, .02, -.15]], R: ['chest', [-.06, .02, -.17]] } },
    'רד נמוך יותר — חזה קרוב לרצפה': short('יורדים רק חצי דרך', 'chest', 'side', { L: ['hips', [-.05, .05, -.15]], R: ['chest', [-.05, .06, -.17]] }, .30),
    'ישר את הידיים עד הסוף למעלה': noReturn('לא מיישרים ידיים', 'elbow', 'side', { L: ['hips', [-.05, -.02, .15]], R: ['chest', [-.06, .02, .17]] }, .45),
  },
  lateral: {
    'עד גובה הכתפיים, לא מעל': { tag: 'הידיים עולות גבוה מדי', part: 'upperArm', off: (s) => arms({ a: 50 * s }), hold: 1, spot: 'behind', touch: { L: ['faL', [.02, .06, -.03]], R: ['faR', [-.02, .06, -.03]] } },
    'בלי תנופה מהגב — הידיים עושות את העבודה': { tag: 'תנופה עם הגב', part: 'trunk', off: (s) => ({ lean: 14 - 34 * s, hips: [0, -.03 * (1 - s), .06 * s], head: 6 * s }), hold: .8, spot: 'side', touch: BACK_CHEST, az: 50 },
    'הרם עד גובה הכתפיים': short('עוצרים לפני הכתף', 'upperArm', 'behind', { L: ['faL', [.02, -.05, -.02]], R: ['faR', [-.02, -.05, -.02]] }, .5),
    'לאט יותר — שתי שניות בירידה': fast('הידיים נופלות למטה', 'upperArm', 'behind', { L: ['faL', [.02, -.05, -.02]], R: ['faR', [-.02, -.05, -.02]] }),
  },
  press: {
    'בלי להתקמר אחורה — בטן אסופה': { tag: 'הגב מתקמר', part: 'lowBack', off: (s) => ({ lean: -6 * s, bend: -40 * s, hips: [0, 0, .07 * s], head: 20 * s }), hold: .7, spot: 'side', touch: { L: ['spine', [-.05, .02, -.15]], R: ['spine', [-.05, .03, .15]] }, az: 62 },
    'ישר את הידיים עד הסוף למעלה': short('לא מיישרים למעלה', 'elbow', 'behind', ELBOWS, .55),
    'רד עד גובה הכתפיים': noReturn('לא יורדים עד הכתפיים', 'upperArm', 'behind', ELBOWS, .5),
  },
  row: {
    'התכופף קדימה יותר — גב כמעט מקביל לרצפה': { tag: 'עומדים זקוף מדי', part: 'trunk', off: () => ({ lean: -42, head: 26, hips: [0, .06, .07], ...arms({ f: -40 }) }), hold: .2, spot: 'side', touch: { L: ['chest', [-.06, .08, -.17]], R: ['hips', [-.15, .02, .05]] } },
    'משוך את המרפק גבוה יותר, צמוד לגוף': short('המרפק לא עולה מספיק', 'upperArm', 'side', { L: ['faR', [-.03, -.05, -.01]], R: ['chest', [-.06, .06, -.17]] }, .5),
    'בלי להרים את הגוף — רק היד מושכת': { tag: 'הגוף מתרומם בכל משיכה', part: 'trunk', off: (s) => ({ lean: -30 * s, head: 16 * s }), hold: .8, spot: 'side', touch: { L: ['chest', [-.06, .08, -.17]], R: ['hips', [-.15, .02, .05]] } },
    'שחרר את היד עד הסוף למטה': noReturn('לא משחררים עד למטה', 'elbow', 'side', { L: ['faR', [-.05, .0, -.02]], R: ['handR', [-.05, .0, .0]] }),
  },
  overheadExt: {
    'המרפקים זזים — כוון אותם לתקרה': { tag: 'המרפקים נפתחים קדימה', part: 'upperArm', off: (s) => arms({ f: -46 * (.35 + .65 * s), a: 12 }), hold: .7, spot: 'behind', touch: { L: ['faL', [.05, -.05, .03]], R: ['faR', [-.05, -.05, .03]] } },
    'ישר את הידיים עד הסוף למעלה': noReturn('לא מיישרים למעלה', 'elbow', 'behind', WRISTS, .45),
    'רד עמוק יותר מאחורי הראש': short('יורדים רק חצי דרך', 'foreArm', 'behind', WRISTS, .5),
  },
  rdl: {
    'ברכיים כמעט ישרות — זה לא סקוואט, הישבן הולך אחורה': { tag: 'זה הפך לסקוואט', part: 'knee', off: (s) => ({ hips: [0, -.34 * s, .05 * s], lean: -34 * s, head: 14 * s, ...arms({ f: -34 * s }) }), hold: .9, spot: 'behind', touch: HIPS_BEHIND },
    'רד נמוך יותר — ישבן אחורה עד שמרגישים מתיחה': short('יורדים מעט מדי', 'trunk', 'side', BACK_HIP, .45),
    'סיים כל חזרה בעמידה מלאה, ישבן מכווץ': noReturn('לא נעמדים עד הסוף', 'hips', 'side', BACK_CHEST, .34),
  },
  rdlSingle: { 'רד נמוך יותר — הגוף והרגל האחורית כמעט מקבילים לרצפה': short('יורדים מעט מדי', 'trunk', 'side', BACK_HIP, .45) },
  chestPress: {
    'רד עד הסוף — המרפקים מעט מתחת לקו הגוף': short('יורדים רק חצי דרך', 'upperArm', 'head', WRISTS_IN, .28),
    'ישר את הידיים עד הסוף': noReturn('לא מיישרים למעלה', 'elbow', 'head', WRISTS_IN, .45),
    'לאט יותר בירידה — שתי שניות': fast('המשקל צונח לחזה', 'foreArm', 'head', WRISTS_IN),
  },
  pulldown: {
    'בלי להישען אחורה — רק נטייה קלה': { tag: 'נשענים אחורה', part: 'trunk', off: (s) => ({ lean: -36 * s, head: 18 * s, handL: [-.04 * s, -.02 * s, -.20 * s], handR: [.04 * s, -.02 * s, -.20 * s] }), hold: .85, spot: 'behind', touch: { L: ['chest', [.09, .10, -.17]], R: ['chest', [-.09, .10, -.17]] }, az: 60 },
    'משוך עד הסוף — מרפקים למטה, ליד הגוף': short('עוצרים באמצע', 'upperArm', 'behind', ELBOWS, .33),
    'ישר את הידיים למעלה בכל חזרה': noReturn('לא מיישרים למעלה', 'elbow', 'behind', ELBOWS, .42),
    'לאט יותר בעלייה — שליטה': fast('המשקולת חוזרת בבום', 'foreArm', 'behind', ELBOWS),
  },
  seatedRow: {
    'בלי להתנדנד עם הגוף — הגב יציב, הידיים מושכות': { tag: 'מתנדנדים עם הגוף', part: 'trunk', off: (s) => ({ lean: 24 - 56 * s, bend: 18 * (1 - s), head: -14 + 30 * s, ...arms({ f: 14 * (1 - s) }) }), hold: .9, spot: 'side', touch: BACK_CHEST },
    'משוך עד הבטן — מרפקים אחורה': short('לא מושכים עד הבטן', 'upperArm', 'side', { L: ['chest', [-.06, .04, -.17]], R: ['faR', [-.045, .0, .03]] }, .5),
    'שחרר את הידיים קדימה עד הסוף': noReturn('לא משחררים קדימה', 'elbow', 'side', ONE_ARM, .45),
  },
  pushdown: {
    'המרפקים צמודים לגוף — רק האמה זזה': { tag: 'המרפקים בורחים קדימה', part: 'upperArm', off: (s) => arms({ f: 44 * (1 - s * .55) }), hold: .3, spot: 'behind', touch: ELBOWS },
    'ישר את הידיים עד הסוף למטה': short('לא מיישרים למטה', 'elbow', 'behind', ELBOWS, .5),
  },
  lunge: {
    'גב זקוף — חזה למעלה': { tag: 'הגב נופל קדימה', part: 'trunk', off: (s) => ({ lean: 40 * s, bend: 26 * s, head: 6 * s, ...arms({ f: 42 * s }) }), hold: .85, spot: 'side', touch: BACK_CHEST },
    'רד עמוק יותר — הברך האחורית קרוב לרצפה': short('יורדים רק עד האמצע', 'thigh', 'side', { L: ['hips', [-.05, .02, -.16]], R: ['chest', [-.10, .12, .15]] }, .32),
  },
  legPress: {
    'רד עמוק יותר — ברכיים לכיוון החזה': short('יורדים מעט מדי', 'thigh', 'side', { L: ['hips', [-.17, .05, .0]], R: ['shR', [-.06, .03, .03]] }, .5),
    'ישר כמעט עד הסוף — בלי לנעול את הברכיים': noReturn('עוצרים באמצע הדרך', 'knee', 'side', { L: ['thR', [-.09, -.15, .03]], R: ['shR', [-.06, -.03, .03]] }, .5),
    'לאט יותר בירידה': fast('המשקל נופל', 'shin', 'side', { L: ['thR', [-.09, -.15, .03]], R: ['shR', [-.06, -.03, .03]] }),
  },
  legExt: {
    'ישר את הרגל עד הסוף': short('לא מיישרים עד הסוף', 'knee', 'feet', SHINS, .55),
    'לאט יותר — החזק רגע למעלה': fast('בועטים ומפילים', 'shin', 'feet', SHINS),
  },
  legCurl: {
    'כופף עד הסוף': short('עוצרים באמצע', 'knee', 'feet', SHINS, .5),
    'לאט יותר בחזרה': fast('הרגל קופצת חזרה', 'shin', 'feet', SHINS),
  },
  hipThrust: {
    'דחוף את האגן עד הסוף — קו ישר מהברכיים לכתפיים': short('האגן לא עולה עד הסוף', 'hips', 'side', { L: ['hips', [-.10, -.02, -.13]], R: ['thR', [-.09, -.18, -.06]] }, .5),
    'החזק רגע למעלה וכווץ את הישבן': fast('לא עוצרים למעלה', 'hips', 'side', { L: ['hips', [-.10, -.02, -.13]], R: ['thR', [-.09, -.18, -.06]] }),
  },
  dips: {
    'רד עד שהמרפקים בזווית ישרה': short('יורדים מעט מדי', 'elbow', 'behind', HIPS_BEHIND, .28),
    'ישר את הידיים עד הסוף למעלה': noReturn('לא מיישרים למעלה', 'elbow', 'behind', HIPS_BEHIND, .45),
  },
};
TABLE.elbowPress = Object.fromEntries(Object.entries(TABLE.chestPress).map(([k, f]) => [k, { ...f, spot: 'side' as Spot, touch: { L: ['hips', [-.13, .0, -.08]], R: ['chest', [-.07, .05, -.17]] } as Fix['touch'] }]));
TABLE.floorPress = TABLE.chestPress; TABLE.frontRaise = { ...TABLE.lateral, 'עד גובה הכתפיים, לא מעל': { ...TABLE.lateral['עד גובה הכתפיים, לא מעל'], off: (s) => arms({ f: 62 * s }) } }; TABLE.skull = { 'ישר את הידיים עד הסוף למעלה': { ...TABLE.overheadExt['ישר את הידיים עד הסוף למעלה'], spot: 'head', touch: WRISTS_IN }, 'רד עמוק יותר מאחורי הראש': { ...TABLE.overheadExt['רד עמוק יותר מאחורי הראש'], spot: 'head', touch: WRISTS_IN } };

/** Every correction the camera coach can give in this exercise, in the order it checks them. */
export function fixesFor(spec: FormSpec, exId = ''): Fix[] {
  const cues = [...spec.checks.map((c) => c.cue), ...spec.end.map((e) => e.cue)];
  return cues.filter((c, i) => cues.indexOf(c) === i).flatMap((cue) => { const f = TABLE[spec.id]?.[cue]; return f ? [{ cue, ...f, ...(exId === 'machineChestPress' ? { spot: 'side' as Spot, touch: ONE_ARM } : {}) }] : []; });
}

/** The lesson that fits a correction. A rep that stopped short has no words of its own: its lesson is "go all the way". −1 = none. */
export function lessonOf(fixes: Fix[], cue: string | null | undefined): number {
  if (!cue) return -1; const k = fixes.findIndex((f) => f.cue === cue);
  return k < 0 && cue.startsWith('חזרה חלקית') ? fixes.findIndex((f) => f.range?.[0] === 0) : k;
}

/* ---------- which movement and equipment to draw for an exercise ---------- */
const AS: Record<string, string> = { pullup: 'pullup', chinup: 'pullup', pullupNegative: 'pullup', bandAssistedPullup: 'pullup', assistedPullup: 'pullup', gluteBridge: 'gluteBridge', machineChestPress: 'machineChest' };
const swap = (m: Move, from: Prop, to: Prop): Move => ({ ...m, props: m.props.map((p) => (p === from ? to : p)) });
/** the movement as it looks in this exercise: dumbbells, a barbell, a machine */
export function moveFor(exId: string, spec: FormSpec): Move {
  const ex = EX_BY_ID[exId], key = AS[exId] ?? spec.id, eq: string[] = ex?.equip ?? [];
  let m = MOVES[key] ?? MOVES[spec.id];
  if (eq.includes('barbell')) {
    if (spec.id === 'squat') return { ...swap(m, 'goblet', 'backBar'), rest: { ...m.rest, ...both({ f: -18, a: 50, e: 138, tw: 96, pr: -60 }) }, work: { ...m.work, ...both({ f: -18, a: 50, e: 138, tw: 96, pr: -60 }) } };
    m = swap(m, 'db', 'bar');
  }
  if (spec.id === 'hipThrust' && !eq.includes('barbell')) m = { ...m, props: m.props.filter((p) => p !== 'hipBar') };
  return m;
}
export const canShowFix = (exId: string) => { const s = specFor(exId); return !!s && !!(MOVES[s.id]) && fixesFor(s).length > 0; };
export { SPECS };
