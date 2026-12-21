import { useEffect, useState } from 'react';
import { justUpdated, useAutoUpdate } from '../lib/update';
import { WHATS_NEW } from '../lib/version';

/** The update banner (when an update waits and now is not a good moment), the short "installing" screen,
 *  and a one-time "updated" note after the switch. */
export function UpdateLayer({ ready, workoutActive }: { ready: boolean; workoutActive: boolean }) {
  const { waiting, installing, install } = useAutoUpdate(ready, workoutActive);
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!justUpdated(__BUILD__)) return;
    setDone(true);
    const t = setTimeout(() => setDone(false), 7000);
    return () => clearTimeout(t);
  }, []);

  if (installing) {
    return (
      <div className="fixed inset-0 z-[80] grid place-items-center" style={{ background: 'var(--card-solid)' }} role="status" aria-live="polite">
        <div className="text-center space-y-2"><div className="text-4xl animate-bounce" aria-hidden>🚀</div><p className="font-extrabold text-lg">מעדכן לגרסה החדשה…</p><p className="text-sm muted">כל הנתונים שלך נשמרים</p></div>
      </div>
    );
  }
  return (
    <>
      {waiting && (
        <div className="fixed inset-x-0 z-[70] px-3" style={{ top: 'calc(env(safe-area-inset-top) + 8px)' }}>
          <div className="max-w-lg mx-auto rounded-2xl p-3 flex items-center gap-3 shadow-lg fade-in" style={{ background: '#1E2447', color: '#fff', border: '2px solid #FFB020' }} role="alert">
            <span className="text-2xl" aria-hidden>🎉</span>
            <div className="flex-1 min-w-0">
              <div className="font-extrabold text-[15px]">יש גרסה חדשה של סט נעים</div>
              <div className="text-xs opacity-80">{workoutActive ? 'תותקן לבד בסוף האימון — לא מפריעים לך עכשיו' : 'לוקח שנייה, וכל הנתונים נשמרים'}</div>
            </div>
            {!workoutActive && <button className="rounded-full px-4 min-h-[44px] font-extrabold shrink-0" style={{ background: '#FF6B4A', color: '#fff' }} onClick={install}>עדכן עכשיו</button>}
          </div>
        </div>
      )}
      {done && !waiting && (
        <div className="fixed inset-x-0 z-[70] px-3" style={{ top: 'calc(env(safe-area-inset-top) + 8px)' }}>
          <button className="max-w-lg w-full mx-auto rounded-2xl p-3 flex items-center gap-3 shadow-lg fade-in text-right" style={{ background: '#16a34a', color: '#fff' }} onClick={() => setDone(false)} role="status">
            <span className="text-2xl" aria-hidden>✅</span>
            <span className="flex-1 min-w-0"><span className="block font-extrabold text-[15px]">עודכן לגרסה החדשה</span><span className="block text-xs opacity-90">{WHATS_NEW}</span></span>
          </button>
        </div>
      )}
    </>
  );
}
