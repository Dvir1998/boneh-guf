import { useLiveQuery } from 'dexie-react-hooks';
import { careMessage, lengthHe, planDay } from '../engine/plan';
import { nutritionDay } from '../engine/timing';
import { useEffect, useState } from 'react';
import { db } from '../data/db';
import { dayKey, GLASS_ML, waterTarget } from '../engine/nutrition';
import { setsSummary, type Load, type SetsState } from '../engine/home';
import { MUSCLES } from '../content/muscles';
import type { MuscleId } from '../content/types';
import { doneSets, isWorkout, LOOSE_FULL, type Session } from '../engine/model';
import { r0, targetsFor, toggleCreatine, useDay } from '../lib/nutri';
import { useApp } from '../lib/store';
import { useCardio } from './CardioLogger';
import { REGION_HE, STRETCHES, type Region } from '../content/stretches';
import { coachOf, poseSrc } from '../lib/coach';
import { Sheet } from './ui';

/* ---------- path bar: too light · on track · overload ---------- */

export function PathBar({ pos, load }: { pos: number; load: Load }) {
  const label = load === 'over' ? 'עומס יתר' : load === 'on' ? 'במסלול' : 'קל מדי';
  return (
    <div className="space-y-1.5" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pos * 100)} aria-label={`עומס האימונים השבוע: ${label}`}>
      <div className="relative h-[30px] flex items-center gap-1" dir="ltr">
        <div className="h-3.5 rounded-full" style={{ flex: 1, background: 'var(--track)' }} />
        <div className="h-3.5 rounded-full" style={{ flex: 3, background: 'linear-gradient(90deg,#5CCB95,#3FB984)' }} />
        <div className="h-3.5 rounded-full" style={{ flex: 1, background: 'var(--track)' }} />
        <div className="absolute top-0 w-[30px] h-[30px] -ml-[15px] rounded-full grid place-items-center bg-white path-pin"
          style={{ left: `${(1 - pos) * 100}%`, border: `4px solid ${load === 'over' ? '#E8685A' : load === 'on' ? '#3FB984' : '#F2A93B'}`, boxShadow: '0 3px 10px rgba(0,0,0,.15)' }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="#F08A3C" aria-hidden><path d="M12 21s-7-4.4-9.3-9A5.2 5.2 0 0 1 12 6a5.2 5.2 0 0 1 9.3 6C19 16.6 12 21 12 21z" /></svg>
        </div>
      </div>
      <div className="flex justify-between text-xs muted">
        {(['קל מדי', 'במסלול', 'עומס יתר'] as const).map((t) => <span key={t} style={t === label ? { fontWeight: 700, color: 'var(--text)' } : undefined}>{t}</span>)}
      </div>
    </div>
  );
}

/* ---------- "בשבילך" cards ---------- */

const ICONS = {
  dumbbell: <path d="M6 7v10M18 7v10M3 9v6M21 9v6M6 12h12" />,
  home: <><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" /></>,
  egg: <><ellipse cx="12" cy="13" rx="6" ry="8" /><path d="M12 9v4" /></>,
  stretch: <><circle cx="12" cy="5" r="2" /><path d="M4 20l4-6 4 2 4-2 4 6" /><path d="M12 7v9" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
};
export type CardIcon = keyof typeof ICONS;

export function ForYouCard({ kicker, title, tag, tone, icon, onClick, green }: {
  kicker: string; title: string; tag: string; tone: 'orange' | 'blue' | 'green' | 'purple'; icon: CardIcon; onClick: () => void; green?: boolean;
}) {
  return (
    <button onClick={onClick} className={`foryou-card shrink-0 w-[134px] min-h-[160px] rounded-[22px] p-3 flex flex-col justify-between gap-2 text-right border ${green ? 'foryou-green' : ''}`}
      style={{ background: green ? undefined : 'var(--card)', borderColor: 'var(--border)' }}>
      <span className="text-[11px] muted">{kicker}</span>
      <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{ICONS[icon]}</svg>
      <span className="text-[15px] font-bold leading-tight">{title}</span>
      <span className={`text-xs font-semibold tag-${tone}`}>{tag}</span>
    </button>
  );
}

/* ---------- today's goals as concentric rings ---------- */

const L = (ml: number) => (ml / 1000).toLocaleString('he-IL', { maximumFractionDigits: 2 });

