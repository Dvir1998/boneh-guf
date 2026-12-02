import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  AmbientLight, BufferGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, Group, HemisphereLight, Mesh, MeshStandardMaterial,
  PerspectiveCamera, Raycaster, Scene, SphereGeometry, Vector2, WebGLRenderer,
} from 'three';
import { MUSCLES } from '../content/muscles';
import type { MuscleId } from '../content/types';
import { readyColor } from './BodyMap';

/**
 * Stylised 3D recovery figure (spike). Built from primitive slices so every muscle group is its own mesh:
 * no licensed anatomy model needed, ~30 draw calls, a few thousand triangles — light enough for phones.
 * Loaded lazily: three.js only downloads when the user taps "3D".
 */

const PI = Math.PI;
const BASE = '#3A4675';

type Part = { m?: MuscleId; geo: BufferGeometry; pos: [number, number, number]; scale?: [number, number, number]; rot?: [number, number, number] };

/** Ellipsoid slice. phi: around the vertical axis (0 = −x, π/2 = front, π = +x, 3π/2 = back). theta: 0 top → π bottom. */
const slice = (phi0: number, phiLen: number, th0: number, thLen: number) => new SphereGeometry(1, 28, 18, phi0, phiLen, th0, thLen);
/** Half-cylinder along y. front = facing +z. */
const half = (rTop: number, rBot: number, h: number, side: 'front' | 'back' | 'full') =>
  new CylinderGeometry(rTop, rBot, h, 20, 1, true, side === 'front' ? 1.5 * PI : side === 'back' ? 0.5 * PI : 0, side === 'full' ? 2 * PI : PI);

function figure(): Part[] {
  const P: Part[] = [];
  const add = (p: Part) => P.push(p);
  // torso shell (base) + muscle plates slightly proud of it
  add({ geo: slice(0, 2 * PI, 0, PI), pos: [0, 1.24, 0], scale: [0.195, 0.31, 0.115] });
  const torso = (m: MuscleId, a: number, l: number, t: number, tl: number) =>
    add({ m, geo: slice(a, l, t, tl), pos: [0, 1.24, 0], scale: [0.2, 0.315, 0.122] });
  torso('chest', 0.1 * PI, 0.8 * PI, 0.2 * PI, 0.25 * PI);
  torso('abs', 0.28 * PI, 0.44 * PI, 0.47 * PI, 0.3 * PI);
  torso('abs', 0.1 * PI, 0.16 * PI, 0.5 * PI, 0.26 * PI); // obliques
  torso('abs', 0.74 * PI, 0.16 * PI, 0.5 * PI, 0.26 * PI);
  torso('upperBack', 1.05 * PI, 0.9 * PI, 0.1 * PI, 0.32 * PI);
  torso('lats', 1.06 * PI, 0.36 * PI, 0.43 * PI, 0.27 * PI);
  torso('lats', 1.58 * PI, 0.36 * PI, 0.43 * PI, 0.27 * PI);
  // pelvis, glutes
  add({ geo: slice(0, 2 * PI, 0, PI), pos: [0, 0.9, 0], scale: [0.17, 0.12, 0.115] });
  for (const s of [-1, 1]) add({ m: 'glutes', geo: slice(1.05 * PI, 0.9 * PI, 0.1 * PI, 0.75 * PI), pos: [s * 0.085, 0.89, -0.02], scale: [0.095, 0.11, 0.105] });
  // neck, head
  add({ geo: half(0.045, 0.055, 0.1, 'full'), pos: [0, 1.58, 0] });
  add({ geo: slice(0, 2 * PI, 0, PI), pos: [0, 1.7, 0.005], scale: [0.085, 0.105, 0.095] });
  for (const s of [-1, 1]) {
    const L = s < 0;
    // trapezius slope beside the neck
    add({ m: 'upperBack', geo: slice(1.0 * PI, PI, 0.35 * PI, 0.3 * PI), pos: [s * 0.08, 1.53, -0.01], scale: [0.08, 0.05, 0.06] });
    // deltoid in three heads
    const sh: [number, number, number] = [s * 0.255, 1.47, 0];
    const sc: [number, number, number] = [0.08, 0.085, 0.08];
    add({ geo: slice(0, 2 * PI, 0, PI), pos: sh, scale: [0.075, 0.08, 0.075] });
    add({ m: 'sideDelt', geo: slice(L ? 1.75 * PI : 0.75 * PI, 0.5 * PI, 0.05 * PI, 0.6 * PI), pos: sh, scale: sc });
    add({ m: 'frontDelt', geo: slice(0.25 * PI, 0.5 * PI, 0.05 * PI, 0.6 * PI), pos: sh, scale: sc });
    add({ m: 'rearDelt', geo: slice(1.25 * PI, 0.5 * PI, 0.05 * PI, 0.6 * PI), pos: sh, scale: sc });
    // arm (slight A-pose)
    const tilt = s * 0.14;
    add({ m: 'biceps', geo: half(0.054, 0.046, 0.28, 'front'), pos: [s * 0.29, 1.31, 0.002], rot: [0, 0, tilt] });
    add({ m: 'triceps', geo: half(0.056, 0.046, 0.28, 'back'), pos: [s * 0.29, 1.31, 0], rot: [0, 0, tilt] });
    add({ geo: slice(0, 2 * PI, 0, PI), pos: [s * 0.31, 1.16, 0], scale: [0.045, 0.045, 0.045] });
    add({ m: 'forearms', geo: half(0.046, 0.033, 0.26, 'full'), pos: [s * 0.335, 1.02, 0.01], rot: [0, 0, tilt * 0.6] });
    add({ geo: slice(0, 2 * PI, 0, PI), pos: [s * 0.35, 0.85, 0.01], scale: [0.035, 0.06, 0.025] });
    // leg
    add({ m: 'quads', geo: half(0.094, 0.064, 0.38, 'front'), pos: [s * 0.095, 0.68, 0.002], rot: [0, 0, -s * 0.03] });
    add({ m: 'hamstrings', geo: half(0.096, 0.064, 0.38, 'back'), pos: [s * 0.095, 0.68, 0], rot: [0, 0, -s * 0.03] });
    add({ geo: slice(0, 2 * PI, 0, PI), pos: [s * 0.1, 0.48, 0], scale: [0.06, 0.06, 0.06] });
    add({ m: 'calves', geo: half(0.062, 0.036, 0.36, 'back'), pos: [s * 0.1, 0.28, 0], rot: [0, 0, 0] });
    add({ geo: half(0.056, 0.034, 0.36, 'front'), pos: [s * 0.1, 0.28, 0] });
    add({ geo: slice(0, 2 * PI, 0, PI), pos: [s * 0.1, 0.07, 0.04], scale: [0.045, 0.035, 0.1] });
  }
  return P;
}

