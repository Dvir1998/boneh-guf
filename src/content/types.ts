export type MuscleId =
  | 'chest' | 'frontDelt' | 'sideDelt' | 'rearDelt' | 'lats' | 'upperBack'
  | 'biceps' | 'triceps' | 'forearms' | 'abs' | 'quads' | 'hamstrings' | 'glutes' | 'calves';

export type Equip =
  | 'dumbbells' | 'pullupBar' | 'bodyweight' | 'bench' | 'chair'
  | 'barbell' | 'machine' | 'cable' | 'bands';

export type Place = 'home' | 'gym';

export interface Exercise {
  id: string;
  he: string;
  en: string;
  primary: MuscleId[];
  secondary: MuscleId[];
  /** All of these are needed to perform the exercise. */
  equip: Equip[];
  places: Place[];
  kind: 'compound' | 'isolation';
  /** 'weight' = log kg × reps; 'reps' = bodyweight reps (optional added kg). */
  track: 'weight' | 'reps';
  repRange: [number, number];
  steps: string[];
  mistakes: string[];
  /** Image base name in /ex/ (…-0.webp, …-1.webp). */
  img?: string;
  /** Id of the harder variation to move to when this one is maxed out. */
  harder?: string;
}

export interface MuscleInfo {
  he: string;
  big: boolean;
  weekly: [number, number];
  priority: number;
}
