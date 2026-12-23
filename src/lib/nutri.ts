import { useLiveQuery } from 'dexie-react-hooks';
import { trackOnce } from './analytics';
import { FOODS, type FoodItem } from '../content/foods';
import { db, type FoodEntry, type MealId } from '../data/db';
import type { Profile } from '../engine/model';
import { energy, sum, targets, type Macros, type NutriProfile } from '../engine/nutrition';
import { uid } from './store';
import { getDayClock, mealAt, nutritionDay } from '../engine/timing';

export const MEALS: { id: MealId; he: string; icon: string }[] = [
  { id: 'breakfast', he: 'בוקר', icon: '☀️' },
  { id: 'lunch', he: 'צהריים', icon: '🌤️' },
  { id: 'dinner', he: 'ערב', icon: '🌙' },
  { id: 'snacks', he: 'נשנושים', icon: '🍎' },
];

/** Meal that fits the current hour — the default when adding food. */
export function mealNow(): MealId {
  const { wake, sleep } = getDayClock();
  return mealAt(Date.now(), wake, sleep);
}

export function nutriProfile(p: Profile): NutriProfile {
  return {
    sex: p.sex ?? 'male', age: p.age || 28, heightCm: p.heightCm, weightKg: p.weightKg,
    proteinPerKg: p.proteinPerKg ?? 2, kcalAdjust: p.kcalAdjust ?? 0, goal: p.goal ?? 'bulk',
    lifestyle: p.lifestyle ?? 'sitting', trainPerWeek: p.trainDays?.length || p.trainPerWeek || 3,
  };
}

export const targetsFor = (p: Profile) => targets(nutriProfile(p));
export const energyFor = (p: Profile) => energy(nutriProfile(p));

export function useDay(date: string) {
  const entries = useLiveQuery(() => db.food.where('date').equals(date).sortBy('at'), [date]) ?? [];
  const creatine = useLiveQuery(() => db.creatine.get(date), [date]);
  const total: Macros = sum(entries.map((e) => e.macros));
  return { entries, total, creatine };
}

export function useAllFoods(): FoodItem[] {
  const mine = useLiveQuery(() => db.myFoods.toArray(), []) ?? [];
  return [...mine, ...FOODS];
}

export async function addEntry(e: Omit<FoodEntry, 'id' | 'at'> & { at?: number }): Promise<FoodEntry> {
  trackOnce('food-log'); // phones that log food, once a day
  const entry: FoodEntry = { ...e, id: uid(), at: e.at ?? Date.now() };
  if (!entry.alc) delete entry.alc;
  await db.food.put(entry);
  return entry;
}

export async function toggleCreatine(date: string, g: number) {
  const cur = await db.creatine.get(date);
  if (cur) await db.creatine.delete(date); else await db.creatine.put({ date, g });
}

/** Today's food day — after midnight it is still last night until the user's cutoff. */
export const today = () => nutritionDay();

export const r0 = (x: number) => Math.round(x);
export const r1 = (x: number) => Math.round(x * 10) / 10;
