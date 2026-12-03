import type { MuscleId } from './types';

export type Region = 'legs' | 'upper' | 'arms';
export const REGION_HE: Record<Region, string> = { legs: 'רגליים', upper: 'חזה, גב וכתפיים', arms: 'ידיים' };

export const regionOf = (m: MuscleId): Region =>
  (['quads', 'hamstrings', 'glutes', 'adductors', 'calves'] as MuscleId[]).includes(m) ? 'legs'
    : (['biceps', 'triceps', 'forearms'] as MuscleId[]).includes(m) ? 'arms' : 'upper';

/** Gentle static stretches after training or on rest days. 30–45 s each side, no bouncing, no pain. */
export const STRETCHES: Record<Region, { he: string; how: string; sec: number }[]> = {
  legs: [
    { he: 'ירך קדמית בעמידה', how: 'אחוז בקרסול מאחור, ברכיים צמודות, אגן מעט קדימה.', sec: 40 },
    { he: 'ירך אחורית בישיבה', how: 'רגל אחת ישרה קדימה, גב ישר, מתכופף מהירך לכיוון כף הרגל.', sec: 40 },
    { he: 'ישבן — "ארבע"', how: 'בשכיבה, קרסול על הברך הנגדית, מושך את הירך אל החזה.', sec: 40 },
    { he: 'תאומים על קיר', how: 'ידיים על הקיר, רגל אחורית ישרה, עקב צמוד לרצפה.', sec: 30 },
    { he: 'מקרבי ירך — פרפר', how: 'בישיבה, כפות רגליים צמודות, ברכיים נופלות לצדדים, מרפקים לוחצים בעדינות.', sec: 40 },
    { he: 'מכופף ירך בכריעה', how: 'ברך אחת על הרצפה, מעביר משקל קדימה עד מתיחה בקדמת הירך.', sec: 40 },
  ],
  upper: [
    { he: 'חזה במשקוף', how: 'אמה על המשקוף בגובה הכתף, צעד קטן קדימה.', sec: 40 },
    { he: 'גב רחב — ילד', how: 'ישיבה על העקבים, ידיים ישרות קדימה על הרצפה, נושם עמוק.', sec: 45 },
    { he: 'כתף אחורית', how: 'יד ישרה על פני החזה, היד השנייה מקרבת אותה.', sec: 30 },
    { he: 'חתול–פרה', how: 'על ארבע, מקמר ומקשת את הגב לאט עם הנשימה.', sec: 45 },
    { he: 'צוואר וטרפז', how: 'מטה את הראש הצידה, יד נגדית מושטת למטה.', sec: 30 },
  ],
  arms: [
    { he: 'יד אחורית מעל הראש', how: 'מרפק מעל הראש, היד השנייה דוחפת אותו בעדינות.', sec: 30 },
    { he: 'יד קדמית על הקיר', how: 'כף יד על הקיר, אצבעות אחורה, מסובב את הגוף החוצה.', sec: 30 },
    { he: 'אמות', how: 'יד ישרה, כף יד למעלה, היד השנייה מושכת את האצבעות למטה.', sec: 30 },
    { he: 'כתף אחורית', how: 'יד ישרה על פני החזה, היד השנייה מקרבת אותה.', sec: 30 },
  ],
};
