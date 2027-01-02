import { Camera, Check, Crosshair, Home, List, Minus, Music, Pencil, PlayCircle, Plus, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { EX_BY_ID } from '../content/exercises';
import { gymPhotoFor, stationFor } from '../content/gyms';
import type { Exercise } from '../content/types';
import { MUSCLE_FEEL, MUSCLES } from '../content/muscles';
import { BodyMap } from './BodyMap';
import { historyFor } from '../engine/generator';
import type { Profile, Session, SetLog } from '../engine/model';
import { isLoadable } from '../engine/progression';
import { COACHES, coachOf, faceSrc, line, poseSrc, type Pose } from '../lib/coach';
import { useRestCountdown, type Rest } from '../lib/restClock';
import { useRestShow } from '../lib/restTalk';
import { fmtSet } from '../lib/setFormat';
import { fmtKg } from '../lib/store';
import { ExImage, Sheet } from './ui';
import { MusicPanel } from './MusicPlayer';
import { WaterButton } from './WaterButton';
import { CameraCoach } from './CameraCoach';
import { specFor } from '../engine/form';

export interface Step { ei: number; si: number }

interface Props {
  active: Session;
  profile: Profile;
  sessions: Session[];
  step: Step | null;
  rest: Rest | null;
  /** Bumps every time a set is ticked — triggers the coach's celebration. */
  doneTick: number;
  /** Exercise index waiting for the "how many reps were left" answer. */
  askRir: number | null;
  onPatch: (ei: number, si: number, patch: Partial<SetLog>) => void;
  onDone: (ei: number, si: number) => void;
  onRir: (ei: number, v: 1 | 2 | 4) => void;
  onAddRest: () => void;
  onSkipRest: () => void;
  onList: () => void;
  onFinish: () => void;
  onVoice: () => void;
  onHow: (id: string) => void;
  onHome: () => void;
  /** A personal record was just set — the coach says so. */
  pr?: boolean;
  missing: boolean;
}

/** Weight step: the next/previous dumbbell you own at home; past your lightest/heaviest (or on a weight
 *  you don't own) it falls back to plain steps — 2.5 kg (1 kg under 10 kg) — so + and − always respond.
 *  Signed loads may cross 0. */
export function stepWeight(w: number | undefined, dir: 1 | -1, owned: number[] | null, signed = false): number {
  const cur = w ?? 0;
  const st = signed ? 2.5 : Math.abs(cur) < 10 || (dir < 0 && Math.abs(cur) <= 10) ? 1 : 2.5;
  const plain = (() => { const v = Math.round((cur + dir * st) / st) * st; return signed ? v : Math.max(0, Math.round(v * 10) / 10); })();
  if (owned?.length && !signed) {
    const s = [...owned].sort((a, b) => a - b);
    const lo = s[0], hi = s[s.length - 1];
    // inside your range: hop between the dumbbells you own
    if (dir > 0 && cur < hi) return s.find((x) => x > cur)!;
    if (dir < 0 && cur > lo && cur <= hi) return [...s].reverse().find((x) => x < cur)!;
    // above your heaviest: plain steps down, landing on your heaviest
    if (dir < 0 && cur > hi) return Math.max(plain, hi);
  }
  return plain;
}

/** Keeps the screen on while the workout screen is open (re-acquired when you come back to the app). */
function useWakeLock() {
  useEffect(() => {
    type WL = { release(): Promise<void> };
    const nav = navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<WL> } };
    if (!nav.wakeLock) return;
    let lock: WL | null = null; let off = false;
    const get = () => { if (document.visibilityState === 'visible') nav.wakeLock!.request('screen').then((l) => { if (off) l.release(); else lock = l; }).catch(() => {}); };
    get();
    document.addEventListener('visibilitychange', get);
    return () => { off = true; document.removeEventListener('visibilitychange', get); lock?.release().catch(() => {}); };
  }, []);
}

/** What the weight field means for this exercise. */
function loadKind(ex: Exercise): 'kg' | 'help' | 'signed' | null {
  if (ex.track === 'weight') return ex.assist ? 'help' : 'kg';
  return isLoadable(ex) ? 'signed' : null;
}

