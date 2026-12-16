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

/** Where free-weight work happens at Studio Na'im (no machine of its own): the first matching equipment wins. */
const NAIM_SPOTS: { equip: string; photo: string; he: string }[] = [
  { equip: 'pullupBar', photo: 'powerTower', he: 'מגדל מתח ומקבילים' },
  { equip: 'kettlebell', photo: 'kettlebells', he: 'פינת הקטלבלים' },
  { equip: 'bench', photo: 'adjustBench', he: 'ספסל מתכוונן + משקולות יד' },
  { equip: 'chair', photo: 'adjustBench', he: 'ספסל מתכוונן + משקולות יד' },
  { equip: 'dumbbells', photo: 'dumbbells', he: 'מתלה משקולות היד' },
];

/** Name of the place to go to in the gym for this exercise (any gym), or null for floor work. */
export function stationFor(ex: { machine?: MachineId; equip?: string[] } | null | undefined, gymId: string | undefined): string | null {
  if (!ex) return null;
  if (ex.machine) return MACHINES[ex.machine].he;
  if (gymId === 'naim') return NAIM_SPOTS.find((s) => ex.equip?.includes(s.equip))?.he ?? null;
  return null;
}

/** Photo of where to go at Studio Na'im: the whole machine, its name sign (until a photo is taken), or the free-weight area. */
export function gymPhotoFor(ex: { machine?: MachineId; equip?: string[] } | null | undefined, gymId: string | undefined): { src: string; sign: boolean; he: string } | null {
  if (!ex || gymId !== 'naim') return null;
  if (!ex.machine) {
    const spot = NAIM_SPOTS.find((s) => ex.equip?.includes(s.equip));
    return spot ? { src: `./gym/${spot.photo}.webp`, sign: false, he: spot.he } : null;
  }
  const m = MACHINES[ex.machine];
  if (m.photo) return { src: `./gym/${m.photo}.webp`, sign: false, he: m.he };
  if (m.sign) return { src: `./gym/sign-${ex.machine}.webp`, sign: true, he: m.he };
  return null;
}
