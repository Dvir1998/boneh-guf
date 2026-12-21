import { Camera, RefreshCw, Volume2, VolumeX, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { FormCoach, L, MirrorCounter, type CoachOut, type FormSpec, type P } from '../engine/form';
import { speak } from '../lib/voice';

/** Result handed back when the person finishes. */
export interface CoachResult { reps: number; good: number; total: number }

type Phase = 'intro' | 'loading' | 'live' | 'error';
const BASE = `${import.meta.env.BASE_URL}pose`;
// the whole body, drawn thin under the exercise's own segments
const BODY: [number, number][] = [[L.lSh, L.rSh], [L.lSh, L.lEl], [L.lEl, L.lWr], [L.rSh, L.rEl], [L.rEl, L.rWr], [L.lSh, L.lHip], [L.rSh, L.rHip], [L.lHip, L.rHip], [L.lHip, L.lKn], [L.lKn, L.lAn], [L.rHip, L.rKn], [L.rKn, L.rAn]];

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

/** spec: the technique rules for this exercise; without one the camera is a mirror that shows the body and counts reps. */
export function CameraCoach({ spec, exName, target, onClose }: { spec?: FormSpec; exName: string; target?: string; onClose: (r?: CoachResult) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const make = () => (spec ? new FormCoach(spec) : new MirrorCounter());
  const coach = useRef<{ update: FormCoach['update'] }>(make());
  const raf = useRef(0);
  const [phase, setPhase] = useState<Phase>('intro');
  const [err, setErr] = useState('');
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [muted, setMuted] = useState(false);
  const [out, setOut] = useState<CoachOut | null>(null);
  const [said, setSaid] = useState<{ text: string; kind: string } | null>(null);
  const mutedRef = useRef(muted); mutedRef.current = muted;
  const rollRef = useRef<number | undefined>(undefined);
  // phone tilted sideways (portrait): the camera's picture of "upright" is off by that much
  useEffect(() => {
    const on = (e: DeviceOrientationEvent) => {
      const a = (screen.orientation?.angle ?? 0) % 180;
      rollRef.current = a === 0 && e.gamma !== null && e.beta !== null && Math.abs(e.beta) > 35 ? e.gamma : undefined;
    };
    window.addEventListener('deviceorientation', on);
    return () => window.removeEventListener('deviceorientation', on);
  }, []);
  const facingRef = useRef(facing); facingRef.current = facing;

  const stopCamera = () => { cancelAnimationFrame(raf.current); stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; };
  useEffect(() => () => stopCamera(), []);

  // keep the screen on while coaching
  useEffect(() => {
    if (phase !== 'live') return;
    let lock: { release: () => Promise<void> } | null = null;
    (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {});
    return () => { void lock?.release().catch(() => {}); };
  }, [phase]);

  async function start(face = facing) {
    setPhase('loading'); setErr('');
    if (!muted) speak('בוא נתחיל. תעמוד כך שאראה אותך'); // first words inside the tap: unlocks speech on iPhone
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
      coach.current = make();
      setPhase('live');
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
    let lastVideoTime = -1, lastUi = 0, lastLight = 0;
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
      draw(c, v, img, o);
      (window as unknown as { __coach?: unknown[] }).__coach?.push({ t: Math.round(now), s: o.status, a: o.angles, r: o.reps, c: o.confidence, i: o.issue, l: light && Math.round(light.mean) });
      if (o.cue) {
        setSaid(o.cue);
        if (!mutedRef.current) speak(o.cue.text);
        navigator.vibrate?.(o.cue.kind === 'fix' ? [60, 40, 60] : 25);
      }
      if (now - lastUi > 120 || o.cue) { lastUi = now; setOut(o); }
    };
    raf.current = requestAnimationFrame(tick);
  }

  function draw(c: HTMLCanvasElement, v: HTMLVideoElement, img: P[], o: CoachOut) {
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
    g.lineCap = 'round';
    // body, faint
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 3; g.shadowBlur = 0;
    for (const [a, b] of BODY) { const p = at(a), q = at(b); if (p.v < 0.4 || q.v < 0.4) continue; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke(); }
    // the exercise's own segments: green when right, red when wrong
    const pulse = 0.6 + 0.4 * Math.sin(performance.now() / 120);
    for (const s of o.segs) {
      const p = at(s.a), q = at(s.b);
      const bad = s.state === 'bad', idle = s.state === 'idle';
      g.strokeStyle = bad ? '#ef4444' : idle ? 'rgba(255,255,255,.9)' : '#22c55e'; g.shadowColor = bad ? 'rgba(239,68,68,.9)' : idle ? 'rgba(96,165,250,.8)' : 'rgba(34,197,94,.8)'; g.shadowBlur = bad ? 18 * pulse : 10;
      g.lineWidth = bad ? 11 : idle ? 6 : 9;
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke();
    }
    g.shadowBlur = 0;
    const joints = new Map<number, boolean>();
    for (const s of o.segs) { joints.set(s.a, (joints.get(s.a) ?? false) || s.state === 'bad'); joints.set(s.b, (joints.get(s.b) ?? false) || s.state === 'bad'); }
    const idle = o.segs.every((s) => s.state === 'idle');
    for (const [i, bad] of joints) {
      const p = at(i);
      g.fillStyle = '#fff'; g.beginPath(); g.arc(p.x, p.y, 7, 0, Math.PI * 2); g.fill();
      g.strokeStyle = bad ? '#ef4444' : idle ? '#60a5fa' : '#22c55e'; g.lineWidth = 4; g.beginPath(); g.arc(p.x, p.y, bad ? 12 + 6 * pulse : 10, 0, Math.PI * 2); g.stroke();
    }
  }

  const finish = () => { const o = out; stopCamera(); onClose(o && o.reps ? { reps: o.reps, good: o.good, total: o.total } : undefined); };
  const flip = () => { const f = facing === 'user' ? 'environment' : 'user'; setFacing(f); if (phase === 'live' || phase === 'loading') void start(f); };
  const mirror = facing === 'user' ? { transform: 'scaleX(-1)' } : undefined;
  const statusText = !out ? 'מחפש אותך…' : out.status === 'noPerson' ? 'לא רואה אותך — היכנס לפריים, או התקרב קצת' : out.status === 'partial' ? 'התרחק קצת — צריך לראות את כל מה שזז' : out.status === 'wrongView' || out.status === 'lowQuality' ? (out.now ?? '') : '';
  // what the coach is doing right now, in one line — never green on a guess
  const trust = !spec ? { t: '📷 מראה · סופר חזרות', c: 'rgba(30,64,175,.8)' }
    : out?.confidence === 'judge' ? { t: '✅ בודק טכניקה', c: 'rgba(22,163,74,.85)' }
    : out?.confidence === 'count' ? { t: `⚠️ סופר בלבד · ${out.issue ?? 'לא בטוח במה שאני רואה'}`, c: 'rgba(217,119,6,.9)' }
    : out ? { t: `⛔ לא בודק · ${out.issue ?? 'לא רואה מספיק טוב'}`, c: 'rgba(220,38,38,.85)' } : null;

  return (
    <div className="fixed inset-0 z-[60] bg-black text-white" role="dialog" aria-modal aria-label={`${spec ? 'מאמן מצלמה' : 'מצלמה'}: ${exName}`}>
      <video ref={video} className="absolute inset-0 w-full h-full object-cover" style={mirror} playsInline muted />
      <canvas ref={canvas} className="absolute inset-0 w-full h-full" style={mirror} aria-hidden />

      {/* top bar */}
      <div className="absolute inset-x-0 top-0 p-3 flex items-start gap-2" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 10px)', background: 'linear-gradient(180deg,rgba(0,0,0,.65),transparent)' }}>
        <button className="w-11 h-11 rounded-full grid place-items-center bg-black/50" onClick={finish} aria-label="סגור"><X size={22} /></button>
        <div className="flex-1 min-w-0 text-center">
          <div className="font-extrabold text-lg leading-tight truncate">{exName}</div>
          {target && <div className="text-xs opacity-80">יעד {target}</div>}
        </div>
        <button className="w-11 h-11 rounded-full grid place-items-center bg-black/50" onClick={() => setMuted(!muted)} aria-label={muted ? 'הפעל קול' : 'השתק'} aria-pressed={muted}>{muted ? <VolumeX size={20} /> : <Volume2 size={20} />}</button>
        <button className="w-11 h-11 rounded-full grid place-items-center bg-black/50" onClick={flip} aria-label="החלף מצלמה"><RefreshCw size={20} /></button>
      </div>

      {phase === 'live' && out && (
        <>
          <div className="absolute left-3 top-24 rounded-3xl px-4 py-2 text-center bg-black/55" style={{ marginTop: 'env(safe-area-inset-top)' }} aria-live="polite">
            <div className="text-5xl font-black leading-none ltr">{out.reps}</div>
            <div className="text-[11px] opacity-80 mt-0.5">חזרות</div>
            {out.total > 0 && <div className="text-[11px] mt-1 font-bold" style={{ color: out.good === out.total ? '#4ade80' : '#fbbf24' }}>{out.good}/{out.total} נקיות</div>}
          </div>
          {trust && out.status !== 'noPerson' && (
            <div className="absolute right-3 top-24 max-w-[62%] rounded-2xl px-3 py-1.5 text-[13px] font-bold leading-snug" style={{ background: trust.c, marginTop: 'env(safe-area-inset-top)' }} role="status">{trust.t}</div>
          )}
          <div className="absolute inset-x-3 bottom-0 space-y-2" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}>
            {(statusText || out.now || said) && (
              <div className="rounded-2xl px-4 py-3 text-center font-extrabold text-lg" role="status"
                style={{ background: statusText ? 'rgba(30,36,71,.85)' : out.now ? 'rgba(220,38,38,.88)' : said?.kind === 'fix' ? 'rgba(217,119,6,.88)' : 'rgba(22,163,74,.85)' }}>
                {statusText || out.now || said?.text}
              </div>
            )}
            <button className="w-full rounded-2xl min-h-[56px] font-extrabold text-lg" style={{ background: '#FF6B4A' }} onClick={finish}>
              {out.reps ? `סיימתי · לשמור ${out.reps} חזרות` : 'סיום'}
            </button>
          </div>
        </>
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
                <p className="leading-relaxed"><b>איך להעמיד את הטלפון:</b> {spec.setup}</p>
                <ul className="text-sm opacity-85 space-y-1 text-right">
                  <li>🟢 ירוק — עושה נכון. 🔴 אדום — המקום שצריך לתקן.</li>
                  <li>🔊 המאמן אומר את התיקון בקול וסופר חזרות לבד.</li>
                  <li>💡 תאורה טובה ובגדים שלא מסתירים את המפרקים עוזרים לדיוק.</li>
                  <li>⚠️ כשהמאמן לא בטוח (חשוך, רחוק, טלפון עקום או רועד) — הוא לא צובע ולא מתקן, רק סופר, ואומר לך מה לשפר.</li>
                  <li>🔒 הכול רץ על הטלפון — הווידאו לא נשמר ולא יוצא מהמכשיר.</li>
                </ul>
              </>
            )}
            <button className="w-full rounded-2xl min-h-[56px] font-extrabold text-lg flex items-center justify-center gap-2" style={{ background: '#FF6B4A' }} disabled={phase === 'loading'} onClick={() => start()}>
              <Camera size={20} /> {phase === 'loading' ? 'מכין את המאמן…' : phase === 'error' ? 'לנסות שוב' : 'הפעל מצלמה'}
            </button>
            {phase === 'loading' && <p className="text-xs opacity-70">בפעם הראשונה נטען המודל (כ־15MB). אחר כך זה מיידי, גם בלי אינטרנט.</p>}
            <button className="text-sm underline opacity-80 min-h-[40px]" onClick={() => onClose()}>לא עכשיו</button>
          </div>
        </div>
      )}
    </div>
  );
}
