import type { WeightEntry } from './nutrition';

const DAY = 864e5;
const keyToTime = (k: string) => new Date(`${k}T12:00:00`).getTime();

/** Recommended pace (kg/week) toward a target: lean gain is slow, fat loss a bit faster. */
export const planRate = (diff: number) => (diff > 0 ? 0.25 : -0.5);

export interface Forecast {
  status: 'noTarget' | 'reached' | 'needData' | 'wrongWay' | 'ok';
  /** Smoothed current weight (trend line at "now", or the latest weigh-in). */
  current: number;
  target?: number;
  /** target − current, kg (signed). */
  remaining?: number;
  /** Fitted trend, kg/week. */
  rate?: number;
  /** Realistic date, plus a likely range (±1 standard error of the trend). */
  eta?: number; early?: number; late?: number | null;
  /** Same target at the recommended pace. */
  planEta?: number;
  /** How the fitted pace compares with the healthy range for the goal. */
  pace?: 'tooFast' | 'good' | 'slow';
  /** Data behind the trend. */
  weighIns: number; spanDays: number;
  /** needData: weigh-ins / days still missing. */
  needWeighIns?: number; needDays?: number;
  /** The fitted trend line for the chart: [time, kg] at the window start and now. */
  line?: [number, number][];
}

export const FC_WINDOW_DAYS = 28;
export const FC_MIN_WEIGHINS = 5;
export const FC_MIN_SPAN = 10;

/** Least-squares fit kg = a + b·day; b's standard error tells how sure the trend is. */
function fit(pts: { x: number; y: number }[]) {
  const n = pts.length;
  const mx = pts.reduce((s, p) => s + p.x, 0) / n;
  const my = pts.reduce((s, p) => s + p.y, 0) / n;
  const sxx = pts.reduce((s, p) => s + (p.x - mx) ** 2, 0);
  const b = pts.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0) / sxx;
  const a = my - b * mx;
  const res = pts.reduce((s, p) => s + (p.y - (a + b * p.x)) ** 2, 0);
  const se = n > 2 ? Math.sqrt(res / (n - 2) / sxx) : Infinity;
  return { a, b, se };
}

/**
 * Goal forecast: when will the user reach the target weight if they keep going as they have been?
 * Uses a straight-line trend over the last 4 weeks of weigh-ins (daily noise averages out),
 * and only once there is enough data to trust it.
 */
export function forecast(entries: WeightEntry[], target: number | undefined, fallbackKg: number, now = Date.now()): Forecast {
  const recent = entries
    .map((e) => ({ x: (keyToTime(e.date) - now) / DAY, y: e.kg }))
    .filter((p) => p.x > -FC_WINDOW_DAYS && p.x <= 0.5)
    .sort((a, b) => a.x - b.x);
  const latest = [...entries].sort((a, b) => a.date.localeCompare(b.date)).pop()?.kg ?? fallbackKg;
  const weighIns = recent.length;
  const spanDays = weighIns ? Math.round(recent[weighIns - 1].x - recent[0].x) : 0;
  const enough = weighIns >= FC_MIN_WEIGHINS && spanDays >= FC_MIN_SPAN;
  const f = enough ? fit(recent) : null;
  const current = f ? +(f.a).toFixed(2) : latest;
  const base: Forecast = { status: 'noTarget', current, weighIns, spanDays };
  if (f) {
    base.rate = +(f.b * 7).toFixed(2);
    base.line = [[now + recent[0].x * DAY, f.a + f.b * recent[0].x], [now, f.a]];
  }
  if (!target || target < 30) return base;

  const remaining = +(target - current).toFixed(2);
  const out: Forecast = { ...base, target, remaining };
  if (Math.abs(remaining) < 0.3) return { ...out, status: 'reached' };
  out.planEta = now + (remaining / planRate(remaining)) * 7 * DAY;
  if (!f) {
    return { ...out, status: 'needData', needWeighIns: Math.max(0, FC_MIN_WEIGHINS - weighIns), needDays: Math.max(0, FC_MIN_SPAN - spanDays) };
  }

  const perDay = f.b;
  // Moving the wrong way, no clear trend (noise bigger than the slope), or more than two years away.
  if (Math.sign(perDay) !== Math.sign(remaining) || Math.abs(perDay) < f.se || Math.abs(remaining / perDay) > 730) return { ...out, status: 'wrongWay' };

  const days = remaining / perDay;
  const fast = perDay + Math.sign(perDay) * f.se;
  const slow = perDay - Math.sign(perDay) * f.se;
  const early = now + (remaining / fast) * DAY;
  let late = Math.sign(slow) === Math.sign(perDay) && remaining / slow < 730 ? now + (remaining / slow) * DAY : null;
  // Never claim more precision than a week either side.
  const eta = now + days * DAY;
  const earlyC = Math.min(early, eta - 7 * DAY);
  if (late !== null) late = Math.max(late, eta + 7 * DAY);

  const [lo, hi] = remaining > 0 ? [0.1, 0.35] : [-0.9, -0.2];
  const wk = perDay * 7;
  const pace = remaining > 0 ? (wk > hi ? 'tooFast' : wk < lo ? 'slow' : 'good') : (wk < lo ? 'tooFast' : wk > hi ? 'slow' : 'good');
  return { ...out, status: 'ok', eta, early: earlyC, late, pace };
}
