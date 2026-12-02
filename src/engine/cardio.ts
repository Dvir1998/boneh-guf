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
];
export const CARDIO_BY_ID = Object.fromEntries(CARDIO.map((c) => [c.id, c])) as Record<string, CardioKind>;
export const LEVEL_HE = ['קל', 'בינוני', 'גבוה'] as const;

/** Estimated calories: MET × kg × hours (net of resting ≈ subtract 1 MET). */
export function cardioKcal(kindId: string, level: 1 | 2 | 3, minutes: number, weightKg: number): number {
  const k = CARDIO_BY_ID[kindId];
  if (!k || minutes <= 0) return 0;
  return Math.round((k.met[level - 1] - 1) * weightKg * (minutes / 60));
}
