import { useLiveQuery } from 'dexie-react-hooks';
import { FOODS, type FoodItem } from '../content/foods';
import { db, type FoodEntry, type MealId } from '../data/db';
import type { Profile } from '../engine/model';
import { dayKey, energy, sum, targets, type Macros, type NutriProfile } from '../engine/nutrition';
import { uid } from './store';

export const MEALS: { id: MealId; he: string; icon: string }[] = [
  { id: 'breakfast', he: 'בוקר', icon: '☀️' },
  { id: 'lunch', he: 'צהריים', icon: '🌤️' },
  { id: 'dinner', he: 'ערב', icon: '🌙' },
  { id: 'snacks', he: 'נשנושים', icon: '🍎' },
];

/** Meal that fits the current hour — the default when adding food. */
export function mealNow(): MealId {
  const h = new Date().getHours();
  return h < 11 ? 'breakfast' : h < 16 ? 'lunch' : h < 21 ? 'dinner' : 'snacks';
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

export async function addEntry(e: Omit<FoodEntry, 'id' | 'at'>) {
  await db.food.put({ ...e, id: uid(), at: Date.now() });
}

export async function toggleCreatine(date: string, g: number) {
  const cur = await db.creatine.get(date);
  if (cur) await db.creatine.delete(date); else await db.creatine.put({ date, g });
}

export const today = () => dayKey();

export const r0 = (x: number) => Math.round(x);
export const r1 = (x: number) => Math.round(x * 10) / 10;
