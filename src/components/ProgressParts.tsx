import { isLoadable } from '../engine/progression';
import { fmtSet } from '../lib/setFormat';
import { ChevronLeft, ChevronRight, TrendingDown, TrendingUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { EX_BY_ID } from '../content/exercises';
import type { Session } from '../engine/model';
import { exerciseSeries, GROUP_HE, groupSets, METRIC_HE, METRIC_SHORT, personalRecords, trainedDays, weekStats, type Group, type Metric } from '../engine/stats';
import { fmtDate, fmtKg, useApp } from '../lib/store';
import { LineChart } from './LineChart';

const n = (x: number) => Math.round(x).toLocaleString('he-IL');

/* ---------- this week vs last week ---------- */

export function WeekHero({ sessions }: { sessions: Session[] }) {
  const now = Date.now();
  const a = weekStats(sessions, now), b = weekStats(sessions, now, 1);
  const tiles: { l: string; v: number; p: number; u?: string }[] = [
    { l: 'אימונים', v: a.workouts, p: b.workouts },
    { l: 'סטים', v: a.sets, p: b.sets },
    { l: 'נפח', v: a.volume, p: b.volume, u: 'ק״ג' },
    { l: 'דקות', v: a.minutes, p: b.minutes },
  ];
  return (
    <section className="card p-4" aria-label="7 הימים האחרונים">
      <div className="flex items-baseline justify-between mb-3">
        <div className="section-title !mb-0">7 הימים האחרונים</div>
        <span className="text-xs muted">לעומת השבוע שלפני</span>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {tiles.map((t) => {
          const d = t.p ? Math.round(((t.v - t.p) / t.p) * 100) : t.v ? 100 : 0;
          return (
            <div key={t.l} className="rounded-2xl well p-2 text-center">
              <div className="text-xl font-black ltr leading-tight">{n(t.v)}</div>
              <div className="text-[11px] muted">{t.l}{t.u ? ` (${t.u})` : ''}</div>
              {(t.v || t.p) ? (
                <div className={`text-[11px] font-bold flex items-center justify-center gap-0.5 ${d >= 0 ? 'text-emerald-300' : 'text-red-300'}`}>
                  {d >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}<span className="ltr">{d > 0 ? '+' : ''}{d}%</span>
                </div>
              ) : <div className="text-[11px] muted">—</div>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* ---------- month calendar ---------- */

const DOW = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];

export function MonthCalendar({ sessions }: { sessions: Session[] }) {
  const today = new Date();
  const [off, setOff] = useState(0);
  const first = new Date(today.getFullYear(), today.getMonth() + off, 1);
  const y = first.getFullYear(), m = first.getMonth();
  const days = trainedDays(sessions, y, m);
  const len = new Date(y, m + 1, 0).getDate();
  const cells = [...Array(first.getDay()).fill(null), ...Array.from({ length: len }, (_, i) => i + 1)];
  const isToday = (d: number) => off === 0 && d === today.getDate();
  return (
    <section className="card p-4" aria-label="לוח אימונים חודשי">
      <div className="flex items-center justify-between mb-2">
        <button className="btn btn-ghost !min-h-[36px] !p-1.5" onClick={() => setOff(off - 1)} aria-label="חודש קודם"><ChevronRight size={18} /></button>
        <div className="text-center">
          <div className="font-extrabold">{first.toLocaleDateString('he-IL', { month: 'long', year: 'numeric' })}</div>
          <div className="text-xs muted"><span className="ltr">{days.size}</span> ימי אימון</div>
        </div>
        <button className="btn btn-ghost !min-h-[36px] !p-1.5" onClick={() => setOff(off + 1)} disabled={off >= 0} aria-label="חודש הבא"><ChevronLeft size={18} /></button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {DOW.map((d) => <div key={d} className="text-[11px] muted py-1">{d}</div>)}
        {cells.map((d, i) => d === null ? <span key={`e${i}`} /> : (
          <div key={d} className="aspect-square grid place-items-center">
            <span className={`w-8 h-8 rounded-full grid place-items-center text-sm ${days.has(d) ? 'font-black cal-on' : ''} ${isToday(d) ? 'cal-today' : ''}`}
              aria-label={`${d}${days.has(d) ? ' — התאמנת' : ''}`}>{d}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ---------- per-exercise chart with metric switch ---------- */

export function ExerciseProgress({ sessions }: { sessions: Session[] }) {
  const { openExercise } = useApp();
  const lifts = useMemo(() => {
    const ids = [...new Set(sessions.flatMap((s) => s.exercises.filter((e) => e.sets.some((x) => x.done)).map((e) => e.exerciseId)))];
    return ids.map((id) => ({ id, series: exerciseSeries(sessions, id) })).sort((a, b) => b.series.length - a.series.length);
  }, [sessions]);
  const [pick, setPick] = useState<string | null>(null);
  const [metric, setMetric] = useState<Metric>('e1rm');
  const cur = lifts.find((l) => l.id === pick) ?? lifts.find((l) => l.series.length > 1) ?? lifts[0];
  if (!cur) return null;
  const ex = EX_BY_ID[cur.id];
  const help = !!ex?.assist && ex.track === 'weight';
  const metrics: Metric[] = help ? ['e1rm', 'weight', 'reps'] : ex?.track === 'weight' ? ['e1rm', 'weight', 'volume', 'reps'] : isLoadable(ex) ? ['e1rm', 'reps'] : ['reps'];
  const scoreOnly = help || isLoadable(ex);
  const mLabel = (k: Metric, short: boolean) => (k === 'e1rm' && scoreOnly ? 'מדד כוח' : k === 'weight' && help ? (short ? 'עזרה' : 'עזרה מינימלית') : (short ? METRIC_SHORT : METRIC_HE)[k]);
  const mt = metrics.includes(metric) ? metric : metrics[0];
  const pts = cur.series.map((p) => ({ x: p.t, y: mt === 'e1rm' && scoreOnly ? Math.round(p.e1rm) : p[mt] }));
  const unit = mt === 'reps' || (mt === 'e1rm' && scoreOnly) ? '' : ' ק״ג';
  const best = mt === 'weight' && help ? Math.min(...pts.map((p) => p.y)) : Math.max(...pts.map((p) => p.y));
  return (
    <section className="card p-4 space-y-3" aria-label="התקדמות לפי תרגיל">
      <div className="section-title !mb-0">התקדמות לפי תרגיל</div>
      <div className="foryou flex gap-2 overflow-x-auto -mx-4 px-4 pb-1">
        {lifts.slice(0, 10).map((l) => (
          <button key={l.id} className={`chip shrink-0 !min-h-[38px] !py-1 text-sm ${l.id === cur.id ? 'chip-on' : ''}`} aria-pressed={l.id === cur.id} onClick={() => setPick(l.id)}>
            {EX_BY_ID[l.id]?.he} <span className="ltr opacity-70">·{l.series.length}</span>
          </button>
        ))}
      </div>
      {lifts.length > 10 && (
        <select className="field" value={cur.id} onChange={(e) => setPick(e.target.value)} aria-label="כל התרגילים">
          {lifts.map((l) => <option key={l.id} value={l.id}>{EX_BY_ID[l.id]?.he} ({l.series.length})</option>)}
        </select>
      )}
      <div className="flex rounded-full p-1 well" role="group" aria-label="מדד">
        {metrics.map((k) => (
          <button key={k} className={`flex-1 rounded-full min-h-[36px] text-xs font-bold ${mt === k ? 'chip-on' : ''}`} aria-pressed={mt === k} onClick={() => setMetric(k)}>{mLabel(k, true)}</button>
        ))}
      </div>
      {pts.length > 1
        ? <LineChart points={pts} label={mLabel(mt, false)} prs={cur.series.map((p) => p.pr)} unit={unit} height={170} />
        : <p className="muted text-sm">צריך לפחות 2 אימונים בתרגיל הזה כדי להציג גרף.</p>}
      <div className="flex justify-between text-sm">
        <span>שיא: <b className="ltr">{n(best)}{unit}</b> · <span className="ltr">{cur.series.filter((p) => p.pr).length}</span> שיאים</span>
        <button className="underline text-amber-300" onClick={() => openExercise(cur.id)}>איך עושים</button>
      </div>
    </section>
  );
}

/* ---------- personal records ---------- */

export function RecordsList({ sessions }: { sessions: Session[] }) {
  const { openExercise } = useApp();
  const prs = useMemo(() => personalRecords(sessions), [sessions]);
  const [all, setAll] = useState(false);
  if (!prs.length) return null;
  return (
    <section className="card p-4" aria-label="שיאים אישיים">
      <div className="section-title">🏅 שיאים אישיים</div>
      <ul className="space-y-2">
        {(all ? prs : prs.slice(0, 6)).map((p) => {
          const ex = EX_BY_ID[p.id];
          return (
            <li key={p.id}>
              <button className={`w-full rounded-2xl p-2.5 flex items-center gap-3 text-right ${p.isNew ? 'pr-new' : 'well'}`} onClick={() => openExercise(p.id)}>
                <span className={`w-10 h-10 shrink-0 rounded-full grid place-items-center text-lg ${p.isNew ? 'pr-medal' : 'well'}`} aria-hidden>{p.isNew ? '🏆' : '🏅'}</span>
                <span className="flex-1 min-w-0">
                  <span className="font-bold block truncate">{ex?.he}</span>
                  <span className="text-xs muted">{fmtDate(p.at)} · <span className="ltr">{p.sessions}</span> אימונים</span>
                </span>
                <span className="text-left">
                  <span className="font-black ltr block">{fmtSet(p, ex)}</span>
                  {ex?.track === 'weight' && !ex.assist && p.weight ? <span className="text-[11px] muted ltr block">1RM ~{Math.round(p.e1rm)}</span> : <span className="text-[11px] muted block">{(p.weight ?? 0) < 0 || ex?.assist ? 'עם עזרה' : (p.weight ?? 0) > 0 ? 'עם חגורה' : 'חזרות'}</span>}
                </span>
                {p.isNew && <span className="pr-pill">חדש!</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {prs.length > 6 && <button className="text-sm underline muted w-full mt-2 min-h-[40px]" onClick={() => setAll(!all)}>{all ? 'הצג פחות' : `הצג את כל ${prs.length} השיאים`}</button>}
    </section>
  );
}

/* ---------- weekly sets by muscle group ---------- */

export function GroupVolume({ sessions }: { sessions: Session[] }) {
  const now = Date.now();
  const a = groupSets(sessions, now), b = groupSets(sessions, now, 1);
  const groups = Object.keys(GROUP_HE) as Group[];
  const max = Math.max(1, ...groups.map((g) => Math.max(a[g], b[g])));
  return (
    <section className="card p-4" aria-label="סטים לפי קבוצת שרירים">
      <div className="flex items-baseline justify-between mb-3">
        <div className="section-title !mb-0">סטים לפי קבוצת שרירים</div>
        <span className="text-xs muted flex items-center gap-2"><i className="inline-block w-3 h-2 rounded-sm" style={{ background: '#FF9A3D' }} />השבוע <i className="inline-block w-3 h-2 rounded-sm" style={{ background: 'var(--bar-idle)' }} />שבוע קודם</span>
      </div>
      <div className="space-y-2.5">
        {groups.map((g) => (
          <div key={g} className="grid grid-cols-[4.5rem_1fr_2.5rem] items-center gap-2 text-sm">
            <span>{GROUP_HE[g]}</span>
            <div className="relative h-4">
              <div className="absolute inset-y-0 right-0 rounded-full" style={{ width: `${(b[g] / max) * 100}%`, background: 'var(--bar-idle)' }} />
              <div className="absolute top-1 bottom-1 right-0 rounded-full gv-bar" style={{ width: `${(a[g] / max) * 100}%`, background: 'linear-gradient(270deg,#FF9A3D,#FFC38A)' }} />
            </div>
            <span className="ltr text-left muted">{Math.round(a[g])}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
