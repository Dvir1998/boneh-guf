import { ChevronDown, Pencil, Share2, Trash2 } from 'lucide-react';
import { EditSession } from '../components/EditSession';
import { CardioHistory } from '../components/CardioLogger';
import { WeekReportCard } from '../components/WeekCard';
import { useMemo, useState } from 'react';
import { LineChart } from '../components/LineChart';
import { AchievementsTab } from '../components/AchievementsTab';
import { BodyTab } from '../components/BodyTab';
import { Chips, Sheet } from '../components/ui';
import { EX_BY_ID } from '../content/exercises';
import { MUSCLES } from '../content/muscles';
import { historyFor } from '../engine/generator';
import { bestE1rm } from '../engine/progression';
import { level, totalXP } from '../engine/gamify';
import { useGameData } from '../lib/game';
import { cardFor, shareCard } from '../lib/share';
import { fmtDate, fmtKg, useApp } from '../lib/store';

function Strength() {
  const { sessions, openExercise, removeSession } = useApp();
  const [open, setOpen] = useState<string | null>(null);
  const [del, setDel] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const sorted = useMemo(() => [...sessions].sort((a, b) => b.start - a.start), [sessions]);
  const game = useGameData();
  const lv = game ? level(totalXP(game)) : { n: 1, title: 'מתחיל' };

  const lifts = useMemo(() => {
    const ids = [...new Set(sessions.flatMap((s) => s.exercises.map((e) => e.exerciseId)))];
    return ids.map((id) => {
      const h = historyFor(sessions, id);
      const dates = sorted.filter((s) => s.exercises.some((e) => e.exerciseId === id && e.sets.some((x) => x.done))).map((s) => s.start);
      return { id, best: Math.max(...h.map(bestE1rm)), count: h.length, points: h.map((x, i) => ({ x: dates[i], y: bestE1rm(x) })).reverse() };
    }).sort((a, b) => b.count - a.count);
  }, [sessions, sorted]);

  const [chart, setChart] = useState<string | null>(null);
  const shown = lifts.find((l) => l.id === (chart ?? lifts.find((x) => x.count > 1)?.id));

  // workouts per week, last 8 weeks
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const end = Date.now() - i * 7 * 864e5;
    return sessions.filter((s) => s.start <= end && s.start > end - 7 * 864e5).length;
  }).reverse();
  const maxW = Math.max(1, ...weeks);

  if (!sessions.length) {
    return (
      <div className="space-y-4"><WeekReportCard /><CardioHistory />
      <div className="card p-6 text-center">
        <div className="text-5xl mb-3">📈</div>
        <h1 className="text-xl font-extrabold mb-2">ההתקדמות שלך תופיע כאן</h1>
        <p className="muted">אחרי האימון הראשון תראה כאן גרפים של כוח, היסטוריה ושיאים.</p>
      </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <WeekReportCard />
      <section className="card p-4">
        <div className="section-title">אימונים בשבוע (8 שבועות)</div>
        <div className="flex items-end gap-2 h-24" dir="ltr">
          {weeks.map((w, i) => (
            <div key={i} className="flex-1 flex flex-col items-center gap-1">
              <span className="text-xs">{w || ''}</span>
              <div className="w-full rounded-t-lg" style={{ height: `${(w / maxW) * 64 + 2}px`, background: i === 7 ? 'linear-gradient(180deg,#ffd25a,#ff9a0a)' : 'rgba(255,255,255,.18)' }} />
            </div>
          ))}
        </div>
      </section>

      <section className="card p-4">
        <div className="section-title">גרף כוח לפי תרגיל</div>
        <select className="field mb-3" value={shown?.id ?? ''} onChange={(e) => setChart(e.target.value)} aria-label="בחר תרגיל">
          {lifts.map((l) => <option key={l.id} value={l.id}>{EX_BY_ID[l.id]?.he} ({l.count})</option>)}
        </select>
        {shown && shown.points.length > 1
          ? <LineChart points={shown.points} label={EX_BY_ID[shown.id].track === 'weight' ? 'כוח משוער (1RM, ק״ג)' : 'חזרות מקסימום'} />
          : <p className="muted text-sm">צריך לפחות 2 אימונים בתרגיל הזה כדי להציג גרף.</p>}
      </section>

      <section className="card p-4">
        <div className="section-title">🏅 השיאים שלך</div>
        <ul className="space-y-1.5 text-sm">
          {lifts.slice(0, 10).map((l) => (
            <li key={l.id} className="flex justify-between">
              <button className="underline-offset-2 hover:underline text-right" onClick={() => openExercise(l.id)}>{EX_BY_ID[l.id]?.he}</button>
              <span className="ltr font-bold text-amber-300">{EX_BY_ID[l.id]?.track === 'weight' ? (l.best > 0 ? `${Math.round(l.best)} ק״ג` : 'בלי משקל') : `${l.best} חזרות`}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-2">
        <div className="section-title">היסטוריית אימונים</div>
        {sorted.map((s) => {
          const sets = s.exercises.reduce((a, e) => a + e.sets.length, 0);
          const mins = s.end ? Math.round((s.end - s.start) / 60000) : 0;
          const muscles = [...new Set(s.exercises.flatMap((e) => EX_BY_ID[e.exerciseId]?.primary ?? []))];
          const isOpen = open === s.id;
          return (
            <article key={s.id} className="card p-3">
              <button className="w-full flex items-center gap-3 text-right" onClick={() => setOpen(isOpen ? null : s.id)} aria-expanded={isOpen}>
                <div className="flex-1">
                  <div className="font-bold">{fmtDate(s.start)} · {s.place === 'home' ? '🏠' : '🏋️'} {s.light ? 'יום קל' : ''}</div>
                  <div className="text-xs muted"><span className="ltr">{sets}</span> סטים · <span className="ltr">{mins}</span> דק׳ · {muscles.map((m) => MUSCLES[m].he).join(', ')}</div>
                </div>
                <ChevronDown size={18} className={isOpen ? 'rotate-180' : ''} />
              </button>
              {isOpen && (
                <div className="mt-2 space-y-1 text-sm">
                  {s.exercises.map((e, i) => (
                    <div key={i} className="flex justify-between gap-2">
                      <span>{EX_BY_ID[e.exerciseId]?.he}</span>
                      <span className="ltr muted">{e.sets.map((x) => (x.weight ? `${fmtKg(x.weight)}×${x.reps}` : x.reps)).join(', ')}</span>
                    </div>
                  ))}
                  <div className="flex gap-2 mt-2">
                    <button className="btn btn-ghost !min-h-[40px] !py-1.5 text-sm" onClick={() => setEditing(s.id)}><Pencil size={14} /> ערוך</button>
                    <button className="btn btn-ghost !min-h-[40px] !py-1.5 text-sm" onClick={() => shareCard(cardFor(s, [], lv))}><Share2 size={14} /> שתף</button>
                    <button className="btn btn-danger !min-h-[40px] !py-1.5 text-sm" onClick={() => setDel(s.id)}><Trash2 size={14} /> מחק אימון</button>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </section>

      <CardioHistory />

      <EditSession session={sorted.find((x) => x.id === editing) ?? null} onClose={() => setEditing(null)} />

      <Sheet open={!!del} onClose={() => setDel(null)} title="למחוק את האימון?">
        <p className="mb-4">האימון יימחק מההיסטוריה ולא ניתן לשחזר אותו (אלא מגיבוי).</p>
        <div className="flex gap-2">
          <button className="btn btn-danger flex-1" onClick={() => { if (del) removeSession(del); setDel(null); setOpen(null); }}>מחק</button>
          <button className="btn btn-ghost flex-1" onClick={() => setDel(null)}>ביטול</button>
        </div>
      </Sheet>
    </div>
  );
}

type PTab = 'strength' | 'body' | 'awards';

export function Progress() {
  const [tab, setTab] = useState<PTab>('strength');
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">התקדמות</h1>
      <Chips value={tab} onChange={setTab} label="סוג התקדמות" options={[{ v: 'strength', l: '💪 כוח' }, { v: 'body', l: '📏 גוף' }, { v: 'awards', l: '🏆 הישגים' }]} />
      {tab === 'strength' && <Strength />}
      {tab === 'body' && <BodyTab />}
      {tab === 'awards' && <AchievementsTab />}
    </div>
  );
}
