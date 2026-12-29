/** Cardio machines and calorie estimates (Compendium of Physical Activities METs). Pure — unit tested. */
export interface CardioKind { id: string; he: string; icon: string; met: [number, number, number]; hint: [string, string, string] }

export const CARDIO: CardioKind[] = [
  { id: 'treadmillWalk', he: 'הליכון — הליכה', icon: '🚶', met: [3.5, 5, 6.5], hint: ['5 קמ״ש', '5.5–6 קמ״ש או שיפוע', 'שיפוע 10%+'] },
  { id: 'treadmillRun', he: 'הליכון — ריצה', icon: '🏃', met: [8, 9.8, 11.5], hint: ['8 קמ״ש', '10 קמ״ש', '12 קמ״ש'] },
  { id: 'elliptical', he: 'אליפטיקל', icon: '🌀', met: [4.5, 5.5, 7], hint: ['קל', 'מזיע', 'קשה לדבר'] },
  { id: 'bike', he: 'אופניים נייחים', icon: '🚴', met: [4, 6, 8.5], hint: ['קל', 'בינוני', 'מאומץ'] },
  { id: 'spin', he: 'אופני ספינינג', icon: '🔥', met: [5.5, 8, 10], hint: ['קל', 'בינוני', 'אינטרוולים'] },
  { id: 'stairs', he: 'מטפס מדרגות (ClimbMill)', icon: '🪜', met: [6, 8, 9.5], hint: ['קל', 'בינוני', 'מאומץ'] },
  { id: 'rower', he: 'חתירה', icon: '🚣', met: [4.8, 7, 8.5], hint: ['קל', 'בינוני', 'מאומץ'] },
  { id: 'jumpRope', he: 'קפיצה בחבל', icon: '🪢', met: [8.8, 11.8, 12.3], hint: ['קצב רגוע', 'קצב בינוני', 'מהיר / כפולות'] },
  { id: 'walk', he: 'הליכה בחוץ', icon: '🌳', met: [3, 3.8, 5], hint: ['רגועה', 'מהירה', 'עלייה'] },
  { id: 'run', he: 'ריצה בחוץ', icon: '🏃‍♂️', met: [7, 9.8, 11.5], hint: ['קלה', '10 קמ״ש', '12 קמ״ש'] },
  { id: 'cycle', he: 'אופניים בחוץ', icon: '🚲', met: [4, 6.8, 10], hint: ['נסיעה רגועה', 'מהירה', 'עליות / ספורט'] },
  { id: 'hike', he: 'טיול בטבע', icon: '🥾', met: [4.5, 5.3, 7.3], hint: ['שביל מישורי', 'גבעות', 'עליות / תיק'] },
  { id: 'climb', he: 'מדרגות ברגל', icon: '🏢', met: [4, 6.8, 8.8], hint: ['לאט', 'קצב רגיל', 'מהר'] },
  { id: 'swim', he: 'שחייה', icon: '🏊', met: [4.8, 5.8, 9.8], hint: ['רגועה', 'בריכות רצופות', 'מהירה'] },
  { id: 'ball', he: 'כדורגל / כדורסל', icon: '⚽', met: [5, 7, 9], hint: ['משחק קליל', 'משחק רגיל', 'תחרותי'] },
  { id: 'racket', he: 'טניס / פאדל', icon: '🎾', met: [4.5, 6, 7.3], hint: ['קליל', 'זוגות', 'יחידים'] },
  { id: 'dance', he: 'ריקוד', icon: '💃', met: [3, 5, 7.3], hint: ['קליל', 'בינוני', 'אירובי'] },
  { id: 'yoga', he: 'יוגה / פילאטיס', icon: '🧘', met: [2.3, 2.8, 4], hint: ['מתיחות', 'שיעור רגיל', 'פאוור'] },
];
export const CARDIO_BY_ID = Object.fromEntries(CARDIO.map((c) => [c.id, c])) as Record<string, CardioKind>;
export const LEVEL_HE = ['קל', 'בינוני', 'גבוה'] as const;

/** Estimated calories: MET × kg × hours (net of resting ≈ subtract 1 MET). */
export function cardioKcal(kindId: string, level: 1 | 2 | 3, minutes: number, weightKg: number): number {
  const k = CARDIO_BY_ID[kindId];
  if (!k || minutes <= 0) return 0;
  return Math.round((k.met[level - 1] - 1) * weightKg * (minutes / 60));
}

/** Steps everyone takes just living through a day. They're real, but the daily calorie target already includes them. */
export const BASE_STEPS = 4000;
const STEPS_PER_MIN = 100;

/**
 * A day's step count as one activity entry. Only steps above an ordinary day become walking minutes, and walks
 * or runs already logged that day are taken off, so the same walk isn't counted twice.
 */
export function stepsActivity(steps: number, weightKg: number, loggedWalkMin = 0): { minutes: number; kcal: number } {
  const minutes = Math.max(0, Math.round((steps - BASE_STEPS) / STEPS_PER_MIN) - loggedWalkMin);
  return { minutes, kcal: cardioKcal('walk', 1, minutes, weightKg) };
}
/** Activities whose steps the phone counts too. */
export const ON_FOOT = new Set(['walk', 'run', 'hike', 'climb', 'treadmillWalk', 'treadmillRun']);
