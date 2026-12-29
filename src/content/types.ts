export type MuscleId =
  | 'chest' | 'frontDelt' | 'sideDelt' | 'rearDelt' | 'lats' | 'upperBack'
  | 'biceps' | 'triceps' | 'forearms' | 'abs' | 'quads' | 'hamstrings' | 'glutes' | 'adductors' | 'calves';

export type Equip =
  | 'dumbbells' | 'pullupBar' | 'bodyweight' | 'bench' | 'chair'
  | 'barbell' | 'machine' | 'cable' | 'bands' | 'kettlebell'
  | 'jumpRope' | 'abWheel' | 'dipBars' | 'trx';

/** A specific gym station. Exercises that need one are only offered where that station exists. */
export type MachineId =
  | 'abBench'
  | 'chestPress' | 'shoulderPress' | 'pecFly' | 'latPulldown' | 'seatedRow' | 'bicepsCurl'
  | 'legPress' | 'legExtension' | 'legCurl' | 'absCrunch' | 'hipAbAd' | 'assistedChinDip'
  | 'smith' | 'functionalTrainer' | 'backExtension' | 'preacherBench' | 'benchStation'
  | 'inclineStation' | 'squatRack' | 'powerTower'
  // common elsewhere, not at Studio Na'im
  | 'hackSquat' | 'lateralMachine' | 'calfMachine' | 'seatedCalf' | 'chestSupportedRow';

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
  /** Specific station required at the gym. */
  machine?: MachineId;
  /** Assisted machine: more weight = easier, so progression lowers the weight. */
  assist?: boolean;
  /** Held for time: `reps` in the log are seconds (plank, dead hang). */
  hold?: boolean;
  /** Can be logged as free movement, but never picked for a built workout or shown in the library. */
  logOnly?: boolean;
  /** YouTube video id for an embedded demo. */
  video?: string;
}

export interface MuscleInfo {
  he: string;
  big: boolean;
  weekly: [number, number];
  priority: number;
}
