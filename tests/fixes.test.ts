import { beforeEach, describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { canShowFix, fixesFor, lessonOf, MOVES, moveFor } from '../src/content/fixes';
import { EXERCISES } from '../src/content/exercises';
import { FormCoach, L, SPECS, specFor, type P } from '../src/engine/form';
import { addPose, beats, poseAt, repPhase } from '../src/lib/fixScene';
import { mixPose, type Pose } from '../src/lib/people';
import { lastFix, rememberSet } from '../src/lib/fixMemory';

/** two poses are the same when they differ only in fields that are zero or the natural knee direction */
const same = (p: Pose) => JSON.stringify(Object.fromEntries(Object.entries(p).filter(([k, v]) => v && !(k.startsWith('knee')) ).map(([k, v]) => [k, typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, q]) => q)) : v])));

describe('the coach corrects: content', () => {
  it('every correction the camera can say has a 3D lesson, in every exercise', () => {
    for (const s of Object.values(SPECS)) {
      const cues = new Set([...s.checks.map((c) => c.cue), ...s.end.map((e) => e.cue)]);
      expect(new Set(fixesFor(s).map((f) => f.cue)), s.id).toEqual(cues);
      expect(MOVES[s.id], s.id).toBeTruthy();
    }
    const shown = EXERCISES.filter((e) => canShowFix(e.id)).length;
    expect(shown).toBe(EXERCISES.filter((e) => specFor(e.id)).length); expect(shown).toBeGreaterThanOrEqual(75);
  });
  it('the coach says each correction in a recorded voice', () => {
    const { lines } = JSON.parse(readFileSync('public/voice/cam.json', 'utf8'));
    for (const s of Object.values(SPECS)) for (const f of fixesFor(s)) expect(lines[f.cue], f.cue).toBeTypeOf('number');
  });
  it('each lesson really looks wrong first and right at the end', () => {
    for (const e of EXERCISES) { const s = specFor(e.id); if (!s) continue; const m = moveFor(e.id, s);
      for (const f of fixesFor(s, e.id)) {
        const diff = JSON.stringify(poseAt(m, f, f.hold === 0 ? .1 : 1, 1)) !== JSON.stringify(poseAt(m, f, f.hold === 0 ? .1 : 1, 0)) || JSON.stringify(poseAt(m, f, 0, 1)) !== JSON.stringify(poseAt(m, f, 0, 0));
        expect(diff || !!f.fast, `${e.id} ${f.cue}`).toBe(true);
        expect(same(poseAt(m, f, 1, 0))).toBe(same(mixPose(m.rest, m.work, 1)));
        const b = beats(m, f); expect(b.bad + b.step + b.fix + b.good).toBeLessThan(20);
      } }
  });
  it('no pose ever holds a broken number', () => {
    const walk = (x: unknown, at: string): void => { if (typeof x === 'number') expect(Number.isFinite(x), at).toBe(true); else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) walk(v, `${at}.${k}`); };
    for (const s of Object.values(SPECS)) for (const f of fixesFor(s)) for (const p of [0, .3, .7, 1]) for (const w of [0, .5, 1]) walk(poseAt(MOVES[s.id], f, p, w), `${s.id} ${f.tag}`);
  });
  it('the sculpted people are there', () => { expect(existsSync('public/fig/people.bin')).toBe(true); const j = JSON.parse(readFileSync('public/fig/people.json', 'utf8')); for (const n of ['body_man', 'body_woman', 'hair_bob', 'fist', 'open', 'shoe']) expect(j.mesh[n]).toBeTruthy(); });
  it('a partial rep leads to the "all the way" lesson', () => { const f = fixesFor(SPECS.curl); expect(f[lessonOf(f, 'חזרה חלקית — לא נספרה. תעשה טווח תנועה מלא')].cue).toContain('עלה עד הסוף'); expect(lessonOf(f, 'משהו אחר')).toBe(-1); expect(lessonOf(f, null)).toBe(-1); });
  it('rep timing starts and ends at rest', () => { expect(repPhase(0, 3)).toBe(0); expect(repPhase(1.45, 3)).toBe(1); expect(repPhase(2.95, 3)).toBe(0); });
  it('adding to a pose changes only what it names', () => { const p: Pose = { hips: [0, 1, 0], lean: 5, armL: { f: 10 } }; expect(addPose(p, { lean: 10, armL: { f: 5 } }, .5)).toEqual({ hips: [0, 1, 0], lean: 10, armL: { f: 12.5 } }); });
});

