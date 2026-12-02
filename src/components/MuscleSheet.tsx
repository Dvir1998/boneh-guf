import { useMemo } from 'react';
import { MUSCLES } from '../content/muscles';
import type { MuscleId, Place } from '../content/types';
import { available } from '../engine/generator';
import { HOUR } from '../engine/model';
import { hoursUntilReady, lastTrained, readiness, weeklySets } from '../engine/recovery';
import { fmtDate, useApp } from '../lib/store';
import { readyColor } from './BodyMap';
import { ExImage, Sheet } from './ui';

/** "עוד 14 שעות" / "מחר בבוקר" style — kept simple and honest: hours under a day, otherwise the day. */
function readyIn(h: number, now: number) {
  if (h <= 0) return 'מוכן עכשיו';
  if (h < 24) return `מוכן בעוד ${h === 1 ? 'שעה' : `${h} שעות`}`;
  return `מוכן ב${fmtDate(now + h * HOUR, { weekday: 'long' })}`;
}

function ago(t: number, now: number) {
  const h = Math.round((now - t) / HOUR);
  if (h < 1) return 'לפני פחות משעה';
  if (h < 24) return `לפני ${h === 1 ? 'שעה' : `${h} שעות`}`;
  const d = Math.round(h / 24);
  return d === 1 ? 'אתמול' : `לפני ${d} ימים`;
}

export function MuscleSheet({ muscle, place, onClose, onBuild }: { muscle: MuscleId | null; place: Place; onClose: () => void; onBuild: (m: MuscleId) => void }) {
  const { sessions, profile, openExercise, active } = useApp();
  const now = Date.now();
  const info = useMemo(() => {
    if (!muscle || !profile) return null;
    const r = readiness(sessions, now)[muscle];
    return {
      r,
      h: hoursUntilReady(sessions, now, muscle),
      last: lastTrained(sessions, muscle),
      week: weeklySets(sessions, now)[muscle],
      ex: available(place, profile).filter((x) => x.primary.includes(muscle))
        .sort((a, b) => Number(profile.favorites.includes(b.id)) - Number(profile.favorites.includes(a.id)) || Number(b.kind === 'compound') - Number(a.kind === 'compound'))
        .slice(0, 4),
    };
  }, [muscle, sessions, profile, place]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!muscle || !info) return null;

  const M = MUSCLES[muscle];
  const pct = Math.round(info.r * 100);
  const col = readyColor(info.r);
  const R = 34, C = 2 * Math.PI * R;
  const [lo, hi] = M.weekly;
  const status = info.r >= 0.8 ? 'מוכן לאימון' : info.r >= 0.5 ? 'מתאושש — אפשר אימון קל' : 'עייף — תן לו לנוח';

  return (
    <Sheet open onClose={onClose} title={M.he}>
      <div className="space-y-4">
        <div className="flex items-center gap-4">
          <svg viewBox="0 0 80 80" className="w-24 h-24 shrink-0 -rotate-90" role="img" aria-label={`${pct}% התאוששות`}>
            <circle cx="40" cy="40" r={R} fill="none" strokeWidth="9" style={{ stroke: 'var(--ring-track)' }} />
            <circle cx="40" cy="40" r={R} fill="none" strokeWidth="9" strokeLinecap="round" stroke={col} strokeDasharray={C} strokeDashoffset={C * (1 - info.r)} className="ring-arc" />
            <text x="40" y="46" textAnchor="middle" fontSize="18" fontWeight="900" transform="rotate(90 40 40)" style={{ fill: 'var(--text)' }}>{pct}%</text>
          </svg>
          <div className="space-y-0.5">
            <div className="text-lg font-extrabold" style={{ color: col }}>{status}</div>
            <div className="text-sm">{readyIn(info.h, now)}</div>
            <div className="text-sm muted">{info.last ? <>אימון אחרון: {ago(info.last.at, now)} · <span className="ltr">{Math.round(info.last.sets * 2) / 2}</span> סטים</> : 'עוד לא אימנת את השריר הזה'}</div>
          </div>
        </div>

        <div>
          <div className="flex justify-between text-sm mb-1"><span>סטים השבוע</span><span className="ltr muted">{Math.round(info.week)}/{lo}–{hi}</span></div>
          <div className="bar"><i style={{ width: `${Math.min(100, (info.week / hi) * 100)}%`, background: info.week >= lo ? 'linear-gradient(90deg,#10b981,#34d399)' : undefined }} /></div>
          <p className="text-xs muted mt-1">{info.week >= hi ? 'הגעת לנפח המקסימלי המומלץ השבוע.' : info.week >= lo ? 'בטווח המומלץ לבניית מסה.' : `חסרים בערך ${Math.ceil(lo - info.week)} סטים כדי להגיע לטווח המומלץ.`}</p>
        </div>

        {info.ex.length > 0 && (
          <div>
            <div className="text-sm font-bold mb-2">תרגילים מומלצים {place === 'home' ? 'בבית' : 'בחדר הכושר'}</div>
            <ul className="grid grid-cols-2 gap-2">
              {info.ex.map((x) => (
                <li key={x.id}>
                  <button className="w-full rounded-2xl well p-2 flex items-center gap-2 text-right" onClick={() => openExercise(x.id)}>
                    <ExImage img={x.img} alt={x.he} className="w-11 h-11 rounded-xl shrink-0" />
                    <span className="text-sm font-semibold leading-tight">{x.he}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {!active && <button className="btn btn-primary w-full" onClick={() => onBuild(muscle)}>בנה אימון ל{M.he}{info.r < 0.5 ? ' (בכל זאת)' : ''}</button>}
      </div>
    </Sheet>
  );
}
