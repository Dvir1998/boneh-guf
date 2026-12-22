import { describe, expect, it } from 'vitest';
import { angle, FormCoach, L, MirrorCounter, SPECS, specFor, type P, type PoseFrame } from '../src/engine/form';
import { cleanReps, praiseFor, progressOf, summarize } from '../src/engine/form';
import { EXERCISES } from '../src/content/exercises';

const rad = (d: number) => (d * Math.PI) / 180;
const pt = (x: number, y: number, z = 0, v = 0.99): P => ({ x, y, z, visibility: v });
const toImg = (w: P[]) => w.map((p) => pt(0.5 + p.x * 0.4, 0.35 + p.y * 0.4, p.z, p.visibility));
const blank = () => Array.from({ length: 33 }, () => pt(0, 0));

/** Facing the camera. Arms: shoulder flexion f (forward), abduction a (sideways), elbow angle e. */
function front(o: { eL?: number; eR?: number; fL?: number; fR?: number; aL?: number; aR?: number; lean?: number } = {}): P[] {
  const w = blank();
  const lean = rad(o.lean ?? 0);
  w[L.lHip] = pt(-0.12, 0); w[L.rHip] = pt(0.12, 0);
  w[L.lSh] = pt(-0.2, -0.5 * Math.cos(lean), 0.5 * Math.sin(lean)); w[L.rSh] = pt(0.2, -0.5 * Math.cos(lean), 0.5 * Math.sin(lean));
  w[L.nose] = pt(0, -0.75); w[L.lKn] = pt(-0.12, 0.45); w[L.rKn] = pt(0.12, 0.45); w[L.lAn] = pt(-0.12, 0.9); w[L.rAn] = pt(0.12, 0.9);
  for (const [s, sh, el, wr] of [['L', L.lSh, L.lEl, L.lWr], ['R', L.rSh, L.rEl, L.rWr]] as const) {
    const f = rad((s === 'L' ? o.fL : o.fR) ?? 8), a = rad((s === 'L' ? o.aL : o.aR) ?? 0), e = (s === 'L' ? o.eL : o.eR) ?? 170;
    const sx = s === 'L' ? -1 : 1;
    // upper arm: down, rotated forward by f and out by a
    const d1 = { x: sx * Math.sin(a), y: Math.cos(a) * Math.cos(f), z: -Math.cos(a) * Math.sin(f) };
    const E = w[sh]; const elb = pt(E.x + 0.3 * d1.x, E.y + 0.3 * d1.y, E.z + 0.3 * d1.z); w[el] = elb;
    // forearm bends forward (towards the camera) in the plane of the upper arm and the forward axis
    const th = rad(180 - e);
    const fd = -d1.z; // forward (0,0,-1) · d1
    let nx = -fd * d1.x, ny = -fd * d1.y, nz = -1 - fd * d1.z;
    const nn = Math.hypot(nx, ny, nz); nx /= nn; ny /= nn; nz /= nn;
    const d2 = { x: d1.x * Math.cos(th) + nx * Math.sin(th), y: d1.y * Math.cos(th) + ny * Math.sin(th), z: d1.z * Math.cos(th) + nz * Math.sin(th) };
    w[wr] = pt(elb.x + 0.27 * d2.x, elb.y + 0.27 * d2.y, elb.z + 0.27 * d2.z);
  }
  return w;
}
/** Side-on squat with knee angle k and trunk lean t. */
function sideSquat(k: number, t = 25): P[] {
  const w = blank();
  const al = rad((180 - k) / 2);
  for (const [z, an, kn, hip, sh] of [[-0.1, L.lAn, L.lKn, L.lHip, L.lSh], [0.1, L.rAn, L.rKn, L.rHip, L.rSh]] as const) {
    const A = pt(0, 0.9, z); w[an] = A;
    const K = pt(A.x + 0.45 * Math.sin(al), A.y - 0.45 * Math.cos(al), z); w[kn] = K;
    const H = pt(K.x - 0.45 * Math.sin(al), K.y - 0.45 * Math.cos(al), z); w[hip] = H;
    w[sh] = pt(H.x + 0.5 * Math.sin(rad(t)), H.y - 0.5 * Math.cos(rad(t)), z);
  }
  w[L.lEl] = w[L.lSh]; w[L.rEl] = w[L.rSh]; w[L.lWr] = w[L.lSh]; w[L.rWr] = w[L.rSh];
  return w;
}
const frame = (w: P[], t: number): PoseFrame => ({ world: w, img: toImg(w), t, aspect: 9 / 16 });
/** Run a movement: list of [value, ms] keyframes, 30 fps, linear between them. */
function run(coach: FormCoach, keys: [number, number][], make: (v: number) => P[], t0 = 0) {
  let t = t0; let last = coach.update(frame(make(keys[0][0]), t));
  const outs = [last];
  for (let i = 1; i < keys.length; i++) {
    const [a] = keys[i - 1], [b, ms] = keys[i];
    for (let k = 1; k <= Math.round(ms / 33); k++) { t += 33; last = coach.update(frame(make(a + ((b - a) * k) / Math.round(ms / 33)), t)); outs.push(last); }
  }
  return { last, outs, t };
}
const reps = (n: number, lo: number, hi: number, ms = 800): [number, number][] => { const k: [number, number][] = [[hi, 0]]; for (let i = 0; i < n; i++) k.push([lo, ms], [hi, ms]); k.push([hi, 400]); return k; };

