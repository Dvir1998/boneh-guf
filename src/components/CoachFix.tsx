import { Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { COACHES as ROSTER } from '../content/coaches';
import { fixesFor, lessonOf, moveFor } from '../content/fixes';
import type { FormSpec } from '../engine/form';
import { trackOnce } from '../lib/analytics';
import { CoachSpeaker, loadCamClips } from '../lib/coachSpeech';
import type { Beat, FixScene } from '../lib/fixScene';
import { lastFix } from '../lib/fixMemory';
import { getVoiceCoach } from '../lib/voice';

const MUTE = 'sn-fix-mute';
const isMuted = () => { try { return localStorage.getItem(MUTE) === '1'; } catch { return false; } };
const LABEL: Record<Beat, { t: string; c: string }> = {
  bad: { t: '❌ הטעות', c: 'rgba(220,38,38,.92)' }, step: { t: '🤝 מתקנים', c: 'rgba(217,119,6,.95)' }, fix: { t: '🤝 מתקנים', c: 'rgba(217,119,6,.95)' }, good: { t: '✅ ככה עושים', c: 'rgba(22,163,74,.95)' },
};

/** "The coach corrects": a live 3D lesson. The chosen coach walks in, fixes the mistake with a hand on the body, and says it in their own voice.
 *  cue: start on this mistake · only: stay on it */
export function CoachFix({ exId, spec, sex = 'male', cue, only = false, autoPlay = false, tall = false }: { exId: string; spec: FormSpec; sex?: 'male' | 'female'; cue?: string | null; only?: boolean; autoPlay?: boolean; tall?: boolean }) {
  const all = useMemo(() => fixesFor(spec, exId), [spec, exId]);
  const mem = useMemo(() => { const m = lastFix(spec.id)?.cue, k = m ? lessonOf(all, m) : -1; return k < 0 ? null : all[k].cue; }, [spec.id, all]);
  const first = Math.max(0, lessonOf(all, cue ?? mem));
  const fixes = useMemo(() => (only ? [all[first]] : all), [all, only, first]);
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), scene = useRef<FixScene | null>(null);
  const [i, setI] = useState(only ? 0 : first), [beat, setBeat] = useState<Beat>('bad');
  const [state, setState] = useState<'wait' | 'load' | 'ready' | 'off'>('wait');
  const [on, setOn] = useState(autoPlay), [muted, setMuted] = useState(isMuted);
  const speaker = useRef(new CoachSpeaker()); speaker.current.muted = muted;
  const play = useRef(on); play.current = on;
  const coach = getVoiceCoach();
  // a phone that asked to save data loads the 3D only when asked to
  const [go, setGo] = useState(autoPlay || !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData);

  useEffect(() => {
    const el = box.current!, cv = canvas.current!; if (!go) return;
    let dead = false, raf = 0, seen = false, last = 0, s: FixScene | null = null;
    const size = () => s?.resize(cv.clientWidth, cv.clientHeight);
    const frame = (t: number) => { raf = requestAnimationFrame(frame); const dt = last ? (t - last) / 1000 : 0; last = t; if (!s || !seen || document.hidden) return; if (play.current || s.drawOnce) { s.playing = play.current; s.update(dt); } };
    const boot = async () => {
      setState('load');
      try {
        const [{ FixScene: Stage }, people] = await Promise.all([import('../lib/fixScene'), import('../lib/people')]);
        if (dead) return;
        s = new Stage(cv); await s.load(moveFor(exId, spec), fixes, { coach: people.COACH_LOOK[coach], trainee: people.TRAINEE_LOOK[sex] });
        if (dead) { s.dispose(); return; }
        scene.current = s; size();
        s.onBeat = (b, f, k) => { setBeat(b); setI(k); if (b === 'fix' && play.current) speaker.current.say([f.cue], 3); };
        s.onDone = (k) => (k + 1) % fixes.length;
        s.start(only ? 0 : first, true); if (!play.current) s.preview(); setState('ready');
        raf = requestAnimationFrame(frame);
      } catch { if (!dead) setState('off'); }
    };
    void loadCamClips();
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !scene.current && !raf) { raf = -1; void boot(); } if (!seen) speaker.current.stop(); }, { rootMargin: '120px' });
    io.observe(el); const ro = new ResizeObserver(() => { size(); if (s) s.drawOnce = true; }); ro.observe(cv);
    return () => { dead = true; cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); speaker.current.stop(); scene.current = null; s?.dispose(); };
  }, [go, exId, spec.id, coach, sex]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (k: number) => { speaker.current.stop(); setI(k); setOn(true); play.current = true; scene.current?.start(k); };
  const toggle = () => { if (!go) { setGo(true); setOn(true); return; } const n = !on; setOn(n); if (n) { trackOnce('fix-view', 'day', exId); if (scene.current?.previewing) scene.current.start(i); } else speaker.current.stop(); };
  const drag = useRef<number | null>(null);
  const fx = fixes[i] ?? fixes[0], lab = LABEL[beat], name = ROSTER[coach].he;
  if (!fx) return null;
  if (state === 'off') return <p className="muted text-sm" role="status">ההדגמה התלת־ממדית לא נטענה. בדקו את החיבור לאינטרנט, או נסו מטלפון אחר.</p>;
  return (
    <section className={tall ? 'h-full flex flex-col' : ''} aria-label={`${name} מראה איך מתקנים: ${fixes.map((f) => f.tag).join(', ')}`}>
      <div ref={box} className={`relative overflow-hidden rounded-3xl ${tall ? 'flex-1 min-h-0' : 'aspect-[4/5]'}`} style={{ background: 'radial-gradient(110% 80% at 50% 28%, #46579c 0%, #27336a 48%, #11162f 100%)' }}>
        <canvas ref={canvas} className="absolute inset-0 w-full h-full" style={{ touchAction: 'pan-y', opacity: state === 'ready' ? 1 : 0, transition: 'opacity .5s' }} aria-hidden
          onPointerDown={(e) => { drag.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
          onPointerMove={(e) => { if (drag.current === null) return; scene.current?.turn(e.clientX - drag.current); drag.current = e.clientX; if (scene.current) scene.current.drawOnce = true; }} />
        {state !== 'ready' && <div className="absolute inset-0 grid place-items-center pointer-events-none"><img src={`./coach/face-${coach}.webp`} alt="" className={`w-24 h-24 rounded-full bg-white/10 object-cover ${state === 'load' ? 'animate-pulse' : ''}`} /></div>}
        <div className="absolute inset-x-3 top-3 flex items-start gap-2 pointer-events-none">
          <div key={on ? lab.t : 'p'} className="cam-cue rounded-full px-3 py-1.5 text-sm font-extrabold text-white keep-white" style={{ background: on ? lab.c : 'rgba(0,0,0,.55)' }} role="status">{on ? lab.t : `${name} מתקן${ROSTER[coach].female ? 'ת' : ''}`}</div>
          <span className="flex-1" />
          <button className="pointer-events-auto w-11 h-11 rounded-full grid place-items-center bg-black/50 text-white keep-white" onClick={() => { const m = !muted; setMuted(m); if (m) speaker.current.stop(); try { localStorage.setItem(MUTE, m ? '1' : '0'); } catch { /* ignore */ } }} aria-label={muted ? 'הפעל קול' : 'השתק'} aria-pressed={muted}>{muted ? <VolumeX size={19} /> : <Volume2 size={19} />}</button>
        </div>
        {!on && state !== 'load' && (
          <button className="absolute inset-0 grid place-items-center" onClick={toggle} aria-label="הפעל את ההדגמה">
            <span className="w-20 h-20 rounded-full grid place-items-center text-white keep-white shadow-2xl" style={{ background: '#FF6B4A' }}><Play size={38} fill="currentColor" className="ml-1" /></span>
          </button>
        )}
        <div className="absolute inset-x-3 bottom-3 flex items-center gap-2.5 rounded-2xl p-2.5 text-white keep-white" style={{ background: 'rgba(8,12,30,.78)' }}>
          <img src={`./coach/face-${coach}.webp`} alt="" className="w-11 h-11 rounded-full bg-white/15 object-cover shrink-0" />
          <div className="flex-1 min-w-0 leading-snug" aria-live="polite">
            {on && beat === 'bad' ? <b className="text-[17px]">{fx.tag}</b> : <b className="text-[17px]">{fx.cue}</b>}
            {!on && <div className="text-xs opacity-80">{only ? 'לחצו לראות את התיקון' : fixes.length === 1 ? 'טעות נפוצה אחת, והתיקון שלה' : `${fixes.length} טעויות נפוצות, והתיקון לכל אחת`}</div>}
          </div>
          {on && <button className="w-11 h-11 rounded-full grid place-items-center bg-white/15 shrink-0" onClick={toggle} aria-label="עצור"><Pause size={19} fill="currentColor" /></button>}
        </div>
      </div>
      {!only && fixes.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pt-2.5 pb-1 no-scrollbar" role="group" aria-label="בחירת טעות">
          {fixes.map((f, k) => (
            <button key={f.cue} className={`chip shrink-0 !min-h-[40px] !py-1.5 text-sm ${k === i ? 'chip-on' : ''}`} aria-pressed={k === i} onClick={() => pick(k)}>{f.cue === mem && '🎯 '}{f.tag}</button>
          ))}
        </div>
      )}
      {!only && mem && fixes.some((f) => f.cue === mem) && <p className="text-sm mt-1">🎯 <b>זה מה שתיקנו לך במצלמה בפעם הקודמת.</b> חמש חזרות נקיות ברצף, והסימון יורד.</p>}
      {!only && <p className="text-xs muted mt-1">אפשר לסובב עם האצבע. ההדגמה מראה את עיקרון התנועה; הציוד אצלכם יכול להיראות אחרת.</p>}
    </section>
  );
}
