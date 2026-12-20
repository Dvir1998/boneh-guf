import { useState } from 'react';
import { EX_BY_ID } from '../content/exercises';
import type { Place } from '../content/types';
import { programNext, programWorkout, WEEKDAYS_HE } from '../engine/program';
import { useApp } from '../lib/store';
import { targetText } from '../screens/Today';
import { ProgramEditor } from './ProgramEditor';
import { ExImage } from './ui';

/** Workout tab, when the person runs their own program: today's day, ready to start — or another day, edit, pause. */
export function ProgramToday({ place }: { place: Place }) {
  const { profile, sessions, startWorkout, saveProfile, openExercise } = useApp();
  const [edit, setEdit] = useState(false);
  const [day, setDay] = useState<number | null>(null);
  const p = profile?.program;
  if (!profile || !p?.active || !p.days.length) return null;
  const nx = programNext(p, sessions);
  const today = nx.idx;
  const idx = Math.min(day ?? today, p.days.length - 1);
  const w = programWorkout(p, idx, profile, sessions);
  return (
    <section className="card p-4 space-y-3 !border-amber-400 border-2" aria-label="התוכנית שלי">
      <div className="flex items-baseline justify-between gap-2">
        <div className="section-title !mb-0">📋 {p.name}</div>
        <button className="text-sm underline muted min-h-[36px]" onClick={() => setEdit(true)}>עריכה</button>
      </div>
      {p.days.length > 1 && (
        <div className="flex gap-1.5 flex-wrap" role="group" aria-label="איזה יום">
          {p.days.map((d, k) => (
            <button key={k} className={`chip !min-h-[36px] !py-1 text-sm ${k === idx ? 'chip-on' : ''}`} aria-pressed={k === idx} onClick={() => setDay(k)}>
              {d.name}{k === today ? (nx.when === 'today' ? ' · היום' : nx.when === 'upcoming' ? ' · הבא' : ' · הבא בתור') : ''}
            </button>
          ))}
        </div>
      )}
      {nx.when === 'upcoming' && day === null && <p className="text-sm muted">היום לא מתוכנן אימון בתוכנית שלך — מנוחה מגיעה לך. הבא: {p.days[today].name}{p.days[today].weekday !== undefined && !p.days[today].name.includes(WEEKDAYS_HE[p.days[today].weekday!]) ? ` (${WEEKDAYS_HE[p.days[today].weekday!]})` : ''}. רוצה בכל זאת? בחר יום.</p>}
      <ol className="space-y-2">
        {w.items.map((it, i) => {
          const ex = EX_BY_ID[it.exerciseId];
          return (
            <li key={i} className="flex items-center gap-3 rounded-2xl bg-black/20 p-2">
              <button onClick={() => openExercise(ex.id)} aria-label={`איך מבצעים ${ex.he}`}><ExImage img={ex.img} alt={ex.he} className="w-12 h-12 rounded-xl shrink-0" /></button>
              <div className="flex-1 min-w-0">
                <div className="font-bold truncate">{ex.he}</div>
                <div className="text-sm muted"><span className="ltr">{it.sets}</span> סטים · <span className="ltr">{it.range![0]}–{it.range![1]}</span> חזרות · {targetText(it.target, ex)}</div>
              </div>
            </li>
          );
        })}
      </ol>
      <button className="btn btn-primary w-full text-lg" onClick={() => startWorkout(w, place)}>יאללה, {p.days[idx].name} 💪</button>
      <button className="text-xs muted underline w-full min-h-[36px]" onClick={() => saveProfile({ ...profile, program: { ...p, active: false } })}>להשהות את התוכנית ולבנות אימון אחר</button>
      <ProgramEditor open={edit} onClose={() => setEdit(false)} />
    </section>
  );
}