const trainedOn = (sessions: Session[], date: string) =>
  sessions.some((s) => !s.light && dayKey(new Date(s.start)) === date && isWorkout(s));
const looseSets = (sessions: Session[], date: string) => sessions.filter((s) => s.loose && dayKey(new Date(s.start)) === date).reduce((a, s) => a + doneSets(s), 0);

export function GoalRings() {
  const { profile, sessions, active, setTab } = useApp();
  const date = nutritionDay();
  const { total, creatine } = useDay(date);
  const water = useLiveQuery(() => db.water.get(date), [date]);
  const cardio = useCardio(date);
  const [shown, setShown] = useState(false);
  useEffect(() => { const t = requestAnimationFrame(() => setShown(true)); return () => cancelAnimationFrame(t); }, []);
  if (!profile) return null;

  const t = targetsFor(profile);
  const trained = trainedOn(sessions, date);
  const wTarget = waterTarget(profile.weightKg, trained);
  const ml = water?.ml ?? 0;
  const loose = looseSets(sessions, date);
  const act = active ? active.exercises.flatMap((e) => e.sets) : [];
  const workoutPct = trained ? 1 : act.length ? act.filter((x) => x.done).length / act.length : loose / LOOSE_FULL;
  const burned = cardio.reduce((a, c) => a + c.kcal, 0);

  const rings = [
    { label: 'חלבון', value: `${r0(total.p)}/${t.p} ג׳`, pct: total.p / t.p, r: 70, color: 'var(--r-protein)' },
    { label: 'קלוריות', value: `${r0(total.kcal).toLocaleString('he-IL')}/${t.kcal.toLocaleString('he-IL')}`, pct: total.kcal / t.kcal, r: 54, color: 'var(--r-kcal)' },
    { label: 'מים', value: `${L(ml)}/${L(wTarget)} ל׳`, pct: ml / wTarget, r: 38, color: 'var(--r-water)' },
    { label: 'אימון', value: trained ? '✓' : active ? `${Math.round(workoutPct * 100)}%` : loose ? `${loose}/${LOOSE_FULL} סטים` : '0/1', pct: workoutPct, r: 22, color: 'var(--r-workout)' },
  ];
  const aria = rings.map((x) => `${x.label} ${Math.round(Math.min(1, x.pct) * 100)}%`).join(', ');

  return (
    <section className="card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="section-title !mb-0">היעדים של היום</div>
        <button className="text-sm font-semibold min-h-[44px] px-1 text-amber-300" onClick={() => setTab('nutrition')}>תזונה מלאה</button>
      </div>
      <div className="flex items-center gap-4">
        <svg viewBox="0 0 160 160" className="w-[150px] h-[150px] shrink-0 -rotate-90" role="img" aria-label={`טבעות: ${aria}`}>
          {rings.map((x, i) => {
            const full = 2 * Math.PI * x.r;
            const off = full * (1 - Math.min(1, Math.max(0.015, x.pct)));
            return (
              <g key={x.label}>
                <circle cx="80" cy="80" r={x.r} fill="none" strokeWidth="13" style={{ stroke: 'var(--ring-track)' }} />
                <circle className="ring-arc" cx="80" cy="80" r={x.r} fill="none" strokeWidth="13" strokeLinecap="round"
                  strokeDasharray={full} strokeDashoffset={shown ? off : full} style={{ stroke: x.color, transitionDelay: `${i * 0.1}s` }} />
              </g>
            );
          })}
        </svg>
        <div className="flex-1 space-y-2.5">
          {rings.map((x) => (
            <div key={x.label} className="flex items-center gap-2 text-sm">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: x.color }} />
              <span className="flex-1 font-semibold">{x.label}</span>
              <span className="ltr muted">{x.value}</span>
            </div>
          ))}
        </div>
      </div>
      {burned > 0 && <p className="text-xs muted">🏃 אירובי היום: בערך <span className="ltr">{burned}</span> קק״ל{(profile.goal ?? 'bulk') === 'bulk' ? ' — במסה כדאי להשלים חלק מזה באוכל' : ''}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button className="rounded-2xl min-h-[46px] font-semibold text-sm border well" style={{ borderColor: 'var(--border)' }}
          onClick={() => db.water.put({ date, ml: ml + GLASS_ML })}>+ כוס מים</button>
        <button className={`rounded-2xl min-h-[46px] font-semibold text-sm border ${creatine ? 'chip-on' : 'well'}`} style={creatine ? undefined : { borderColor: 'var(--border)' }}
          aria-pressed={!!creatine} onClick={() => toggleCreatine(date, profile.creatineG ?? 5)}>{creatine ? '✓ קריאטין נלקח' : 'לקחתי קריאטין'}</button>
      </div>
    </section>
  );
}

