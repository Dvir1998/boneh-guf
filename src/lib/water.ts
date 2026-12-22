import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../data/db';
import { GLASS_ML } from '../engine/nutrition';
import { nutritionDay } from '../engine/timing';

/** Glasses of water today, from the same counter the nutrition screen shows. */
export function useWaterToday(): number {
  return useLiveQuery(async () => (await db.water.get(nutritionDay()))?.ml ?? 0, []) ?? 0;
}

/** One glass more, on the food day (a glass after midnight counts for the night before, like food). Returns how to undo it. */
export async function addGlass(): Promise<{ ml: number; undo: () => Promise<void> }> {
  const date = nutritionDay();
  const before = (await db.water.get(date))?.ml ?? 0;
  const ml = before + GLASS_ML;
  await db.water.put({ date, ml });
  return { ml, undo: async () => { const now = (await db.water.get(date))?.ml ?? 0; await db.water.put({ date, ml: Math.max(0, now - GLASS_ML) }); } };
}

export const glassesHe = (ml: number) => {
  const n = Math.round(ml / GLASS_ML);
  return n === 1 ? 'כוס אחת' : `${n} כוסות`;
};
