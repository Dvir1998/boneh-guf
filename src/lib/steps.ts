import { db } from '../data/db';
import { ON_FOOT, stepsActivity } from '../engine/cardio';

/** Keeps the one-per-day step entry honest: walks already logged that day come off it. Call after any change to that day's log. */
export async function measureSteps(date: string, weightKg: number, steps?: number, at = Date.now()) {
  const day = await db.cardio.where('date').equals(date).toArray();
  const old = day.find((c) => c.steps !== undefined);
  const total = steps ?? old?.steps;
  if (total === undefined) return;
  const walked = day.filter((c) => c.steps === undefined && ON_FOOT.has(c.kind)).reduce((a, c) => a + c.minutes, 0);
  await db.cardio.put({ id: `steps-${date}`, date, at: old?.at ?? at, kind: 'walk', level: 1, steps: total, ...stepsActivity(total, weightKg, walked) });
}
