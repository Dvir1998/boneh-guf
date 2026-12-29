import { trackScreen, track } from './analytics';
import { syncGymPreset } from './gym';
import { setDayClock } from '../engine/timing';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { EX_BY_ID } from '../content/exercises';
import type { Place } from '../content/types';
import * as data from '../data/db';
import { historyFor } from '../engine/generator';
import type { Plan, Profile, Session } from '../engine/model';
import { bestE1rm } from '../engine/progression';
import { cardioKcal } from '../engine/cardio';
import { measureSteps } from './steps';
import { addLoose, toExercises, type ActItem, type MoveItem } from '../engine/moves';
import { dayKey } from '../engine/nutrition';

export type Tab = 'today' | 'workout' | 'library' | 'nutrition' | 'progress' | 'settings' | 'plan';

export interface FinishSummary {
  session: Session;
  sets: number;
  volume: number;
  minutes: number;
  prs: { exerciseId: string; value: number }[];
}

interface AppState {
  ready: boolean;
  profile: Profile | null;
  sessions: Session[];
  active: Session | null;
  tab: Tab;
  setTab: (t: Tab) => void;
  exerciseOpen: string | null;
  openExercise: (id: string | null) => void;
  saveProfile: (p: Profile) => Promise<void>;
  startWorkout: (plan: Plan, place: Place) => Promise<void>;
  updateActive: (s: Session) => Promise<void>;
  finishWorkout: () => Promise<FinishSummary | null>;
  discardWorkout: () => Promise<void>;
  removeSession: (id: string) => Promise<void>;
  /** Save free movement ("זזתי היום"): sets join that day's loose session, activities and steps go to the cardio log. */
  logMoves: (m: { at: number; moves: MoveItem[]; acts: ActItem[]; steps?: number }) => Promise<Session | null>;
  /** Save edits to a finished workout (fix a typo in weight/reps, remove a set). */
  updateSession: (s: Session) => Promise<void>;
  reload: () => Promise<void>;
}

const Ctx = createContext<AppState | null>(null);

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [active, setActive] = useState<Session | null>(null);
  const [tab, setTabState] = useState<Tab>('today');
  const [exerciseOpen, openExercise] = useState<string | null>(null);

  // the food day ends at the user's bedtime, not at midnight — set before any screen asks what "today" is
  setDayClock(profile?.wakeAt, profile?.sleepAt);

  const reload = useCallback(async () => {
    const [p0, s, a] = await Promise.all([data.getProfile(), data.listSessions(), data.getActive()]);
    const synced = p0 ? syncGymPreset(p0) : null;
    if (synced) await data.saveProfile(synced);
    const p = synced ?? p0;
    setProfile(p);
    setSessions(s);
    setActive(a);
    // Reopened the app in the middle of a workout → go straight back to it.
    setTabState((t) => (a && t === 'today' ? 'workout' : t));
    setReady(true);
  }, []);

  useEffect(() => {
    reload();
    data.requestPersistence();
  }, [reload]);

  const setTab = (t: Tab) => {
    trackScreen(t);
    setTabState(t);
    window.scrollTo({ top: 0 });
  };

  const value: AppState = {
    ready, profile, sessions, active, tab, setTab, exerciseOpen, openExercise, reload,
    async saveProfile(p) {
      await data.saveProfile(p);
      setProfile(p);
    },
    async startWorkout(plan, place) {
      const s: Session = {
        id: uid(), start: Date.now(), place, light: plan.light, restSec: plan.quickRest, programDay: plan.programDay,
        exercises: plan.items.map((it) => ({
          exerciseId: it.exerciseId,
          target: it.target,
          group: it.group,
          range: it.range,
          sets: Array.from({ length: it.sets }, () => ({ weight: it.target.weight, reps: it.target.reps, done: false })),
        })),
      };
      await data.saveActive(s);
      setActive(s);
      setTab('workout');
      track('workout-start');
      if (plan.quickRest) track('quick-workout');
    },
    async updateActive(s) {
      setActive(s);
      await data.saveActive(s);
    },
    async finishWorkout() {
      if (!active) return null;
      const exercises = active.exercises
        .map((e) => ({ ...e, sets: e.sets.filter((x) => x.done) }))
        .filter((e) => e.sets.length);
      if (!exercises.length) return null;
      const session: Session = { ...active, exercises, end: Date.now() };
      const prs = exercises.flatMap((e) => {
        const exd = EX_BY_ID[e.exerciseId];
        const prev = historyFor(sessions, e.exerciseId).map((h) => bestE1rm(h, exd));
        const now = bestE1rm(e.sets, exd);
        return prev.length && now > Math.max(...prev) ? [{ exerciseId: e.exerciseId, value: now }] : [];
      });
      await data.saveSession(session);
      await data.clearActive();
      setSessions((x) => [...x, session]);
      setActive(null);
      track('workout-finish');
      const sets = exercises.reduce((a, e) => a + e.sets.length, 0);
      const volume = exercises.reduce((a, e) => a + e.sets.reduce((b, x) => b + Math.max(0, x.weight ?? 0) * x.reps, 0), 0);
      return { session, sets, volume, prs, minutes: Math.max(1, Math.round((session.end! - session.start) / 60000)) };
    },
    async discardWorkout() {
      await data.clearActive();
      setActive(null);
      setTab('today');
    },
    async removeSession(id) {
      await data.deleteSession(id);
      setSessions((x) => x.filter((s) => s.id !== id));
    },
    async logMoves({ at, moves, acts, steps }) {
      const date = dayKey(at);
      const kg = profile?.weightKg ?? 70;
      const exercises = toExercises(moves);
      let session: Session | null = null;
      if (exercises.length) {
        session = addLoose(sessions, at, exercises, uid());
        const saved = session;
        await data.saveSession(saved);
        setSessions((x) => [...x.filter((y) => y.id !== saved.id), saved].sort((a, b) => a.start - b.start));
      }
      for (const a of acts) if (a.minutes > 0) await data.db.cardio.put({ id: uid(), date, at, kind: a.kind, minutes: a.minutes, level: a.level, kcal: cardioKcal(a.kind, a.level, a.minutes, kg) });
      await measureSteps(date, kg, steps, at);
      track('move-log');
      return session;
    },
    async updateSession(s) {
      const clean = { ...s, exercises: s.exercises.filter((e) => e.sets.length > 0) };
      if (!clean.exercises.length) { await data.deleteSession(s.id); setSessions((x) => x.filter((y) => y.id !== s.id)); return; }
      await data.saveSession(clean);
      setSessions((x) => x.map((y) => (y.id === s.id ? clean : y)));
    },
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp outside provider');
  return c;
}

export const exName = (id: string) => EX_BY_ID[id]?.he ?? id;

export function fmtDate(t: number, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'numeric' }) {
  return new Date(t).toLocaleDateString('he-IL', opts);
}

export const fmtKg = (w?: number) => (w === undefined ? '' : Number.isInteger(w) ? String(w) : w.toFixed(1).replace(/\.0$/, ''));