/* ---------- stretching sheet (recovery card) ---------- */

export function StretchSheet({ region, onClose }: { region: Region | null; onClose: () => void }) {
  const { profile } = useApp();
  if (!region) return null;
  const list = STRETCHES[region];
  return (
    <Sheet open onClose={onClose} title={`מתיחות ל${REGION_HE[region]}`}>
      <div className="flex items-end gap-3 mb-3">
        <img src={poseSrc(coachOf(profile), 'stretch')} alt="" className="h-36 w-auto coach-bob" />
        <p className="text-sm muted pb-2">כ־<span className="ltr">{Math.round(list.reduce((a, s) => a + s.sec * 2, 0) / 60)}</span> דקות. מחזיקים כל מתיחה בלי קפיצות, נושמים לאט — מתיחה נעימה, לא כאב. כל צד בנפרד.</p>
      </div>
      <ol className="space-y-2">
        {list.map((s, i) => (
          <li key={s.he} className="rounded-2xl well p-3 flex gap-3">
            <span className="w-7 h-7 shrink-0 grid place-items-center rounded-full font-black text-sm" style={{ background: '#ffb020', color: '#2a1500' }}>{i + 1}</span>
            <div><b>{s.he}</b> <span className="muted text-sm ltr">· {s.sec}″</span><p className="text-sm muted">{s.how}</p></div>
          </li>
        ))}
      </ol>
    </Sheet>
  );
}

const SET_COLOR: Record<SetsState, string> = { zero: 'rgba(127,127,127,.25)', low: '#F2A93B', in: '#3FB984', over: '#2FA36B' };

/** Weekly sets at a glance: how many muscles are on target, one segmented bar, and the three that need sets most.
 *  The full per-muscle list opens on demand. */
