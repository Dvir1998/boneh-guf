import type { MachineId } from './types';

export const MACHINES: Record<MachineId, { he: string; photo?: string; sign?: boolean }> = {
  abBench: { he: 'ספסל בטן (שיפוע שלילי)', photo: 'adjustBench' },
  chestPress: { he: 'מכונת לחיצת חזה', sign: true },
  shoulderPress: { he: 'מכונת לחיצת כתפיים', sign: true },
  pecFly: { he: 'פרפר / כתף אחורית (Pec Fly · Rear Delt)', sign: true },
  latPulldown: { he: 'פולי עליון', sign: true },
  seatedRow: { he: 'חתירה בישיבה', sign: true },
  bicepsCurl: { he: 'מכונת יד קדמית', sign: true },
  legPress: { he: 'לחיצת רגליים', sign: true },
  legExtension: { he: 'פשיטת ברכיים', sign: true },
  legCurl: { he: 'כפיפת ברכיים בישיבה', sign: true },
  absCrunch: { he: 'מכונת בטן', sign: true },
  hipAbAd: { he: 'מקרב/מרחיק ירכיים', sign: true },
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

/** Photo of this exercise's machine at Studio Na'im: the whole machine, or (until one is taken) the name sign on it. */
export function gymPhotoFor(ex: { machine?: MachineId } | null | undefined, gymId: string | undefined): { src: string; sign: boolean; he: string } | null {
  if (!ex?.machine || gymId !== 'naim') return null;
  const m = MACHINES[ex.machine];
  if (m.photo) return { src: `./gym/${m.photo}.webp`, sign: false, he: m.he };
  if (m.sign) return { src: `./gym/sign-${ex.machine}.webp`, sign: true, he: m.he };
  return null;
}
