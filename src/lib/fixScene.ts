// The stage of "the coach corrects": the trainee makes the mistake, the coach walks in, puts a hand in the right place,
// guides the body to the right position, and the trainee carries on clean. Everything is drawn live, nothing is a video.
import {
  BoxGeometry, CircleGeometry, Color, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial, MeshBasicMaterial, Object3D,
  PCFSoftShadowMap, PerspectiveCamera, Quaternion, RingGeometry, Scene, ShadowMaterial, Vector3, WebGLRenderer, type BufferGeometry, type Material,
} from 'three';
import type { Fix, Move, Prop, Spot } from '../content/fixes';
import { loadPeople, mixPose, Person, type Look, type Pose } from './people';

export type Beat = 'bad' | 'step' | 'fix' | 'good';
type V3 = [number, number, number];
const UP = new Vector3(0, 1, 0), RED = new Color('#ff2f2f'), GREEN = new Color('#22d36b');
const ease = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };
const out = (t: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);

/** Adds a change to a pose; only the fields it names. */
export function addPose(p: Pose, d: Partial<Pose>, k: number): Pose {
  const add = (x: unknown, y: unknown): unknown => {
    if (typeof y === 'number') return ((x as number) ?? 0) + y * k;
    if (Array.isArray(y)) return y.map((q, i) => ((x as number[])?.[i] ?? 0) + q * k);
    const o: Record<string, unknown> = { ...(x as object) }; for (const n of Object.keys(y as object)) o[n] = add(o[n], (y as Record<string, unknown>)[n]); return o;
  };
  // a knee direction starts from the natural one (slightly out), not from nothing
  const base: Pose = { ...p, ...(d.kneeL && !p.kneeL ? { kneeL: [.28, 0, 1] as V3 } : {}), ...(d.kneeR && !p.kneeR ? { kneeR: [-.28, 0, 1] as V3 } : {}) };
  return add(base, d) as Pose;
}

/** Where the movement is (0 rest … 1 work) at time t of a repetition: down a little slower than up, with a breath at the ends. */
export function repPhase(t: number, sec: number): number {
  const x = (t / sec) % 1;
  return x < .44 ? ease(x / .44) : x < .52 ? 1 : x < .92 ? 1 - ease((x - .52) / .40) : 0;
}
/** How one mistake looks: w = how wrong (1 the mistake, 0 clean). */
export function poseAt(m: Move, f: Fix, s: number, w: number): Pose {
  const [a, b] = f.range ?? [0, 1], sw = a + (b - a) * s, q = s + (sw - s) * w;
  const p = mixPose(m.rest, m.work, q);
  return f.off ? addPose(p, f.off(q), w) : p;
}

const DIR: Record<Spot, [number, number]> = { behind: [-.34, -1], side: [-1, -.10], front: [-.30, 1], head: [-.16, -1], feet: [-1, .12] };
const BAD_REPS = 2, GOOD_REPS = 2;
/** How long each part of the lesson takes, in seconds. */
export function beats(m: Move, f: Fix) { const bad = f.fast ? (m.sec / f.fast) * 3 + .5 : m.sec * BAD_REPS * .86; return { bad, step: 1.0, fix: 2.3, good: m.sec * GOOD_REPS + .5 }; }

