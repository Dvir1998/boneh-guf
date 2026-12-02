/** Warm-up ramps before heavy work sets. Pure — unit tested. Warm-up sets are never logged. */
import type { Exercise } from '../content/types';

export interface WarmSet { weight: number; reps: number }

const round = (x: number, step: number) => Math.round(x / step) * step;

/**
 * Suggested warm-up sets for a working weight. Nothing under 20 kg (the work sets warm you up).
 * Barbell lifts never go under the empty 20 kg bar.
 */
export function warmupSets(work: number | undefined, ex: Pick<Exercise, 'equip' | 'kind' | 'track'>): WarmSet[] {
  if (!work || ex.track !== 'weight' || ex.kind !== 'compound' || work < 20) return [];
  const bar = ex.equip.includes('barbell');
  const step = 2.5;
  const scheme: [number, number][] = work >= 80 ? [[0.4, 8], [0.6, 5], [0.8, 3], [0.9, 1]]
    : work >= 40 ? [[0.4, 8], [0.6, 5], [0.8, 3]] : [[0.5, 8], [0.75, 4]];
  const out: WarmSet[] = [];
  for (const [pct, reps] of scheme) {
    let w = Math.max(round(work * pct, step), bar ? 20 : step);
    if (w >= work) continue;
    if (out.length && out[out.length - 1].weight >= w) continue;
    w = +w.toFixed(1);
    out.push({ weight: w, reps });
  }
  return out;
}
