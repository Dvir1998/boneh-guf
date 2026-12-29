import type { Equip, MachineId, Place } from '../content/types';
export type { Place };
import type { Goal } from './nutrition';

export interface Profile {
  name: string;
  age: number;
  heightCm: number;
  weightKg: number;
  experience: 'beginner' | 'intermediate' | 'advanced';
  homeEquip: Equip[];
  /** Dumbbell weights owned at home, kg per hand. */
  dumbbells: number[];
  gymEquip: Equip[];
  /** Starting numbers the user entered in onboarding, per exercise id. */
  known: Record<string, { weight?: number; reps: number }>;
  favorites: string[];
  restSec: { compound: number; isolation: number };
  /** Nutrition settings (optional for profiles created before stage 2). */
  sex?: 'male' | 'female';
  proteinPerKg?: number;
  kcalAdjust?: number;
  creatineG?: number;
  lastCheckin?: number;
  /** Which gym the user trains at; null/undefined machines = generic full gym. */
  gymId?: string;
  gymMachines?: MachineId[] | null;
  /** Preset machines as of the last sync (to add newly added machines once). */
  gymPresetSeen?: MachineId[];
  /** Pair exercises into supersets to save time. */
  supersets?: boolean;
  /** Hebrew voice coach during workouts. */
  voice?: boolean;
  /** Body goal — drives calorie targets and the weekly check-in. Default bulk. */
  goal?: Goal;
  /** Daily life outside training — drives the activity level of the calorie target. */
  lifestyle?: import('./nutrition').Lifestyle;
  /** Rough training sessions a week (used until specific training days are chosen). */
  trainPerWeek?: number;
  /** Optional target body weight in kg. */
  targetKg?: number;
  /** Personal notes per exercise id (seat height, grip, pin…). */
  notes?: Record<string, string>;
  /** Weekdays (0=Sunday) the user plans to train — for the week view and reminders. */
  trainDays?: number[];
  /** Equipment planned per training weekday; a day without an entry asks every time. */
  dayPlace?: Partial<Record<number, Place>>;
  /** Reminder times "HH:MM". */
  remindAt?: { workout?: string; creatine?: string };
  /** Profile picture: small JPEG data URL, or "av:<id>" for a built-in avatar. */
  avatar?: string;
  /** Animated coach shown during workouts. Default follows sex. */
  coach?: import('../content/coaches').CoachId;
  /** Workout screen layout: big focus mode (default) or the classic list. */
  workoutView?: 'focus' | 'list';
  /** Usual wake-up and bedtime "HH:MM" — when the food day ends and which meal is when. */
  wakeAt?: string;
  sleepAt?: string;
  /** "My 90-day process" — aim, focus areas, track, milestones, weekly check-ins. */
  plan?: import('./plan').Plan;
  /** The person's own training program (typed in or pasted), run instead of the built workouts when active. */
  program?: import('./program').Program;
}

export interface SetLog {
  weight?: number;
  reps: number;
  done: boolean;
  /** Reps in reserve bucket from the quick question: 1 = 0–1, 2 = 2–3, 4 = 4+. */
  rir?: 1 | 2 | 4;
}

export interface SessionExercise {
  exerciseId: string;
  sets: SetLog[];
  /** What the engine suggested for this exercise when the workout was built. */
  target?: Target;
  /** The amount was filled in by the app, not reported: counts for muscles, never for records or targets. */
  est?: boolean;
  /** Superset group — exercises sharing a number alternate sets. */
  group?: number;
  /** The person's own rep range (from their program), instead of the exercise's default. */
  range?: [number, number];
}

export interface Session {
  id: string;
  start: number;
  end?: number;
  place: Place;
  light?: boolean;
  /** Free movement logged after the fact ("זזתי היום"), one per day — not a planned workout. */
  loose?: boolean;
  /** Rest override for quick workouts (seconds). */
  restSec?: number;
  exercises: SessionExercise[];
  /** Index of the day in the person's own program, when the workout came from it. */
  programDay?: number;
}

export const doneSets = (s: Session) => s.exercises.reduce((a, e) => a + e.sets.filter((x) => x.done).length, 0);

/** From this many sets, a day of free movement is as much work as a short built workout, and counts as one. */
export const LOOSE_FULL = 6;

/** Does this session count as a workout? Free movement below the bar still counts for muscles, sets and the move streak. */
export const isWorkout = (s: Session) => { const n = doneSets(s); return n > 0 && (!s.loose || n >= LOOSE_FULL); };

export interface Target {
  weight?: number;
  reps: number;
  note?: string;
}

export interface PlanItem {
  exerciseId: string;
  sets: number;
  target: Target;
  group?: number;
  range?: [number, number];
}

export interface Plan {
  focus: { muscle: string; reason: string }[];
  items: PlanItem[];
  light?: boolean;
  note?: string;
  warmup?: string;
  /** Quick workout (≤15 min): fixed short rest between sets, in seconds. */
  quickRest?: number;
  /** From the person's own program: which day, and its name. */
  programDay?: number;
  programName?: string;
}

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
