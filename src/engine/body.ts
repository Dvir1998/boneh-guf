/** Body-measurement helpers. Pure — unit tested. */

export type MeasureKey = 'shoulders' | 'chest' | 'arm' | 'waist' | 'thigh';

export const MEASURE_HE: Record<MeasureKey, { he: string; how: string; goal: 'up' | 'down' }> = {
  shoulders: { he: 'כתפיים', how: 'סביב החלק הרחב ביותר של הכתפיים, ידיים רפויות', goal: 'up' },
  chest: { he: 'חזה', how: 'בגובה הפטמות, אחרי נשיפה רגילה', goal: 'up' },
  arm: { he: 'זרוע', how: 'היקף הזרוע הכפופה והמכווצת, בנקודה הרחבה', goal: 'up' },
  waist: { he: 'מותניים', how: 'בגובה הטבור, בלי להכניס בטן', goal: 'down' },
  thigh: { he: 'ירך', how: 'באמצע הירך, בעמידה', goal: 'up' },
};
export const MEASURE_KEYS = Object.keys(MEASURE_HE) as MeasureKey[];

export interface MeasureLike { date: string; shoulders?: number; chest?: number; arm?: number; waist?: number; thigh?: number }

/** Shoulders ÷ waist — the "V-taper" number. ~1.6 is the classic look of a wide back and narrow waist. */
export function vTaper(m: MeasureLike): number | null {
  return m.shoulders && m.waist ? Math.round((m.shoulders / m.waist) * 100) / 100 : null;
}

export function series(list: MeasureLike[], key: MeasureKey): { x: number; y: number }[] {
  return [...list].sort((a, b) => a.date.localeCompare(b.date))
    .filter((m) => typeof m[key] === 'number')
    .map((m) => ({ x: new Date(`${m.date}T12:00:00`).getTime(), y: m[key]! }));
}

/** Change from the first to the latest value of a measurement, in cm (null if <2 entries). */
export function change(list: MeasureLike[], key: MeasureKey): number | null {
  const s = series(list, key);
  return s.length < 2 ? null : Math.round((s[s.length - 1].y - s[0].y) * 10) / 10;
}