describe('remembering what was corrected', () => {
  const box = new Map<string, string>();
  beforeEach(() => { box.clear(); (globalThis as never as { localStorage: unknown }).localStorage = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) }; });
  it('keeps the main mistake, counts repeats, and lets go after a clean set', () => {
    expect(rememberSet('curl', { reps: 8, clean: 3, topFix: 'X' })).toBeNull(); expect(lastFix('curl')).toMatchObject({ cue: 'X', times: 1 });
    rememberSet('curl', { reps: 8, clean: 5, topFix: 'X' }); expect(lastFix('curl')!.times).toBe(2);
    expect(rememberSet('curl', { reps: 3, clean: 3, topFix: null })).toBeNull(); expect(lastFix('curl')).toBeTruthy(); // too few reps to say it's behind them
    expect(rememberSet('curl', { reps: 6, clean: 6, topFix: null })).toBe('X'); expect(lastFix('curl')).toBeNull();
  });
  it('survives garbage', () => { box.set('sn-fixes', '{oops'); expect(lastFix('curl')).toBeNull(); });
});

/* ---------- the hand on the live picture ---------- */
const pt = (x: number, y: number, z = 0): P => ({ x, y, z, visibility: .99 });
/** side-on, facing right: upper arm f° forward, elbow bent to e°, trunk leaning t° */
function side(f: number, e: number, t = 0): P[] {
  const r = Math.PI / 180, w = Array.from({ length: 33 }, () => pt(0, 0)); const sh = [.5 * Math.sin(t * r), -.5 * Math.cos(t * r)];
  for (const [z, S, E, W, H, K, A] of [[-.15, L.lSh, L.lEl, L.lWr, L.lHip, L.lKn, L.lAn], [.15, L.rSh, L.rEl, L.rWr, L.rHip, L.rKn, L.rAn]]) {
    w[H] = pt(0, 0, z); w[S] = pt(sh[0], sh[1], z); w[K] = pt(0, .45, z); w[A] = pt(0, .9, z);
    w[E] = pt(sh[0] + .3 * Math.sin(f * r), sh[1] + .3 * Math.cos(f * r), z); const a = (f + 180 - e) * r; w[W] = pt(w[E].x + .27 * Math.sin(a), w[E].y + .27 * Math.cos(a), z);
  }
  w[L.nose] = pt(sh[0] + .08, sh[1] - .25); return w;
}
const ASP = 9 / 16;
const toImg = (w: P[]) => w.map((p) => ({ ...p, x: .5 + (p.x * .4) / ASP, y: .4 + p.y * .4 }));
function play(c: FormCoach, keys: [number, number, number][], t0 = 0) { let t = t0; const outs = []; for (let i = 1; i < keys.length; i++) for (let k = 1; k <= 24; k++) { t += 33; const m = (j: 0 | 1 | 2) => keys[i - 1][j] + ((keys[i][j] - keys[i - 1][j]) * k) / 24; const w = side(m(0), m(1), m(2)); outs.push({ o: c.update({ world: w, img: toImg(w), t, aspect: ASP }), img: toImg(w) }); } return { outs, t }; }

