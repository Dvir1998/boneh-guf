import { fmtSet } from '../lib/setFormat';
import { ChevronDown, Pencil, Share2, Trash2 } from 'lucide-react';
import { EditSession } from '../components/EditSession';
import { CardioHistory } from '../components/CardioLogger';
import { WeekReportCard } from '../components/WeekCard';
import { useMemo, useState } from 'react';
import { ExerciseProgress, GroupVolume, MonthCalendar, RecordsList, WeekHero } from '../components/ProgressParts';
import { AchievementsTab } from '../components/AchievementsTab';
import { BodyTab } from '../components/BodyTab';
import { GoalForecast } from '../components/GoalForecast';
import { Chips, Sheet } from '../components/ui';
import { EX_BY_ID } from '../content/exercises';
import { MUSCLES } from '../content/muscles';
import { level, totalXP } from '../engine/gamify';
import { useGameData } from '../lib/game';
import { cardFor, shareCard } from '../lib/share';
import { fmtDate, fmtKg, useApp } from '../lib/store';

function Strength() {
  const { sessions, removeSession } = useApp();
  const [open, setOpen] = useState<string | null>(null);
  const [del, setDel] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const sorted = useMemo(() => [...sessions].sort((a, b) => b.start - a.start), [sessions]);
  const game = useGameData();
  const lv = game ? level(totalXP(game)) : { n: 1, title: 'מתחיל' };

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
      <WeekHero sessions={sessions} />
      <ExerciseProgress sessions={sessions} />
      <RecordsList sessions={sessions} />
      <MonthCalendar sessions={sessions} />
      <GroupVolume sessions={sessions} />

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
                  <div className="font-bold">{fmtDate(s.start)} · {s.loose ? '🤸 תנועה חופשית' : <>{s.place === 'home' ? '🏠' : '🏋️'} {s.light ? 'יום קל' : ''}</>}</div>
                  <div className="text-xs muted">{sets === 1 ? 'סט אחד' : <><span className="ltr">{sets}</span> סטים</>} · {!s.loose && <><span className="ltr">{mins}</span> דק׳ · </>}{muscles.map((m) => MUSCLES[m].he).join(', ')}</div>
                </div>
                <ChevronDown size={18} className={isOpen ? 'rotate-180' : ''} />
              </button>
              {isOpen && (
                <div className="mt-2 space-y-1 text-sm">
                  {s.exercises.map((e, i) => (
                    <div key={i} className="flex justify-between gap-2">
                      <span>{EX_BY_ID[e.exerciseId]?.he}{e.est ? <span className="muted"> (הערכה)</span> : ''}</span>
                      <span className="ltr muted">{e.sets.map((x) => fmtSet(x, EX_BY_ID[e.exerciseId])).join(', ')}</span>
                    </div>
                  ))}
                  <div className="flex gap-2 mt-2">
                    <button className="btn btn-ghost !min-h-[40px] !py-1.5 text-sm" onClick={() => setEditing(s.id)}><Pencil size={14} /> ערוך</button>
                    <button className="btn btn-ghost !min-h-[40px] !py-1.5 text-sm" onClick={() => shareCard(cardFor(s, [], lv))}><Share2 size={14} /> שתף</button>
                    <button className="btn btn-danger !min-h-[40px] !py-1.5 text-sm" onClick={() => setDel(s.id)}><Trash2 size={14} /> {s.loose ? 'מחק' : 'מחק אימון'}</button>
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
      <GoalForecast />
      <Chips value={tab} onChange={setTab} label="סוג התקדמות" options={[{ v: 'strength', l: '💪 כוח' }, { v: 'body', l: '📏 גוף' }, { v: 'awards', l: '🏆 הישגים' }]} />
      {tab === 'strength' && <Strength />}
      {tab === 'body' && <BodyTab />}
      {tab === 'awards' && <AchievementsTab />}
    </div>
  );
}
