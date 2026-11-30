import { badges, level, totalXP, weeklyChallenges, XP } from '../engine/gamify';
import { useGameData } from '../lib/game';

export function LevelCard({ compact = false }: { compact?: boolean }) {
  const d = useGameData();
  if (!d) return null;
  const xp = totalXP(d);
  const lv = level(xp);
  return (
    <section className={`card ${compact ? 'p-3' : 'p-4'}`}>
      <div className="flex items-center gap-3">
        <div className="w-14 h-14 shrink-0 rounded-2xl grid place-items-center text-2xl font-black" style={{ background: 'linear-gradient(180deg,#ffd25a,#ff9a0a)', color: '#2a1500' }}>
          <span className="ltr">{lv.n}</span>
        </div>
        <div className="flex-1">
          <div className="font-extrabold">רמה {lv.n} · {lv.title}</div>
          <div className="bar mt-1.5"><i style={{ width: `${Math.round(lv.progress * 100)}%` }} /></div>
          <div className="text-xs muted mt-1"><span className="ltr">{xp.toLocaleString('he-IL')}</span> XP · עוד <span className="ltr">{lv.toNext.toLocaleString('he-IL')}</span> לרמה הבאה</div>
        </div>
      </div>
    </section>
  );
}

export function AchievementsTab() {
  const d = useGameData();
  if (!d) return null;
  const list = badges(d);
  const ch = weeklyChallenges(d);
  const earned = list.filter((b) => b.earned).length;

  return (
    <div className="space-y-4">
      <LevelCard />

      <section className="card p-4 space-y-3">
        <div className="section-title !mb-0">🎯 אתגרי השבוע</div>
        {ch.map((c) => {
          const done = c.value >= c.goal;
          return (
            <div key={c.id} className={`rounded-2xl p-3 ${done ? 'bg-emerald-500/15 border border-emerald-400' : 'bg-black/25'}`}>
              <div className="flex justify-between text-sm">
                <b>{c.icon} {c.he}</b>
                <span className="ltr muted">{c.value}/{c.goal}</span>
              </div>
              <div className="bar mt-2"><i style={{ width: `${(c.value / c.goal) * 100}%` }} /></div>
              <div className="text-xs mt-1 muted">{done ? `✅ הושלם! +${c.xp} XP` : `פרס: ${c.xp} XP`}</div>
            </div>
          );
        })}
        <p className="text-xs muted">האתגרים מתחלפים כל יום ראשון.</p>
      </section>

      <section className="card p-4">
        <div className="section-title">🏆 תגים <span className="ltr muted text-sm">({earned}/{list.length})</span></div>
        <ul className="grid grid-cols-3 gap-2">
          {list.map((b) => (
            <li key={b.id} className={`rounded-2xl p-2 text-center ${b.earned ? 'bg-amber-400/15 border border-amber-400' : 'bg-black/25 opacity-50'}`}>
              <div className={`text-3xl ${b.earned ? '' : 'grayscale'}`} aria-hidden>{b.icon}</div>
              <div className="text-xs font-bold mt-1">{b.he}</div>
              <div className="text-[11px] muted leading-tight">{b.earned ? 'הושג ✓' : b.how}</div>
            </li>
          ))}
        </ul>
      </section>

      <section className="card p-4 text-sm">
        <div className="section-title">איך צוברים XP</div>
        <ul className="grid grid-cols-2 gap-1 muted">
          <li>סט שהושלם: <b className="ltr text-white">{XP.set}</b></li>
          <li>אימון: <b className="ltr text-white">{XP.workout}</b></li>
          <li>שיא אישי: <b className="ltr text-white">{XP.pr}</b></li>
          <li>יעד חלבון: <b className="ltr text-white">{XP.protein}</b></li>
          <li>יעד מים: <b className="ltr text-white">{XP.water}</b></li>
          <li>קריאטין: <b className="ltr text-white">{XP.creatine}</b></li>
          <li>מדידה / תמונה: <b className="ltr text-white">{XP.measure}</b></li>
          <li>אתגר שבועי: <b className="text-white">80–150</b></li>
        </ul>
      </section>
    </div>
  );
}
