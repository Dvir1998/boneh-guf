import { COACHES as ROSTER, type Clip, type CoachId } from '../content/coaches';
import type { Profile } from '../engine/model';

export type { CoachId };
export type Pose = 'encourage' | 'count' | 'rest' | 'celebrate' | 'water' | 'stretch';

export const COACHES = ROSTER;
export const COACH_IDS = Object.keys(ROSTER) as CoachId[];

export const coachOf = (p: Pick<Profile, 'coach' | 'sex'> | null | undefined): CoachId =>
  p?.coach && ROSTER[p.coach] ? p.coach : p?.sex === 'female' ? 'noa' : 'alon';

export const poseSrc = (c: CoachId, pose: Pose): string => `./coach/${ROSTER[c].file}-${pose}.webp`;
export const faceSrc = (c: CoachId): string => `./coach/face-${c}.webp`;

/** What the coach says on screen, by moment — the same words as the recorded voice. */
const MOMENTS: Record<'start' | 'rep' | 'rest' | 'long' | 'done' | 'pr' | 'last', Clip[]> = {
  start: ['go', 'start1', 'start2'],
  rep: ['rep1', 'rep2'],
  rest: ['restA', 'restC'],
  long: ['restB'],
  done: ['done1', 'done2', 'done3', 'done4'],
  pr: ['pr'],
  last: ['last'],
};
export type Moment = keyof typeof MOMENTS;
export const line = (k: Moment, seed = 0, c: CoachId = 'alon') => {
  const keys = MOMENTS[k];
  return ROSTER[c].script[keys[Math.abs(seed) % keys.length]];
};
