import { PlayCircle, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { track } from '../lib/analytics';

/** The 2-minute explainer: pops up once right after signup, a one-time card for people who signed up before it existed, and always in Settings. */
export const EXPLAINER_SRC = './explainer.mp4';
export const EXPLAINER_POSTER = './explainer-poster.jpg';
const SEEN = 'sn-explainer-seen';
const AUTO = 'sn-explainer-auto';

const get = (k: string) => { try { return localStorage.getItem(k); } catch { return '1'; } };
const put = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private mode */ } };

export const explainerSeen = () => !!get(SEEN);
/** Called when onboarding finishes: the next home screen opens the video once. */
export const queueExplainer = () => put(AUTO, '1');
export const explainerQueued = () => get(AUTO) === '1' && !get(SEEN);
export const markExplainerSeen = () => { put(SEEN, String(Date.now())); put(AUTO, null); };

export function ExplainerPlayer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (!open) return;
    markExplainerSeen();
    track('explainer-open');
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', onKey);
    return () => { removeEventListener('keydown', onKey); video.current?.pause(); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80] flex flex-col" style={{ background: 'rgba(10,12,30,.96)' }} role="dialog" aria-modal="true" aria-label="סרטון הסבר על האפליקציה">
      <div className="flex items-center justify-between gap-2 px-4" style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
        <div className="text-white">
          <div className="font-extrabold">איך להפיק את המיטב מסט נעים</div>
          <div className="text-xs opacity-70">סרטון הסבר · 2 דקות · עם קול</div>
        </div>
        <button className="grid place-items-center w-11 h-11 rounded-full text-white" style={{ background: 'rgba(255,255,255,.14)' }} onClick={onClose} aria-label="סגור"><X size={22} /></button>
      </div>
      <div className="flex-1 min-h-0 flex items-center justify-center p-3">
        <video ref={video} src={EXPLAINER_SRC} poster={EXPLAINER_POSTER} controls playsInline preload="metadata"
          className="max-h-full max-w-full rounded-2xl bg-black" style={{ aspectRatio: '9 / 16' }}
          onEnded={() => track('explainer-done')} />
      </div>
      <div className="px-4 pb-4" style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}>
        <button className="btn btn-primary w-full !min-h-[48px]" onClick={onClose}>הבנתי, בוא נתחיל</button>
      </div>
    </div>
  );
}

/** One-time card on the home screen for people who joined before the video existed. */
export function ExplainerCard({ onPlay, onDismiss }: { onPlay: () => void; onDismiss: () => void }) {
  return (
    <section className="card p-4 flex items-center gap-3 !border-2" style={{ borderColor: '#FFC72C' }} aria-label="סרטון הסבר חדש">
      <button className="grid place-items-center w-14 h-14 rounded-2xl shrink-0" style={{ background: '#FF6B4A', color: '#fff' }} onClick={onPlay} aria-label="נגן סרטון הסבר"><PlayCircle size={30} /></button>
      <button className="flex-1 text-right" onClick={onPlay}>
        <div className="text-xs font-bold" style={{ color: '#FF6B4A' }}>חדש</div>
        <div className="font-extrabold leading-snug">סרטון הסבר של 2 דקות</div>
        <div className="text-sm muted">כל מסך, מה חשוב להגדיר, ואיך לעבוד נכון</div>
      </button>
      <button className="grid place-items-center w-9 h-9 rounded-full muted shrink-0" onClick={onDismiss} aria-label="הסתר את הכרטיס"><X size={18} /></button>
    </section>
  );
}

/** Permanent entry in Settings. */
export function ExplainerButton({ onPlay }: { onPlay: () => void }) {
  return (
    <button className="card w-full p-3.5 flex items-center gap-3 text-right" onClick={onPlay}>
      <span className="grid place-items-center w-11 h-11 rounded-xl shrink-0" style={{ background: '#FF6B4A', color: '#fff' }}><PlayCircle size={24} /></span>
      <span className="flex-1">
        <span className="font-extrabold block">🎬 לחץ כאן לסרטון הסבר</span>
        <span className="text-sm muted block">איך להפיק את המיטב מהאפליקציה · 2 דקות</span>
      </span>
    </button>
  );
}
