import { Camera, RefreshCw, Volume2, VolumeX, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cleanReps, FormCoach, L, MirrorCounter, type CoachOut, type FormSpec, type P, type RepRec, type SetSummary } from '../engine/form';
import { CoachSpeaker, cueParts, countWord, loadCamClips, prefetchCamClips, prioOf, repsWord } from '../lib/coachSpeech';
import { LandmarkSmoother } from '../lib/oneEuro';
import { track } from '../lib/analytics';
import { lastFix, rememberSet } from '../lib/fixMemory';
import { getVoiceCoach } from '../lib/voice';
import { CoachFix } from './CoachFix';

/** Result handed back when the person finishes. */
export interface CoachResult { reps: number; good: number; total: number }

type Phase = 'intro' | 'loading' | 'live' | 'error';
/** live: find the person → 3-2-1 → the set → the end-of-set card */
type Stage = 'position' | 'count' | 'go' | 'summary';
const BASE = `${import.meta.env.BASE_URL}pose`;
// the whole body, drawn thin under the exercise's own segments
const BODY: [number, number][] = [[L.lSh, L.rSh], [L.lSh, L.lEl], [L.lEl, L.lWr], [L.rSh, L.rEl], [L.rEl, L.rWr], [L.lSh, L.lHip], [L.rSh, L.rHip], [L.lHip, L.rHip], [L.lHip, L.lKn], [L.lKn, L.lAn], [L.rHip, L.rKn], [L.rKn, L.rAn]];
/** a set is over when no rep came for this long (or the person left the frame for a while) */
const SET_END_MS = 7000, AWAY_END_MS = 3500, AUTOSAVE_S = 8;

// one model for the whole app session: loading it takes a few seconds the first time
type Landmarker = { detectForVideo: (v: HTMLVideoElement, t: number) => { landmarks: P[][]; worldLandmarks: P[][] }; close: () => void };
let shared: Promise<Landmarker> | null = null;
async function landmarker(): Promise<Landmarker> {
  if (!shared) {
    shared = (async () => {
      const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
      const files = await FilesetResolver.forVisionTasks(BASE);
      const make = (delegate: 'GPU' | 'CPU') => PoseLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: `${BASE}/pose_landmarker_lite.task`, delegate },
        runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
      });
      try { return (await make('GPU')) as unknown as Landmarker; } catch { return (await make('CPU')) as unknown as Landmarker; }
    })();
    shared.catch(() => { shared = null; });
  }
  return shared;
}

// the person's camera choices, kept for next time
const PREF_KEY = 'sn-cam';
const loadPref = (): { facing: 'user' | 'environment'; muted: boolean } => {
  try { const j = JSON.parse(localStorage.getItem(PREF_KEY) || '{}'); return { facing: j.facing === 'environment' ? 'environment' : 'user', muted: !!j.muted }; } catch { return { facing: 'user', muted: false }; }
};
const savePref = (p: { facing: string; muted: boolean }) => { try { localStorage.setItem(PREF_KEY, JSON.stringify(p)); } catch { /* ignore */ } };

/** The joint the exercise bends: the point the first two drawn segments of that side share (elbow, knee, hip…). */
function jointOf(spec: FormSpec | undefined, side: 'L' | 'R' | undefined): [number, number, number] | null {
  if (!spec || !side) return null;
  const d = spec.draw(side);
  for (let i = 0; i < d.length; i++) for (let k = i + 1; k < d.length; k++) {
    const [a, b] = d[i], [c, e] = d[k];
    if (b === c) return [a, b, e]; if (a === c) return [b, a, e]; if (b === e) return [a, b, c]; if (a === e) return [b, a, c];
  }
  return null;
}

/** spec: the technique rules for this exercise; without one the camera is a mirror that shows the body and counts reps.
 *  saves: whether the reps go into the workout (the exercise library only practises). */