export default function Body3D({ ready, onClose, onPick }: { ready: Record<MuscleId, number>; onClose: () => void; onPick: (m: MuscleId) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [fps, setFps] = useState(0);
  const [err, setErr] = useState('');
  const showFps = new URLSearchParams(location.search).has('fps');
  const readyRef = useRef(ready);
  readyRef.current = ready;

  useEffect(() => {
    const el = host.current!;
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      setErr('הטלפון הזה לא תומך בתלת־ממד בדפדפן. המפה הרגילה עובדת כרגיל.');
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    el.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = 'none';

    const scene = new Scene();
    const cam = new PerspectiveCamera(32, 1, 0.1, 20);
    cam.position.set(0, 1.0, 3.6);
    cam.lookAt(0, 0.95, 0);
    scene.add(new HemisphereLight('#ffffff', '#202640', 1.4));
    scene.add(new AmbientLight('#ffffff', 0.25));
    const key = new DirectionalLight('#fff4e6', 1.6); key.position.set(1.5, 2.5, 2.5); scene.add(key);
    const rim = new DirectionalLight('#8CC4F5', 1.1); rim.position.set(-2, 1.5, -2.5); scene.add(rim);

    const body = new Group();
    const mats = new Map<string, MeshStandardMaterial>();
    const mat = (c: string) => {
      if (!mats.has(c)) mats.set(c, new MeshStandardMaterial({ color: new Color(c), roughness: 0.55, metalness: 0.05, side: DoubleSide }));
      return mats.get(c)!;
    };
    const meshes: Mesh[] = [];
    for (const p of figure()) {
      // muscles get their own material (so a tap can highlight just that one); base parts share one
      const m = new Mesh(p.geo, p.m ? mat(readyColor(readyRef.current[p.m] ?? 1)).clone() : mat(BASE));
      m.position.set(...p.pos);
      if (p.scale) m.scale.set(...p.scale);
      if (p.rot) m.rotation.set(...p.rot);
      m.userData.m = p.m;
      body.add(m);
      meshes.push(m);
    }
    scene.add(body);

    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = `${w}px`;
      renderer.domElement.style.height = `${h}px`;
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(el);

    // drag to turn, tap to pick
    let dragX: number | null = null, moved = 0, vel = 0, idleAt = performance.now();
    const ray = new Raycaster(), v2 = new Vector2();
    let hovered: Mesh | null = null;
    const down = (e: PointerEvent) => { dragX = e.clientX; moved = 0; vel = 0; renderer.domElement.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => {
      if (dragX === null) return;
      const dx = e.clientX - dragX; dragX = e.clientX; moved += Math.abs(dx);
      body.rotation.y += dx * 0.012; vel = dx * 0.012; idleAt = performance.now();
    };
    const up = (e: PointerEvent) => {
      dragX = null;
      if (moved > 6) return;
      const r = renderer.domElement.getBoundingClientRect();
      v2.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(v2, cam);
      const hit = ray.intersectObjects(meshes, false).find((h) => h.object.userData.m);
      if (hit) {
        if (hovered) (hovered.material as MeshStandardMaterial).emissive.set('#000000');
        hovered = hit.object as Mesh;
        (hovered.material as MeshStandardMaterial).emissive.set('#333333');
        onPick(hit.object.userData.m);
      }
    };
    renderer.domElement.addEventListener('pointerdown', down);
    renderer.domElement.addEventListener('pointermove', move);
    renderer.domElement.addEventListener('pointerup', up);

    let raf = 0, last = performance.now(), frames = 0, acc = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (t - last) / 1000); last = t;
      if (dragX === null) {
        vel *= 0.92;
        body.rotation.y += vel + (t - idleAt > 2500 ? 0.35 * dt : 0);
      }
      body.position.y = Math.sin(t / 1400) * 0.006;
      renderer.render(scene, cam);
      frames++; acc += dt;
      if (acc >= 1) { const f = Math.round(frames / acc); setFps(f); (window as unknown as { __fps: number[] }).__fps = [...((window as unknown as { __fps?: number[] }).__fps ?? []), f]; frames = 0; acc = 0; }
    };
    raf = requestAnimationFrame(loop);
    const vis = () => { if (document.hidden) cancelAnimationFrame(raf); else { last = performance.now(); raf = requestAnimationFrame(loop); } };
    document.addEventListener('visibilitychange', vis);

    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', vis);
      ro.disconnect();
      meshes.forEach((m) => { m.geometry.dispose(); (m.material as MeshStandardMaterial).dispose(); });
      mats.forEach((m) => m.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const tired = (Object.keys(ready) as MuscleId[]).filter((m) => ready[m] < 0.8).sort((a, b) => ready[a] - ready[b]).slice(0, 3);

  return (
    <div className="fixed inset-0 z-[45] flex flex-col text-[#F6F1E4]" style={{ background: 'radial-gradient(110% 70% at 50% 35%, #26315E 0%, #0E1430 60%, #080C22 100%)' }} role="dialog" aria-modal aria-label="מפת התאוששות בתלת־ממד">
      <div className="flex items-center justify-between px-4 pt-4">
        <div>
          <div className="text-lg font-extrabold">מפת התאוששות · 3D</div>
          <div className="text-xs opacity-75">גרור כדי לסובב · לחץ על שריר לפרטים</div>
        </div>
        <button className="focus-btn" onClick={onClose} aria-label="סגור תלת־ממד"><X size={22} /></button>
      </div>
      <div ref={host} className="flex-1 min-h-0 relative" aria-label="דמות תלת־ממדית צבועה לפי התאוששות">
        {err && <p className="absolute inset-x-6 top-1/3 text-center">{err}</p>}
        {showFps && <span className="absolute top-2 left-3 text-xs font-mono px-2 py-1 rounded bg-black/50 ltr">{fps} fps</span>}
      </div>
      <div className="px-4 pb-6 space-y-2">
        <div className="h-2 rounded-full" style={{ background: 'linear-gradient(90deg,#E8685A,#F2A93B,#3FB984)' }} />
        <div className="flex justify-between text-[11px] opacity-75" dir="ltr"><span>עייף</span><span>מתאושש</span><span>מוכן</span></div>
        <p className="text-sm text-center opacity-90">{tired.length ? `עדיין מתאוששים: ${tired.map((m) => `${MUSCLES[m].he} ${Math.round(ready[m] * 100)}%`).join(' · ')}` : 'כל השרירים מוכנים 💪'}</p>
      </div>
    </div>
  );
}
