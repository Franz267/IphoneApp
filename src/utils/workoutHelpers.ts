import { WorkoutSet, WorkoutSession } from '../types';

// Le serie fatte l'ultima volta per un esercizio (gli allenamenti sono
// salvati dal più recente al più vecchio).
// Se l'allenamento viene da una scheda, prima si cerca nelle volte precedenti
// di QUELLA scheda; solo se lì l'esercizio non c'è mai stato si guarda altrove.
export interface WorkoutScope {
  routineId?: string;
  title?: string;
}

export function getLastPerformance(sessions: WorkoutSession[], exerciseId: string, scope?: WorkoutScope): WorkoutSet[] | null {
  return getLastSessionFor(sessions, exerciseId, scope)?.sets ?? null;
}

export function isSameRoutine(sess: WorkoutSession, scope: WorkoutScope): boolean {
  if (!scope.routineId) return false;
  if (sess.routineId) return sess.routineId === scope.routineId;
  // Allenamenti salvati prima che ci fosse routineId: si riconoscono dal nome della scheda
  return !!scope.title && sess.title === scope.title;
}

function doneSetsIn(sess: WorkoutSession, exerciseId: string): WorkoutSet[] | null {
  for (const ex of sess.exercises) {
    if (ex.exerciseId !== exerciseId) continue;
    const done = ex.sets.filter((s) => s.completed);
    if (done.length > 0) return done;
  }
  return null;
}

// Con la data e il nome di quell'allenamento (per "Ultima volta in questa scheda · 28 nov")
export function getLastSessionFor(
  sessions: WorkoutSession[],
  exerciseId: string,
  scope?: WorkoutScope
): { date: string; title: string; sets: WorkoutSet[]; sameRoutine: boolean } | null {
  if (scope?.routineId) {
    for (const sess of sessions) {
      if (!isSameRoutine(sess, scope)) continue;
      const done = doneSetsIn(sess, exerciseId);
      if (done) return { date: sess.date, title: sess.title, sets: done, sameRoutine: true };
    }
  }
  for (const sess of sessions) {
    const done = doneSetsIn(sess, exerciseId);
    if (done) return { date: sess.date, title: sess.title, sets: done, sameRoutine: false };
  }
  return null;
}

export function formatSetsShort(sets: WorkoutSet[]): string {
  return sets.map((s) => `${formatKg(s.weight)}×${s.reps}`).join(' · ');
}

export function formatKg(kg: number): string {
  // Due decimali: con i dischi da 1,25 kg si arriva a 61,25 (prima diventava 61,3)
  return String(Math.round(kg * 100) / 100).replace('.', ',');
}

export function newId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}

// --- Storico di un esercizio ---

export interface ExerciseHistoryEntry {
  sessionId: string;
  date: string;
  sets: WorkoutSet[]; // solo le serie fatte
  maxWeight: number;
  bestSet: WorkoutSet;
  volume: number;
  est1RM: number;
}

// Massimale stimato (formula di Epley), arrotondato a 0,5 kg
export function estimate1RM(weight: number, reps: number): number {
  if (weight <= 0 || reps <= 0) return 0;
  const v = reps === 1 ? weight : weight * (1 + reps / 30);
  return Math.round(v * 2) / 2;
}

// Dal più recente al più vecchio
export function getExerciseHistory(sessions: WorkoutSession[], exerciseId: string): ExerciseHistoryEntry[] {
  const out: ExerciseHistoryEntry[] = [];
  for (const sess of sessions) {
    const done = sess.exercises
      .filter((ex) => ex.exerciseId === exerciseId)
      .flatMap((ex) => ex.sets.filter((s) => s.completed));
    if (done.length === 0) continue;
    const bestSet = done.reduce((b, s) =>
      s.weight > b.weight || (s.weight === b.weight && s.reps > b.reps) ? s : b
    );
    out.push({
      sessionId: sess.id,
      date: sess.date,
      sets: done,
      maxWeight: bestSet.weight,
      bestSet,
      volume: done.reduce((v, s) => v + s.weight * s.reps, 0),
      est1RM: Math.max(...done.map((s) => estimate1RM(s.weight, s.reps)))
    });
  }
  return out;
}

// Confronto con la volta precedente (per lo storico): prima il peso massimo,
// a parità di peso le ripetizioni della serie migliore.
export function compareEntries(cur: ExerciseHistoryEntry, prev: ExerciseHistoryEntry | undefined):
  | { kind: 'first' }
  | { kind: 'weight' | 'reps'; diff: number }
  | { kind: 'same' } {
  if (!prev) return { kind: 'first' };
  const dw = Math.round((cur.maxWeight - prev.maxWeight) * 100) / 100;
  if (dw !== 0) return { kind: 'weight', diff: dw };
  const dr = cur.bestSet.reps - prev.bestSet.reps;
  if (dr !== 0) return { kind: 'reps', diff: dr };
  return { kind: 'same' };
}

// "8-10" -> 10, "12" -> 12, "45-60\"" -> 60
export function topOfRange(targetReps?: string): number | null {
  if (!targetReps) return null;
  const nums = targetReps.match(/\d+/g);
  if (!nums) return null;
  return Math.max(...nums.map((n) => parseInt(n, 10)));
}

// Regola del PDF: se l'ultima volta hai chiuso tutte le serie in cima al
// range, questa volta aumenta il carico.
export function shouldIncreaseWeight(last: WorkoutSet[] | null, targetReps?: string, targetSets?: number): boolean {
  const top = topOfRange(targetReps);
  if (!last || !top || last.length === 0) return false;
  if (targetSets && last.length < targetSets) return false;
  const w = last[0].weight;
  return w > 0 && last.every((s) => s.reps >= top && s.weight >= w);
}

export function formatSignedKg(diff: number): string {
  return `${diff > 0 ? '+' : '−'}${formatKg(Math.abs(diff))} kg`;
}

export function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
}
