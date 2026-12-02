import type { Profile } from '../engine/model';

export type CoachId = 'alon' | 'noa';
export type Pose = 'encourage' | 'count' | 'rest' | 'celebrate' | 'water' | 'stretch';

export const COACHES: Record<CoachId, { he: string; file: 'man' | 'woman'; poses: Pose[] }> = {
  // אלון: the celebrate/water renders came out in a different art style, so he reuses
  // his fist-pump and towel poses for those moments until matching renders exist.
  alon: { he: 'אלון', file: 'man', poses: ['encourage', 'count', 'rest', 'stretch'] },
  noa: { he: 'נועה', file: 'woman', poses: ['encourage', 'count', 'rest', 'celebrate', 'water', 'stretch'] },
};

const FALLBACK: Record<Pose, Pose> = { encourage: 'encourage', count: 'count', rest: 'rest', celebrate: 'encourage', water: 'rest', stretch: 'stretch' };

export const coachOf = (p: Pick<Profile, 'coach' | 'sex'> | null | undefined): CoachId =>
  p?.coach ?? (p?.sex === 'female' ? 'noa' : 'alon');

export function poseSrc(c: CoachId, pose: Pose): string {
  const k = COACHES[c];
  const use = k.poses.includes(pose) ? pose : FALLBACK[pose];
  return `./coach/${k.file}-${use}.webp`;
}

/** What the coach says, by moment. Short — it sits in a speech bubble over the video. */
export const LINES: Record<'start' | 'rep' | 'rest' | 'long' | 'done' | 'pr' | 'last', string[]> = {
  start: ['יאללה, מתחילים חזק!', 'תנועה נקייה, בלי למהר.', 'נשימה עמוקה — ונכנסים.'],
  rep: ['שליטה בירידה!', 'עוד אחת, אתה שם!', 'גב יציב, נשימה החוצה למעלה.'],
  rest: ['מנוחה. תשתה קצת.', 'נושמים. הסט הבא יהיה טוב.', 'תנער את הידיים, תתאפס.'],
  long: ['מנוחה ארוכה — לוגם מים.', 'זה הזמן לשתות.'],
  done: ['סט מעולה! 🔥', 'יפה מאוד!', 'ככה עושים את זה!'],
  pr: ['שיא אישי! 🏆', 'וואו, זה שיא חדש!'],
  last: ['סט אחרון — הכל בפנים!', 'אחרון! תן את המקסימום.'],
};
export const line = (k: keyof typeof LINES, seed = 0) => LINES[k][Math.abs(seed) % LINES[k].length];
