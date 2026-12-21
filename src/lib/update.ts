import { useEffect, useState } from 'react';
/**
 * Make sure a phone runs the newest app. The service worker normally updates itself, but a phone that
 * cached an old copy can hang on to it; here we compare the app's own script name with the one on the
 * server and, if they differ, drop the cached app files (never the user's data, which lives in IndexedDB)
 * and reload.
 */
const SCRIPT = /assets\/index-[\w-]+\.js/;

export function runningScript(): string | undefined {
  for (const s of Array.from(document.scripts)) { const m = s.src.match(SCRIPT); if (m) return m[0]; }
  return undefined;
}

export async function newerVersion(): Promise<boolean> {
  const mine = runningScript();
  if (!mine) return false; // dev server
  const r = await fetch(`${import.meta.env.BASE_URL}index.html?v=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok) return false;
  const live = (await r.text()).match(SCRIPT)?.[0];
  return !!live && live !== mine;
}

export async function forceUpdate(): Promise<void> {
  try { sessionStorage.setItem('forced-update-at', String(Date.now())); } catch { /* private mode */ }
  // refresh the browser's own copy of the page first: GitHub Pages lets it keep index.html for 10 minutes,
  // and a reload from that copy would land on the old app again
  try { await Promise.all([fetch(import.meta.env.BASE_URL, { cache: 'reload' }), fetch(`${import.meta.env.BASE_URL}index.html`, { cache: 'reload' })]); } catch { /* offline */ }
  const regs = (await navigator.serviceWorker?.getRegistrations?.()) ?? [];
  await Promise.all(regs.map((r) => r.unregister()));
  if ('caches' in window) for (const k of await caches.keys()) await caches.delete(k);
  location.reload();
}

/** (Kept for older callers.) On app open: if the server has a newer app, switch to it (at most once a minute, so it can never loop). */
export async function updateIfStale(): Promise<void> {
  try {
    const last = Number(sessionStorage.getItem('forced-update-at') ?? 0);
    if (Date.now() - last < 60_000) return;
    if (await newerVersion()) await forceUpdate();
  } catch { /* offline — keep the app we have */ }
}

/* ───────── automatic updates: check often, install at a moment that interrupts nothing ───────── */


const CHECK_EVERY = 15 * 60_000;
let available = false;
const subs = new Set<(v: boolean) => void>();
const setAvailable = (v: boolean) => { if (v !== available) { available = v; subs.forEach((f) => f(v)); } };

/** Ask the server; remembers the answer for the banner. */
export async function checkForUpdate(): Promise<boolean> {
  try { const n = await newerVersion(); setAvailable(n); return n; } catch { return false; }
}

/** Nothing would be lost or interrupted by a reload right now. */
export function quietMoment(workoutActive: boolean): boolean {
  if (workoutActive) return false;
  const a = document.activeElement;
  if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return false;
  if (document.querySelector('[role="dialog"]')) return false;
  return true;
}

function recentlyForced(): boolean {
  try { return Date.now() - Number(sessionStorage.getItem('forced-update-at') ?? 0) < 60_000; } catch { return false; }
}

/** Runs the updater for the whole app. Returns whether an update waits (for the banner) and whether it is installing. */
export function useAutoUpdate(ready: boolean, workoutActive: boolean): { waiting: boolean; installing: boolean; install: () => void } {
  const [waiting, setWaiting] = useState(available);
  const [installing, setInstalling] = useState(false);
  useEffect(() => { subs.add(setWaiting); return () => { subs.delete(setWaiting); }; }, []);
  const install = () => { if (recentlyForced()) return; setInstalling(true); void forceUpdate(); };

  useEffect(() => {
    if (!ready) return;
    let front = Date.now();
    let alive = true;
    // check, then install straight away if the person just opened / came back to the app and is not in the middle of anything
    const run = async (atFront: boolean) => {
      if (!navigator.onLine || recentlyForced()) return;
      const n = await checkForUpdate();
      if (alive && n && atFront && Date.now() - front < 6000 && quietMoment(workoutActive)) install();
    };
    const t0 = setTimeout(() => run(true), 1200);
    const onFront = () => { if (document.visibilityState === 'visible') { front = Date.now(); void run(true); } };
    document.addEventListener('visibilitychange', onFront);
    window.addEventListener('pageshow', onFront);
    window.addEventListener('online', onFront);
    const iv = setInterval(() => { if (document.visibilityState === 'visible') void run(false); }, CHECK_EVERY);
    return () => { alive = false; clearTimeout(t0); clearInterval(iv); document.removeEventListener('visibilitychange', onFront); window.removeEventListener('pageshow', onFront); window.removeEventListener('online', onFront); };
  }, [ready, workoutActive]); // eslint-disable-line react-hooks/exhaustive-deps

  // a workout just ended with an update waiting: install once the screen is quiet
  useEffect(() => {
    if (!ready || workoutActive || !waiting) return;
    const iv = setInterval(() => { if (document.visibilityState === 'visible' && quietMoment(false)) { clearInterval(iv); install(); } }, 4000);
    return () => clearInterval(iv);
  }, [ready, workoutActive, waiting]); // eslint-disable-line react-hooks/exhaustive-deps

  return { waiting, installing, install };
}

/** True once, right after the app moved to a new version (to say so). */
export function justUpdated(build: string): boolean {
  try {
    const seen = localStorage.getItem('sn-build-seen');
    localStorage.setItem('sn-build-seen', build);
    return !!seen && seen !== build;
  } catch { return false; }
}
