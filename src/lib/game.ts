import { isWorkout } from '../engine/model';
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { db } from '../data/db';
import { vTaper } from '../engine/body';
import type { GameData } from '../engine/gamify';
import { dayKey, sum, waterTarget } from '../engine/nutrition';
import { useApp } from './store';
import { targetsFor } from './nutri';

/** Collects everything the XP / badges / challenges engine needs from the local database. */
export function useGameData(): GameData | null {
  const { profile, sessions } = useApp();
  const food = useLiveQuery(() => db.food.toArray(), []);
  const creatine = useLiveQuery(() => db.creatine.toArray(), []);
  const water = useLiveQuery(() => db.water.toArray(), []);
  const measures = useLiveQuery(() => db.measures.orderBy('date').toArray(), []);
  const photos = useLiveQuery(() => db.photos.toArray(), []);
  const weights = useLiveQuery(() => db.weights.toArray(), []);

  return useMemo(() => {
    if (!profile || !food || !creatine || !water || !measures || !photos || !weights) return null;
    const pTarget = targetsFor(profile).p;
    const byDay: Record<string, typeof food> = {};
    for (const e of food) (byDay[e.date] ??= []).push(e);
    const proteinDays = Object.entries(byDay).filter(([, es]) => sum(es.map((e) => e.macros)).p >= pTarget * 0.95).map(([d]) => d);
    const trained = new Set(sessions.filter(isWorkout).map((s) => dayKey(s.start)));
    const kgOn = (d: string) => [...weights].filter((w) => w.date <= d).sort((a, b) => b.date.localeCompare(a.date))[0]?.kg ?? profile.weightKg;
    const waterDays = water.filter((w) => w.ml >= waterTarget(kgOn(w.date), trained.has(w.date))).map((w) => w.date);
    const latest = measures[measures.length - 1];
    return {
      sessions,
      proteinDays,
      creatineDays: creatine.map((c) => c.date),
      waterDays,
      measureDays: measures.map((m) => m.date),
      photoDays: [...new Set(photos.map((p) => p.date))],
      taper: latest ? vTaper(latest) : null,
    };
  }, [profile, sessions, food, creatine, water, measures, photos, weights]);
}
