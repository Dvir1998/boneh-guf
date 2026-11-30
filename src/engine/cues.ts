/** Hebrew phrases for the voice coach. Pure text — the browser speaks them. */

const kg = (w: number) => (Number.isInteger(w) ? String(w) : w.toFixed(1).replace(/\.0$/, ''));

export function setCue(name: string, setNo: number, t: { weight?: number; reps: number }, track: 'weight' | 'reps'): string {
  const load = track === 'weight' && t.weight !== undefined ? `${kg(t.weight)} קילו, ` : '';
  return `סט ${setNo} של ${name}. ${load}${t.reps} חזרות.`;
}

export function restCue(sec: number, nextName?: string): string {
  const time = sec >= 60 && sec % 60 === 0 ? `${sec / 60 === 1 ? 'דקה' : `${sec / 60} דקות`}` : `${sec} שניות`;
  return `מנוחה של ${time}.${nextName ? ` הבא: ${nextName}.` : ''}`;
}

export const supersetCue = (name: string) => `סופרסט! עכשיו ${name}.`;
export const tenLeftCue = 'עוד עשר שניות.';
export const goCue = (name: string) => `יאללה! ${name}.`;
export const lastSetCue = 'סט אחרון, תן הכל!';
export const doneCue = (sets: number) => `כל הכבוד! סיימת ${sets} סטים. לך לאכול חלבון.`;
