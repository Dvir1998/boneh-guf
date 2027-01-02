// The app's own 3D people: the seven coaches and a trainee. One sculpted surface per body (public/fig, made by tools/figure/build.py),
// a small skeleton, clothes painted by the shader, and a face that can strain and smile.
import {
  Bone, BufferAttribute, BufferGeometry, CapsuleGeometry, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  Quaternion, Matrix4, Skeleton, SkinnedMesh, SphereGeometry, Uint16BufferAttribute, Uint8BufferAttribute, Vector3, type Material, type Object3D,
} from 'three';
import type { CoachId } from '../content/coaches';

type Side = 'L' | 'R';
type V3 = [number, number, number];
export interface ArmAngles { /** forward */ f?: number; /** out to the side */ a?: number; /** elbow bend */ e?: number; /** turning the arm so the forearm points up */ tw?: number; /** palm: 0 inward, + forward/up, − back/down */ pr?: number }
export interface LegAngles { f?: number; a?: number; k?: number; tw?: number }
/** A body position. Angles in degrees, points in metres. Everything numeric, so two poses can be blended. */
export interface Pose {
  /** hips */ hips: V3; /** lean forward */ lean: number; /** extra bend of the spine, + rounds forward */ bend?: number; roll?: number; /** head: + looks down */ head?: number; headYaw?: number;
  armL?: ArmAngles; armR?: ArmAngles; /** hand points (world of the figure) instead of angles */ handL?: V3; handR?: V3; /** which way the elbow points */ elbowL?: V3; elbowR?: V3; prL?: number; prR?: number; /** hand bent back at the wrist */ wrist?: number;
  /** ankle points */ footL?: V3; footR?: V3; /** toes down (+) */ tipL?: number; tipR?: number; kneeL?: V3; kneeR?: V3; legL?: LegAngles; legR?: LegAngles;
  shrug?: number;
}

const D = Math.PI / 180;
const v = (a: V3) => new Vector3(...a);
const S2 = Math.SQRT1_2;

/* ---------- loading ---------- */
interface MeshEntry { nv: number; nt: number; scale: number; at: number; skin?: 1 }
interface Skel { hips: V3; spine: V3; chest: V3; neck: V3; head: V3; clav: V3; sh: V3; el: V3; wr: V3; hip: V3; kn: V3; an: V3; ua: number; fa: number }
interface People { bones: string[]; mesh: Record<string, MeshEntry>; skel: Record<'man' | 'woman', Skel> }
interface Lib { idx: People; geo: (name: string) => BufferGeometry }
/** raise this whenever tools/figure/build.py is run again: the two files are kept on the phone and must match each other */
const FIG = 1;
let lib: Promise<Lib> | null = null;
export function loadPeople(base = `${import.meta.env.BASE_URL}fig/`): Promise<Lib> {
  lib ??= (async () => {
    const ok = (r: Response) => { if (!r.ok) throw new Error(`fig ${r.status}`); return r; };
    const [idx, buf] = await Promise.all([fetch(`${base}people.json?v=${FIG}`).then(ok).then((r) => r.json() as Promise<People>), fetch(`${base}people.bin?v=${FIG}`).then(ok).then((r) => r.arrayBuffer())]);
    const cache = new Map<string, BufferGeometry>();
    const geo = (name: string) => {
      const had = cache.get(name); if (had) return had;
      const e = idx.mesh[name]; let at = e.at; const pad = () => { at += (4 - (at % 4)) % 4; };
      const q = new Int16Array(buf, at, e.nv * 3); at += e.nv * 6; pad();
      const n = new Int8Array(buf, at, e.nv * 3); at += e.nv * 3; pad();
      const pos = new Float32Array(e.nv * 3); for (let i = 0; i < pos.length; i++) pos[i] = (q[i] / 32767) * e.scale;
      const nor = new Float32Array(e.nv * 3); for (let i = 0; i < nor.length; i++) nor[i] = n[i] / 127;
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nor, 3));
      if (e.skin) {
        g.setAttribute('skinIndex', new Uint8BufferAttribute(new Uint8Array(buf, at, e.nv * 4), 4)); at += e.nv * 4;
        g.setAttribute('skinWeight', new Uint8BufferAttribute(new Uint8Array(buf, at, e.nv * 4), 4, true)); at += e.nv * 4;
      }
      g.setIndex(new Uint16BufferAttribute(new Uint16Array(buf, at, e.nt * 3), 1));
      cache.set(name, g); return g;
    };
    return { idx, geo };
  })();
  lib.catch(() => { lib = null; });
  return lib;
}

