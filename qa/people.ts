// dev page: every figure side by side (npx vite, then /qa/people.html)
import { Color, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial, PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry, Scene, WebGLRenderer } from 'three';
import { COACH_LOOK, loadPeople, Person, TRAINEE_LOOK, type Pose } from '../src/lib/people';
const q = new URLSearchParams(location.search), W = innerWidth, H = innerHeight;
const r = new WebGLRenderer({ antialias: true }); r.setSize(W, H); r.shadowMap.enabled = true; r.shadowMap.type = PCFSoftShadowMap; document.body.append(r.domElement);
const sc = new Scene(); sc.background = new Color('#8a93a8'); sc.add(new HemisphereLight('#fff', '#556', 1.5)); const d = new DirectionalLight('#fff3e2', 2.4); d.position.set(3, 5, 4); d.castShadow = true; Object.assign(d.shadow.camera, { left: -5, right: 5, top: 4, bottom: -2 }); d.shadow.mapSize.set(2048, 2048); sc.add(d);
const fl = new Mesh(new PlaneGeometry(30, 30), new MeshStandardMaterial({ color: '#8a93a8' })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; sc.add(fl);
const L = await loadPeople('/fig/');
const poses: Record<string, Pose> = {
  stand: { hips: [0, .96, 0], lean: 0, footL: [.11, .088, 0], footR: [-.11, .088, 0] },
  flex: { hips: [0, .96, 0], lean: 0, footL: [.11, .088, 0], footR: [-.11, .088, 0], armL: { a: 90, tw: 90, e: 90 }, armR: { f: 10, e: 130, pr: 60 } },
  squat: { hips: [0, .50, -.20], lean: 38, head: -25, footL: [.17, .088, 0], footR: [-.17, .088, 0], armL: { f: 85, e: 10 }, armR: { f: 85, e: 10 } },
  up: { hips: [0, .96, 0], lean: 0, footL: [.11, .088, 0], footR: [-.11, .088, 0], armL: { f: 175, e: 5 }, armR: { a: 170, e: 20 } },
};
const looks = [...Object.values(COACH_LOOK), TRAINEE_LOOK.male, TRAINEE_LOOK.female], one = q.get('one');
const use = one ? [looks[+one]] : looks; const pn = q.get('pose');
use.forEach((l, i) => { const p = new Person(L, l); p.root.position.x = (i - (use.length - 1) / 2) * .95; p.root.rotation.y = Number(q.get('yaw') ?? 0) * Math.PI / 180; sc.add(p.root); p.pose(poses[pn ?? (one ? 'stand' : ['stand', 'flex', 'squat', 'up', 'stand', 'flex', 'squat', 'up', 'stand'][i])]);
  const f = [{}, { smile: 1, open: .7 }, { strain: 1 }][i % 3]; p.setFace(one ? { smile: Number(q.get('smile') ?? .3), strain: Number(q.get('strain') ?? 0), open: Number(q.get('open') ?? 0) } : f); if (i === 2) p.glow('thigh', 1, new Color('#ff3030')); });
const c = new PerspectiveCamera(Number(q.get('fov') ?? 26), W / H, .1, 50); c.position.set(0, Number(q.get('cy') ?? 1.2), Number(q.get('cz') ?? 11)); c.lookAt(0, Number(q.get('cy') ?? 1.0) - .1, 0);
r.render(sc, c); (window as never as { ready: boolean }).ready = true;