export class FixScene {
  private r: WebGLRenderer; private sc = new Scene(); private cam = new PerspectiveCamera(27, 1, .1, 30);
  private me!: Person; private coach!: Person; private props = new Group(); private follow: (() => void)[] = [];
  private gone: (BufferGeometry | Material)[] = [];
  private m!: Move; private fixes: Fix[] = []; private i = 0; private t = 0; private beat: Beat = 'bad'; private w = 1;
  private spotAt = new Vector3(); private idleAt = new Vector3(); private yaw = 0; private plan!: { h: number; lean: number };
  private focusY = 1; private orbit = 0; private orbitTo = 0; private az = 0; private ring!: Mesh; private ready = false;
  playing = true;
  /** draw one more frame even while paused (after a turn or a resize) */
  drawOnce = false;
  previewing = false;
  onBeat?: (b: Beat, fix: Fix, index: number) => void;
  /** one lesson finished; return the next one to play */
  onDone?: (index: number) => number;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.r = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    this.r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); this.r.shadowMap.enabled = true; this.r.shadowMap.type = PCFSoftShadowMap;
  }
  async load(move: Move, fixes: Fix[], looks: { coach: Look; trainee: Look }) {
    const L = await loadPeople();
    this.m = move; this.fixes = fixes;
    const s = this.sc;
    s.add(new HemisphereLight('#f4f6ff', '#3a3550', 1.35));
    const key = new DirectionalLight('#fff0dc', 2.5); key.position.set(2.2, 4.2, 2.8); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 5; key.shadow.bias = -.0006; key.shadow.normalBias = .02;
    Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2.4, bottom: -1.4, near: 1, far: 9 }); s.add(key);
    const rim = new DirectionalLight('#7aa7ff', 1.5); rim.position.set(-2.5, 2.4, -2.6); s.add(rim);
    const fl = new Mesh(this.keep(new CircleGeometry(6, 48)), this.keep(new ShadowMaterial({ opacity: .38 }))); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; s.add(fl);
    const disc = new Mesh(this.keep(new CircleGeometry(1.35, 64)), this.keep(new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .07, depthWrite: false }))); disc.rotation.x = -Math.PI / 2; disc.position.y = .001; s.add(disc);
    this.ring = new Mesh(this.keep(new RingGeometry(1.33, 1.37, 96)), this.keep(new MeshBasicMaterial({ color: '#ff3b3b', transparent: true, opacity: .8, depthWrite: false }))); this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = .003; s.add(this.ring);
    this.me = new Person(L, looks.trainee); this.coach = new Person(L, looks.coach); s.add(this.me.root, this.coach.root, this.props);
    const open = !!move.openHands; this.me.grip('L', !open); this.me.grip('R', !open);
    this.me.pose(move.rest); move.props.forEach((p) => this.prop(p));
    this.ready = true; this.start(0, true);
  }

  private keep<T extends BufferGeometry | Material>(x: T): T { this.gone.push(x); return x; }

  /* ---------- equipment ---------- */
  private mats: Record<string, MeshStandardMaterial> = {};
  private mat(k: 'steel' | 'dark' | 'pad' | 'plate' | 'rope'): MeshStandardMaterial {
    return (this.mats[k] ??= this.keep(new MeshStandardMaterial({ steel: { color: '#c9ced8', metalness: .75, roughness: .32 }, dark: { color: '#2b2f3a', metalness: .35, roughness: .55 }, pad: { color: '#20232d', roughness: .78 }, plate: { color: '#ff6b4a', roughness: .5 }, rope: { color: '#11141b', roughness: .7 } }[k])));
  }
  private add(g: BufferGeometry, k: Parameters<FixScene['mat']>[0], at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], to: Object3D = this.props) { const q = new Mesh(this.keep(g), this.mat(k)); q.position.set(...at); q.rotation.set(...rot); q.castShadow = q.receiveShadow = true; to.add(q); return q; }
  private box(w: number, h: number, d: number, k: Parameters<FixScene['mat']>[0], at: V3, rot?: V3, to?: Object3D) { return this.add(new BoxGeometry(w, h, d), k, at, rot, to); }
  private cyl(r: number, l: number, k: Parameters<FixScene['mat']>[0], at: V3, rot?: V3, to?: Object3D, r2 = r) { return this.add(new CylinderGeometry(r, r2, l, 20), k, at, rot, to); }
  /** a padded board with rounded long edges */
  private padding(w: number, h: number, d: number, at: V3, rot: V3 = [0, 0, 0]) { const g = new Group(); g.position.set(...at); g.rotation.set(...rot); this.props.add(g); this.box(w - h, h, d, 'pad', [0, 0, 0], undefined, g); for (const k of [1, -1]) this.cyl(h / 2, d, 'pad', [k * (w - h) / 2, 0, 0], [Math.PI / 2, 0, 0], g); return g; }
  private dumbbell(to: Object3D, axis: 'z' | 'y' = 'z') { const g = new Group(); if (axis === 'z') g.rotation.x = Math.PI / 2; to.add(g); this.cyl(.0145, .15, 'steel', [0, 0, 0], undefined, g); for (const k of [1, -1]) { this.add(new CylinderGeometry(.052, .052, .062, 6), 'dark', [0, k * .105, 0], undefined, g); this.add(new CylinderGeometry(.044, .052, .012, 6), 'plate', [0, k * .142, 0], k > 0 ? undefined : [Math.PI, 0, 0], g); } return g; }
  private bar(len: number, plates: boolean) { const g = new Group(); this.cyl(.0135, len, 'steel', [0, 0, 0], [0, 0, Math.PI / 2], g); if (plates) for (const k of [1, -1]) { this.cyl(.155, .042, 'plate', [k * (len / 2 - .13), 0, 0], [0, 0, Math.PI / 2], g); this.cyl(.11, .034, 'dark', [k * (len / 2 - .085), 0, 0], [0, 0, Math.PI / 2], g); this.cyl(.028, .17, 'steel', [k * (len / 2 - .07), 0, 0], [0, 0, Math.PI / 2], g); } this.props.add(g); return g; }
  /** middle of the closed hand, where a handle goes through */
  private gripAt(S: 'L' | 'R') { const k = S === 'L' ? 1 : -1; return this.me.holder(S).localToWorld(new Vector3(k * -.020, -.070, 0)); }
  private between(g: Object3D) { const a = this.gripAt('L'), b = this.gripAt('R'); g.position.copy(a).add(b).multiplyScalar(.5); g.quaternion.setFromUnitVectors(new Vector3(1, 0, 0), a.sub(b).normalize()); }
  private cable(from: V3, to: () => Vector3) { const q = this.cyl(.006, 1, 'rope', [0, 0, 0]); const a = new Vector3(...from); this.follow.push(() => { const b = to(), d = b.clone().sub(a); q.position.copy(a).addScaledVector(d, .5); q.scale.set(1, d.length(), 1); q.quaternion.setFromUnitVectors(UP, d.normalize()); }); }
  private limbTo(r: number, k: Parameters<FixScene['mat']>[0], a: () => Vector3, b: () => Vector3) { const q = this.cyl(r, 1, k, [0, 0, 0]); this.follow.push(() => { const p = a(), d = b().sub(p); q.position.copy(p).addScaledVector(d, .5); q.scale.set(1, d.length(), 1); q.quaternion.setFromUnitVectors(UP, d.normalize()); }); }
  private post(x: number, z: number, h: number) { this.box(.06, h, .06, 'dark', [x, h / 2, z]); this.box(.10, .03, .36, 'dark', [x, .015, z]); }

  private prop(p: Prop) {
    const me = this.me, rest = this.m.rest, hip = rest.hips, mid = () => this.gripAt('L').add(this.gripAt('R')).multiplyScalar(.5);
    switch (p) {
      case 'db': for (const S of ['L', 'R'] as const) { const d = this.dumbbell(me.holder(S)); d.position.set((S === 'L' ? 1 : -1) * -.020, -.070, 0); } break;
      case 'bar': { const b = this.bar(1.5, true); this.follow.push(() => this.between(b)); break; }
      case 'goblet': { const g = new Group(); this.dumbbell(g, 'y').scale.setScalar(1.25); this.props.add(g); this.follow.push(() => { g.position.copy(mid()); const q = new Quaternion(); me.bone('chest').getWorldQuaternion(q); g.quaternion.copy(q); }); break; }
      case 'backBar': { const b = this.bar(1.7, true); me.bone('chest').add(b); b.position.set(0, .225, -.118); break; }
      case 'hipBar': { const b = this.bar(1.5, true); me.bone('hips').add(b); b.position.set(0, .0, .135); const pd = this.cyl(.045, .34, 'pad', [0, 0, 0], [0, 0, Math.PI / 2], b); pd.castShadow = true; break; }
      case 'bench': this.padding(.30, .07, 1.10, [0, .385, -.16]); this.box(.06, .05, .95, 'dark', [0, .33, -.16]); for (const z of [-.56, .24]) { this.box(.05, .31, .05, 'dark', [0, .17, z]); this.box(.44, .035, .06, 'dark', [0, .018, z]); } break;
      case 'benchBack': this.padding(1.05, .08, .32, [0, .385, -.60], [0, 0, 0]); this.box(.9, .04, .2, 'dark', [0, .32, -.60]); for (const x of [-.38, .38]) this.box(.05, .31, .28, 'dark', [x, .16, -.60]); break;
      case 'seat': { const y = hip[1] - .115; this.padding(.34, .07, this.m.props.includes('cableRow') ? .62 : .36, [0, y - .035, hip[2] + .02]); this.box(.07, y - .07, .07, 'dark', [0, (y - .07) / 2, hip[2]]); this.box(.42, .03, .34, 'dark', [0, .016, hip[2]]);
        if (this.m.props.includes('press')) this.padding(.30, .07, .62, [0, y + .42, hip[2] - .215], [Math.PI / 2 - .21, 0, 0]); break; }
      case 'preacher': { const a = me.at('uaL').add(me.at('uaR')).multiplyScalar(.5), b = me.at('faL').add(me.at('faR')).multiplyScalar(.5), d = b.clone().sub(a).normalize(), n = new Vector3(0, -d.z, d.y).multiplyScalar(d.z > 0 ? 1 : -1); const c = b.clone().addScaledVector(d, -.03).addScaledVector(n, .075); const g = this.padding(.52, .07, .34, [c.x, c.y, c.z], [Math.atan2(-d.y, d.z), 0, 0]); this.box(.07, c.y, .07, 'dark', [0, c.y / 2 - .04, c.z + .02]); g.updateMatrixWorld(); break; }
      case 'cableRow': { const z = 1.22; this.box(.16, 1.5, .12, 'dark', [0, .75, z + .12]); this.box(.5, .03, .34, 'dark', [0, .015, z + .10]); this.cyl(.05, .03, 'steel', [0, .80, z], [0, 0, Math.PI / 2]); this.cable([0, .80, z], mid); for (const x of [-.13, .13]) this.box(.11, .26, .025, 'plate', [x, .215, .775], [-.42, 0, 0]); this.box(.06, .06, 1.0, 'dark', [0, .16, .78]); const h = this.bar(.24, false); this.follow.push(() => this.between(h)); break; }
      case 'cableHigh': this.box(.10, 2.34, .14, 'dark', [-.66, 1.17, .12]); this.box(.34, .03, .6, 'dark', [-.60, .015, .12]); this.box(.74, .06, .06, 'dark', [-.32, 2.31, .12]); this.cyl(.05, .03, 'steel', [0, 2.24, .12], [0, 0, Math.PI / 2]); this.cable([0, 2.22, .12], mid); { const b = this.bar(.96, false); this.follow.push(() => this.between(b)); } this.cyl(.06, .44, 'pad', [0, hip[1] + .13, .25], [0, 0, Math.PI / 2]); break;
      case 'cableTri': this.box(.16, 2.15, .12, 'dark', [0, 1.075, .72]); this.box(.5, .03, .34, 'dark', [0, .015, .70]); this.box(.05, .05, .36, 'dark', [0, 2.10, .55]); this.cyl(.05, .03, 'steel', [0, 2.04, .40], [0, 0, Math.PI / 2]); this.cable([0, 2.02, .40], mid); { const b = this.bar(.42, false); this.follow.push(() => this.between(b)); } break;
      case 'pullBar': { const b = this.gripAt('L'); this.cyl(.016, 1.36, 'steel', [0, b.y, b.z], [0, 0, Math.PI / 2]); this.post(-.68, b.z, b.y + .05); this.post(.68, b.z, b.y + .05); break; }
      case 'dipBars': { const b = this.gripAt('L'); for (const k of [1, -1]) { this.cyl(.018, .78, 'steel', [k * b.x, b.y, -.04], [Math.PI / 2, 0, 0]); for (const z of [-.40, .32]) { this.box(.05, b.y, .05, 'dark', [k * b.x, b.y / 2, z]); } this.box(.08, .03, .95, 'dark', [k * b.x, .015, -.04]); } break; }
      case 'press': for (const S of ['L', 'R'] as const) { const k = S === 'L' ? 1 : -1, top = new Vector3(k * .40, 1.72, -.24), elbow = () => { const g = this.gripAt(S); return new Vector3(k * .40, g.y + .02, g.z); }; this.limbTo(.022, 'dark', () => top.clone(), elbow); this.limbTo(.015, 'steel', elbow, () => { const g = this.gripAt(S); g.x -= k * .05; return g; }); } this.box(.9, .06, .06, 'dark', [0, 1.72, -.28]); this.box(.07, 1.72, .07, 'dark', [0, .86, -.36]); this.box(.5, .03, .5, 'dark', [0, .015, -.30]); break;
      case 'sled': { const pl = new Group(); this.box(.52, .40, .035, 'plate', [0, .05, 0], undefined, pl); this.box(.58, .46, .02, 'dark', [0, .05, .03], undefined, pl); this.props.add(pl); const dir = new Vector3(0, .17, .27).normalize(); this.follow.push(() => { const f = me.at('ftL').add(me.at('ftR')).multiplyScalar(.5); pl.position.copy(f).addScaledVector(dir, .100); pl.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), dir); });
        for (const x of [-.31, .31]) this.box(.045, .05, 1.35, 'dark', [x, .78, .56], [-Math.atan2(.17, .27), 0, 0]); this.box(.7, .04, .06, 'dark', [0, .02, 1.05]); for (const x of [-.31, .31]) this.box(.05, 1.15, .05, 'dark', [x, .57, 1.05]); this.padding(.36, .08, .70, [0, .70, -.43], [Math.PI / 2 - .78, 0, 0]); this.padding(.36, .08, .34, [0, .385, -.06], [-.16, 0, 0]); this.box(.10, .34, .4, 'dark', [0, .17, -.14]); break; }
      case 'legPad': case 'legPadCurl': { const y = hip[1] - .115; this.padding(.40, .08, .46, [0, y - .04, hip[2] + .10]); this.padding(.34, .07, .60, [0, y + .40, hip[2] - .225], [Math.PI / 2 - .2, 0, 0]); this.box(.10, y - .08, .3, 'dark', [0, (y - .08) / 2, hip[2]]); this.box(.5, .03, .6, 'dark', [0, .015, hip[2]]); const s = p === 'legPad' ? 1 : -1; const pad = new Group(); this.cyl(.048, .40, 'pad', [0, 0, 0], [0, 0, Math.PI / 2], pad); this.props.add(pad); const at = () => { const a = me.at('ftL').add(me.at('ftR')).multiplyScalar(.5), k2 = me.at('shL').add(me.at('shR')).multiplyScalar(.5), d = a.clone().sub(k2).normalize(); return a.addScaledVector(d, -.045).add(new Vector3(0, d.z * s, -d.y * s).multiplyScalar(.088)); }; this.follow.push(() => pad.position.copy(at())); this.limbTo(.02, 'dark', () => me.at('shL').setX(.24), () => at().setX(.24)); if (s < 0) this.cyl(.05, .40, 'pad', [0, hip[1] + .13, hip[2] + .30], [0, 0, Math.PI / 2]); break; }
      case 'incline': case 'step': break;
    }
  }

  /* ---------- the lesson ---------- */
  get fix() { return this.fixes[this.i]; }
  get index() { return this.i; }
  start(i: number, cut = false) {
    if (!this.ready) { this.i = i; return; }
    this.i = Math.max(0, Math.min(this.fixes.length - 1, i)); this.t = 0; this.w = 1; this.beat = 'bad'; this.previewing = false;
    const f = this.fix; const holdPose = poseAt(this.m, f, f.hold === 1 || !f.range ? f.hold : f.range[0] > 0 ? 0 : 1, 1); this.me.pose(holdPose);
    // where the coach stands: next to the place to fix, close enough to reach it comfortably
    const a = this.touch('L'), b = this.touch('R'), mid = a.clone().add(b).multiplyScalar(.5), [dx, dz] = DIR[f.spot], n = Math.hypot(dx, dz), dir = new Vector3(dx / n, 0, dz / n);
    const hip = this.me.at('hips'), head = this.me.at('head'), knee = this.me.at('shR');
    // stay outside the body: nobody stands inside the trainee
    const edge = f.spot === 'side' || f.spot === 'feet' ? .44 : Math.max(...[hip, head, knee].map((q) => (f.spot === 'front' ? q.clone().sub(mid).dot(dir) + .22 : q.clone().sub(mid).dot(dir) + .36)));
    const dist = Math.max(.40, Math.min(.86, edge)); this.spotAt.copy(mid).addScaledVector(dir, dist).setY(0); this.yaw = Math.atan2(mid.x - this.spotAt.x, mid.z - this.spotAt.z);
    this.idleAt.copy(this.spotAt).addScaledVector(dir, .34).add(new Vector3(-.16, 0, 0)); this.plan = this.reachPlan(a, b); this.focusY = mid.y;
    if (cut) { this.az = this.azOf(f); this.orbit = this.orbitTo = 0; }
    this.say('bad');
  }
  private azOf(f: Fix) { return f.az ?? this.m.az; }
  private say(b: Beat) { this.beat = b; this.onBeat?.(b, this.fix, this.i); }
  private touch(S: 'L' | 'R') { const [bone, o] = this.fix.touch[S]; return this.me.bone(bone).localToWorld(new Vector3(...o)); }
  /** how low and how far forward the coach has to go so both hands arrive with a natural bend */
  private reachPlan(a: Vector3, b: Vector3) {
    let best = { h: .95, lean: 0 }, cost = 1e9; const fwd = new Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)), side = new Vector3(fwd.z, 0, -fwd.x);
    for (const h of [.95, .90, .80, .70, .60, .52, .46]) for (let lean = 2; lean <= 62; lean += 4) {
      const l = (lean * Math.PI) / 180, base = this.spotAt.clone().addScaledVector(fwd, -.10 * Math.sin(l) + .46 * Math.sin(l)).setY(h + .46 * Math.cos(l));
      const d = Math.max(base.clone().addScaledVector(side, .18).distanceTo(a), base.clone().addScaledVector(side, -.18).distanceTo(b));
      const c = lean * .010 + (.95 - h) * 1.25 + 9 * Math.max(0, d - .56) + 3 * Math.max(0, .34 - d); if (c < cost) { cost = c; best = { h, lean }; }
    }
    return best;
  }
  /** near 0 = watching from the side, 1 = hands on */
  private coachPose(near: number, hold: number, now: number, mood: 'watch' | 'help' | 'happy', walking: boolean) {
    const c = this.coach, pos = this.idleAt.clone().lerp(this.spotAt, near); c.root.position.copy(pos); c.root.rotation.y = this.yaw + (1 - near) * .12;
    const { h, lean } = this.plan, k = ease(hold), low = h < .66, breathe = Math.sin(now * 1.9) * .004;
    const step = walking ? Math.sin(now * 9) : 0;
    const up: Pose = { hips: [0, .95 + breathe, 0], lean: 2, head: 8, footL: [.13, .088 + Math.max(0, step) * .07, .03 + step * .06], footR: [-.13, .088 + Math.max(0, -step) * .07, -.03 - step * .06], kneeL: [.25, 0, 1], kneeR: [-.25, 0, 1],
      ...(mood === 'happy' ? { handL: [.20, .98, .10] as V3, handR: [-.40, 1.50 + Math.sin(now * 7) * .03, .16] as V3 } : { handL: [-.085, 1.185, .225] as V3, handR: [.10, 1.215, .185] as V3 }), elbowL: [.9, -.75, -.1], elbowR: [-.9, -.75, -.1], prL: -35, prR: -35, headYaw: mood === 'watch' ? Math.sin(now * 5.2) * 9 * Math.max(0, Math.sin(now * 1.3)) : 0 };
    let p = up; const l = (lean * Math.PI) / 180;
    if (k > 0) {
      const down: Pose = { hips: [0, h + breathe, -.10 * Math.sin(l)], lean, head: Math.max(-18, 14 - lean * .5), footL: low ? [.13, .088, .24] : [.14, .088, .05], footR: low ? [-.14, .13, -.34] : [-.14, .088, -.07], tipL: 0, tipR: low ? 58 : 0, kneeL: [.25, .1, 1], kneeR: low ? [-.25, -1, .7] : [-.25, 0, 1], elbowL: [.9, -.8, -.25], elbowR: [-.9, -.8, -.25], prL: 0, prR: 0 };
      // hands go to the body: the palm, not the wrist, is what touches
      c.pose(mixPose(up, { ...down, handL: up.handL, handR: up.handR }, k));
      for (const S of ['L', 'R'] as const) { const T = this.touch(S), sh = c.at('ua' + S); const d = T.clone().sub(sh); T.addScaledVector(d.normalize(), -.085); const q = c.root.worldToLocal(T); const key = S === 'L' ? 'handL' : 'handR'; down[key] = [q.x, q.y, q.z]; }
      p = mixPose(up, down, k);
    }
    c.pose(p); const open = k > .25; c.grip('L', !open); c.grip('R', !open);
    if (mood === 'happy') c.setFace({ smile: 1, open: .55, blink: this.blink(now + 1) }); else c.setFace({ smile: mood === 'help' ? .55 : -.15, blink: this.blink(now + 1), open: mood === 'help' ? Math.max(0, Math.sin(now * 11)) * .35 * k : 0 });
  }
  private blink(now: number) { const x = now % 3.4; return x < .14 ? Math.sin((x / .14) * Math.PI) : 0; }

  /** Move the lesson on by dt seconds and draw it. */
  update(dt: number) {
    if (!this.ready) return;
    this.drawOnce = Math.abs(this.orbitTo - this.orbit) > .3;
    if (this.playing) this.t += Math.min(.1, dt);
    const f = this.fix, m = this.m, b = beats(m, f), t = this.t, T1 = b.bad, T2 = T1 + b.step, T3 = T2 + b.fix, T4 = T3 + b.good, now = t;
    const beat: Beat = t < T1 ? 'bad' : t < T2 ? 'step' : t < T3 ? 'fix' : 'good';
    if (beat !== this.beat) this.say(beat);
    // ---- the trainee
    // the coach stops the movement where the mistake shows; the guided move then ends where the next clean rep begins
    const stop = f.range ? (f.range[0] > 0 ? 0 : 1) : f.hold, sec = f.fast ? m.sec / f.fast : m.sec * .86;
    let s: number, w = 1, strain = .25, smile = -.3, open = 0;
    if (beat === 'bad') {
      const reps = f.fast ? 3 : BAD_REPS, left = T1 - t, run = repPhase(Math.min(t, sec * reps), sec); const settle = ease(1 - left / .55); s = run + (stop - run) * settle; strain = .35 + .65 * s * (f.fast ? .6 : 1);
    } else if (beat === 'step') { s = stop; strain = .6; }
    else if (beat === 'fix') {
      const k = ease((t - T2 - .35) / (b.fix - .95)); w = 1 - k; strain = .6 * w; smile = -.3 + 1.1 * k; s = stop;
      if (f.fast) { s = .5 + .5 * Math.cos(Math.PI * k); w = 1; } // guided down slowly, all the way
      else if (f.range && f.range[0] === 0) s = 1; else if (f.range) s = 0;
    } else {
      // carry on from where the coach left off
      const from = f.fast || (f.range && f.range[0] > 0) ? 0 : f.range ? 1 : f.hold; const g = t - T3, back = .9 * from;
      s = g < back ? from * (1 - ease(g / back)) : repPhase(Math.min(g - back, m.sec * GOOD_REPS - back - .01), m.sec * (GOOD_REPS - back / m.sec) / GOOD_REPS); w = 0; strain = .12 * s; smile = .9; open = .45;
    }
    this.w = w; this.me.pose(poseAt(m, f, s, f.fast ? 0 : w)); this.me.setFace({ strain, smile, open: smile > .5 ? open : 0, blink: this.blink(now), gx: beat === 'step' ? -12 : 0 });
    const pulse = .72 + .28 * Math.sin(now * 7), ok = beat === 'good' || (beat === 'fix' && w < .35) || (f.fast && beat === 'fix' && t > T2 + 1);
    this.me.glow(f.part, beat === 'good' ? Math.max(0, 1 - (t - T3) / 1.6) : ok ? 1 : beat === 'bad' ? pulse * Math.min(1, t * 1.5) : .9, ok ? GREEN : RED);
    (this.ring.material as MeshBasicMaterial).color.set(ok ? '#2ee07a' : '#ff4d4d');
    this.me.root.updateMatrixWorld(true); this.follow.forEach((q) => q());
    // ---- the coach
    const inn = ease((t - T1 + .25) / .9), leave = ease((t - T3 - .45) / .95), near = Math.max(0, inn - leave), hold = Math.min(out((t - T1 - .45) / .65), 1 - ease((t - T3 - .15) / .55));
    this.coachPose(near, hold, now, beat === 'bad' ? 'watch' : beat === 'good' && t > T3 + m.sec * .5 ? 'happy' : 'help', (near > .02 && near < .98));
    // ---- the camera: a slow drift, and a push in while the coach corrects
    this.orbit += (this.orbitTo - this.orbit) * Math.min(1, dt * 9); this.az += (this.azOf(f) - this.az) * Math.min(1, dt * 2.2);
    const a = ((this.az + this.orbit + Math.sin(now * .35) * 4) * Math.PI) / 180, near2 = Math.min(inn, 1 - leave), zoom = 1 - .17 * near2, asp = this.cam.aspect;
    const size = m.size * 1.02 * zoom, d = size / 2 / Math.tan((this.cam.fov * Math.PI) / 360) / Math.min(1, asp / .92), look = new Vector3(-.10, m.at[0], m.at[1]).lerp(this.spotAt.clone().setY(m.at[0]), .30);
    look.y += (Math.max(.55, this.focusY) - look.y) * .45 * near2;
    look.y -= size * .05; // room for the caption under the feet
    this.cam.position.set(look.x + Math.sin(a) * d, look.y + d * .16, look.z + Math.cos(a) * d); this.cam.lookAt(look); this.r.render(this.sc, this.cam);
    if (t >= T4) this.start(this.onDone?.(this.i) ?? this.i);
  }
  /** a still of the moment the coach's hands arrive */
  preview() { const b = beats(this.m, this.fix); this.t = b.bad + b.step + .2; this.beat = 'fix'; this.update(0); this.previewing = true; this.drawOnce = true; }
  /** seconds into the lesson (for tests and still pictures) */
  seek(t: number) { this.t = t; this.update(0); }
  /** the clean movement at one phase (for checking the poses) */
  still(s: number) { this.seek(0); this.me.glow(null, 0, RED); this.me.pose(mixPose(this.m.rest, this.m.work, s)); this.me.setFace({ smile: .5 }); this.me.root.updateMatrixWorld(true); this.follow.forEach((q) => q()); this.r.render(this.sc, this.cam); }
  /** the trainee alone, like a phone camera would see them (for testing the camera coach on ourselves) */
  camera(p: Pose, az: number) { this.coach.root.visible = this.ring.visible = false; this.me.glow(null, 0, RED); this.me.pose(p); this.me.setFace({}); this.me.root.updateMatrixWorld(true); this.follow.forEach((q) => q()); const a = (az * Math.PI) / 180; this.cam.fov = 42; this.cam.updateProjectionMatrix(); this.cam.position.set(Math.sin(a) * 3.1, 1.05, Math.cos(a) * 3.1); this.cam.lookAt(0, .92, 0); this.r.render(this.sc, this.cam); }
  turn(dx: number) { this.orbitTo = Math.max(-150, Math.min(150, this.orbitTo - dx * .45)); }
  resize(w: number, h: number) { if (!w || !h) return; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  get info() { return this.r.info.render; }
  dispose() { this.gone.forEach((x) => x.dispose()); this.me?.dispose(); this.coach?.dispose(); this.r.dispose(); this.r.forceContextLoss(); }
}