describe('the coach\'s hand on the live picture', () => {
  it('elbow ahead: leads it back next to the ribs, and only while it is wrong', () => {
    const { outs } = play(new FormCoach(SPECS.curl), [[5, 168, 0], [5, 168, 0], [70, 45, 0], [70, 45, 0], [5, 168, 0]]);
    const g = outs.filter((x) => x.o.guide); expect(g.length).toBeGreaterThan(5);
    const { o, img } = g[Math.floor(g.length / 2)]; expect(o.guide).toMatchObject({ kind: 'fix', joint: expect.any(Number) });
    const s = o.guide!.joint === L.lEl ? L.lSh : L.rSh; // straight down from the shoulder, at the arm's own length
    expect(Math.abs(o.guide!.to.x - img[s].x) * ASP).toBeLessThan(.02); expect(o.guide!.to.y - img[s].y).toBeCloseTo(.12, 1);
    expect(outs[5].o.guide).toBeUndefined();
  });
  it('a clean rep after a wrong one is celebrated once, and listed at the end', () => {
    const c = new FormCoach(SPECS.curl), bad: [number, number, number][] = [[5, 168, 0], [70, 40, 0], [5, 168, 0]], ok: [number, number, number][] = [[5, 168, 0], [6, 40, 0], [5, 168, 0], [5, 168, 0]];
    play(c, [[5, 168, 0], [5, 168, 0]]); const a = play(c, bad, 1000), b = play(c, ok, a.t), d = play(c, ok, b.t);
    expect(a.outs.some((x) => x.o.fixed)).toBe(false); expect(b.outs.filter((x) => x.o.fixed).map((x) => x.o.fixed)).toEqual([SPECS.curl.checks[0].cue]); expect(d.outs.some((x) => x.o.fixed)).toBe(false);
    expect(c.summary().fixed).toEqual([SPECS.curl.checks[0].cue]);
  });
  it('after a short rep, shows where to get to; a full rep clears it', () => {
    const c = new FormCoach(SPECS.curl); play(c, [[5, 168, 0], [5, 168, 0]]);
    const a = play(c, [[5, 168, 0], [5, 88, 0], [5, 168, 0]], 1000); expect(a.outs.some((x) => x.o.guide)).toBe(false);
    const b = play(c, [[5, 168, 0], [5, 40, 0], [5, 168, 0]], a.t + 2000); const g = b.outs.filter((x) => x.o.guide?.kind === 'reach'); expect(g.length).toBeGreaterThan(3); expect([L.lWr, L.rWr]).toContain(g[0].o.guide!.joint);
    expect(play(c, [[5, 168, 0], [5, 40, 0], [5, 168, 0]], b.t).outs.some((x) => x.o.guide)).toBe(false);
  });
});

describe('reps that keep turning back early', () => {
  const S: [number, number, number] = [5, 168, 0];
  it('never straightening: after the second time the coach says so, instead of a silent 0', () => {
    const c = new FormCoach(SPECS.curl); play(c, [S, S]); const k: [number, number, number][] = [S]; for (let i = 0; i < 4; i++) k.push([8, 40, 0], [6, 118, 0]);
    const { outs } = play(c, k, 1000); expect(outs.some((x) => x.o.cue?.text === SPECS.curl.end[1].cue)).toBe(true);
    expect(c.summary().partials).toBeGreaterThanOrEqual(2); // the card must not say "full range in every rep"
    const ok = play(c, [[6, 118, 0], S, [6, 40, 0], S, [6, 40, 0], S, S], 9000); expect(ok.outs.filter((x) => x.o.fixed).length).toBe(1); // and straightening up is celebrated, once
  });
  it('fidgeting, swinging arms while walking and a shaky picture say nothing', () => {
    const c = new FormCoach(SPECS.curl); const k: [number, number, number][] = [S]; for (let i = 0; i < 8; i++) k.push([20, 148, 0], [-15, 166, 0]);
    expect(play(c, k).outs.filter((x) => x.o.cue?.kind === 'fix')).toEqual([]);
    let n = 1; const rnd = () => ((n = (n * 16807) % 2147483647) / 2147483647 - .5); const d = new FormCoach(SPECS.curl); let t = 0; const said: string[] = [];
    for (let r = 0; r < 6; r++) for (let i = 0; i < 70; i++) { const e = 103 + 62 * Math.cos((2 * Math.PI * i) / 70) + rnd() * 9; const w = side(6, e, rnd() * 3); const o = d.update({ world: w, img: toImg(w), t: (t += 33), aspect: ASP }); if (o.cue?.kind === 'fix') said.push(o.cue.text); }
    expect(said).toEqual([]); expect(d.summary().reps).toBeGreaterThanOrEqual(5);
  });
});
