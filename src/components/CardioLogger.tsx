import { useLiveQuery } from 'dexie-react-hooks';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { db } from '../data/db';
import { CARDIO, CARDIO_BY_ID, cardioKcal, LEVEL_HE } from '../engine/cardio';
import { dayKey } from '../engine/nutrition';
import { measureSteps } from '../lib/steps';
import { uid, useApp } from '../lib/store';
import { NumField, Sheet } from './ui';

/** Photos of the cardio machines at Studio Na'im. */
const NAIM_PHOTO: Record<string, string> = { treadmillWalk: 'treadmill', treadmillRun: 'treadmill', elliptical: 'elliptical', bike: 'bike', spin: 'spin', stairs: 'climbmill', rower: 'rower' };

export const useCardio = (date: string) => useLiveQuery(() => db.cardio.where('date').equals(date).toArray(), [date]) ?? [];

/** Log a cardio block: machine, minutes, effort. Saved per day, separate from strength sessions. */
export function CardioLogger({ open, onClose, date = dayKey() }: { open: boolean; onClose: () => void; date?: string }) {
  const { profile } = useApp();
  const [kind, setKind] = useState('elliptical');
  const [minutes, setMinutes] = useState<number | undefined>(20);
  const [level, setLevel] = useState<1 | 2 | 3>(2);
  const list = useCardio(date);
  if (!profile) return null;
  const kcal = cardioKcal(kind, level, minutes ?? 0, profile.weightKg);
  const save = async () => {
    if (!minutes) return;
    await db.cardio.put({ id: uid(), date, at: Date.now(), kind, minutes, level, kcal });
    await measureSteps(date, profile.weightKg);
    onClose();
  };
  const k = CARDIO_BY_ID[kind];
  return (
    <Sheet open={open} onClose={onClose} title="🏃 רישום אירובי">
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="מכשיר">
          {CARDIO.map((c) => (
            <button key={c.id} className={`chip !min-h-[44px] text-sm ${kind === c.id ? 'chip-on' : ''}`} aria-pressed={kind === c.id} onClick={() => setKind(c.id)}>{c.icon} {c.he}</button>
          ))}
        </div>
        {profile.gymId === 'naim' && NAIM_PHOTO[kind] && <img src={`./gym/${NAIM_PHOTO[kind]}.webp`} alt={`${k.he} בסטודיו נעים`} className="w-full max-h-48 object-cover rounded-xl" loading="lazy" />}
        <NumField label="כמה דקות?" suffix="דק׳" step={5} value={minutes} onChange={setMinutes} />
        <div>
          <div className="text-sm muted mb-1">עצימות</div>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="עצימות">
            {([1, 2, 3] as const).map((l) => (
              <button key={l} className={`chip !min-h-[52px] !px-1 flex flex-col items-center justify-center text-sm ${level === l ? 'chip-on' : ''}`} aria-pressed={level === l} onClick={() => setLevel(l)}>
                <b>{LEVEL_HE[l - 1]}</b><span className="text-[11px] opacity-80">{k.hint[l - 1]}</span>
              </button>
            ))}
          </div>
        </div>
        <p className="text-sm">הערכה: בערך <b className="ltr text-amber-300">{kcal}</b> קק״ל (מעבר למנוחה)</p>
        {(profile.goal ?? 'bulk') === 'bulk' && kcal >= 150 && <p className="text-xs muted">במסה: אחרי אירובי ארוך כדאי להוסיף נשנוש קטן כדי לא לאבד את העודף הקלורי.</p>}
        <button className="btn btn-primary w-full" disabled={!minutes} onClick={save}>שמור</button>
        {list.length > 0 && (
          <ul className="divide-y divide-white/10 text-sm">
            {list.map((c) => (
              <li key={c.id} className="flex items-center gap-2 py-2">
                <span className="flex-1">{c.steps !== undefined ? <>👣 <span className="ltr">{c.steps.toLocaleString('he-IL')}</span> צעדים ביום</> : <>{CARDIO_BY_ID[c.kind]?.icon} {CARDIO_BY_ID[c.kind]?.he ?? c.kind} · <span className="ltr">{c.minutes}</span> דק׳ · {LEVEL_HE[c.level - 1]}</>}</span>
                <b className="ltr text-amber-300">{c.kcal}</b>
                <button className="btn btn-ghost !min-h-[40px] !p-2" onClick={() => db.cardio.delete(c.id)} aria-label="מחק אירובי"><Trash2 size={16} /></button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  );
}

/** Recent cardio, newest first — shown under the workout history. */
export function CardioHistory() {
  const list = useLiveQuery(() => db.cardio.orderBy('date').reverse().limit(20).toArray(), []) ?? [];
  const [open, setOpen] = useState(false);
  if (!list.length) return null;
  return (
    <section className="space-y-2">
      <div className="section-title">🏃 אירובי והליכה</div>
      <div className="card p-3 text-sm">
        <ul className="divide-y divide-white/10">
          {(open ? list : list.slice(0, 5)).map((c) => (
            <li key={c.id} className="flex items-center gap-2 py-2">
              <span className="muted w-20 shrink-0">{new Date(`${c.date}T12:00:00`).toLocaleDateString('he-IL', { weekday: 'short', day: 'numeric', month: 'numeric' })}</span>
              <span className="flex-1">{c.steps !== undefined ? <>👣 <span className="ltr">{c.steps.toLocaleString('he-IL')}</span> צעדים</> : <>{CARDIO_BY_ID[c.kind]?.icon} {CARDIO_BY_ID[c.kind]?.he ?? c.kind} · <span className="ltr">{c.minutes}</span> דק׳</>}</span>
              <b className="ltr text-amber-300">{c.kcal}</b>
              <button className="btn btn-ghost !min-h-[40px] !p-2" onClick={() => db.cardio.delete(c.id)} aria-label="מחק אירובי"><Trash2 size={16} /></button>
            </li>
          ))}
        </ul>
        {list.length > 5 && <button className="text-sm muted underline min-h-[40px]" onClick={() => setOpen(!open)}>{open ? 'הצג פחות' : `הצג עוד (${list.length - 5})`}</button>}
      </div>
    </section>
  );
}