export function WeeklySetsCard({ weekly, onPick }: { weekly: Record<MuscleId, number>; onPick: (m: MuscleId) => void }) {
  const [all, setAll] = useState(false);
  const s = setsSummary(weekly);
  const top = s.missing.slice(0, 3);
  return (
    <section className="card p-4 space-y-3" aria-label="סטים השבוע">
      <div className="flex items-baseline justify-between">
        <div className="section-title !mb-0">סטים השבוע</div>
        <span className="text-xs muted">7 ימים אחרונים</span>
      </div>
      <div>
        <p className="text-[15px]"><b className="text-2xl font-black ltr">{s.inRange}</b> <span className="muted">מתוך <span className="ltr">{s.total}</span> שרירים ביעד השבועי</span></p>
        <div className="flex gap-[3px] mt-2" aria-hidden>
          {s.rows.map((r) => <i key={r.m} className="h-2.5 flex-1 rounded-full" style={{ background: SET_COLOR[r.state], opacity: r.state === 'low' ? 0.55 + 0.45 * (r.v / r.lo) : 1 }} />)}
        </div>
      </div>
      {top.length ? (
        <div className="space-y-1.5">
          <div className="text-sm muted">הכי חסר השבוע:</div>
          <div className="grid grid-cols-3 gap-2">
            {top.map((x) => (
              <button key={x.m} className="rounded-2xl well p-2 text-center min-h-[64px] flex flex-col items-center justify-center" onClick={() => onPick(x.m)}
                aria-label={`${MUSCLES[x.m].he}: עוד ${x.left} סטים ליעד`}>
                <b className="text-sm leading-tight">{MUSCLES[x.m].he}</b>
                <span className="text-xs font-bold mt-0.5" style={{ color: '#D97706' }}>עוד <span className="ltr">{x.left}</span> סטים</span>
              </button>
            ))}
          </div>
        </div>
      ) : <p className="text-sm text-center font-bold" style={{ color: '#2FA36B' }}>כל השרירים ביעד השבועי 💪</p>}
      <button className="text-sm underline text-amber-500 min-h-[40px]" onClick={() => setAll(!all)} aria-expanded={all}>
        {all ? 'הסתר את הפירוט' : 'כל השרירים'}
      </button>
      {all && (
        <div className="space-y-2">
          {s.rows.map((r) => (
            <button key={r.m} className="w-full grid grid-cols-[6.5rem_1fr_4rem] items-center gap-2 text-sm text-right" onClick={() => onPick(r.m)}>
              <span>{MUSCLES[r.m].he}</span>
              <div className="bar"><i style={{ width: `${Math.min(100, (r.v / r.hi) * 100)}%`, background: r.state === 'in' || r.state === 'over' ? 'linear-gradient(90deg,#10b981,#34d399)' : undefined }} /></div>
              <span className="muted ltr text-left">{r.v} / {r.lo}–{r.hi}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

/** Home: the 90-day process — day, progress and what the coach has to say today; or an invitation to build one. */
export function PlanCard() {
  const { profile, sessions, setTab } = useApp();
  const weights = useLiveQuery(() => db.weights.toArray(), []) ?? [];
  const [off, setOff] = useState(() => { try { return localStorage.getItem('sn-plan-invite-off') === '1'; } catch { return false; } });
  if (!profile) return null;
  const plan = profile.plan;
  if (!plan) {
    if (off) return null;
    return (
      <section className="card p-4 relative" aria-label="התהליך שלי">
        <button className="absolute top-2 left-2 w-9 h-9 muted text-lg" aria-label="הסתר את הכרטיס" onClick={() => { try { localStorage.setItem('sn-plan-invite-off', '1'); } catch { /* */ } setOff(true); }}>✕</button>
        <div className="flex items-start gap-3 pl-8">
          <span className="text-3xl" aria-hidden>🗺️</span>
          <div><div className="font-extrabold">תהליך אישי, במידה שלך</div><p className="text-sm muted mt-0.5">מטרה שלך, מסלול שמתאים לגוף שלך, אורך שמתאים ליעד — צעד אחד בכל שבוע, ומישהו ששם לב.</p></div>
        </div>
        <button className="btn btn-primary w-full mt-3 !min-h-[46px]" onClick={() => setTab('plan')}>בנה לי תהליך (2 דקות)</button>
      </section>
    );
  }
  const now = Date.now();
  const pd = planDay(plan, now);
  const recent = weights.filter((w) => now - new Date(`${w.date}T12:00:00`).getTime() < 7 * 864e5);
  const kg = recent.length ? Math.round((recent.reduce((a, w) => a + w.kg, 0) / recent.length) * 10) / 10 : undefined;
  const workouts = sessions.filter(isWorkout).map((s) => s.end ?? s.start);
  const moves = sessions.filter((s) => s.loose).map((s) => s.start);
  const care = careMessage({ now, name: profile.name, plan, workouts, moves, trainPerWeek: profile.trainDays?.length || profile.trainPerWeek || 3, currentKg: kg, prsThisWeek: 0, proteinDays: 0 });
  return (
    <button className="card p-4 w-full text-right space-y-2" onClick={() => setTab('plan')} aria-label={`התהליך שלי: יום ${pd.day} מתוך ${pd.total}. ${care.title}`}>
      <div className="flex items-baseline justify-between">
        <span className="font-black">🗺️ התהליך שלי</span>
        <span className="text-sm muted">יום <span className="ltr">{pd.day}</span>/<span className="ltr">{pd.total}</span></span>
      </div>
      <div className="h-2 rounded-full overflow-hidden" style={{ background: 'rgba(127,127,127,.2)' }} aria-hidden>
        <i className="block h-full rounded-full" style={{ width: `${(pd.day / pd.total) * 100}%`, background: 'linear-gradient(90deg,#FF6B4A,#FFB020)' }} />
      </div>
      <div className="flex items-start gap-2">
        <span className="text-xl leading-none" aria-hidden>{pd.done ? '🏁' : care.icon}</span>
        <div className="flex-1 min-w-0"><div className="font-bold text-sm">{pd.done ? `סיימת ${lengthHe(plan)} — בוא נסכם` : care.title}</div>{!pd.done && <p className="text-sm muted line-clamp-2">{care.text}</p>}</div>
      </div>
    </button>
  );
}
