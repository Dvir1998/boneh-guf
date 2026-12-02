import type { MachineId } from './types';

export const MACHINES: Record<MachineId, { he: string; photo?: string }> = {
  abBench: { he: 'ספסל בטן (שיפוע שלילי)', photo: 'adjustBench' },
  chestPress: { he: 'מכונת לחיצת חזה' },
  shoulderPress: { he: 'מכונת לחיצת כתפיים' },
  pecFly: { he: 'פרפר / כתף אחורית (Pec Fly · Rear Delt)' },
  latPulldown: { he: 'פולי עליון' },
  seatedRow: { he: 'חתירה בישיבה' },
  bicepsCurl: { he: 'מכונת יד קדמית' },
  legPress: { he: 'לחיצת רגליים' },
  legExtension: { he: 'פשיטת ברכיים' },
  legCurl: { he: 'כפיפת ברכיים בישיבה' },
  absCrunch: { he: 'מכונת בטן' },
  hipAbAd: { he: 'מקרב/מרחיק ירכיים' },
  assistedChinDip: { he: 'מתח ומקבילים בעזרה', photo: 'assistedChinDip' },
  smith: { he: 'מכונת סמית׳', photo: 'smith' },
  functionalTrainer: { he: 'עמדת כבלים כפולה (Functional Trainer)', photo: 'functionalTrainer' },
  backExtension: { he: 'ספסל פשיטת גב', photo: 'backExtension' },
  preacherBench: { he: 'ספסל כומר + מוט EZ', photo: 'preacherBench' },
  benchStation: { he: 'עמדת לחיצת חזה (מוט)', photo: 'benchStation' },
  inclineStation: { he: 'עמדת לחיצה בשיפוע (מוט)' },
  squatRack: { he: 'כלוב סקוואט + מוט ומשקולות' },
  powerTower: { he: 'מגדל מתח ומקבילים', photo: 'powerTower' },
  hackSquat: { he: 'האק סקוואט' },
  lateralMachine: { he: 'מכונת הרחקה לצדדים' },
  calfMachine: { he: 'מכונת תאומים בעמידה' },
  seatedCalf: { he: 'מכונת תאומים בישיבה' },
  chestSupportedRow: { he: 'חתירה עם תמיכת חזה' },
};

export interface GymPreset { id: string; he: string; machines: MachineId[] | null; note?: string }

export const GYMS: GymPreset[] = [
  {
    id: 'naim', he: 'סטודיו נעים', note: 'לפי התמונות מ-30.11.2026 (ציוד Matrix) — כל מכונות הפינים אומתו לפי השלטים שעליהן',
    machines: ['chestPress', 'shoulderPress', 'pecFly', 'latPulldown', 'seatedRow', 'bicepsCurl', 'legPress', 'legExtension',
      'legCurl', 'absCrunch', 'hipAbAd', 'assistedChinDip', 'smith', 'functionalTrainer', 'backExtension', 'preacherBench',
      'benchStation', 'inclineStation', 'squatRack', 'powerTower', 'abBench'],
  },
  { id: 'generic', he: 'חדר כושר אחר', machines: Object.keys(MACHINES) as MachineId[], note: 'כל המכונות הנפוצות — אפשר לבטל בהגדרות מה שאין' },
];

/** Extra photos of the gym floor (shown in settings). */
export const GYM_PHOTOS: { file: string; he: string }[] = [
  { file: 'dumbbells', he: 'משקולות יד' }, { file: 'kettlebells', he: 'קטלבלים' }, { file: 'adjustBench', he: 'ספסל בטן' },
  { file: 'treadmill', he: 'הליכון' }, { file: 'elliptical', he: 'אליפטיקל' }, { file: 'bike', he: 'אופניים' },
  { file: 'spin', he: 'אופני ספינינג' }, { file: 'climbmill', he: 'מטפס מדרגות' }, { file: 'rower', he: 'חתירה' },
];
