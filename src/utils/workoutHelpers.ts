import { SetUnit, WorkoutExercise, WorkoutSet, WorkoutSession } from '../types';

// Serie che contano: fatte e non di riscaldamento
export const isWorkSet = (s: WorkoutSet) => s.completed && !s.isWarmup;

// "8", "45 s", "20 min"
export function formatAmount(n: number, unit?: SetUnit): string {
  return unit === 'seconds' ? `${n} s` : unit === 'minutes' ? `${n} min` : String(n);
}

// "40 kg × 10", "15 rip.", "45 s"
export function formatSetLong(s: WorkoutSet, unit?: SetUnit): string {
  if (s.weight > 0) return `${formatKg(s.weight)} kg × ${formatAmount(s.reps, unit)}`;
  return unit && unit !== 'reps' ? formatAmount(s.reps, unit) : `${s.reps} rip.`;
}

// "40×10", "×15", "45 s"
export function formatSetShort(s: WorkoutSet, unit?: SetUnit): string {
  if (s.weight > 0) return `${formatKg(s.weight)}×${formatAmount(s.reps, unit)}`;
  return unit && unit !== 'reps' ? formatAmount(s.reps, unit) : `×${s.reps}`;
}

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
    const done = ex.sets.filter(isWorkSet);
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

// Le serie di riscaldamento fatte l'ultima volta che l'esercizio è stato fatto
export function getLastWarmups(sessions: WorkoutSession[], exerciseId: string, scope?: WorkoutScope): WorkoutSet[] {
  const last = getLastSessionFor(sessions, exerciseId, scope);
  const sess = last && sessions.find((s) => s.date === last.date && s.title === last.title);
  return sess
    ? sess.exercises.filter((ex) => ex.exerciseId === exerciseId).flatMap((ex) => ex.sets.filter((s) => s.completed && s.isWarmup))
    : [];
}

// --- Superserie: esercizi legati uno dopo l'altro ---

export function supersetGroup(exercises: WorkoutExercise[], index: number): WorkoutExercise[] {
  let from = index;
  let to = index;
  while (from > 0 && exercises[from - 1].supersetWithNext) from--;
  while (to < exercises.length - 1 && exercises[to].supersetWithNext) to++;
  return exercises.slice(from, to + 1);
}

// Dopo una serie si riposa solo quando tutti gli esercizi legati hanno fatto lo stesso giro
export function shouldRestAfter(exercises: WorkoutExercise[], exerciseId: string, setId: string): boolean {
  const index = exercises.findIndex((e) => e.id === exerciseId);
  if (index < 0) return true;
  const set = exercises[index].sets.find((s) => s.id === setId);
  if (!set || set.isWarmup) return true;
  const round = exercises[index].sets.filter((s) => !s.isWarmup).findIndex((s) => s.id === setId);
  return supersetGroup(exercises, index).every((ex) => {
    const other = ex.sets.filter((s) => !s.isWarmup)[round];
    return !other || other.completed;
  });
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
  est1RM: number; // 0 per corpo libero ed esercizi a tempo
  unit: SetUnit;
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
      .flatMap((ex) => ex.sets.filter(isWorkSet));
    const unit = sess.exercises.find((ex) => ex.exerciseId === exerciseId)?.unit ?? 'reps';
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
      volume: unit === 'reps' ? done.reduce((v, s) => v + s.weight * s.reps, 0) : 0,
      est1RM: unit === 'reps' ? Math.max(...done.map((s) => estimate1RM(s.weight, s.reps))) : 0,
      unit
    });
  }
  return out;
}

// La sessione migliore: prima il peso, poi ripetizioni o tempo
export function bestEntry(entries: ExerciseHistoryEntry[]): ExerciseHistoryEntry | null {
  return entries.reduce<ExerciseHistoryEntry | null>(
    (b, e) =>
      !b || e.maxWeight > b.maxWeight || (e.maxWeight === b.maxWeight && e.bestSet.reps > b.bestSet.reps) ? e : b,
    null
  );
}

// Record: più peso; senza pesi o a tempo, anche più ripetizioni (o secondi) a parità di peso
export function isRecordEntry(cur: ExerciseHistoryEntry, older: ExerciseHistoryEntry[]): boolean {
  const best = bestEntry(older);
  if (!best) return false;
  if (cur.maxWeight !== best.maxWeight) return cur.maxWeight > best.maxWeight;
  return (cur.maxWeight === 0 || cur.unit !== 'reps') && cur.bestSet.reps > best.bestSet.reps;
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
