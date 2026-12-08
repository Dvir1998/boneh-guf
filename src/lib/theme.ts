import { useEffect, useState } from 'react';
import { hourOf, isNight } from './sky';

/** Device-level look. Stored on the phone and carried in the backup, so a new phone looks the same. */
export type ThemeMode = 'auto' | 'light' | 'dark';
export type Resolved = 'light' | 'dark';

const KEY = 'bg-theme';
export const THEME_LABEL: Record<ThemeMode, string> = { auto: 'משתנה עם היום', light: 'בהיר', dark: 'כהה' };

export function getMode(): ThemeMode {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'auto';
  } catch { return 'auto'; }
}

/** `?hour=19.5` pins the time of day (previews / QA). */
export function pinnedHour(): number | null {
  try {
    const v = new URLSearchParams(location.search).get('hour');
    return v !== null && v !== '' && !isNaN(+v) ? +v : null;
  } catch { return null; }
}

export const resolveTheme = (mode: ThemeMode, now = new Date(), hour = hourOf(now)): Resolved =>
  mode === 'auto' ? (isNight(hour) ? 'dark' : 'light') : mode;

export function applyTheme(r: Resolved) {
  const el = document.documentElement;
  el.dataset.theme = r;
  el.style.colorScheme = r;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', r === 'dark' ? '#161A36' : '#FFF4E8');
}

const listeners = new Set<(m: ThemeMode) => void>();
export function setMode(m: ThemeMode) {
  try { localStorage.setItem(KEY, m); } catch { /* private mode: keep for this session only */ }
  applyTheme(resolveTheme(m, new Date(), pinnedHour() ?? hourOf(new Date())));
  listeners.forEach((f) => f(m));
}

/** Current mode + resolved look; re-evaluates every minute so "auto" flips at dusk/dawn. */
export function useTheme() {
  const [mode, setM] = useState<ThemeMode>(getMode);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    listeners.add(setM);
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => { listeners.delete(setM); clearInterval(t); };
  }, []);
  const resolved = resolveTheme(mode, now, pinnedHour() ?? hourOf(now));
  useEffect(() => { applyTheme(resolved); }, [resolved]);
  return { mode, resolved, now, setMode };
}
