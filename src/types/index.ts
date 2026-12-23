export type MuscleCategory = 
  | 'petto' 
  | 'schiena' 
  | 'gambe' 
  | 'spalle' 
  | 'braccia' 
  | 'addome' 
  | 'cardio' 
  | 'altro';

// Cosa si conta in una serie. Il numero sta sempre in WorkoutSet.reps:
// ripetizioni, secondi (plank) o minuti (cardio). Assente = ripetizioni.
export type SetUnit = 'reps' | 'seconds' | 'minutes';

export interface ExerciseDefinition {
  id: string;
  name: string;
  category: MuscleCategory;
  defaultRestSeconds?: number;
  note?: string; // appunto personale, es. "sedile al 4, presa stretta"
  unit?: SetUnit;
  increment?: number; // kg da aggiungere quando chiudi tutte le serie (assente = 2,5)
}

export interface WorkoutSet {
  id: string;
  setNumber: number;
  weight: number; // in kg
  reps: number;
  completed: boolean;
  rpe?: number; // 1 to 10
  isWarmup?: boolean;
}

export interface WorkoutExercise {
  id: string;
  exerciseId: string;
  name: string;
  category: MuscleCategory;
  sets: WorkoutSet[];
  notes?: string;
  unit?: SetUnit; // copiata dalla libreria, e aggiornata se lì cambia
  supersetWithNext?: boolean; // superserie: niente recupero prima del prossimo esercizio
  targetReps?: string; // dalla scheda, es. "8-10": serve per il consiglio di progressione
}

export interface WorkoutSession {
  id: string;
  date: string; // ISO string or YYYY-MM-DD
  title: string;
  routineId?: string; // la scheda da cui è partito (assente negli allenamenti liberi e in quelli vecchi)
  startTime: number; // timestamp
  endTime?: number;
  durationSeconds: number;
  exercises: WorkoutExercise[];
  notes?: string;
  totalVolumeKg: number;
  completed: boolean;
}

export interface RoutineExercise {
  exerciseId: string;
  targetSets: number;
  targetReps: string; // e.g. "8-10" or "10"
  targetWeight?: number;
  supersetWithNext?: boolean;
}

export interface WorkoutRoutine {
  id: string;
  name: string;
  description?: string;
  category?: string;
  exercises: RoutineExercise[];
}

// Nutrition
export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface FoodItem {
  id: string;
  name: string;
  portion: string; // e.g. "150g" or "1 piatto"
  calories: number; // kcal
  protein: number; // grams
  carbs: number; // grams
  fat: number; // grams
}

export interface DailyDietLog {
  date: string; // YYYY-MM-DD
  meals: {
    breakfast: FoodItem[];
    lunch: FoodItem[];
    dinner: FoodItem[];
    snack: FoodItem[];
  };
  waterMl: number;
  notes?: string;
}

export interface SavedFood {
  id: string;
  name: string;
  defaultPortion: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  category?: string;
}

// User Profile & Settings
export interface UserProfile {
  name: string;
  targetCalories: number;
  targetProtein: number;
  targetCarbs: number;
  targetFat: number;
  targetWaterMl: number;
  defaultRestSeconds: number;
  soundEnabled: boolean;
  currentWeightKg?: number;
}

export interface WeightRecord {
  date: string; // YYYY-MM-DD
  weightKg: number;
}

export interface FullAppDataBackup {
  version: number;
  exportedAt: string;
  profile: UserProfile;
  routines: WorkoutRoutine[];
  exercises: ExerciseDefinition[];
  workoutSessions: WorkoutSession[];
  activeWorkout: WorkoutSession | null;
  dietLogs: Record<string, DailyDietLog>;
  savedFoods: SavedFood[];
  weightRecords: WeightRecord[];
  // Assenti nei backup fatti prima di dicembre 2026
  removedExercises?: string[];
  owner?: 'franz' | 'altro' | null;
}
