import type { Exercise } from '../content/types';
import { isLoadable } from '../engine/progression';
import { fmtKg } from './store';

const MINUS = '−';

/** Signed kg for loadable bodyweight moves and assisted machines: "+5", "−20" (help); '' for plain bodyweight. */
export function fmtLoad(w: number | undefined, ex: Exercise | null | undefined): string {
  if (!ex || w === undefined) return '';
  if (ex.assist && ex.track === 'weight') return w ? `${MINUS}${fmtKg(w)}` : '0';
  if (isLoadable(ex)) return w > 0 ? `+${fmtKg(w)}` : w < 0 ? `${MINUS}${fmtKg(-w)}` : '';
  return fmtKg(w);
}

/** Compact set text: "22.5×8", "+5×8", "−20×8" (help) or "12" for plain bodyweight reps. */
export function fmtSet(s: { weight?: number; reps: number }, ex: Exercise | null | undefined): string {
  if (!ex) return `${s.reps}`;
  if (ex.hold) return `${s.reps}״`;
  if (ex.track === 'reps' && !isLoadable(ex)) return `${s.reps}`;
  const load = fmtLoad(s.weight, ex);
  return load ? `${load}×${s.reps}` : `${s.reps}`;
}
