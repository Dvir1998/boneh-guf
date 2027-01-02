// The 3D lessons against the camera coach itself: our own figure performs every mistake and every clean movement, and the
// engine that watches real people has to agree — the mistake is caught with the same words, the clean version passes.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { fixesFor, MOVES, type Fix, type Move } from '../src/content/fixes';
import { FormCoach, L, SPECS, type FormSpec, type P } from '../src/engine/form';
import { poseAt, repPhase } from '../src/lib/fixScene';
import { Person, TRAINEE_LOOK } from '../src/lib/people';

const geo = () => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(9), 3)); g.setAttribute('skinIndex', new BufferAttribute(new Uint8Array(12), 4)); g.setAttribute('skinWeight', new BufferAttribute(new Float32Array(12), 4)); return g; };
const man = new Person({ idx: JSON.parse(readFileSync('public/fig/people.json', 'utf8')), geo } as never, TRAINEE_LOOK.male);
const JOINTS: [number, string][] = [[L.lSh, 'uaL'], [L.rSh, 'uaR'], [L.lEl, 'faL'], [L.rEl, 'faR'], [L.lWr, 'handL'], [L.rWr, 'handR'], [L.lHip, 'thL'], [L.rHip, 'thR'], [L.lKn, 'shL'], [L.rKn, 'shR'], [L.lAn, 'ftL'], [L.rAn, 'ftR']];
const AZ = { side: 78, front: 12, any: 62 }, ASP = 9 / 16;
function see(az: number) {
  const a = (az * Math.PI) / 180, right = new Vector3(Math.cos(a), 0, -Math.sin(a)), toCam = new Vector3(Math.sin(a), 0, Math.cos(a)), hip = man.at('thL').add(man.at('thR')).multiplyScalar(.5);
  const w: P[] = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 0 })); const put = (i: number, p: Vector3) => { const q = p.sub(hip); w[i] = { x: q.dot(right), y: -q.y, z: -q.dot(toCam), visibility: .97 }; };
  JOINTS.forEach(([i, b]) => put(i, man.at(b))); put(L.nose, man.bone('head').localToWorld(new Vector3(0, .09, .11)));
  const c = { x: hip.dot(right), y: hip.y }; return { world: w, img: w.map((p) => ({ ...p, x: .5 + ((p.x + c.x) * .36) / ASP, y: .5 + (p.y + .9 - c.y) * .36 })) };
}
/** three repetitions of a movement, wrong (w=1) or clean (w=0), watched at 25 frames a second */
function watch(spec: FormSpec, m: Move, f: Fix, w: number, az: number) {
  const c = new FormCoach(spec), said = new Set<string>(); let t = 0; const sec = f.fast && w ? m.sec / f.fast : m.sec; let partial = 0;
  const one = (s: number, k: number) => { man.pose(poseAt(m, f, s, f.fast ? 0 : k)); const o = c.update({ ...see(az), t: (t += 40), aspect: ASP }); if (o.cue) said.add(o.cue.text); };
  for (let i = 0; i < 40; i++) one(0, 0);
  for (let r = 0; r < 4; r++) { for (let x = 0; x < sec; x += .04) one(repPhase(x, sec), w); for (let i = 0; i < (f.fast ? 70 : 20); i++) one(0, w); }
  const s = c.summary(); partial = s.partials; return { said, s, partial };
}
const view = (spec: FormSpec, f: Fix) => (f.cue.includes('הברכיים החוצה') ? 8 : AZ[spec.view]);

describe('the lessons and the camera coach agree', () => {
  for (const spec of Object.values(SPECS)) for (const f of fixesFor(spec)) {
    it(`${spec.id}: ${f.tag}`, () => {
      const m = MOVES[spec.id], bad = watch(spec, m, f, 1, view(spec, f)), ok = watch(spec, m, f, 0, view(spec, f));
      const caught = bad.said.has(f.cue) || (!!f.range && f.range[0] === 0 && [...bad.said].some((x) => x.startsWith('חזרה חלקית')));
      expect(caught, `wrong: said ${[...bad.said].join(' / ')} · ${JSON.stringify(bad.s)}`).toBe(true);
      expect(ok.s.reps, `clean: said ${[...ok.said].join(' / ')}`).toBe(4); expect(ok.s.clean, `clean: said ${[...ok.said].join(' / ')}`).toBe(4);
    });
  }
});
