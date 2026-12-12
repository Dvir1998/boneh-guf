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
  const regs = (await navigator.serviceWorker?.getRegistrations?.()) ?? [];
  await Promise.all(regs.map((r) => r.unregister()));
  if ('caches' in window) for (const k of await caches.keys()) await caches.delete(k);
  location.reload();
}

/** On app open: if the server has a newer app, switch to it (at most once a minute, so it can never loop). */
export async function updateIfStale(): Promise<void> {
  try {
    const last = Number(sessionStorage.getItem('forced-update-at') ?? 0);
    if (Date.now() - last < 60_000) return;
    if (await newerVersion()) await forceUpdate();
  } catch { /* offline — keep the app we have */ }
}