/* ---------- looks ---------- */
export interface Look { body: 'man' | 'woman'; skin: string; hair: string; hairMesh: string; beard?: boolean; moustache?: boolean; shirt: string; pants: string; shoe: string; logo: string; wide?: number; tall?: number; iris?: string }
/** beards and brows: a little softer than the hair */
const soft = (c: string) => `#${new Color(c).lerp(new Color('#a5765a'), .22).getHexString()}`;
const TEAM = { shirt: '#26345f', pants: '#1b1c24', shoe: '#f0603a', logo: '#ff8a5c' };
export const COACH_LOOK: Record<CoachId, Look> = {
  alon: { body: 'man', skin: '#c98d68', hair: '#2a1c16', hairMesh: 'short', beard: true, ...TEAM },
  noa: { body: 'woman', skin: '#d79c74', hair: '#4a2b1d', hairMesh: 'tail', ...TEAM },
  tsvika: { body: 'man', skin: '#d39a78', hair: '#8b8d92', hairMesh: 'buzz', moustache: true, wide: 1.13, ...TEAM },
  shaked: { body: 'woman', skin: '#efb491', hair: '#c4501c', hairMesh: 'curly', iris: '#4a7a4a', ...TEAM },
  moti: { body: 'man', skin: '#cc8f6a', hair: '#1f1614', hairMesh: 'wavy', beard: true, wide: 1.05, ...TEAM },
  lia: { body: 'woman', skin: '#e0a37e', hair: '#17141a', hairMesh: 'bob', ...TEAM },
  raz: { body: 'man', skin: '#cf9671', hair: '#3a241a', hairMesh: 'bun', beard: true, ...TEAM },
};
export const TRAINEE_LOOK: Record<'male' | 'female', Look> = {
  male: { body: 'man', skin: '#dba07c', hair: '#6b4427', hairMesh: 'wavy', shirt: '#e9edf2', pants: '#3d6a8c', shoe: '#f4f6f8', logo: '#e9edf2', wide: .97, iris: '#3b5f7d' },
  female: { body: 'woman', skin: '#e2a884', hair: '#7a4b2a', hairMesh: 'tail', shirt: '#e9edf2', pants: '#3d6a8c', shoe: '#f4f6f8', logo: '#e9edf2', iris: '#5b4630' },
};

/* ---------- the figure ---------- */
/** a glowing stretch of the body, in bind-pose space */
interface Glow { a: Vector3; b: Vector3; r: number }
export type Part = 'upperArm' | 'foreArm' | 'elbow' | 'trunk' | 'lowBack' | 'chest' | 'hips' | 'thigh' | 'knee' | 'shin' | 'shoulder';

const RIM = `
  float rim = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
  outgoingLight += uRim * rim;`;

export class Person {
  readonly root = new Group();
  readonly look: Look;
  private bones: Record<string, Bone> = {};
  private sk: Skel;
  private mats: Material[] = [];
  private own: BufferGeometry[] = [];
  private uni = { uShirt: { value: new Color() }, uPants: { value: new Color() }, uSkin: { value: new Color() }, uLogo: { value: new Color() }, uFem: { value: 0 }, uRim: { value: new Color('#30466e') },
    uGa: { value: [new Vector3(), new Vector3()] }, uGb: { value: [new Vector3(), new Vector3()] }, uGr: { value: [0.1, 0.1] }, uGk: { value: 0 }, uGc: { value: new Color('#ff3b3b') }, uGboth: { value: 1 } };
  private face!: { lids: Object3D[]; balls: Object3D[]; brows: Object3D[]; mouth: Mesh; teeth: Mesh };
  private hands: Record<Side, { fist: Mesh; open: Mesh; holder: Group }> = {} as never;
  private feet: Record<Side, Group> = {} as never;

