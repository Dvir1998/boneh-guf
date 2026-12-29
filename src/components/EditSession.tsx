import { isLoadable } from '../engine/progression';
import { Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { EX_BY_ID } from '../content/exercises';
import type { Session } from '../engine/model';
import { fmtDate, useApp } from '../lib/store';
import { Sheet } from './ui';

/** Edit a finished workout: fix weights/reps, remove sets. Only completed sets are shown. */
export function EditSession({ session, onClose }: { session: Session | null; onClose: () => void }) {
  const { updateSession } = useApp();
  const [s, setS] = useState<Session | null>(null);
  useEffect(() => {
    setS(session ? { ...session, exercises: session.exercises.map((e) => ({ ...e, sets: e.sets.filter((x) => x.done).map((x) => ({ ...x })) })) } : null);
  }, [session]);
  if (!s) return null;

  const patch = (ei: number, si: number, v: { weight?: number; reps?: number }) =>
    setS({ ...s, exercises: s.exercises.map((e, i) => (i !== ei ? e : { ...e, est: undefined, sets: e.sets.map((x, j) => (j !== si ? x : { ...x, ...v })) })) });
  const drop = (ei: number, si: number) =>
    setS({ ...s, exercises: s.exercises.map((e, i) => (i !== ei ? e : { ...e, sets: e.sets.filter((_, j) => j !== si) })) });
  const save = async () => {
    await updateSession({ ...s, exercises: s.exercises.map((e) => ({ ...e, sets: e.sets.filter((x) => x.reps > 0) })) });
    onClose();
  };

  return (
    <Sheet open onClose={onClose} title={`${s.loose ? 'עריכת תנועה' : 'עריכת אימון'} · ${fmtDate(s.start)}`}>
      <div className="space-y-4">
        <p className="text-sm muted">טעית במשקל או בחזרות? תקן כאן. סט עם 0 חזרות יימחק. אימון בלי סטים יימחק כולו.</p>
        {s.exercises.map((e, ei) => {
          const ex = EX_BY_ID[e.exerciseId];
          if (!ex || !e.sets.length) return null;
          return (
            <div key={ei} className="card p-3">
              <div className="font-bold mb-2">{ex.he}</div>
              <div className="grid gap-2 items-center" style={{ gridTemplateColumns: ex.track === 'weight' || isLoadable(ex) ? '1.5rem 1fr 1fr 2.75rem' : '1.5rem 1fr 2.75rem' }}>
                {e.sets.map((x, si) => (
                  <div key={si} className="contents">
                    <span className="ltr font-bold text-center">{si + 1}</span>
                    {isLoadable(ex) && (
                      <input className="field text-center !py-1" dir="ltr" type="number" inputMode="text" step={2.5} value={x.weight ?? ''} placeholder="גוף"
                        aria-label={`${ex.he} סט ${si + 1} משקל נוסף`} onChange={(ev) => patch(ei, si, { weight: ev.target.value === '' ? undefined : Number(ev.target.value) })} />
                    )}
                    {ex.track === 'weight' && (
                      <input className="field text-center !py-1" dir="ltr" type="number" inputMode="decimal" step={0.5} min={0} value={x.weight ?? ''}
                        aria-label={`${ex.he} סט ${si + 1} משקל`} onChange={(ev) => patch(ei, si, { weight: ev.target.value === '' ? undefined : Number(ev.target.value) })} />
                    )}
                    <input className="field text-center !py-1" dir="ltr" type="number" inputMode="numeric" min={0} value={x.reps || ''}
                      aria-label={`${ex.he} סט ${si + 1} ${ex.hold ? 'שניות' : 'חזרות'}`} onChange={(ev) => patch(ei, si, { reps: Number(ev.target.value) })} />
                    <button className="btn btn-ghost !min-h-[40px] !p-1" onClick={() => drop(ei, si)} aria-label={`מחק סט ${si + 1} של ${ex.he}`}><Trash2 size={16} /></button>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
        <div className="flex gap-2 sticky bottom-0">
          <button className="btn btn-primary flex-1" onClick={save}>שמור שינויים</button>
          <button className="btn btn-ghost" onClick={onClose}>ביטול</button>
        </div>
      </div>
    </Sheet>
  );
}
