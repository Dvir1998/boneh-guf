import { Check, ChevronDown, ChevronUp, Home, List, PlayCircle, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { EX_BY_ID } from '../content/exercises';
import { MUSCLES } from '../content/muscles';
import { historyFor } from '../engine/generator';
import type { Profile, Session, SetLog } from '../engine/model';
import { coachOf, line, poseSrc, type Pose } from '../lib/coach';
import { useRestCountdown, type Rest } from '../lib/restClock';
import { fmtKg } from '../lib/store';
import { ExImage } from './ui';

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

/** Weight step: the next/previous dumbbell you own at home; otherwise 2.5 kg (1 kg under 10 kg). */
function stepWeight(w: number | undefined, dir: 1 | -1, owned: number[] | null): number {
  const cur = w ?? 0;
  if (owned?.length) {
    const s = [...owned].sort((a, b) => a - b);
    const nx = dir > 0 ? s.find((x) => x > cur) : [...s].reverse().find((x) => x < cur);
    return nx ?? cur;
  }
  const st = cur < 10 ? 1 : 2.5;
  return Math.max(0, Math.round((cur + dir * st) / st) * st);
}

const TICKS = 26;

export function FocusWorkout(p: Props) {
  const { active, profile, sessions, step, rest } = p;
  const left = useRestCountdown(rest, !!profile.voice);
  const resting = !!rest && left > 0;
  const coach = coachOf(profile);

  const [elapsed, setElapsed] = useState(() => Date.now() - active.start);
  useEffect(() => { const t = setInterval(() => setElapsed(Date.now() - active.start), 1000); return () => clearInterval(t); }, [active.start]);

  // short celebration after each ticked set
  const [cheer, setCheer] = useState(false);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setCheer(true);
    const t = setTimeout(() => setCheer(false), 2200);
    return () => clearTimeout(t);
  }, [p.doneTick]);

  const total = active.exercises.reduce((a, e) => a + e.sets.length, 0);
  const done = active.exercises.reduce((a, e) => a + e.sets.filter((x) => x.done).length, 0);
  const pct = total ? Math.round((done / total) * 100) : 0;
  const mm = Math.floor(elapsed / 60000), ss = Math.floor((elapsed % 60000) / 1000);

  const cur = step ? active.exercises[step.ei] : null;
  const ex = cur ? EX_BY_ID[cur.exerciseId] : null;
  const set = cur && step ? cur.sets[step.si] : null;
  const prev = useMemo(() => (ex ? historyFor(sessions, ex.id)[0] : undefined), [ex, sessions]);
  const isLast = !!(cur && step && step.si === cur.sets.length - 1);
  const owned = active.place === 'home' && ex?.equip.includes('dumbbells') ? profile.dumbbells : null;

  // what the coach does and says
  let pose: Pose = 'encourage', mood = 'c-idle', say = '';
  const seed = done + (step?.ei ?? 0);
  if (!step) { pose = 'celebrate'; mood = 'c-cheer'; say = 'סיימת הכל! 🔥 לחץ סיים.'; }
  else if (cheer) { pose = 'celebrate'; mood = 'c-cheer'; say = line(p.pr ? 'pr' : 'done', seed); }
  else if (resting && rest) {
    const long = rest.sec >= 90 && left < rest.sec * 0.7;
    pose = long ? 'water' : 'rest'; mood = 'c-idle';
    say = rest.next ? `${rest.hop ? '⚡ עבור ל' : 'הבא: '}${rest.next}` : line(long ? 'long' : 'rest', seed);
  } else if (isLast) { pose = 'count'; mood = 'c-rep'; say = line('last', seed); }
  else if (step.si === 0) { pose = 'encourage'; mood = 'c-rep'; say = line('start', seed); }
  else { pose = 'count'; mood = 'c-rep'; say = line('rep', seed); }

  // gauge: during rest = time remaining; otherwise a full arc showing the target
  const frac = resting && rest ? left / rest.sec : 1;
  const lit = Math.round(frac * TICKS);
  const ticks = Array.from({ length: TICKS }, (_, i) => {
    const a = Math.PI - (i / (TICKS - 1)) * Math.PI; // left → right over the top
    const r1 = 100, r2 = i % 5 === 0 ? 82 : 88;
    return { x1: 110 + r1 * Math.cos(a), y1: 108 - r1 * Math.sin(a), x2: 110 + r2 * Math.cos(a), y2: 108 - r2 * Math.sin(a), on: i < lit };
  });

  return (
    <div className="focus-root fixed inset-0 z-40 flex flex-col text-[#F6F1E4]" style={{ background: 'radial-gradient(120% 80% at 50% 0%, #1F2A52 0%, #0E1430 55%, #080C22 100%)' }} role="region" aria-label="מצב אימון ממוקד">
      {/* top bar */}
      <div className="px-4 pt-3 space-y-2" style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-2">
            <button className="focus-btn" onClick={p.onHome} aria-label="חזרה למסך הבית (האימון נשאר פתוח)"><Home size={20} /></button>
            <button className="focus-btn" onClick={p.onList} aria-label="תצוגת רשימה"><List size={20} /></button>
          </div>
          <div className="text-sm font-semibold ltr tabular-nums opacity-90">{String(mm).padStart(2, '0')}:{String(ss).padStart(2, '0')} · {pct}%</div>
          <div className="flex gap-2">
            <button className="focus-btn" onClick={p.onVoice} aria-pressed={!!profile.voice} aria-label={profile.voice ? 'כבה מאמן קולי' : 'הפעל מאמן קולי'}>{profile.voice ? <Volume2 size={20} /> : <VolumeX size={20} />}</button>
            <button className="focus-btn !w-auto px-4 font-bold" style={{ background: 'linear-gradient(180deg,#ffd9b4,#ffb347 45%,#ff9a0a)', color: '#2a1500' }} onClick={p.onFinish}>סיים</button>
          </div>
        </div>
        <div className="flex gap-1" dir="rtl" aria-hidden>
          {active.exercises.map((e, i) => {
            const f = e.sets.filter((x) => x.done).length / Math.max(1, e.sets.length);
            return <span key={i} className="h-1.5 flex-1 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,.14)' }}>
              <i className="block h-full rounded-full transition-all duration-500" style={{ width: `${f * 100}%`, background: step?.ei === i ? '#FFB347' : '#3FCB8E' }} /></span>;
          })}
        </div>
      </div>

      {/* stage: exercise demo + coach */}
      <div className="relative flex-1 min-h-0">
        {ex && (
          <div className="absolute inset-x-4 top-3 bottom-24 rounded-[28px] overflow-hidden focus-media">
            <ExImage img={ex.img} alt={ex.he} animate cover className="w-full h-full" />
            <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(14,20,48,0) 45%, rgba(14,20,48,.85) 100%)' }} />
            <button className="absolute top-3 right-3 rounded-full px-3 py-2 text-sm font-bold flex items-center gap-1.5" style={{ background: 'rgba(14,20,48,.75)', color: '#fff' }} onClick={() => p.onHow(ex.id)}>
              <PlayCircle size={18} /> {ex.video ? 'סרטון ואיך עושים' : 'איך עושים'}
            </button>
          </div>
        )}
        {!ex && (
          <div className="absolute inset-0 grid place-items-center text-center px-6">
            <div><div className="text-3xl font-black mb-2">כל הסטים בוצעו!</div><p className="opacity-80">לחץ "סיים" כדי לשמור את האימון.</p></div>
          </div>
        )}

        {/* the coach, with a speech bubble by the head */}
        <div className="absolute left-1 bottom-0 pointer-events-none" style={{ height: 'min(40vh, 290px)' }}>
          <img key={pose} src={poseSrc(coach, pose)} alt="" aria-hidden className={`h-full w-auto coach-img ${mood}`} />
          {mood === 'c-cheer' && Array.from({ length: 10 }, (_, i) => <i key={i} aria-hidden className={`spark sp${i}`} />)}
          <div className="coach-bubble absolute top-[6%] left-[78%] w-max max-w-[52vw]" role="status" aria-live="polite">
            <span key={say} className="bubble-in inline-block">{say}</span>
          </div>
        </div>
      </div>

      {/* controls */}
      <div className="px-4 pb-3 space-y-3" style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}>
        {ex && set && step && (
          <>
            <div className="text-center">
              <div className="text-2xl font-extrabold leading-tight">{ex.he}</div>
              <div className="text-sm opacity-80">
                סט <span className="ltr">{step.si + 1}</span> מתוך <span className="ltr">{cur!.sets.length}</span> · {ex.primary.map((m) => MUSCLES[m].he).join(' · ')}
                {prev && <> · פעם שעברה <span className="ltr">{prev.map((x) => (ex.track === 'weight' ? `${fmtKg(x.weight)}×${x.reps}` : `${x.reps}`)).join(', ')}</span></>}
              </div>
            </div>

            {p.askRir !== null && p.askRir !== step.ei && (
              <div className="rounded-2xl p-2.5 text-center" style={{ background: 'rgba(255,255,255,.08)' }}>
                <div className="text-sm mb-1.5">{EX_BY_ID[active.exercises[p.askRir].exerciseId].he}: כמה חזרות עוד היו לך בסט האחרון?</div>
                <div className="flex gap-2">
                  {([[1, '0–1'], [2, '2–3'], [4, '4+']] as const).map(([v, l]) => (
                    <button key={v} className="focus-chip flex-1" onClick={() => p.onRir(p.askRir!, v)}><span className="ltr">{l}</span></button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1">
              <Stepper label="חזרות" value={set.reps} onUp={() => p.onPatch(step.ei, step.si, { reps: (set.reps || 0) + 1 })} onDown={() => p.onPatch(step.ei, step.si, { reps: Math.max(0, (set.reps || 0) - 1) })} />
              <div className="w-[200px] flex flex-col items-center" role="timer" aria-label={resting ? `מנוחה, נשארו ${left} שניות` : 'מוכן לסט'}>
                <div className="relative w-full h-[112px]">
                  <svg viewBox="0 0 220 115" className="w-full h-full" aria-hidden>
                    {ticks.map((t, i) => <line key={i} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} strokeWidth="5" strokeLinecap="round"
                      stroke={t.on ? (resting ? '#8CC4F5' : '#FFB347') : 'rgba(255,255,255,.14)'} style={{ transition: 'stroke .3s' }} />)}
                  </svg>
                  <div className="absolute inset-x-0 bottom-0 text-center">
                    {resting
                      ? <div className="text-[32px] font-black ltr tabular-nums leading-none">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</div>
                      : <><div className="text-[12px] opacity-70">היעד</div>
                          <div className="text-xl font-black ltr leading-tight">{cur!.target ? (ex.track === 'weight' && cur!.target.weight !== undefined ? `${fmtKg(cur!.target.weight)}×${cur!.target.reps}` : `${cur!.target.reps}`) : `${ex.repRange[0]}–${ex.repRange[1]}`}</div></>}
                  </div>
                </div>
                <div className="flex justify-center gap-2 mt-1.5 h-[34px]">
                  {resting && <>
                    <button className="focus-chip !min-h-[34px] !px-3 text-sm" onClick={p.onAddRest}>+30″</button>
                    <button className="focus-chip !min-h-[34px] !px-3 text-sm" onClick={p.onSkipRest}>דלג</button>
                  </>}
                </div>
              </div>
              {ex.track === 'weight'
                ? <Stepper label="ק״ג" value={set.weight} invalid={p.missing}
                    onUp={() => p.onPatch(step.ei, step.si, { weight: stepWeight(set.weight, 1, owned) })}
                    onDown={() => p.onPatch(step.ei, step.si, { weight: stepWeight(set.weight, -1, owned) })}
                    onSet={(v) => p.onPatch(step.ei, step.si, { weight: v })} />
                : <div className="text-center text-xs opacity-70">משקל גוף</div>}
            </div>
            {p.missing && <p className="text-center text-sm" style={{ color: '#fca5a5' }} role="alert">כתוב כמה ק״ג הרמת כדי שנוכל לחשב את הפעם הבאה</p>}
            {cur!.target?.note && <p className="text-center text-sm" style={{ color: '#FFB070' }}>{cur!.target.note}</p>}

            <button className="focus-done w-full" onClick={() => p.onDone(step.ei, step.si)} aria-label={`סמן סט ${step.si + 1} של ${ex.he} כבוצע`}>
              <span className="w-12 h-12 rounded-full grid place-items-center" style={{ background: '#0E1430' }}><Check size={28} strokeWidth={3} color="#3FCB8E" /></span>
              <span className="text-lg font-extrabold">סיימתי את הסט</span>
            </button>
          </>
        )}
        {!step && <button className="focus-done w-full justify-center text-lg font-extrabold" onClick={p.onFinish}>סיים ושמור אימון 🏁</button>}
      </div>
    </div>
  );
}

function Stepper({ label, value, onUp, onDown, onSet, invalid }: { label: string; value: number | undefined; onUp: () => void; onDown: () => void; onSet?: (v: number | undefined) => void; invalid?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      <button className="focus-step" onClick={onUp} aria-label={`הוסף ${label}`}><ChevronUp size={26} /></button>
      {onSet
        ? <input className={`w-[78px] text-center text-[30px] font-black bg-transparent ltr tabular-nums rounded-xl outline-none ${invalid ? 'ring-2 ring-red-400' : ''}`} inputMode="decimal" type="number" step={0.5} min={0}
            value={value ?? ''} placeholder="—" aria-label={label} onChange={(e) => onSet(e.target.value === '' ? undefined : Number(e.target.value))} />
        : <div className="text-[30px] font-black ltr tabular-nums" aria-label={`${label}: ${value ?? 0}`}>{value ?? 0}</div>}
      <div className="text-xs opacity-70 -mt-1">{label}</div>
      <button className="focus-step" onClick={onDown} aria-label={`הורד ${label}`}><ChevronDown size={26} /></button>
    </div>
  );
}