  constructor(L: Lib, look: Look) {
    this.look = look; const s = (this.sk = L.idx.skel[look.body]);
    const u = this.uni; u.uShirt.value.set(look.shirt); u.uPants.value.set(look.pants); u.uSkin.value.set(look.skin); u.uLogo.value.set(look.logo); u.uFem.value = look.body === 'woman' ? 1 : 0;
    const B = (n: string, at: V3, parent?: string, pAt?: V3) => { const b = new Bone(); b.name = n; b.position.set(at[0] - (pAt?.[0] ?? 0), at[1] - (pAt?.[1] ?? 0), at[2] - (pAt?.[2] ?? 0)); this.bones[n] = b; if (parent) this.bones[parent].add(b); return b; };
    const m = (p: V3, k: number): V3 => [p[0] * k, p[1], p[2]];
    B('hips', s.hips); B('spine', s.spine, 'hips', s.hips); B('chest', s.chest, 'spine', s.spine); B('neck', s.neck, 'chest', s.chest); B('head', s.head, 'neck', s.neck);
    for (const [S, k] of [['L', 1], ['R', -1]] as const) {
      B('clav' + S, m(s.clav, k), 'chest', s.chest); B('ua' + S, m(s.sh, k), 'clav' + S, m(s.clav, k)); B('fa' + S, m(s.el, k), 'ua' + S, m(s.sh, k)); B('hand' + S, m(s.wr, k), 'fa' + S, m(s.el, k));
      B('th' + S, m(s.hip, k), 'hips', s.hips); B('sh' + S, m(s.kn, k), 'th' + S, m(s.hip, k)); B('ft' + S, m(s.an, k), 'sh' + S, m(s.kn, k));
    }
    this.root.add(this.bones.hips); this.root.updateMatrixWorld(true);
    const body = new SkinnedMesh(L.geo('body_' + look.body), this.bodyMat());
    body.bind(new Skeleton(L.idx.bones.map((n) => this.bones[n]))); body.frustumCulled = false; body.castShadow = body.receiveShadow = true;
    this.root.add(body);
    this.buildHead(L); this.buildEnds(L);
    this.root.scale.set(look.wide ?? 1, look.tall ?? 1, ((look.wide ?? 1) + 1) / 2);
  }

