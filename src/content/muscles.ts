import type { MuscleId, MuscleInfo } from './types';

/** Weekly hard-set targets per spec §6. "Wide" muscles get a higher target and priority. */
export const MUSCLES: Record<MuscleId, MuscleInfo> = {
  chest: { he: 'חזה', big: true, weekly: [10, 14], priority: 1 },
  frontDelt: { he: 'כתף קדמית', big: false, weekly: [6, 10], priority: 0.7 },
  sideDelt: { he: 'כתף צדדית', big: false, weekly: [14, 18], priority: 1.4 },
  rearDelt: { he: 'כתף אחורית', big: false, weekly: [8, 12], priority: 1 },
  lats: { he: 'גב רחב', big: true, weekly: [14, 18], priority: 1.4 },
  upperBack: { he: 'גב עליון', big: true, weekly: [14, 18], priority: 1.3 },
  biceps: { he: 'יד קדמית', big: false, weekly: [10, 14], priority: 1 },
  triceps: { he: 'יד אחורית', big: false, weekly: [10, 14], priority: 1 },
  forearms: { he: 'אמות', big: false, weekly: [6, 8], priority: 0.6 },
  abs: { he: 'בטן', big: false, weekly: [6, 10], priority: 0.8 },
  quads: { he: 'ארבע־ראשי', big: true, weekly: [10, 14], priority: 1 },
  hamstrings: { he: 'ירך אחורית', big: true, weekly: [8, 12], priority: 0.9 },
  glutes: { he: 'ישבן', big: true, weekly: [8, 12], priority: 0.9 },
  adductors: { he: 'מקרבי ירך', big: false, weekly: [4, 8], priority: 0.5 },
  calves: { he: 'תאומים', big: false, weekly: [6, 8], priority: 0.6 },
};

export const MUSCLE_IDS = Object.keys(MUSCLES) as MuscleId[];

export const EQUIP_HE: Record<string, string> = {
  dumbbells: 'משקולות יד', pullupBar: 'מוט מתח', bodyweight: 'משקל גוף', bench: 'ספסל',
  chair: 'כיסא יציב / שולחן / ספה', barbell: 'מוט', machine: 'מכונות', cable: 'כבלים', bands: 'גומיות התנגדות', kettlebell: 'קטלבל',
  jumpRope: 'חבל קפיצה', abWheel: 'גלגלת בטן', dipBars: 'מקבילים', trx: 'TRX / רצועות תלייה',
};

/** Where you should feel each muscle while it works: shown mid-set, so short and physical. */
export const MUSCLE_FEEL: Record<MuscleId, string> = {
  chest: 'מתיחה ושריפה באמצע החזה, בין הכתף לעצם החזה',
  frontDelt: 'בחלק הקדמי של הכתף',
  sideDelt: 'בצד של הכתף — זה מה שנותן כתפיים רחבות',
  rearDelt: 'בגב הכתף, מאחור',
  lats: 'בצדי הגב, מתחת לבית השחי — השריר שנותן צורת V',
  upperBack: 'בין השכמות — חשוב על לקרב אותן זו לזו',
  biceps: 'בחלק הקדמי של הזרוע',
  triceps: 'בחלק האחורי של הזרוע',
  forearms: 'באמה ובאחיזה של כף היד',
  abs: 'בבטן — כווץ כאילו מישהו עומד לדחוף אותך',
  quads: 'בקדמת הירך',
  hamstrings: 'בגב הירך — מתיחה כשאתה יורד',
  glutes: 'בישבן — לחץ אותו בסוף התנועה',
  adductors: 'בצד הפנימי של הירך',
  calves: 'בשוק, בחלק האחורי התחתון של הרגל',
};