describe('geometry', () => {
  it('the test skeleton has the angles it was built with', () => {
    const w = front({ eL: 90 });
    expect(angle(w[L.lSh], w[L.lEl], w[L.lWr])).toBeCloseTo(90, 0);
    const s = sideSquat(100);
    expect(angle(s[L.lHip], s[L.lKn], s[L.lAn])).toBeCloseTo(100, 0);
  });
});

describe('curls', () => {
  it('counts clean reps, all green', () => {
    const c = new FormCoach(SPECS.curl);
    const { last, outs } = run(c, reps(3, 40, 165), (e) => front({ eL: e, eR: e }));
    expect(last.reps).toBe(3); expect(last.good).toBe(last.total); expect(last.total).toBeGreaterThanOrEqual(3);
    expect(outs.some((o) => o.segs.some((s) => s.state === 'bad'))).toBe(false);
    const good = outs.find((o) => o.cue?.kind === 'good')!.cue!;
    expect(good).toMatchObject({ n: 3 }); // the number is said first, then the praise
    expect(good.text).toBe(praiseFor(3));
    // every counted rep reports itself once, with its depth and time
    const recs = outs.filter((o) => o.rep).map((o) => o.rep!);
    expect(recs.map((r) => r.n)).toEqual([1, 2, 3]);
    expect(recs.every((r) => r.clean === true && r.depth >= 100 && r.sec > 0.5)).toBe(true);
    // progress rises from rest toward the work zone and back
    const pr = outs.map((o) => o.progress).filter((x): x is number => x !== undefined);
    expect(Math.min(...pr)).toBeLessThan(0.15); expect(Math.max(...pr)).toBeGreaterThan(0.95);
  });
  it('elbow swinging forward turns the upper arm red and says so', () => {
    const c = new FormCoach(SPECS.curl);
    const { outs, last } = run(c, reps(2, 40, 165), (e) => front({ eL: e, eR: e, fL: 55, fR: 55 }));
    expect(outs.some((o) => o.segs.some((s) => s.a === L.lSh && s.b === L.lEl && s.state === 'bad'))).toBe(true);
    expect(outs.some((o) => o.cue?.text.includes('המרפק בורח'))).toBe(true);
    expect(last.good).toBe(0);
  });
  it('half reps are not counted, and the coach says why', () => {
    const c = new FormCoach(SPECS.curl);
    const { outs, last } = run(c, reps(3, 92, 165), (e) => front({ eL: e, eR: e }));
    expect(last.reps).toBe(0);
    expect(outs.some((o) => o.cue?.text.includes('חזרה חלקית'))).toBe(true);
    expect(c.summary().partials).toBeGreaterThanOrEqual(2); // the end-of-set card can say how many weren't counted
  });
  it('a steady tilt (camera angle) is fine; swinging back during the rep is not', () => {
    const steady = run(new FormCoach(SPECS.curl), reps(2, 40, 165), (e) => front({ eL: e, eR: e, lean: 20 }));
    expect(steady.last.good).toBe(steady.last.total);
    const swing = run(new FormCoach(SPECS.curl), reps(2, 40, 165), (e) => front({ eL: e, eR: e, lean: e < 120 ? 25 : 0 }));
    expect(swing.outs.some((o) => o.cue?.text.includes('בלי להתנדנד'))).toBe(true);
  });
  it('alternating arms: reps per arm', () => {
    const c = new FormCoach(SPECS.curl);
    let r = run(c, reps(2, 40, 165), (e) => front({ eL: e, eR: 165 }));
    r = run(c, reps(2, 40, 165), (e) => front({ eL: 165, eR: e }), r.t);
    expect(r.last.repsL).toBe(2); expect(r.last.repsR).toBe(2); expect(r.last.reps).toBe(2);
  });
  it('arms out of the picture → asks to step back, counts nothing', () => {
    const c = new FormCoach(SPECS.curl);
    const hide = (w: P[]) => w.map((p, i) => ([L.lWr, L.rWr] as number[]).includes(i) ? { ...p, visibility: 0.1 } : p);
    const { last, outs } = run(c, reps(1, 40, 165), (e) => hide(front({ eL: e, eR: e })));
    expect(last.status).toBe('partial'); expect(last.reps).toBe(0);
    expect(outs.some((o) => o.cue?.text.includes('התרחק'))).toBe(true);
  });
});