  private std(color: string, rough = .62): MeshStandardMaterial {
    const mt = new MeshStandardMaterial({ color, roughness: rough });
    mt.onBeforeCompile = (sh) => { sh.uniforms.uRim = this.uni.uRim; sh.fragmentShader = 'uniform vec3 uRim;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `${RIM}\n#include <opaque_fragment>`); };
    mt.customProgramCacheKey = () => 'rim'; this.mats.push(mt); return mt;
  }
  private bodyMat(): MeshStandardMaterial {
    const mt = new MeshStandardMaterial({ color: '#ffffff', roughness: .68 }); this.mats.push(mt);
    mt.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uni);
      sh.vertexShader = 'varying vec3 vB;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vB = position;');
      sh.fragmentShader = `varying vec3 vB; uniform vec3 uShirt, uPants, uSkin, uLogo, uRim, uGc; uniform float uFem, uGk, uGboth; uniform vec3 uGa[2], uGb[2]; uniform float uGr[2];
        float seg(vec3 p, vec3 a, vec3 b){ vec3 ab=b-a; float t=clamp(dot(p-a,ab)/max(dot(ab,ab),1e-6),0.,1.); return length(p-a-t*ab); }
        float gGlow;
        ` + sh.fragmentShader.replace('#include <color_fragment>', `
        vec3 q = vec3(abs(vB.x), vB.yz);
        float arm = dot(q - vec3(mix(.188,.158,uFem), mix(1.43,1.415,uFem), -.012), vec3(.70711,-.70711,0.));
        bool neck = length(vec2(q.x/1.05, q.z+.016)) < mix(.083,.068,uFem) && q.y > 1.4655 - .28*(q.z+.01) || q.y > 1.53;
        bool shirt = q.y > .909 && !neck && !(arm > .1585 && q.x > .2);
        bool pants = !shirt && q.y <= .93 && q.y > mix(.6195, .1525, uFem) && q.x < .3;
        vec3 c = shirt ? uShirt : pants ? uPants : uSkin; float cloth = (shirt || pants) ? 1. : 0.;
        if (shirt) { float hem = min(abs(q.y-.926), q.x>.2 ? abs(arm-.143) : 1.); c *= 1. - .22*smoothstep(.0035,.0015,hem); }
        if (pants && uFem < .5) { c *= 1. - .25*smoothstep(.004,.0015,abs(q.y-.637)); if (abs(q.z) < .010 && q.x > .12) c = mix(c, vec3(1.), .16); }
        if (shirt && vB.z > 0. && vB.x > .052 && vB.x < .104 && abs(vB.y - 1.345) < .0095) c = uLogo;
        if (!shirt && !pants && q.y < .136 && q.x < .3) c = vec3(.93);
        gGlow = 0.; for (int i=0;i<2;i++) { vec3 gp = uGboth > .5 ? q : vB; gGlow = max(gGlow, uGr[i] <= 0. ? 0. : smoothstep(uGr[i], uGr[i]*.55, seg(gp, uGa[i], uGb[i]))); }
        gGlow *= uGk; c = mix(c, uGc, gGlow*.80);
        diffuseColor.rgb = c;`).replace('#include <opaque_fragment>', `outgoingLight += uGc * gGlow * .30;\n${RIM}\n#include <opaque_fragment>`);
    };
    mt.customProgramCacheKey = () => 'body'; return mt;
  }

  private buildHead(L: Lib) {
    const h = this.bones.head, lk = this.look, skin = this.std(lk.skin, .58), hair = this.std(lk.hair, .55);
    const add = (g: BufferGeometry, mt: Material, to: Object3D = h) => { const q = new Mesh(g, mt); q.castShadow = true; to.add(q); return q; };
    add(L.geo('head_' + lk.body), skin); add(L.geo('hair_' + lk.hairMesh), hair);
    if (lk.beard) add(L.geo('beard'), this.std(soft(lk.hair), .7)); if (lk.moustache) add(L.geo('moustache'), hair);
    const fem = lk.body === 'woman', keep = <T extends BufferGeometry>(g: T) => { this.own.push(g); return g; };
    const white = new MeshStandardMaterial({ color: '#fbfaf6', roughness: .25 }), iris = new MeshStandardMaterial({ color: lk.iris ?? '#4a2d1b', roughness: .2 }), pupil = new MeshBasicMaterial({ color: '#120c0a' }), glint = new MeshBasicMaterial({ color: '#ffffff' });
    this.mats.push(white, iris, pupil, glint);
    const ball = keep(new SphereGeometry(.0185, 20, 14)), disc = keep(new SphereGeometry(1, 14, 10)), lid = keep(new SphereGeometry(.0199, 20, 10, 0, Math.PI * 2, 0, Math.PI * .5)), brow = keep(new CapsuleGeometry(fem ? .0026 : .0038, .027, 4, 8));
    const lids: Object3D[] = [], balls: Object3D[] = [], brows: Object3D[] = [];
    const lash = this.std(fem ? '#1a1210' : lk.skin, .6);
    for (const k of [1, -1]) {
      const eye = new Group(); eye.position.set(k * .0318, .1005, .0735); eye.scale.set(1.2, 1.14, 1.02); h.add(eye);
      const g = new Group(); eye.add(g); add(ball, white, g).castShadow = false;
      const i = add(disc, iris, g); i.scale.set(.0098, .0104, .0035); i.position.z = .0166; const pu = add(disc, pupil, g); pu.scale.set(.0052, .0056, .0022); pu.position.z = .0190; const gl = add(disc, glint, g); gl.scale.setScalar(.0019); gl.position.set(.0035, .0042, .0206);
      const up = new Group(); eye.add(up); add(lid, skin, up); if (fem) { const ls = add(keep(new SphereGeometry(.0204, 20, 3, 0, Math.PI, Math.PI * .46, Math.PI * .05)), lash, up); ls.castShadow = false; }
      balls.push(g); lids.push(up);
      const b = add(brow, hair); b.position.set(k * .0325, .1295, .0935); b.rotation.set(0, k * .35, Math.PI / 2); b.userData.k = k; brows.push(b);
    }
    // the mouth is redrawn from two numbers: how much it smiles and how open it is
    const strip = (mt: Material) => { const g = keep(new BufferGeometry()); g.setAttribute('position', new BufferAttribute(new Float32Array(34 * 3), 3)); const ix: number[] = []; for (let i = 0; i < 16; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(ix); const q = new Mesh(g, mt); q.frustumCulled = false; h.add(q); return q; };
    const dark = new MeshBasicMaterial({ color: fem ? '#8a3036' : '#5d2226', side: DoubleSide }), tooth = new MeshBasicMaterial({ color: '#fffdf7', side: DoubleSide }); this.mats.push(dark, tooth);
    this.face = { lids, balls, brows, mouth: strip(dark), teeth: strip(tooth) };
    this.setFace({});
  }
  /** smile −1..1 · strain 0..1 (clenched teeth, squeezed eyes) · open 0..1 · blink 0..1 · gaze in degrees */
  setFace(o: { smile?: number; strain?: number; open?: number; blink?: number; gx?: number; gy?: number }) {
    const { smile = .25, strain = 0, open = 0, blink = 0, gx = 0, gy = 0 } = o, F = this.face;
    const wid = .021 + .007 * Math.max(0, smile) + .005 * strain, h = Math.max(.0016, .016 * open + .0125 * strain), cy = .0405 - .002 * strain;
    const put = (mesh: Mesh, hi: (t: number) => number, lo: (t: number) => number, dz: number, w: number) => {
      const p = mesh.geometry.attributes.position as BufferAttribute;
      for (let i = 0; i <= 16; i++) { const t = (i / 16) * 2 - 1, x = t * w, z = .1035 - 9.5 * x * x + dz; p.setXYZ(i * 2, x, cy + hi(t), z); p.setXYZ(i * 2 + 1, x, cy + lo(t), z); }
      p.needsUpdate = true;
    };
    const arc = (t: number) => .0115 * (smile - 1.2 * strain * .5) * (t * t - .45), edge = (t: number) => (strain > .3 ? Math.pow(1 - Math.pow(Math.abs(t), 5), .5) : Math.sqrt(1 - t * t));
    put(F.mouth, (t) => arc(t) + h * .35 * edge(t) + .0006, (t) => arc(t) - h * .65 * edge(t) - .0006, 0, wid);
    const th = Math.max(open * .45, strain); put(F.teeth, (t) => arc(t) + h * .27 * edge(t) * Math.min(1, th * 3), (t) => arc(t) + (h * .27 - h * .78 * Math.min(1, th)) * edge(t) * Math.min(1, th * 3), .0009, wid * .92);
    F.teeth.visible = th > .06;
    const shut = Math.max(blink, strain * .55, Math.max(0, smile - .6) * .5);
    F.lids.forEach((l) => { l.rotation.x = (-.42 + shut * 1.35); });
    F.balls.forEach((b) => b.rotation.set(-gy * D, gx * D, 0));
    F.brows.forEach((b) => { const k = b.userData.k as number; b.position.y = .1295 + .005 * Math.max(0, smile) - .0055 * strain; b.position.x = k * (.0325 - .003 * strain); b.rotation.z = Math.PI / 2 + k * (-.02 - .36 * strain + .05 * smile); });
  }

  private buildEnds(L: Lib) {
    const skin = this.std(this.look.skin, .6), shoe = new MeshStandardMaterial({ color: this.look.shoe, roughness: .55 }); this.mats.push(shoe);
    shoe.onBeforeCompile = (sh) => { sh.vertexShader = 'varying vec3 vB;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vB = position;'); sh.fragmentShader = 'varying vec3 vB;\n' + sh.fragmentShader.replace('#include <color_fragment>', 'if (vB.y < -.0585) diffuseColor.rgb = vec3(.95); else if (abs(vB.x) < .016 && vB.z > .03 && vB.z < .10 && fract(vB.z*55.) < .45) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.), .75);'); };
    shoe.customProgramCacheKey = () => 'shoe';
    for (const [S, k] of [['L', 1], ['R', -1]] as const) {
      const holder = new Group(); this.bones['hand' + S].add(holder);
      const mk = (n: string) => { const q = new Mesh(L.geo(n), skin); q.castShadow = true; q.scale.set(k * (this.look.body === 'woman' ? .9 : 1.04), this.look.body === 'woman' ? .9 : 1.04, this.look.body === 'woman' ? .9 : 1.04); holder.add(q); return q; };
      if (k < 0) skin.side = DoubleSide;
      this.hands[S] = { fist: mk('fist'), open: mk('open'), holder }; this.grip(S, true);
      const ft = new Group(), q = new Mesh(L.geo('shoe'), shoe); q.castShadow = true; q.scale.setScalar(this.look.body === 'woman' ? .92 : 1.04); q.scale.x *= k; if (k < 0) shoe.side = DoubleSide;
      ft.rotation.y = k * .14; ft.add(q); this.bones['ft' + S].add(ft); this.feet[S] = ft;
    }
  }
  grip(S: Side, closed: boolean) { this.hands[S].fist.visible = closed; this.hands[S].open.visible = !closed; }
  /** things held in the hand hang here: the handle runs along local z, through the middle of the fist */
  holder(S: Side) { return this.hands[S].holder; }
  bone(n: string) { return this.bones[n]; }
  at(n: string, out = new Vector3()) { return this.bones[n].getWorldPosition(out); }
  readonly reach = () => this.sk.ua + this.sk.fa;

  /* ---------- posing ---------- */
  private static frame(along: Vector3, fwd: Vector3) { const y = along.clone().negate().normalize(), z = fwd.clone().addScaledVector(y, -fwd.dot(y)).normalize(), x = new Vector3().crossVectors(y, z); return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z)); }
  private parentQ(b: Object3D) { const q = new Quaternion(); b.parent!.getWorldQuaternion(q); return q; }
  /** world rotation for a bone, relative to the figure */
  private setWorldQ(b: Object3D, q: Quaternion) { b.quaternion.copy(this.parentQ(b).invert().multiply(q)); b.updateMatrixWorld(true); }

  private limb(S: Side, along: Vector3, fwd: Vector3, e: number, pr: number, rootQ: Quaternion, wrist = 0) {
    const k = S === 'L' ? 1 : -1, bind = Person.frame(new Vector3(k * S2, -S2, 0), new Vector3(0, 0, 1)).invert();
    const up = Person.frame(along, fwd);
    this.setWorldQ(this.bones['ua' + S], rootQ.clone().multiply(up).multiply(bind));
    const fa = along.clone().multiplyScalar(Math.cos(e * D)).addScaledVector(fwd, Math.sin(e * D)), ff = fwd.clone().multiplyScalar(Math.cos(e * D)).addScaledVector(along, -Math.sin(e * D));
    const fq = Person.frame(fa, ff);
    this.setWorldQ(this.bones['fa' + S], rootQ.clone().multiply(fq).multiply(bind));
    this.bones['hand' + S].quaternion.identity();
    this.hands[S].holder.quaternion.copy(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), k * 45 * D)).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), k * pr * D)).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), k * wrist * D));
  }

  pose(p: Pose) {
    const B = this.bones, root = new Quaternion(); this.root.getWorldQuaternion(root);
    const X = new Vector3(1, 0, 0), Z = new Vector3(0, 0, 1), Y = new Vector3(0, 1, 0), ax = (a: Vector3, d: number) => new Quaternion().setFromAxisAngle(a, d * D);
    B.hips.position.set(...p.hips); const bend = p.bend ?? 0;
    B.hips.quaternion.copy(ax(X, p.lean - bend * .25)).premultiply(ax(Z, p.roll ?? 0));
    B.spine.quaternion.copy(ax(X, bend * .5)); B.chest.quaternion.copy(ax(X, bend * .75));
    const hd = p.head ?? 0; B.neck.quaternion.copy(ax(X, hd * .45)); B.head.quaternion.copy(ax(Y, p.headYaw ?? 0)).multiply(ax(X, hd * .55));
    for (const S of ['L', 'R'] as const) B['clav' + S].quaternion.identity();
    this.root.updateMatrixWorld(true);
    const inv = root.clone().invert(), local = (o: Object3D) => this.root.worldToLocal(o.getWorldPosition(new Vector3()));
    const sc = this.root.scale;
    for (const [S, k] of [['L', 1], ['R', -1]] as const) {
      // ---- arm
      const chestQ = B.chest.getWorldQuaternion(new Quaternion()).premultiply(inv);
      const hand = S === 'L' ? p.handL : p.handR; let along: Vector3, fwd: Vector3, e: number, pr: number;
      const a = (S === 'L' ? p.armL : p.armR) ?? {};
      const clav = (dir: Vector3) => { const inC = dir.clone().applyQuaternion(chestQ.clone().invert()), elev = Math.acos(Math.max(-1, Math.min(1, -inC.y))) / D; B['clav' + S].quaternion.copy(ax(Z, k * (Math.max(0, elev - 50) * .19 + (p.shrug ?? 0)))); B['clav' + S].updateMatrixWorld(true); };
      if (hand) {
        const T = v(hand); clav(T.clone().sub(local(B['ua' + S])).normalize());
        const s = local(B['ua' + S]), dv = T.clone().sub(s); dv.x *= sc.x; dv.z *= sc.z; const l1 = this.sk.ua, l2 = this.sk.fa, d = Math.min(dv.length(), (l1 + l2) * .999), dir = dv.normalize();
        const pole = v((S === 'L' ? p.elbowL : p.elbowR) ?? [k * .4, -1, -.3]); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
        const ca = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))), sa = Math.sqrt(1 - ca * ca);
        along = dir.clone().multiplyScalar(ca).addScaledVector(pole, sa); fwd = dir.clone().multiplyScalar(sa).addScaledVector(pole, -ca);
        e = 180 - Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2)))) / D; pr = (S === 'L' ? p.prL : p.prR) ?? 0;
      } else {
        const f = (a.f ?? 4) * D, b = (a.a ?? 7) * D; e = a.e ?? 8; pr = a.pr ?? 0;
        along = new Vector3(k * Math.sin(b), -Math.cos(b) * Math.cos(f), Math.cos(b) * Math.sin(f)); fwd = new Vector3(0, Math.sin(f), Math.cos(f)); fwd.addScaledVector(along, -fwd.dot(along)).normalize();
        fwd.applyQuaternion(new Quaternion().setFromAxisAngle(along, -k * (a.tw ?? 0) * D)); // + = the forearm turns up / out
        along.applyQuaternion(chestQ); fwd.applyQuaternion(chestQ); clav(along);
      }
      this.limb(S, along, fwd, e, pr, root, p.wrist);
      // ---- leg
      const hipQ = B.hips.quaternion.clone(), foot = S === 'L' ? p.footL : p.footR, lg = S === 'L' ? p.legL : p.legR, tip = (S === 'L' ? p.tipL : p.tipR) ?? 0; let la: Vector3, lf: Vector3, kb: number;
      if (lg || !foot) {
        const q = lg ?? {}, f = (q.f ?? 0) * D, b = (q.a ?? 3) * D; kb = q.k ?? 2;
        la = new Vector3(k * Math.sin(b), -Math.cos(b) * Math.cos(f), Math.cos(b) * Math.sin(f)); lf = new Vector3(0, Math.sin(f), Math.cos(f)).applyQuaternion(new Quaternion().setFromAxisAngle(la, k * (q.tw ?? 0) * D)); la.applyQuaternion(hipQ); lf.applyQuaternion(hipQ);
      } else {
        const s = local(B['th' + S]), dv = v(foot).sub(s); dv.x *= sc.x; dv.z *= sc.z; const l1 = this.sk.hip[1] - this.sk.kn[1], l2 = this.sk.kn[1] - this.sk.an[1], d = Math.min(dv.length(), (l1 + l2) * .9995), dir = dv.normalize();
        const pole = v((S === 'L' ? p.kneeL : p.kneeR) ?? [k * .28, 0, 1]); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
        const ca = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))), sa = Math.sqrt(1 - ca * ca);
        la = dir.clone().multiplyScalar(ca).addScaledVector(pole, sa); lf = pole.clone().multiplyScalar(ca).addScaledVector(dir, -sa);
        kb = 180 - Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2)))) / D;
      }
      this.setWorldQ(B['th' + S], root.clone().multiply(Person.frame(la, lf)));
      const sd = la.clone().multiplyScalar(Math.cos(kb * D)).addScaledVector(lf, -Math.sin(kb * D)), sf = lf.clone().multiplyScalar(Math.cos(kb * D)).addScaledVector(la, Math.sin(kb * D));
      this.setWorldQ(B['sh' + S], root.clone().multiply(Person.frame(sd, sf)));
      // a planted foot stays flat (or on its toes) whatever the leg does; a free one follows the shin
      if (foot && !lg) this.setWorldQ(B['ft' + S], root.clone().multiply(ax(X, tip))); else B['ft' + S].quaternion.copy(ax(X, tip));
    }
    this.root.updateMatrixWorld(true);
  }

  /* ---------- pointing at a body part ---------- */
  private seg(part: Part): Glow[] {
    const s = this.sk, V = (p: V3) => v(p), at = (a: V3, b: V3, t: number) => V(a).lerp(V(b), t);
    switch (part) {
      case 'upperArm': return [{ a: at(s.sh, s.el, .1), b: V(s.el), r: .115 }];
      case 'foreArm': return [{ a: V(s.el), b: V(s.wr), r: .10 }];
      case 'elbow': return [{ a: V(s.el), b: V(s.el), r: .13 }];
      case 'shoulder': return [{ a: V(s.sh), b: V(s.sh), r: .15 }];
      case 'trunk': return [{ a: new Vector3(0, 1.0, 0), b: new Vector3(0, 1.36, 0), r: .24 }];
      case 'lowBack': return [{ a: new Vector3(0, .98, -.04), b: new Vector3(0, 1.12, -.04), r: .20 }];
      case 'chest': return [{ a: new Vector3(0, 1.28, .05), b: new Vector3(0, 1.34, .05), r: .22 }];
      case 'hips': return [{ a: new Vector3(.05, .95, 0), b: new Vector3(.05, .93, 0), r: .22 }];
      case 'thigh': return [{ a: V(s.hip), b: V(s.kn), r: .15 }];
      case 'knee': return [{ a: V(s.kn), b: V(s.kn), r: .15 }];
      case 'shin': return [{ a: V(s.kn), b: V(s.an), r: .11 }];
    }
  }
  /** k 0..1 how strong; color red → green as it is fixed */
  glow(part: Part | null, k: number, color: Color) {
    const u = this.uni; u.uGk.value = part ? k : 0; if (!part) return;
    const g = this.seg(part); u.uGc.value.copy(color);
    [0, 1].forEach((i) => { const q = g[i]; u.uGr.value[i] = q ? q.r : 0; if (q) { u.uGa.value[i].copy(q.a); u.uGb.value[i].copy(q.b); } });
  }
  dispose() { this.mats.forEach((m) => m.dispose()); this.own.forEach((g) => g.dispose()); }
}

/* ---------- blending ---------- */
export function mixPose(a: Pose, b: Pose, t: number): Pose {
  const mix = (x: unknown, y: unknown): unknown => {
    if (typeof x === 'number' || typeof y === 'number') { const m = (x as number) ?? 0, n = (y as number) ?? 0; return m + (n - m) * t; }
    if (Array.isArray(x) && Array.isArray(y)) return x.map((q, i) => mix(q, y[i]));
    if (x === undefined || y === undefined) return x ?? y;
    const o: Record<string, unknown> = {}; for (const k of new Set([...Object.keys(x as object), ...Object.keys(y as object)])) o[k] = mix((x as Record<string, unknown>)[k], (y as Record<string, unknown>)[k]);
    return o;
  };
  return mix(a, b) as Pose;
}