export function CameraCoach({ exId = '', spec, exName, target, onClose, saves = true, sex }: { exId?: string; spec?: FormSpec; exName: string; target?: string; onClose: (r?: CoachResult) => void; saves?: boolean; sex?: 'male' | 'female' }) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const make = () => (spec ? new FormCoach(spec) : new MirrorCounter());
  const coach = useRef<FormCoach | MirrorCounter>(make());
  const raf = useRef(0);
  const pref = useRef(loadPref());
  const [phase, setPhase] = useState<Phase>('intro');
  const [stage, setStage] = useState<Stage>('position');
  const stageRef = useRef<Stage>('position'); const setStageBoth = (s: Stage) => { stageRef.current = s; setStage(s); };
  const [countN, setCountN] = useState(3);
  const [err, setErr] = useState('');
  const [facing, setFacing] = useState<'user' | 'environment'>(pref.current.facing);
  const [muted, setMuted] = useState(pref.current.muted);
  const [out, setOut] = useState<CoachOut | null>(null);
  const [said, setSaid] = useState<{ text: string; kind: string; n?: number } | null>(null);
  const [lastRep, setLastRep] = useState<RepRec | null>(null);
  const [sum, setSum] = useState<SetSummary | null>(null);
  const [left, setLeft] = useState(AUTOSAVE_S);
  // a mistake just put right (a short celebration), and the 3D lesson: before the set, or of this set's main mistake
  const [won, setWon] = useState<string | null>(null);
  const [lesson, setLesson] = useState<string | true | null>(null);
  const [behind, setBehind] = useState<string | null>(null);
  const before = useRef(spec ? lastFix(spec.id) : null);
  const coachId = getVoiceCoach();
  const face = useRef<HTMLImageElement | null>(null);
  useEffect(() => { const i = new Image(); i.src = `./coach/face-${coachId}.webp`; i.onload = () => { face.current = i; }; }, [coachId]);
  useEffect(() => { if (!won) return; const id = window.setTimeout(() => setWon(null), 2600); return () => window.clearTimeout(id); }, [won]);
  const ghost = useRef<{ x: number; y: number; k: number; key: string; t: number } | null>(null);
  const speaker = useRef(new CoachSpeaker());
  speaker.current.muted = muted;
  const smoother = useRef(new LandmarkSmoother());
  const bursts = useRef<{ i: number; t: number; c: string }[]>([]);
  const rollRef = useRef<number | undefined>(undefined);
  const facingRef = useRef(facing); facingRef.current = facing;
  const outRef = useRef<CoachOut | null>(null);
  useEffect(() => { void loadCamClips(); }, []);
  useEffect(() => { if (phase === 'loading') void prefetchCamClips(); }, [phase]);
  useEffect(() => { savePref({ facing, muted }); if (muted) speaker.current.stop(); }, [facing, muted]);

  // phone tilted sideways (portrait): the camera's picture of "upright" is off by that much
  useEffect(() => {
    const on = (e: DeviceOrientationEvent) => {
      const a = (screen.orientation?.angle ?? 0) % 180;
      rollRef.current = a === 0 && e.gamma !== null && e.beta !== null && Math.abs(e.beta) > 35 ? e.gamma : undefined;
    };
    window.addEventListener('deviceorientation', on);
    return () => window.removeEventListener('deviceorientation', on);
  }, []);

  const stopCamera = () => { cancelAnimationFrame(raf.current); stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; };
  useEffect(() => () => { stopCamera(); speaker.current.stop(); }, []);

  // keep the screen on while coaching
  useEffect(() => {
    if (phase !== 'live') return;
    let lock: { release: () => Promise<void> } | null = null;
    (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {});
    return () => { void lock?.release().catch(() => {}); };
  }, [phase]);

  const talk = (parts: string[], kind: string) => { speaker.current.say(parts, prioOf(kind)); };

  // 3-2-1, then a fresh count: moving into place doesn't count as reps
  useEffect(() => {
    if (stage !== 'count') return;
    if (countN === 0) { coach.current = make(); bursts.current = []; setLastRep(null); setStageBoth('go'); return; }
    navigator.vibrate?.(20);
    const id = window.setTimeout(() => setCountN((n) => n - 1), 850);
    return () => window.clearTimeout(id);
  }, [stage, countN]); // eslint-disable-line react-hooks/exhaustive-deps

  // the end-of-set card saves by itself, so the person never has to walk to the phone
  useEffect(() => {
    if (stage !== 'summary' || lesson) return; // watching the lesson: the card waits
    if (left <= 0) { finish(); return; }
    const id = window.setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(id);
  }, [stage, left, lesson]); // eslint-disable-line react-hooks/exhaustive-deps

  async function start(face = facing) {
    setPhase('loading'); setErr(''); setStageBoth('position'); setOut(null); setSaid(null); setSum(null);
    talk(['בוא נתחיל. תעמוד כך שאראה אותך'], 'setup'); // first words inside the tap: unlocks speech on iPhone
    // iPhone asks once to share the phone's tilt (to warn when the phone stands crooked)
    const DOE = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> } | undefined;
    if (DOE?.requestPermission) void DOE.requestPermission().catch(() => {});
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('nocam'), { name: 'NotSupported' });
      stopCamera();
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: face, width: { ideal: 720 }, height: { ideal: 1280 } }, audio: false });
      stream.current = s;
      const v = video.current!;
      v.srcObject = s; v.muted = true; v.playsInline = true;
      await v.play();
      const lm = await landmarker();
      coach.current = make(); smoother.current = new LandmarkSmoother();
      setPhase('live'); track('cam-open');
      loop(lm);
    } catch (e) {
      const name = (e as Error)?.name;
      setErr(name === 'NotAllowedError' || name === 'SecurityError'
        ? 'צריך לאשר למצלמה. בהגדרות הטלפון ← הדפדפן (ספארי / כרום) ← מצלמה ← לאפשר, ואז לנסות שוב.'
        : name === 'NotFoundError' || name === 'NotSupported' ? 'לא נמצאה מצלמה במכשיר הזה.'
        : 'לא הצלחנו להפעיל את המאמן. בדוק חיבור לאינטרנט (בפעם הראשונה נטען המודל, כ־15MB) ונסה שוב.');
      setPhase('error'); stopCamera();
    }
  }

  function loop(lm: Landmarker) {
    let lastVideoTime = -1, lastUi = 0, lastLight = 0, seenSince = 0, lastRepAt = 0, goneSince = 0, lastPosTalk = 0;
    let light: { mean: number; std: number } | undefined;
    const probe = document.createElement('canvas'); probe.width = 32; probe.height = 56;
    const pg = probe.getContext('2d', { willReadFrequently: true });
    const tick = () => {
      raf.current = requestAnimationFrame(tick);
      const v = video.current, c = canvas.current;
      if (!v || !c || v.readyState < 2 || v.currentTime === lastVideoTime) return;
      lastVideoTime = v.currentTime;
      const now = performance.now();
      let res: { landmarks: P[][]; worldLandmarks: P[][] };
      try { res = lm.detectForVideo(v, now); } catch { return; }
      const img = res.landmarks?.[0] ?? [], world = res.worldLandmarks?.[0] ?? [];
      // how much light the camera gets: twice a second, on a tiny copy of the frame
      if (pg && now - lastLight > 500) {
        lastLight = now;
        try {
          pg.drawImage(v, 0, 0, 32, 56);
          const d = pg.getImageData(0, 0, 32, 56).data; let sum = 0, sq = 0;
          for (let i = 0; i < d.length; i += 4) { const y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; sum += y; sq += y * y; }
          const n = d.length / 4, mean = sum / n;
          light = { mean, std: Math.sqrt(Math.max(0, sq / n - mean * mean)) };
        } catch { light = undefined; }
      }
      const o = coach.current.update({ img, world, t: now, aspect: v.videoWidth / (v.videoHeight || 1), light, roll: rollRef.current });
      outRef.current = o;
      const st = stageRef.current;
      const ready = o.status === 'tracking' && (!spec || o.confidence !== 'none');

      if (st === 'position') {
        // in place for a steady second → the countdown; until then, say what to change (calmly, not every frame)
        if (ready) { if (!seenSince) seenSince = now; if (now - seenSince > 900) { setCountN(3); setStageBoth('count'); talk(['מצוין, אני רואה אותך', countWord(3), countWord(2), countWord(1), 'יאללה!'], 'setup'); } }
        else { seenSince = 0; const t = posText(o); if (t && now - lastPosTalk > 5000) { lastPosTalk = now; talk([t], 'setup'); } }
      } else if (st === 'go' || st === 'summary') {
        if (o.rep) {
          lastRepAt = now;
          const r = o.rep; setLastRep(r);
          const j = jointOf(spec, o.side);
          bursts.current.push({ i: j ? j[1] : L.nose, t: now, c: r.clean === true ? '#22c55e' : r.clean === false ? '#f59e0b' : '#60a5fa' });
          if (st === 'summary') { setStageBoth('go'); setSum(null); } // kept going: the set isn't over after all
        }
        if (o.fixed && st === 'go') setWon(o.fixed);
        if (o.cue && st === 'go') {
          setSaid(o.cue);
          talk(cueParts(o.cue), o.cue.kind);
          navigator.vibrate?.(o.cue.kind === 'fix' ? [60, 40, 60] : 25);
        }
        goneSince = o.status === 'noPerson' ? goneSince || now : 0;
        if (st === 'go' && o.reps > 0 && (now - lastRepAt > SET_END_MS || (goneSince && now - goneSince > AWAY_END_MS))) endSet();
      }
      draw(c, v, smoother.current.apply(img, now), o, now, st);
      if ((window as unknown as { __coach?: unknown[] }).__coach) (window as unknown as { __guide?: unknown }).__guide = o.guide ?? null;
      (window as unknown as { __coach?: unknown[] }).__coach?.push({ t: Math.round(now), s: o.status, a: o.angles, r: o.reps, c: o.confidence, i: o.issue, l: light && Math.round(light.mean), st, p: o.progress, sd: o.side });
      if (now - lastUi > 100 || o.cue || o.rep) { lastUi = now; setOut(o); }
    };
    raf.current = requestAnimationFrame(tick);
  }

  function endSet() {
    const s = coach.current.summary();
    if (s.reps > 0) track('cam-set');
    if (spec && s.reps > 0) setBehind(rememberSet(spec.id, s));
    setWon(null); setSum(s); setLeft(AUTOSAVE_S); setStageBoth('summary'); setSaid(null);
    // fixed lines only, so the coach's recorded voice can say all of them
    const clean = s.clean === null ? '' : s.clean === s.reps ? (s.reps === 1 ? 'נקייה. מושלם' : 'כולן נקיות. מושלם') : 'יש מה לשפר בטכניקה';
    talk(['סט הושלם', repsWord(s.reps), clean].filter(Boolean), 'fix');
    navigator.vibrate?.([40, 60, 40]);
  }

  function draw(c: HTMLCanvasElement, v: HTMLVideoElement, img: P[], o: CoachOut, now: number, st: Stage) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = c.clientWidth, H = c.clientHeight;
    if (c.width !== Math.round(W * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    if (!img.length) return;
    // same crop as the video (object-fit: cover)
    const vw = v.videoWidth || 1, vh = v.videoHeight || 1, sc = Math.max(W / vw, H / vh);
    const ox = (W - vw * sc) / 2, oy = (H - vh * sc) / 2;
    const at = (i: number) => ({ x: ox + img[i].x * vw * sc, y: oy + img[i].y * vh * sc, v: img[i].visibility ?? 1 });
    const mirrored = facingRef.current === 'user';
    g.lineCap = 'round'; g.lineJoin = 'round';
    // the whole body: a soft white outline
    g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 4; g.shadowBlur = 0;
    for (const [a, b] of BODY) { const p = at(a), q = at(b); if (p.v < 0.4 || q.v < 0.4) continue; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke(); }
    // the exercise's own segments: glowing tubes, green when right, red (pulsing) where to fix.
    // The glow is a wide soft line under the tube — the look of a blur at a fraction of its cost on a phone.
    const pulse = 0.6 + 0.4 * Math.sin(now / 120);
    const col = (s: string) => (s === 'bad' ? ['#ff6b6b', '#dc2626', '239,68,68'] : s === 'idle' ? ['#bfdbfe', '#60a5fa', '96,165,250'] : ['#86efac', '#16a34a', '34,197,94']);
    for (const s of o.segs) {
      const p = at(s.a), q = at(s.b);
      const [hi, lo, rgb] = col(s.state);
      const bad = s.state === 'bad';
      g.strokeStyle = `rgba(${rgb},${bad ? 0.28 * pulse + 0.12 : 0.22})`; g.lineWidth = bad ? 30 : 24;
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke();
      const gr = g.createLinearGradient(p.x, p.y, q.x, q.y); gr.addColorStop(0, hi); gr.addColorStop(1, lo);
      g.strokeStyle = gr; g.lineWidth = bad ? 13 : 11;
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2.5; // a highlight down the middle
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke();
    }
    g.shadowBlur = 0;
    const joints = new Map<number, boolean>();
    for (const s of o.segs) { joints.set(s.a, (joints.get(s.a) ?? false) || s.state === 'bad'); joints.set(s.b, (joints.get(s.b) ?? false) || s.state === 'bad'); }
    const idle = o.segs.every((s) => s.state === 'idle');
    for (const [i, bad] of joints) {
      const p = at(i);
      g.fillStyle = '#fff'; g.beginPath(); g.arc(p.x, p.y, 6.5, 0, Math.PI * 2); g.fill();
      g.strokeStyle = bad ? '#ef4444' : idle ? '#60a5fa' : '#22c55e'; g.lineWidth = 4; g.beginPath(); g.arc(p.x, p.y, bad ? 12 + 6 * pulse : 10, 0, Math.PI * 2); g.stroke();
    }
    drawGuide(g, o, at, now, mirrored, st, { ox, oy, w: vw * sc, h: vh * sc });
    // the angle being judged: an arc between the two limbs at the joint, with its degrees
    const j = jointOf(spec, o.side);
    const deg = o.side ? o.angles?.[o.side] : undefined;
    if (j && deg !== undefined && (st === 'go' || st === 'summary') && o.status === 'tracking') {
      const [a, b, cc] = j.map(at);
      if (a.v > 0.5 && b.v > 0.5 && cc.v > 0.5) {
        const a1 = Math.atan2(a.y - b.y, a.x - b.x), a2 = Math.atan2(cc.y - b.y, cc.x - b.x);
        let d = a2 - a1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
        const r = 34, hit = (o.progress ?? 0) >= 1;
        g.fillStyle = hit ? 'rgba(34,197,94,.28)' : 'rgba(255,255,255,.16)';
        g.beginPath(); g.moveTo(b.x, b.y); g.arc(b.x, b.y, r, a1, a1 + d, d < 0); g.closePath(); g.fill();
        g.strokeStyle = hit ? '#4ade80' : 'rgba(255,255,255,.85)'; g.lineWidth = 3; g.beginPath(); g.arc(b.x, b.y, r, a1, a1 + d, d < 0); g.stroke();
        // the label sits outside the arc, on the bisector; drawn un-mirrored so the digits read right
        const mid = a1 + d / 2, lx = b.x + Math.cos(mid + Math.PI) * 58, ly = b.y + Math.sin(mid + Math.PI) * 58;
        const label = `${Math.round(deg)}°`;
        g.save(); g.translate(lx, ly); if (mirrored) g.scale(-1, 1);
        g.font = '800 17px system-ui, sans-serif'; const tw = g.measureText(label).width;
        g.fillStyle = 'rgba(0,0,0,.62)'; g.beginPath(); if (g.roundRect) g.roundRect(-tw / 2 - 8, -13, tw + 16, 26, 13); else g.rect(-tw / 2 - 8, -13, tw + 16, 26); g.fill();
        g.fillStyle = hit ? '#86efac' : '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, 0, 1);
        g.restore();
      }
    }
    // a ring bursting from the joint on every counted rep
    bursts.current = bursts.current.filter((bu) => now - bu.t < 700);
    for (const bu of bursts.current) {
      const p = at(bu.i), k = (now - bu.t) / 700;
      g.strokeStyle = bu.c; g.globalAlpha = 1 - k; g.lineWidth = 6 * (1 - k) + 1;
      g.beginPath(); g.arc(p.x, p.y, 14 + 70 * k, 0, Math.PI * 2); g.stroke();
      g.globalAlpha = 1;
    }
  }

  /** The coach's hand on the live picture: the limb as it should be, arrows leading there, and the coach's face at the right place. */
  function drawGuide(g: CanvasRenderingContext2D, o: CoachOut, at: (i: number) => { x: number; y: number; v: number }, now: number, mirrored: boolean, st: Stage, fit: { ox: number; oy: number; w: number; h: number }) {
    const gd = st === 'go' && o.status === 'tracking' ? o.guide : undefined, was = ghost.current;
    if (!gd) { ghost.current = null; return; }
    const key = `${gd.kind}${gd.joint}`, tx = fit.ox + gd.to.x * fit.w, ty = fit.oy + gd.to.y * fit.h, dt = was ? Math.min(0.1, (now - was.t) / 1000) : 0;
    // glides to its place instead of trembling with every frame
    const s = was && was.key === key ? { x: was.x + (tx - was.x) * Math.min(1, dt * 9), y: was.y + (ty - was.y) * Math.min(1, dt * 9), k: Math.min(1, was.k + dt * 4), key, t: now } : { x: tx, y: ty, k: 0, key, t: now };
    ghost.current = s;
    const from = at(gd.joint), d = Math.hypot(s.x - from.x, s.y - from.y), fix = gd.kind === 'fix', rgb = fix ? '74,222,128' : '96,165,250';
    const pts = gd.path.map((q) => (q === 'T' ? s : at(q)));
    g.save(); g.globalAlpha = s.k;
    if (!fix && typeof gd.path[1] === 'number' && gd.path[0] === 'T') {
      // the depth to reach: a line across at the right height
      g.strokeStyle = `rgba(${rgb},.35)`; g.lineWidth = 16; g.beginPath(); g.moveTo(s.x - 110, s.y); g.lineTo(s.x + 110, s.y); g.stroke();
      g.strokeStyle = '#fff'; g.lineWidth = 4; g.setLineDash([16, 12]); g.lineDashOffset = -now / 30; g.beginPath(); g.moveTo(s.x - 110, s.y); g.lineTo(s.x + 110, s.y); g.stroke(); g.setLineDash([]);
    } else {
      const line = () => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke(); };
      g.strokeStyle = `rgba(${rgb},.34)`; g.lineWidth = 34; line();
      g.strokeStyle = `rgba(${rgb},.95)`; g.lineWidth = 9; g.setLineDash([2, 17]); g.lineDashOffset = -now / 26; line(); g.setLineDash([]);
    }
    // arrows from where the joint is to where it belongs
    if (d > 26) {
      const a = Math.atan2(s.y - from.y, s.x - from.x), n = Math.max(1, Math.min(4, Math.floor(d / 24)));
      for (let i = 0; i < n; i++) {
        const q = ((now / 650 + i / n) % 1), x = from.x + (s.x - from.x) * (0.12 + 0.72 * q), y = from.y + (s.y - from.y) * (0.12 + 0.72 * q);
        g.save(); g.translate(x, y); g.rotate(a); g.globalAlpha = s.k * Math.sin(Math.PI * q); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 11; g.beginPath(); g.moveTo(-8, -12); g.lineTo(6, 0); g.lineTo(-8, 12); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 6; g.stroke(); g.restore();
      }
    }
    // the coach himself marks the spot
    const r = 23 + 2.5 * Math.sin(now / 170);
    g.globalAlpha = s.k; g.fillStyle = `rgba(${rgb},.35)`; g.beginPath(); g.arc(s.x, s.y, r + 9, 0, Math.PI * 2); g.fill();
    if (face.current) { g.save(); g.translate(s.x, s.y); if (mirrored) g.scale(-1, 1); g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fillStyle = '#26345f'; g.fill(); g.clip(); g.drawImage(face.current, -r, -r, r * 2, r * 2); g.restore(); }
    g.strokeStyle = '#fff'; g.lineWidth = 3.5; g.beginPath(); g.arc(s.x, s.y, r, 0, Math.PI * 2); g.stroke();
    g.restore();
  }

  function finish() {
    speaker.current.stop();
    const o = outRef.current; stopCamera();
    onClose(o && o.reps ? { reps: o.reps, good: o.good, total: o.total } : undefined);
  }
  const moreReps = () => { setSum(null); setStageBoth('go'); talk(['ממשיכים'], 'setup'); };
  const flip = () => { const f = facing === 'user' ? 'environment' : 'user'; setFacing(f); if (phase === 'live' || phase === 'loading') void start(f); };
  const mirror = facing === 'user' ? { transform: 'scaleX(-1)' } : undefined;

  /** what to change to be seen well, in one line (the same line is said aloud while finding the person) */
  function posText(o: CoachOut | null): string {
    if (!o || o.status === 'noPerson') return 'לא רואה אותך — היכנס לפריים, או התקרב קצת';
    if (o.status === 'partial') return 'התרחק קצת — צריך לראות את כל מה שזז';
    if (o.status === 'wrongView' || o.status === 'lowQuality') return o.now ?? o.issue ?? '';
    if (spec && o.confidence === 'none') return o.issue ?? 'לא רואה מספיק טוב';
    return '';
  }
  const statusText = stage === 'go' ? (out && out.status !== 'tracking' ? posText(out) : '') : '';
  // what the coach is doing right now, in one line — never green on a guess
  const trust = !spec ? { t: '📷 מראה · סופר חזרות', c: 'rgba(30,64,175,.8)' }
    : out?.confidence === 'judge' ? { t: '✅ בודק טכניקה', c: 'rgba(22,163,74,.85)' }
    : out?.confidence === 'count' ? { t: `⚠️ סופר בלבד · ${out.issue ?? 'לא בטוח במה שאני רואה'}`, c: 'rgba(217,119,6,.9)' }
    : out ? { t: `⛔ לא בודק · ${out.issue ?? 'לא רואה מספיק טוב'}`, c: 'rgba(220,38,38,.85)' } : null;
  const prog = out?.progress;

  // over the whole screen, also when opened from inside an exercise card (a moving card would otherwise clip it)
  return createPortal(
    <div className="fixed inset-0 z-[60] bg-black text-white keep-white select-none" role="dialog" aria-modal aria-label={`${spec ? 'מאמן מצלמה' : 'מצלמה'}: ${exName}`}>
      <video ref={video} className="absolute inset-0 w-full h-full object-cover" style={mirror} playsInline muted />
      <canvas ref={canvas} className="absolute inset-0 w-full h-full" style={mirror} aria-hidden />
      <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(120% 90% at 50% 45%, transparent 55%, rgba(0,0,0,.45) 100%)' }} aria-hidden />

      {/* top bar */}
      <div className="absolute inset-x-0 top-0 p-3 flex items-start gap-2" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 10px)', background: 'linear-gradient(180deg,rgba(0,0,0,.7),transparent)' }}>
        <button className="w-11 h-11 rounded-full grid place-items-center bg-black/50" onClick={finish} aria-label="סגור"><X size={22} /></button>
        <div className="flex-1 min-w-0 text-center">
          <div className="font-extrabold text-lg leading-tight truncate">{exName}</div>
          {target && <div className="text-xs opacity-80">יעד {target}</div>}
        </div>
        <button className="w-11 h-11 rounded-full grid place-items-center bg-black/50" onClick={() => setMuted(!muted)} aria-label={muted ? 'הפעל קול' : 'השתק'} aria-pressed={muted}>{muted ? <VolumeX size={20} /> : <Volume2 size={20} />}</button>
        <button className="w-11 h-11 rounded-full grid place-items-center bg-black/50" onClick={flip} aria-label="החלף מצלמה"><RefreshCw size={20} /></button>
      </div>

      {phase === 'live' && stage === 'position' && (
        <div className="absolute inset-x-4 top-1/2 -translate-y-1/2 text-center space-y-3 pointer-events-none" role="status" aria-live="polite">
          <div className="mx-auto w-40 h-64 rounded-[40px] border-4 border-dashed border-white/60 grid place-items-center text-6xl" style={{ boxShadow: '0 0 0 2000px rgba(0,0,0,.25)' }} aria-hidden>🧍</div>
          <div className="inline-block rounded-2xl px-4 py-2.5 font-extrabold text-lg" style={{ background: 'rgba(30,36,71,.88)' }}>{posText(out) || 'מצוין, אני רואה אותך…'}</div>
          {spec && <div className="text-sm opacity-90">{spec.setup}</div>}
        </div>
      )}

      {phase === 'live' && stage === 'count' && (
        <div className="absolute inset-0 grid place-items-center pointer-events-none" role="timer" aria-live="assertive">
          <div key={countN} className="cam-count font-black leading-none" style={{ fontSize: 170, textShadow: '0 6px 40px rgba(0,0,0,.6)' }}>{countN || 'יאללה!'}</div>
        </div>
      )}

      {phase === 'live' && out && (stage === 'go' || stage === 'summary') && (
        <>
          {/* reps: big enough to read from three metres */}
          <div className="absolute left-3 top-[92px] rounded-[28px] px-4 pt-2 pb-2.5 text-center bg-black/55 min-w-[104px]" style={{ marginTop: 'env(safe-area-inset-top)' }} aria-live="polite">
            <div key={out.reps} className="cam-pop font-black leading-none ltr" style={{ fontSize: 84 }}>{out.reps}</div>
            <div className="text-xs opacity-85 -mt-0.5">חזרות</div>
            {out.total > 0 && (() => { const cl = cleanReps(out.reps, out.good, out.total) ?? 0; return <div className="text-xs mt-1 font-bold" style={{ color: cl === out.reps ? '#4ade80' : '#fbbf24' }}>{cl}/{out.reps} נקיות</div>; })()}
            {lastRep && lastRep.sec > 0 && <div className="text-[11px] mt-0.5 opacity-80">⏱ <span className="ltr">{lastRep.sec}</span> ש׳</div>}
          </div>
          {trust && out.status !== 'noPerson' && (
            <div className="absolute right-3 top-[92px] max-w-[58%] rounded-2xl px-3 py-1.5 text-[13px] font-bold leading-snug" style={{ background: trust.c, marginTop: 'env(safe-area-inset-top)' }} role="status">{trust.t}</div>
          )}
          {/* range of motion: how deep this rep is going, with the line that counts */}
          {prog !== undefined && out.status === 'tracking' && (
            <div className="absolute right-3 top-[44%] -translate-y-1/2 flex flex-col items-center gap-1" aria-label={`עומק ${Math.round(Math.min(prog, 1) * 100)} אחוז`} role="meter" aria-valuenow={Math.round(Math.min(prog, 1) * 100)} aria-valuemin={0} aria-valuemax={100}>
              <div className="relative w-5 h-52 rounded-full overflow-hidden bg-white/20 border border-white/30">
                <div className="absolute inset-x-0 bottom-0 rounded-full transition-[height] duration-100" style={{ height: `${(Math.min(prog, 1.25) / 1.25) * 100}%`, background: prog >= 1 ? 'linear-gradient(0deg,#16a34a,#86efac)' : 'linear-gradient(0deg,#2563eb,#93c5fd)', boxShadow: prog >= 1 ? '0 0 16px rgba(74,222,128,.9)' : undefined }} />
                <div className="absolute inset-x-0 h-[3px] bg-white" style={{ bottom: '80%' }} aria-hidden />
              </div>
              <div className="text-[11px] font-bold rounded-full px-2 py-0.5 bg-black/55">{prog >= 1 ? '✓ עומק' : 'עומק'}</div>
            </div>
          )}
          <div className="absolute inset-x-3 bottom-0 space-y-2" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}>
            {stage === 'go' && won && !out.now && !statusText && (
              <div key={`won-${won}`} className="cam-cue rounded-2xl px-4 py-3 font-extrabold text-lg flex items-center gap-3" role="status" style={{ background: 'linear-gradient(90deg,#15803d,#22c55e)' }}>
                <img src={`./coach/face-${coachId}.webp`} alt="" className="w-11 h-11 rounded-full bg-white/20 object-cover shrink-0" /><span>תיקנת! 👏 ככה ממשיכים</span>
              </div>
            )}
            {stage === 'go' && (statusText || out.now || (said && !won)) && (
              <div key={statusText || out.now || said?.text} className="cam-cue rounded-2xl px-4 py-3 text-center font-extrabold text-lg" role="status"
                style={{ background: statusText ? 'rgba(30,36,71,.85)' : out.now ? 'rgba(220,38,38,.88)' : said?.kind === 'fix' ? 'rgba(217,119,6,.88)' : 'rgba(22,163,74,.85)' }}>
                {statusText || out.now || (said?.n && said.kind !== 'rep' ? `${said.n} · ${said.text}` : said?.text)}
              </div>
            )}
            {stage === 'go' && (
              <button className="w-full rounded-2xl min-h-[56px] font-extrabold text-lg" style={{ background: '#FF6B4A' }} onClick={out.reps ? endSet : finish}>
                {out.reps ? `סיימתי את הסט · ${out.reps} חזרות` : 'סגור'}
              </button>
            )}
          </div>
        </>
      )}

      {phase === 'live' && stage === 'summary' && sum && (
        <div className="absolute inset-x-3 bottom-0" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}>
          <div className="cam-sheet rounded-3xl p-4 space-y-3" style={{ background: 'rgba(14,20,48,.94)', border: '1px solid rgba(255,255,255,.14)' }} role="dialog" aria-label="סיכום הסט">
            <div className="flex items-center gap-2">
              <span className="text-2xl" aria-hidden>{sum.clean !== null && sum.clean === sum.reps ? '🏆' : '💪'}</span>
              <b className="text-xl flex-1">סט הושלם!</b>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-2xl bg-white/10 py-2"><div className="text-3xl font-black ltr">{sum.reps}</div><div className="text-xs opacity-80">חזרות</div></div>
              <div className="rounded-2xl bg-white/10 py-2"><div className="text-3xl font-black ltr" style={{ color: sum.clean !== null ? (sum.clean === sum.reps ? '#4ade80' : '#fbbf24') : undefined }}>{sum.clean !== null ? `${sum.clean}/${sum.reps}` : '—'}</div><div className="text-xs opacity-80">נקיות</div></div>
              <div className="rounded-2xl bg-white/10 py-2"><div className="text-3xl font-black ltr">{sum.avgSec ?? '—'}</div><div className="text-xs opacity-80">שניות לחזרה</div></div>
            </div>
            {spec && sum.reps > 0 && (sum.partials > 0
              ? <div className="text-sm rounded-xl px-3 py-2" style={{ background: 'rgba(217,119,6,.22)' }}>↕️ <b>{sum.partials === 1 ? 'חזרה אחת חלקית' : `${sum.partials} חזרות חלקיות`}</b> לא נספרו — הגיעו עד הסוף בכל חזרה</div>
              : <div className="text-sm">👌 <b>טווח תנועה מלא</b> בכל החזרות</div>)}
            {behind && <div className="text-sm rounded-xl px-3 py-2" style={{ background: 'rgba(22,163,74,.28)' }}>🎉 <b>הטעות מהפעם הקודמת מאחוריך:</b> {behind}</div>}
            {!!sum.fixed?.length && <div className="text-sm rounded-xl px-3 py-2" style={{ background: 'rgba(22,163,74,.28)' }}>👏 <b>{sum.fixed.length === 1 ? 'תיקנת תוך כדי הסט:' : `תיקנת ${sum.fixed.length} דברים תוך כדי הסט:`}</b> {sum.fixed.join(' · ')}</div>}
            {sum.topFix && (
              <div className="text-sm rounded-xl px-3 py-2 flex items-center gap-2" style={{ background: 'rgba(217,119,6,.22)' }}>
                <span className="flex-1">🎯 לסט הבא: <b>{sum.topFix}</b></span>
                {spec && <button className="shrink-0 rounded-full min-h-[44px] px-4 font-extrabold bg-white text-[#1E2447]" onClick={() => { speaker.current.stop(); setLesson(sum.topFix); }}>▶ תראה לי</button>}
              </div>
            )}
            {sum.avgSec !== null && sum.avgSec < 1.6 && sum.reps >= 3 && <div className="text-sm opacity-90">⏱ החזרות מהירות — נסה 2–3 שניות לחזרה, עם ירידה איטית.</div>}
            <div className="flex gap-2">
              <button className="flex-1 rounded-2xl min-h-[54px] font-extrabold text-lg relative overflow-hidden" style={{ background: '#FF6B4A' }} onClick={finish}>
                <span className="absolute inset-y-0 left-0 bg-black/15" style={{ width: `${(1 - left / AUTOSAVE_S) * 100}%`, transition: 'width 1s linear' }} aria-hidden />
                <span className="relative">{saves ? `שמור (${left})` : `סגור (${left})`}</span>
              </button>
              <button className="rounded-2xl min-h-[54px] px-4 font-bold bg-white/12 border border-white/20" onClick={moreReps}>עוד חזרות</button>
            </div>
            <p className="text-[11px] opacity-70 text-center">{saves ? 'נשמר לבד בעוד כמה שניות. ממשיכים לזוז? הסט ממשיך מעצמו.' : 'ממשיכים לזוז? הסט ממשיך מעצמו.'}</p>
          </div>
        </div>
      )}

      {phase !== 'live' && (
        <div className="absolute inset-0 grid place-items-center p-5" style={{ background: 'rgba(14,20,48,.92)' }}>
          <div className="w-full max-w-sm space-y-4 text-center">
            <div className="text-5xl" aria-hidden>{phase === 'error' ? '📷' : '🎯'}</div>
            <h2 className="text-2xl font-black">{spec ? `מאמן מצלמה · ${spec.he}` : `מצלמה · ${exName}`}</h2>
            {phase === 'error' ? <p className="text-amber-300 leading-relaxed">{err}</p> : !spec ? (
              <>
                <p className="leading-relaxed">לתרגיל הזה עוד אין בדיקת טכניקה. המצלמה תשמש <b>כמראה</b>: תראה את עצמך ואת השלד, והחזרות ייספרו לבד.</p>
                <p className="leading-relaxed"><b>איך להעמיד את הטלפון:</b> 2–3 מטר ממך, כך שיראו את כל מה שזז בתרגיל.</p>
                <p className="text-sm opacity-85">🔒 הכול רץ על הטלפון — הווידאו לא נשמר ולא יוצא מהמכשיר.</p>
              </>
            ) : (
              <>
                {before.current && <p className="rounded-2xl px-3 py-2 text-sm font-bold" style={{ background: 'rgba(217,119,6,.28)' }}>🎯 בפעם הקודמת תיקנו: {before.current.cue}. היום שמים לב לזה.</p>}
                <p className="leading-relaxed"><b>איך להעמיד את הטלפון:</b> {spec.setup}</p>
                <ul className="text-sm opacity-85 space-y-1 text-right">
                  <li>🙌 בלי לגעת בטלפון: כשאני רואה אותך — ספירה 3-2-1 ומתחילים. כשתפסיק — אסכם ואשמור לבד.</li>
                  <li>🟢 ירוק — עושה נכון. 🔴 אדום — המקום שצריך לתקן. המאמן מסמן על הגוף לאן להזיז, עם חצים.</li>
                  <li>🔊 המאמן סופר בקול ואומר את התיקון.</li>
                  <li>⚠️ כשהמאמן לא בטוח (חשוך, רחוק, טלפון עקום או רועד) — הוא לא צובע ולא מתקן, רק סופר, ואומר לך מה לשפר.</li>
                  <li>🔒 הכול רץ על הטלפון — הווידאו לא נשמר ולא יוצא מהמכשיר.</li>
                </ul>
              </>
            )}
            <button className="w-full rounded-2xl min-h-[56px] font-extrabold text-lg flex items-center justify-center gap-2" style={{ background: '#FF6B4A' }} disabled={phase === 'loading'} onClick={() => start()}>
              <Camera size={20} /> {phase === 'loading' ? 'מכין את המאמן…' : phase === 'error' ? 'לנסות שוב' : 'הפעל מצלמה'}
            </button>
            {phase === 'loading' && <p className="text-xs opacity-70">בפעם הראשונה נטען המודל (כ־15MB). אחר כך זה מיידי, גם בלי אינטרנט.</p>}
            {spec && phase === 'intro' && <button className="w-full rounded-2xl min-h-[50px] font-bold border" style={{ background: "rgba(255,255,255,.12)", borderColor: "rgba(255,255,255,.35)" }} onClick={() => setLesson(before.current?.cue ?? true)}>🤝 תראה לי קודם איך עושים נכון</button>}
            <button className="text-sm underline opacity-80 min-h-[40px]" onClick={() => onClose()}>לא עכשיו</button>
          </div>
        </div>
      )}
      {lesson && spec && (
        <div className="absolute inset-0 z-10 flex flex-col gap-3 p-3" style={{ background: 'rgba(8,12,30,.96)', paddingTop: 'calc(env(safe-area-inset-top) + 12px)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }} role="dialog" aria-label="המאמן מראה את התיקון">
          <div className="flex-1 min-h-0"><CoachFix exId={exId} spec={spec} sex={sex} cue={lesson === true ? null : lesson} only={stage === 'summary'} autoPlay tall /></div>
          <button className="w-full rounded-2xl min-h-[56px] font-extrabold text-lg shrink-0" style={{ background: '#FF6B4A' }} onClick={() => setLesson(null)}>{stage === 'summary' ? 'הבנתי, חזרה לסיכום' : 'הבנתי, יאללה'}</button>
        </div>
      )}
    </div>,
    document.body,
  );
}
