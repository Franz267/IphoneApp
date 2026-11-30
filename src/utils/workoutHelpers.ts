import { WorkoutSet, WorkoutSession } from '../types';

// Le serie fatte l'ultima volta per un esercizio (gli allenamenti sono
// salvati dal più recente al più vecchio).
export function getLastPerformance(sessions: WorkoutSession[], exerciseId: string): WorkoutSet[] | null {
  for (const sess of sessions) {
    for (const ex of sess.exercises) {
      if (ex.exerciseId !== exerciseId) continue;
      const done = ex.sets.filter((s) => s.completed);
      if (done.length > 0) return done;
    }
  }
  return null;
}

export function formatSetsShort(sets: WorkoutSet[]): string {
  return sets.map((s) => `${formatKg(s.weight)}×${s.reps}`).join(' · ');
}

export function formatKg(kg: number): string {
  return Number.isInteger(kg) ? String(kg) : kg.toFixed(1).replace('.', ',');
}

export function newId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}
