import { useEffect, useRef, useState } from 'react';
import { sayClips, type Clip } from './voice';

export interface Rest { endAt: number; sec: number; next?: string; hop?: boolean; endClips?: Clip[] }

export function beep() {
  try {
    const ctx = new AudioContext();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.2, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.5);
  } catch { /* audio not available */ }
}

/** Seconds left on the rest, with the 10-second voice warning and the end buzz/cue. Shared by both workout views. */
export function useRestCountdown(rest: Rest | null, voice: boolean) {
  const endAt = rest?.endAt ?? 0;
  const [now, setNow] = useState(Date.now());
  const fired = useRef(false);
  const warned = useRef(false);
  useEffect(() => {
    if (!endAt) return;
    fired.current = false;
    warned.current = Math.ceil((endAt - Date.now()) / 1000) <= 10;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [endAt]);
  const left = rest ? Math.max(0, Math.ceil((endAt - now) / 1000)) : 0;
  useEffect(() => {
    if (!rest) return;
    if (left === 10 && !warned.current) {
      warned.current = true;
      if (voice) sayClips(['ten']);
    }
    if (voice && rest.sec >= 20 && (left === 3 || left === 2 || left === 1)) sayClips([`c${left}` as Clip]);
    if (left === 0 && !fired.current) {
      fired.current = true;
      navigator.vibrate?.([200, 100, 200]);
      if (voice && rest.endClips?.length) sayClips(rest.endClips); else beep();
    }
  }, [left]); // eslint-disable-line react-hooks/exhaustive-deps
  return left;
}