export function FocusWorkout(p: Props) {
  const [music, setMusic] = useState(false);
  const [musclesOpen, setMusclesOpen] = useState(false);
  const [camOpen, setCamOpen] = useState(false);
  useWakeLock();
  const { active, profile, sessions, step, rest } = p;
  const left = useRestCountdown(rest, !!profile.voice);
  const resting = !!rest && left > 0;
  const coach = coachOf(profile);

  const [elapsed, setElapsed] = useState(() => Date.now() - active.start);
  useEffect(() => { const t = setInterval(() => setElapsed(Date.now() - active.start), 1000); return () => clearInterval(t); }, [active.start]);

  // the coach's big moment after each ticked set
  const [cheer, setCheer] = useState(false);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setCheer(true);
    const t = setTimeout(() => setCheer(false), 2400);
    return () => clearTimeout(t);
  }, [p.doneTick]);

  const total = active.exercises.reduce((a, e) => a + e.sets.length, 0);
  const done = active.exercises.reduce((a, e) => a + e.sets.filter((x) => x.done).length, 0);
  const mm = Math.floor(elapsed / 60000), ss = Math.floor((elapsed % 60000) / 1000);

  const cur = step ? active.exercises[step.ei] : null;
  const ex = cur ? EX_BY_ID[cur.exerciseId] : null;
  const set = cur && step ? cur.sets[step.si] : null;
  const prev = useMemo(() => (ex ? historyFor(sessions, ex.id)[0] : undefined), [ex, sessions]);
  const isLast = !!(cur && step && step.si === cur.sets.length - 1);
  const owned = active.place === 'home' && ex?.equip.includes('dumbbells') ? profile.dumbbells : null;
  const exNo = step ? step.ei + 1 : active.exercises.length;
  const gymPh = active.place === 'gym' ? gymPhotoFor(ex, profile.gymId) : null;
  const station = active.place === 'gym' ? stationFor(ex, profile.gymId) : null;
  // First set of an exercise: show the machine at the studio first, so you can find it. Later sets: the movement.
  const [mediaPick, setMediaPick] = useState<{ key: string; v: 'machine' | 'move' } | null>(null);
  const mediaKey = step ? `${step.ei}-${step.si}` : '';
  const media: 'machine' | 'move' = gymPh ? (mediaPick?.key === mediaKey ? mediaPick.v : step?.si === 0 ? 'machine' : 'move') : 'move';

  // The stage takes over the screen while celebrating, resting, or when everything is done.
  const stage = !step || cheer || resting;
  const seed = done + (step?.ei ?? 0);
  // the rest is the coach's show: jokes with a punchline, facts, tips, poses that change every few seconds
  const show = useRestShow(resting && !rest?.hop && !cheer, left, coach, ex);
  let pose: Pose = 'encourage', mood = 'c-idle', say = '';
  let punch: string | null = null;
  if (!step) { pose = 'celebrate'; mood = 'c-cheer'; say = 'סיימת הכל! 🔥'; }
  else if (cheer) { pose = 'celebrate'; mood = 'c-cheer'; say = line(p.pr ? 'pr' : 'done', seed, coach); }
  else if (resting && rest) {
    const long = rest.sec >= 90 && left < rest.sec * 0.7;
    pose = long ? 'water' : 'rest';
    say = rest.hop && rest.next ? `⚡ עוברים ל${rest.next}` : line(long ? 'long' : 'rest', seed, coach);
    if (show && show.beat !== -1) {
      pose = show.pose; mood = show.mood;
      if (show.ready) say = `⏱️ עוד ${left} שניות. מתמקמים ל${rest.next ?? ex?.he ?? 'סט הבא'}`;
      else if (show.talk) { say = show.talk.text; punch = show.talk.punch && show.showPunch ? show.talk.punch : null; }
    }
  } else if (isLast) say = line('last', seed, coach);
  else if (step.si === 0) say = line('start', seed, coach);
  else say = line('rep', seed, coach);

  const targetTxt = ex && cur ? (cur.target ? fmtSet(cur.target, ex) : `${(cur.range ?? ex.repRange)[0]}–${(cur.range ?? ex.repRange)[1]}`) : '';

  return (
    <div className="focus-root fixed inset-0 z-40 flex flex-col text-[#F6F1E4]" style={{ background: 'radial-gradient(120% 80% at 50% 0%, #1F2A52 0%, #0E1430 55%, #080C22 100%)' }} role="region" aria-label="מצב אימון ממוקד">
      {/* top bar */}
      <div className="px-4 space-y-2" style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-2">
            <button className="focus-btn" onClick={p.onHome} aria-label="חזרה למסך הבית (האימון נשאר פתוח)"><Home size={20} /></button>
            <button className="focus-btn" onClick={p.onList} aria-label="תצוגת רשימה"><List size={20} /></button>
          </div>
          <div className="text-center leading-tight">
            <div className="text-[13px] opacity-75">תרגיל <span className="ltr">{exNo}/{active.exercises.length}</span></div>
            <div className="text-sm font-bold ltr tabular-nums">{String(mm).padStart(2, '0')}:{String(ss).padStart(2, '0')}</div>
          </div>
          <div className="flex gap-2">
            <button className="focus-btn" onClick={() => setMusic((m) => !m)} aria-pressed={music} aria-label={music ? 'הסתר נגן מוזיקה' : 'מוזיקה'}
              style={music ? { background: '#FF6B4A', color: '#1E2447' } : undefined}><Music size={20} /></button>
            <button className="focus-btn" onClick={p.onVoice} aria-pressed={!!profile.voice} aria-label={profile.voice ? 'כבה מאמן קולי' : 'הפעל מאמן קולי'}>{profile.voice ? <Volume2 size={20} /> : <VolumeX size={20} />}</button>
            <button className="focus-btn !w-auto px-4 font-bold" style={{ background: 'linear-gradient(180deg,#ffd9b4,#ffb347 45%,#ff9a0a)', color: '#2a1500' }} onClick={p.onFinish}>סיים</button>
          </div>
        </div>
        <div className="flex gap-1" dir="rtl" aria-label={`${done} מתוך ${total} סטים`} role="img">
          {active.exercises.map((e, i) => {
            const f = e.sets.filter((x) => x.done).length / Math.max(1, e.sets.length);
            return <span key={i} className="h-1.5 flex-1 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,.14)' }}>
              <i className="block h-full rounded-full transition-all duration-500" style={{ width: `${f * 100}%`, background: step?.ei === i ? '#FFB347' : '#3FCB8E' }} /></span>;
          })}
        </div>
      </div>
      {music && <MusicPanel onClose={() => setMusic(false)} />}
      {camOpen && ex && step && (
        <CameraCoach sex={profile.sex} exId={ex.id} spec={specFor(ex.id)} exName={ex.he} target={targetTxt}
          onClose={(r) => { setCamOpen(false); if (r?.reps) p.onPatch(step.ei, step.si, { reps: r.reps }); }} />
      )}
      {ex && <MuscleInfo ex={ex} open={musclesOpen} onClose={() => setMusclesOpen(false)} onHow={() => { setMusclesOpen(false); p.onHow(ex.id); }} />}

      {stage
        ? <CoachStage {...p} nextPhoto={gymPh} onContinue={() => { setCheer(false); p.onSkipRest(); }} coach={coach} pose={pose} mood={mood} say={say} punch={punch} left={left} resting={resting} ex={ex} cur={cur} targetTxt={targetTxt} />
        : ex && set && step && cur && (
        <div className="flex-1 min-h-0 flex flex-col px-4 pt-3 gap-3" style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}>
          {/* exercise demo, with the coach as a small chip */}
          <div className="relative flex-1 min-h-[150px] rounded-[28px] overflow-hidden focus-media">
            {media === 'machine' && gymPh
              ? <img src={gymPh.src} alt={`${gymPh.he} בסטודיו נעים`} className={`w-full h-full ${gymPh.sign ? 'object-contain bg-[#14182e]' : 'object-cover'}`} />
              : <ExImage img={ex.img} alt={ex.he} animate cover className="w-full h-full" />}
            <div className="absolute inset-0 pointer-events-none" style={{ background: 'linear-gradient(180deg, rgba(14,20,48,0) 50%, rgba(14,20,48,.8) 100%)' }} />
            {gymPh && (
              <div className="absolute top-3 left-3 flex flex-col items-start gap-1.5">
                <div className="flex rounded-full p-1" style={{ background: 'rgba(14,20,48,.78)' }} role="group" aria-label="מה להציג">
                  {([['machine', '📍 המכשיר'], ['move', '🎬 התנועה']] as const).map(([k, l]) => (
                    <button key={k} className="rounded-full px-3 min-h-[34px] text-[13px] font-bold" style={media === k ? { background: '#FFB347', color: '#2a1500' } : { color: '#fff' }} aria-pressed={media === k}
                      onClick={() => setMediaPick({ key: mediaKey, v: k })}>{l}</button>
                  ))}
                </div>
                {media === 'machine' && <span className="rounded-full px-2.5 py-1 text-[12px] font-semibold" style={{ background: 'rgba(14,20,48,.78)', color: '#fff' }}>{gymPh.sign ? 'חפש את השלט הזה על המכשיר' : ex.machine ? 'ככה הוא נראה בסטודיו נעים' : 'כאן זה נמצא בסטודיו נעים'}</span>}
              </div>
            )}
            <button className="absolute top-3 right-3 rounded-full px-3 py-2 text-sm font-bold flex items-center gap-1.5" style={{ background: 'rgba(14,20,48,.75)', color: '#fff' }} onClick={() => p.onHow(ex.id)}>
              <PlayCircle size={18} /> {ex.video ? 'סרטון ואיך עושים' : 'איך עושים'}
            </button>
            <button className="absolute top-[60px] right-3 rounded-full px-3 py-2 text-sm font-bold flex items-center gap-1.5 shadow-lg" style={{ background: '#FF6B4A', color: '#fff' }} onClick={() => setCamOpen(true)}
              aria-label={specFor(ex.id) ? 'מאמן מצלמה: בודק את הטכניקה וסופר חזרות' : 'מצלמה: מראה וספירת חזרות'}>
              <Camera size={18} /> {specFor(ex.id) ? 'בדוק טכניקה' : 'מצלמה'}
            </button>
            <div className="absolute bottom-3 right-3 left-3 flex items-end gap-2">
              <div className="flex-1 min-w-0 flex items-center gap-2" role="status" aria-live="polite">
                <img src={faceSrc(coach)} alt={COACHES[coach].he} className="w-11 h-11 rounded-full object-cover ring-2 ring-[#FFB347] shrink-0 coach-face" />
                <span key={say} className="coach-bubble bubble-in !text-[13px] !py-1.5 min-w-0">{say}</span>
              </div>
              <div className="shrink-0"><WaterButton variant="pill" /></div>
            </div>
          </div>

          <div className="text-center">
            {station && <div className="inline-block mb-1.5 rounded-full px-3 py-1 text-[14px] font-extrabold" style={{ background: '#FFC72C', color: '#1E2447' }}>📍 {ex.machine ? 'המכשיר' : 'איפה'}: {station}</div>}
            <div className="text-[26px] font-extrabold leading-tight">{ex.he}</div>
            <div className="text-sm opacity-80">
              סט <span className="ltr">{step.si + 1}</span> מתוך <span className="ltr">{cur.sets.length}</span> · יעד <b className="ltr">{targetTxt}</b>
            </div>
            <button type="button" className="mt-1.5 inline-flex flex-wrap justify-center items-center gap-1.5 min-h-[32px]" onClick={() => setMusclesOpen(true)}
              aria-label={`עובד על ${ex.primary.map((m) => MUSCLES[m].he).join(', ')}. לחץ לפרטים`}>
              <Crosshair size={15} className="opacity-80" aria-hidden />
              <span className="text-[13px] opacity-80">עובד על</span>
              {ex.primary.map((m) => <span key={m} className="rounded-full px-2.5 py-0.5 text-[13px] font-bold" style={{ background: '#FFB347', color: '#2a1500' }}>{MUSCLES[m].he}</span>)}
              {ex.secondary.slice(0, 2).map((m) => <span key={m} className="rounded-full px-2 py-0.5 text-[12px]" style={{ border: '1px solid rgba(255,179,71,.55)', color: '#FFD9A0' }}>{MUSCLES[m].he}</span>)}
            </button>
            {prev && <div className="text-xs opacity-60 mt-0.5">פעם שעברה <span className="ltr">{prev.map((x) => fmtSet(x, ex)).join(', ')}</span></div>}
          </div>

          <LogCards ex={ex} set={set} owned={owned} missing={p.missing} onPatch={(patch) => p.onPatch(step.ei, step.si, patch)} />
          {p.missing && <p className="text-center text-sm -mt-1" style={{ color: '#fca5a5' }} role="alert">{ex.assist ? 'כתוב כמה ק״ג עזרה היו במכונה' : 'כתוב כמה ק״ג הרמת כדי שנוכל לחשב את הפעם הבאה'}</p>}
          {cur.target?.note && <p className="text-center text-sm -mt-1" style={{ color: '#FFB070' }}>{cur.target.note}</p>}

          <button className="focus-done w-full shrink-0" onClick={() => p.onDone(step.ei, step.si)} aria-label={`סמן סט ${step.si + 1} של ${ex.he} כבוצע`}>
            <span className="w-12 h-12 rounded-full grid place-items-center" style={{ background: '#0E1430' }}><Check size={28} strokeWidth={3} color="#3FCB8E" /></span>
            <span className="text-lg font-extrabold">סיימתי את הסט</span>
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------- logging: two clear cards you fill in ---------- */

function LogCards({ ex, set, owned, missing, onPatch }: { ex: Exercise; set: SetLog; owned: number[] | null; missing: boolean; onPatch: (p: Partial<SetLog>) => void }) {
  const kind = loadKind(ex);
  const signed = kind === 'signed';
  const w = set.weight;
  const wLabel = kind === 'help' ? 'עזרה במכונה (ק״ג)' : signed ? 'משקל נוסף (ק״ג)' : 'משקל (ק״ג)';
  const wHint = kind === 'help' ? 'פחות עזרה = יותר חזק' : signed ? (w && w < 0 ? 'מינוס = עזרה בגרביטרון' : w && w > 0 ? 'פלוס = חגורת משקל' : '+ חגורה · − גרביטרון') : owned?.length ? 'לפי המשקולות שלך' : '';
  return (
    <div className="shrink-0">
    <div className={`grid gap-3 ${kind ? 'grid-cols-2' : 'grid-cols-1'}`}>
      {kind && (
        <LogCard label={wLabel} hint={wHint} unitLabel="משקל" invalid={missing}
          value={w} signed={signed} placeholder={signed ? 'גוף' : '—'}
          onUp={() => onPatch({ weight: stepWeight(w, 1, owned, signed) })}
          onDown={() => onPatch({ weight: stepWeight(w, -1, owned, signed) })}
          onSet={(v) => onPatch({ weight: v })} />
      )}
      <LogCard label="חזרות" hint={kind ? '' : 'משקל גוף'} unitLabel="חזרות" value={set.reps || undefined} placeholder="0" integer
        onUp={() => onPatch({ reps: (set.reps || 0) + 1 })}
        onDown={() => onPatch({ reps: Math.max(0, (set.reps || 0) - 1) })}
        onSet={(v) => onPatch({ reps: Math.max(0, Math.round(v ?? 0)) })} />
    </div>
    {kind === 'kg' && owned && owned.length > 0 && (
      <div className="flex flex-wrap justify-center gap-2 mt-2" role="group" aria-label="המשקולות שלך">
        {[...owned].sort((a, b) => a - b).map((kg) => (
          <button key={kg} className="rounded-full px-3 min-h-[36px] text-sm font-bold ltr tabular-nums"
            style={w === kg ? { background: '#FFB347', color: '#2a1500' } : { background: 'rgba(255,255,255,.1)', color: '#fff' }}
            aria-pressed={w === kg} aria-label={`משקל ${fmtKg(kg)} ק״ג`} onClick={() => onPatch({ weight: kg })}>{fmtKg(kg)}</button>
        ))}
      </div>
    )}
    </div>
  );
}

function LogCard({ label, hint, unitLabel, value, onUp, onDown, onSet, invalid, signed, placeholder, integer }: {
  label: string; hint: string; unitLabel: string; value: number | undefined; onUp: () => void; onDown: () => void;
  onSet: (v: number | undefined) => void; invalid?: boolean; signed?: boolean; placeholder: string; integer?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const shown = value === undefined ? '' : signed && value > 0 ? `+${fmtKg(value)}` : signed && value < 0 ? `−${fmtKg(-value)}` : fmtKg(value);
  const [draft, setDraft] = useState<string | null>(null);
  const commit = (s: string) => {
    setDraft(null);
    const t = s.replace(/[−–]/g, '-').replace('+', '').trim();
    if (t === '' || t === '-') return onSet(undefined);
    const n = Number(t);
    if (!Number.isNaN(n)) onSet(signed ? n : Math.abs(n));
  };
  return (
    <div className={`log-card ${invalid ? 'log-bad' : ''}`}>
      <button className="flex items-center justify-center gap-1.5 text-[13px] font-bold opacity-85 w-full" onClick={() => ref.current?.focus()} tabIndex={-1} aria-hidden>
        {label} <Pencil size={13} />
      </button>
      <input ref={ref} className="log-input ltr tabular-nums" inputMode={integer ? 'numeric' : signed ? 'text' : 'decimal'}
        value={draft ?? shown} placeholder={placeholder} aria-label={label}
        onFocus={(e) => { setDraft(shown); requestAnimationFrame(() => e.target.select()); }}
        onChange={(e) => setDraft(e.target.value)} onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
      <div className="flex gap-2" dir="ltr">
        <button className="log-step" onClick={onDown} aria-label={`הורד ${unitLabel}`}><Minus size={22} strokeWidth={3} /></button>
        <button className="log-step" onClick={onUp} aria-label={`הוסף ${unitLabel}`}><Plus size={22} strokeWidth={3} /></button>
      </div>
      <div className="text-[11px] opacity-60 text-center min-h-[14px] mt-1">{hint}</div>
    </div>
  );
}

/* ---------- the coach's stage: celebration, rest, done ---------- */

function CoachStage(p: Props & { nextPhoto: ReturnType<typeof gymPhotoFor>; onContinue: () => void; coach: ReturnType<typeof coachOf>; pose: Pose; mood: string; say: string; punch: string | null; left: number; resting: boolean; ex: Exercise | null; cur: Session['exercises'][number] | null; targetTxt: string }) {
  const { rest, left, resting, step, ex, cur } = p;
  const R = 58, C = 2 * Math.PI * R;
  const frac = resting && rest ? left / rest.sec : 0;
  const cheering = p.mood === 'c-cheer';
  // the coach walks on once; after that, poses change in place
  const entered = useRef(false);
  const enter = entered.current ? '' : 'coach-enter';
  useEffect(() => { entered.current = true; }, []);
  return (
    <div className="flex-1 min-h-0 flex flex-col items-center px-4 pt-2 coach-stage" style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}>
      {p.pr && cheering && <div className="pr-banner" role="status">🏆 שיא אישי חדש!</div>}
      {!p.pr && cheering && step && <div className="set-stamp" role="status">סט נעים!</div>}
      <div className="relative flex-1 min-h-0 w-full flex justify-center pt-12">
        <div className="stage-glow" aria-hidden />
        <img key={p.pose} src={poseSrc(p.coach, p.pose)} alt="" aria-hidden className={`relative h-full w-auto max-w-full object-contain coach-img ${enter} ${p.mood}`} />
        {cheering && Array.from({ length: 10 }, (_, i) => <i key={i} aria-hidden className={`spark sp${i}`} />)}
        {cheering && p.pr && Array.from({ length: 14 }, (_, i) => <i key={`c${i}`} aria-hidden className="stage-confetti" style={{ left: `${6 + i * 6.5}%`, animationDelay: `${(i % 5) * 0.12}s`, background: ['#FFD45C', '#3FCB8E', '#FF7A2F', '#8CC4F5', '#F6C9B4'][i % 5] }} />)}
        <div className="absolute top-1 inset-x-0 flex justify-center pointer-events-none" role="status" aria-live="polite">
          <span key={p.say} className="coach-bubble bubble-in !text-base !px-4 !py-2 stage-bubble max-w-[92%] text-center">
            {p.say}
            {p.punch && <b key={p.punch} className="block mt-1 punch-in" style={{ color: '#E8592F' }}>{p.punch}</b>}
          </span>
        </div>
      </div>

      {resting && rest && (
        <div className="flex items-center gap-4 mt-2" role="timer" aria-label={`מנוחה, נשארו ${left} שניות`}>
          <button className="focus-chip" onClick={p.onAddRest}>+30″</button>
          <div className="relative w-[136px] h-[136px]">
            <svg viewBox="0 0 136 136" className="w-full h-full -rotate-90" aria-hidden>
              <circle cx="68" cy="68" r={R} fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="10" />
              <circle cx="68" cy="68" r={R} fill="none" stroke="#8CC4F5" strokeWidth="10" strokeLinecap="round"
                strokeDasharray={C} strokeDashoffset={C * (1 - frac)} style={{ transition: 'stroke-dashoffset 1s linear' }} />
            </svg>
            <div className="absolute inset-0 grid place-items-center text-center">
              <div><div className="text-[11px] opacity-70">מנוחה</div>
                <div className="text-[34px] font-black ltr tabular-nums leading-none">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</div></div>
            </div>
          </div>
          <button className="focus-chip" onClick={p.onSkipRest}>דלג</button>
        </div>
      )}
      {resting && rest && <WaterButton variant="stage" />}

      {p.askRir !== null && step && (
        <div className="w-full rounded-2xl p-2.5 text-center mt-3" style={{ background: 'rgba(255,255,255,.08)' }}>
          <div className="text-sm mb-1.5">{EX_BY_ID[p.active.exercises[p.askRir].exerciseId].he}: כמה חזרות עוד היו לך בסט האחרון?</div>
          <div className="flex gap-2">
            {([[1, '0–1'], [2, '2–3'], [4, '4+']] as const).map(([v, l]) => (
              <button key={v} className="focus-chip flex-1" onClick={() => p.onRir(p.askRir!, v)}><span className="ltr">{l}</span></button>
            ))}
          </div>
        </div>
      )}

      {step && ex && cur && (
        <button className="w-full mt-3 rounded-3xl p-2.5 flex items-center gap-3 text-right next-card" onClick={p.onContinue} aria-label={`הסט הבא: ${ex.he}${resting ? ', דלג על המנוחה' : ''}`}>
          <span className="w-14 h-14 rounded-2xl overflow-hidden shrink-0 bg-white">
            {p.nextPhoto && !p.nextPhoto.sign ? <img src={p.nextPhoto.src} alt="" className="w-full h-full object-cover" /> : <ExImage img={ex.img} alt="" cover className="w-full h-full" />}
          </span>
          <span className="flex-1 min-w-0">
            <span className="text-xs opacity-70 block">הבא{p.nextPhoto && step.si === 0 ? ` · 📍 ${p.nextPhoto.he}` : ''}</span>
            <span className="font-extrabold block truncate">{ex.he}</span>
            <span className="text-xs opacity-80">סט <span className="ltr">{step.si + 1}/{cur.sets.length}</span> · יעד <span className="ltr">{p.targetTxt}</span></span>
          </span>
          <span className="text-sm font-bold opacity-90 shrink-0">להתחיל ←</span>
        </button>
      )}
      {!step && <button className="focus-done w-full justify-center text-lg font-extrabold mt-3" onClick={p.onFinish}>סיים ושמור אימון 🏁</button>}
    </div>
  );
}

/** Mid-set answer to "what is this actually working?": the map, plus where to feel each muscle. */
export function MuscleInfo({ ex, open, onClose, onHow }: { ex: Exercise; open: boolean; onClose: () => void; onHow: () => void }) {
  const row = (m: Exercise['primary'][number], main: boolean) => (
    <li key={m} className="flex items-start gap-2.5">
      <span className="mt-1.5 w-3 h-3 rounded-full shrink-0" style={main ? { background: '#FFB347' } : { background: 'rgba(255,196,77,.45)' }} aria-hidden />
      <span><b>{MUSCLES[m].he}</b><span className="block text-sm muted">{MUSCLE_FEEL[m]}</span></span>
    </li>
  );
  return (
    <Sheet open={open} onClose={onClose} title={`על מה ${ex.he} עובד`}>
      <BodyMap mode="highlight" primary={ex.primary} secondary={ex.secondary} size={110} />
      <div className="mt-4 space-y-3">
        <div>
          <div className="section-title">השריר העיקרי — כאן אמור לבעור</div>
          <ul className="space-y-2 mt-1.5">{ex.primary.map((m) => row(m, true))}</ul>
        </div>
        {ex.secondary.length > 0 && (
          <div>
            <div className="section-title">שרירים שעוזרים</div>
            <ul className="space-y-2 mt-1.5">{ex.secondary.map((m) => row(m, false))}</ul>
          </div>
        )}
        <p className="text-sm muted">מרגיש את זה בעיקר במקום אחר (גב תחתון, מפרקים)? הורד משקל ובדוק את הטכניקה.</p>
        <button className="btn btn-ghost w-full" onClick={onHow}>איך עושים נכון</button>
      </div>
    </Sheet>
  );
}
