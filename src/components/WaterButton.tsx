import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { addGlass, glassesHe, useWaterToday } from '../lib/water';
import { track } from '../lib/analytics';

/** "I drank a glass" in one tap, mid-workout: logs to the day's water, buzzes, and offers undo for a few seconds. */
export function WaterButton({ variant }: { variant: 'stage' | 'pill' | 'header' | 'rest' }) {
  const ml = useWaterToday();
  const [toast, setToast] = useState<{ ml: number; undo: () => Promise<void> } | null>(null);
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const tap = async () => {
    const r = await addGlass(); track('water');
    navigator.vibrate?.(30);
    setToast(r);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(null), 4000);
  };
  const undo = async () => { if (!toast) return; await toast.undo(); setToast(null); };
  const label = `שתיתי כוס מים. עד עכשיו היום: ${glassesHe(ml)}`;
  const count = ml > 0 ? <span className="ltr">{Math.round(ml / 250)}</span> : null;

  const btn =
    variant === 'stage' ? (
      <button className="w-full mt-3 rounded-2xl min-h-[50px] flex items-center justify-center gap-2 font-extrabold text-[15px]" style={{ background: 'rgba(140,196,245,.18)', color: '#CFE6FF', border: '1px solid rgba(140,196,245,.45)' }} onClick={tap} aria-label={label}>
        💧 שתיתי כוס מים{ml > 0 && <span className="font-semibold opacity-80 text-[13px]">· היום: {glassesHe(ml)}</span>}
      </button>
    ) : variant === 'pill' ? (
      <button className="rounded-full px-3 py-2 text-sm font-bold flex items-center gap-1.5 shadow-lg" style={{ background: 'rgba(14,20,48,.75)', color: '#fff' }} onClick={tap} aria-label={label}>
        💧 שתיתי{count && <span className="rounded-full px-1.5 text-[12px]" style={{ background: '#8CC4F5', color: '#0E1430' }}>{count}</span>}
      </button>
    ) : variant === 'rest' ? (
      <button className="btn btn-ghost !min-h-[40px] !py-1.5 !px-2.5 shrink-0" onClick={tap} aria-label={label}>💧{count}</button>
    ) : (
      <button className="chip !min-h-[36px] !py-1 !px-3 text-sm font-semibold" onClick={tap} aria-label={label}>💧 שתיתי{count && <> · {count}</>}</button>
    );

  return (
    <>
      {btn}
      {toast && createPortal(
        <div className="fixed inset-x-3 z-[60] flex justify-center" style={{ top: 'calc(14px + env(safe-area-inset-top, 0px))' }} role="status" aria-live="polite">
          <div className="card px-4 py-2.5 flex items-center gap-3 shadow-xl max-w-sm w-full">
            <span className="text-xl" aria-hidden>💧</span>
            <span className="flex-1 text-sm"><b>נרשם!</b> היום: {glassesHe(toast.ml)} (<span className="ltr">{toast.ml}</span> מ״ל)</span>
            <button className="text-sm underline font-bold min-h-[40px] px-1" onClick={undo}>בטל</button>
          </div>
        </div>, document.body)}
    </>
  );
}
