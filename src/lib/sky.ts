/**
 * The sky over the home screen, as a pure function of the hour (0–24, fractional).
 * Same keyframes as the approved mockup: midnight → dawn → sunrise → day → sunset → dusk → night.
 */

type Key = [number, string, string];
const K: Key[] = [
  [0, '#0B1030', '#1B1B45'],
  [4.8, '#151845', '#2A2558'],
  [5.6, '#2F2C66', '#C27A8C'],
  [6.5, '#F59A6A', '#FFD9B2'],
  [8.5, '#88BDEB', '#E3EEF8'],
  [12.5, '#5EA6EA', '#D3E8FB'],
  [16.5, '#7FA8DA', '#F6D9C0'],
  [17.8, '#EE8656', '#FFC27A'],
  [18.8, '#5D3B7C', '#E3757B'],
  [20, '#1A1D4A', '#2E2656'],
  [24, '#0B1030', '#1B1B45'],
];

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export function mix(a: string, b: string, t: number): string {
  const A = hex(a), B = hex(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

const norm = (h: number) => ((h % 24) + 24) % 24;

/** [top, bottom] gradient colours of the sky at hour h. */
export function skyColors(h: number): [string, string] {
  h = norm(h);
  for (let i = 0; i < K.length - 1; i++) {
    const [h0, t0, b0] = K[i], [h1, t1, b1] = K[i + 1];
    if (h >= h0 && h <= h1) {
      const t = h1 === h0 ? 0 : (h - h0) / (h1 - h0);
      return [mix(t0, t1, t), mix(b0, b1, t)];
    }
  }
  return [K[0][1], K[0][2]];
}

export interface Body { x: number; y: number; visible: boolean; p: number }

/** Sun position in a 360×260 viewBox. Rises in the east (right, since the page is RTL-neutral art) and sets in the west. */
export function sunPos(h: number): Body & { low: boolean } {
  const p = (norm(h) - 5.8) / 13.2;
  const visible = p > -0.02 && p < 1.02;
  return { p, x: 330 - 300 * p, y: 250 - 190 * Math.sin(Math.PI * Math.min(1, Math.max(0, p))), visible, low: p < 0.12 || p > 0.85 };
}

export function moonPos(h: number): Body {
  h = norm(h);
  const mh = h < 12 ? h + 24 : h;
  const p = (mh - 18.6) / 11.6;
  const visible = p > -0.02 && p < 1.02;
  return { p, x: 330 - 300 * p, y: 240 - 170 * Math.sin(Math.PI * Math.min(1, Math.max(0, p))), visible };
}

/** 0 = no stars, 1 = full night sky. */
export function starFactor(h: number): number {
  h = norm(h);
  if (h >= 20 || h < 4.8) return 1;
  if (h < 6) return Math.max(0, (6 - h) / 1.2);
  if (h > 18.6) return Math.min(1, (h - 18.6) / 1.4);
  return 0;
}

const PHASES: [number, string][] = [[0, 'חצות'], [2, 'לילה'], [4.8, 'עלות השחר'], [6, 'זריחה'], [7.5, 'בוקר'], [11.5, 'צהריים'], [14.5, 'אחר הצהריים'], [17.4, 'שקיעה'], [18.8, 'בין ערביים'], [20, 'ערב'], [22.5, 'לילה']];
export function phaseName(h: number): string {
  h = norm(h);
  let name = PHASES[0][1];
  for (const [ph, n] of PHASES) if (h >= ph) name = n;
  return name;
}

/** Golden hours around sunrise and sunset — warm clouds, orange cat. */
export const isGolden = (h: number) => { h = norm(h); return (h >= 16.8 && h < 19) || (h >= 5.4 && h < 7.2); };

export function greeting(h: number): string {
  h = norm(h);
  if (h < 5) return 'לילה טוב';
  if (h < 12) return 'בוקר טוב';
  if (h < 17) return 'צהריים טובים';
  if (h < 21) return 'ערב טוב';
  return 'לילה טוב';
}

/** Night for theming purposes: auto mode switches to dark. */
export const isNight = (h: number) => { h = norm(h); return h < 6.2 || h >= 18.8; };

/** Colours of the things that sit in the sky, by the light. */
export function skyPalette(h: number) {
  const night = isNight(h), golden = isGolden(h);
  return {
    night, golden,
    cloud: night ? 'rgba(255,255,255,.07)' : golden ? '#FFD7BE' : '#FFFFFF',
    hillBack: night ? '#1A2148' : golden ? '#F3B593' : '#E9D9CB',
    cat: night ? '#F6C9B4' : golden ? '#E2774E' : '#E8946F',
    catShadow: night ? 'rgba(0,0,0,.35)' : 'rgba(120,60,30,.18)',
  };
}
export const catColor = (h: number) => skyPalette(h).cat;

export const hourOf = (d: Date) => d.getHours() + d.getMinutes() / 60;