describe('squats', () => {
  it('deep reps are good; shallow ones get "go deeper"', () => {
    const c = new FormCoach(SPECS.squat);
    const deep = run(c, reps(2, 85, 172, 1000), (k) => sideSquat(k));
    expect(deep.last.reps).toBe(2); expect(deep.last.good).toBe(2);
    const shallow = run(c, reps(1, 112, 172, 1000), (k) => sideSquat(k), deep.t + 3000);
    expect(shallow.last.reps).toBe(3);
    expect(shallow.outs.some((o) => o.cue?.text.includes('רד עמוק'))).toBe(true);
  });
  it('leaning far forward turns the back red', () => {
    const c = new FormCoach(SPECS.squat);
    const { outs } = run(c, reps(1, 85, 172, 1200), (k) => sideSquat(k, 20 + (172 - k) * 0.9));
    expect(outs.some((o) => o.segs.some((s) => s.state === 'bad'))).toBe(true);
    expect(outs.some((o) => o.cue?.text.includes('חזה למעלה'))).toBe(true);
  });
});

describe('setup', () => {
  it('lateral raises need the person facing the camera', () => {
    const c = new FormCoach(SPECS.lateral);
    const { last } = run(c, [[170, 0], [170, 1500]], () => sideSquat(172));
    expect(['wrongView', 'partial']).toContain(last.status);
  });
  it('maps the app exercises', () => {
    expect(specFor('dbCurl')?.id).toBe('curl'); expect(specFor('gobletSquat')?.id).toBe('squat');
    expect(specFor('dbRdl')?.id).toBe('rdl'); expect(specFor('calfRaise')).toBeUndefined();
  });
  it('nobody in the picture', () => {
    const c = new FormCoach(SPECS.curl);
    const outs = Array.from({ length: 25 }, (_, i) => c.update({ world: [], img: [], t: i * 33, aspect: 0.56 }));
    expect(outs[24].status).toBe('noPerson'); expect(outs.some((o) => o.cue?.text.includes('לא רואה'))).toBe(true);
  });
});

describe('coverage and the counting mirror', () => {
  it('most exercises have technique checks', () => {
    const covered = EXERCISES.filter((e) => specFor(e.id));
    expect(covered.length).toBeGreaterThanOrEqual(75);
    for (const id of ['machineChestPress', 'latPulldown', 'cableRow', 'legPress', 'pushdown', 'benchPress', 'dbLunge', 'hipThrust', 'legExtension', 'legCurl', 'dips', 'machineShoulderPress'])
      expect(specFor(id), id).toBeTruthy();
  });
  it('pulldown: pulls counted, a short pull called out', () => {
    const c = new FormCoach(SPECS.pulldown);
    // arms overhead: abduction ~170, elbow straight → bent
    const { last, outs } = run(c, reps(2, 70, 165, 900), (e) => front({ eL: e, eR: e, aL: 165, aR: 165 }));
    expect(last.reps).toBe(2);
    const short = run(new FormCoach(SPECS.pulldown), reps(1, 92, 165, 900), (e) => front({ eL: e, eR: e, aL: 165, aR: 165 }));
    expect(short.outs.some((o) => o.cue?.text.includes('משוך עד הסוף'))).toBe(true);
    expect(outs.length).toBeGreaterThan(10);
  });
  it('the mirror counts reps of an exercise without rules, from what moves most', () => {
    const m = new MirrorCounter();
    let t = 0, last = m.update(frame(front({ eL: 170, eR: 170 }), t));
    for (let rep = 0; rep < 4; rep++) for (let k = 0; k <= 50; k++) {
      t += 33; const e = 170 - 110 * Math.sin((Math.PI * k) / 50);
      last = m.update(frame(front({ eL: e, eR: e }), t));
    }
    expect(last.reps).toBeGreaterThanOrEqual(3); expect(last.reps).toBeLessThanOrEqual(4);
    expect(last.segs.every((s) => s.state === 'idle')).toBe(true);
  });
  it('the mirror does not count standing still', () => {
    const m = new MirrorCounter();
    let last = m.update(frame(front(), 0));
    for (let k = 1; k < 200; k++) last = m.update(frame(front({ eL: 170 + Math.sin(k) * 2 }), k * 33));
    expect(last.reps).toBe(0);
  });
});

describe('trust: no verdict without a clear picture', () => {
  const go = (opts: { light?: { mean: number; std: number }; roll?: number; scale?: number }) => {
    const c = new FormCoach(SPECS.curl); const outs = [];
    let t = 0;
    for (const [lo, hi] of [[165, 40], [40, 165], [165, 40], [40, 165], [165, 40], [40, 165]]) for (let k = 1; k <= 25; k++) {
      t += 33; const e = lo + ((hi - lo) * k) / 25;
      const w = front({ eL: e, eR: e, fL: 60, fR: 60 }); // elbows clearly forward: a real fault
      const img = toImg(w).map((p) => ({ ...p, x: 0.5 + (p.x - 0.5) * (opts.scale ?? 1), y: 0.5 + (p.y - 0.5) * (opts.scale ?? 1) }));
      outs.push(c.update({ world: w, img, t, aspect: 9 / 16, light: opts.light, roll: opts.roll }));
    }
    return outs;
  };
  it('good conditions: judges (red shown for the real fault)', () => {
    const o = go({ light: { mean: 110, std: 50 } });
    expect(o.some((x) => x.segs.some((s) => s.state === 'bad'))).toBe(true);
    expect(o[o.length - 1].confidence).toBe('judge');
  });
  for (const [name, opts, words] of [
    ['dark', { light: { mean: 22, std: 15 } }, 'חשוך'],
    ['flat light', { light: { mean: 90, std: 12 } }, 'התאורה חלשה'],
    ['tilted phone', { roll: 20 }, 'עקום'],
    ['far away', { scale: 0.35 }, 'רחוק'],
  ] as const) {
    it(`${name}: counts, never green or red, says what to fix`, () => {
      const o = go(opts as never);
      expect(o.some((x) => x.segs.some((s) => s.state === 'good' || s.state === 'bad'))).toBe(false);
      expect(o.some((x) => x.cue?.kind === 'fix')).toBe(false);
      expect(o.some((x) => (x.issue ?? x.now ?? '').includes(words) || x.cue?.text.includes(words))).toBe(true);
      expect(o[o.length - 1].reps).toBe(3);
    });
  }
  it('very dark: does not even count', () => {
    const o = go({ light: { mean: 8, std: 4 } });
    expect(o[o.length - 1].reps).toBe(0); expect(o[o.length - 1].status).toBe('lowQuality');
  });
});

describe('robustness', () => {
  it('a side coming in and out of view never breaks the coach', () => {
    const c = new FormCoach(SPECS.curl);
    for (let i = 0; i < 120; i++) {
      const w = front({ eL: 160 - (i % 30) * 4, eR: 160 - (i % 30) * 4 });
      const img = toImg(w).map((p, k) => (i % 7 < 3 && ([L.rWr, L.rEl] as number[]).includes(k) ? { ...p, visibility: 0.1 } : p));
      expect(() => c.update({ world: w, img, t: i * 33, aspect: 9 / 16 })).not.toThrow();
    }
  });
});

describe('set data for the screen', () => {
  it('progress: 0 at rest, 1 at the depth that counts, capped a little past it', () => {
    const curl = { rest: 140, work: 70, restIsHigh: true };
    expect(progressOf(150, curl)).toBe(0); expect(progressOf(70, curl)).toBe(1); expect(progressOf(105, curl)).toBeCloseTo(0.5);
    expect(progressOf(20, curl)).toBe(1.25);
    const raise = { rest: 25, work: 75, restIsHigh: false };
    expect(progressOf(75, raise)).toBe(1); expect(progressOf(50, raise)).toBeCloseTo(0.5);
  });
  it('summary: averages, and the fix only if it came up more than once', () => {
    const recs = [{ n: 1, clean: true, sec: 2, depth: 110 }, { n: 2, clean: false, sec: 1.4, depth: 90 }];
    expect(summarize(2, 1, 2, recs, new Map([['רד עמוק יותר', 2], ['לאט יותר', 1]]))).toEqual({ reps: 2, good: 1, total: 2, clean: 1, avgDepth: 100, avgSec: 1.7, topFix: 'רד עמוק יותר', partials: 0 });
    expect(summarize(0, 0, 0, [], new Map([['x', 1]]))).toEqual({ reps: 0, good: 0, total: 0, clean: null, avgDepth: null, avgSec: null, topFix: null, partials: 0 });
  });
  it('clean reps are out of the reps, also when each arm is judged on its own', () => {
    expect(cleanReps(2, 4, 4)).toBe(2); expect(cleanReps(2, 3, 4)).toBe(2); expect(cleanReps(4, 1, 8)).toBe(1); expect(cleanReps(3, 0, 0)).toBeNull();
  });
  it('praise changes along the set, never the same two times in a row', () => {
    expect(praiseFor(3)).not.toBe(praiseFor(6)); expect(praiseFor(6)).not.toBe(praiseFor(9));
  });
});
