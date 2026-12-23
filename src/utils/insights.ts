import { MuscleCategory, SetUnit, WorkoutRoutine, WorkoutSession } from '../types';
import { localDateStr, parseLocalDate, shiftLocalDate } from './date';
import { bestEntry, getExerciseHistory, isRecordEntry, isSameRoutine, isWorkSet } from './workoutHelpers';

// Riepiloghi calcolati dallo storico: settimana, prossima scheda, record.
// Non salvano niente: si ricavano ogni volta dagli allenamenti fatti.

const dayOf = (sess: WorkoutSession) => localDateStr(new Date(sess.date));

// Lunedì della settimana di quel giorno
function mondayOf(dateStr: string): string {
  const weekday = (parseLocalDate(dateStr).getDay() + 6) % 7; // lunedì = 0
  return shiftLocalDate(dateStr, -weekday);
}

export interface WeekOverview {
  days: { date: string; trained: boolean; isToday: boolean }[]; // da lunedì a domenica
  count: number; // allenamenti di questa settimana
  streak: number; // settimane di fila con almeno un allenamento
}

export function getWeekOverview(sessions: WorkoutSession[], today: string = localDateStr()): WeekOverview {
  const trainedDays = new Set(sessions.map(dayOf));
  const trainedWeeks = new Set([...trainedDays].map(mondayOf));
  const monday = mondayOf(today);

  const days = Array.from({ length: 7 }, (_, i) => {
    const date = shiftLocalDate(monday, i);
    return { date, trained: trainedDays.has(date), isToday: date === today };
  });

  // La settimana in corso senza allenamenti non azzera la serie: c'è ancora tempo
  let streak = 0;
  let week = trainedWeeks.has(monday) ? monday : shiftLocalDate(monday, -7);
  while (trainedWeeks.has(week)) {
    streak++;
    week = shiftLocalDate(week, -7);
  }

  return { days, count: sessions.filter((s) => mondayOf(dayOf(s)) === monday).length, streak };
}

export interface MuscleSets {
  category: MuscleCategory;
  sets: number; // questa settimana
  previous: number; // la settimana prima
}

const MAIN_MUSCLES: MuscleCategory[] = ['petto', 'schiena', 'gambe', 'spalle', 'braccia', 'addome'];

// Serie fatte per muscolo (senza riscaldamento). I muscoli principali ci sono
// sempre, anche a zero: è proprio quello che si vuole notare.
export function getMuscleSets(sessions: WorkoutSession[], today: string = localDateStr()): MuscleSets[] {
  const monday = mondayOf(today);
  const lastMonday = shiftLocalDate(monday, -7);
  const count = (week: string) => {
    const m: Partial<Record<MuscleCategory, number>> = {};
    sessions.filter((s) => mondayOf(dayOf(s)) === week).forEach((s) =>
      s.exercises.forEach((ex) => {
        m[ex.category] = (m[ex.category] ?? 0) + ex.sets.filter(isWorkSet).length;
      })
    );
    return m;
  };
  const now = count(monday);
  const before = count(lastMonday);
  return [...MAIN_MUSCLES, 'cardio' as const, 'altro' as const]
    .map((category) => ({ category, sets: now[category] ?? 0, previous: before[category] ?? 0 }))
    .filter((m) => MAIN_MUSCLES.includes(m.category) || m.sets > 0 || m.previous > 0);
}

export function getLastSessionOfRoutine(sessions: WorkoutSession[], routine: WorkoutRoutine): WorkoutSession | null {
  return sessions.find((s) => isSameRoutine(s, { routineId: routine.id, title: routine.name })) ?? null;
}

// La scheda che tocca: quella dopo l'ultima fatta, nell'ordine della lista (poi si ricomincia)
export function getNextRoutineId(sessions: WorkoutSession[], routines: WorkoutRoutine[]): string | null {
  if (routines.length < 2) return null;
  for (const sess of sessions) {
    const idx = routines.findIndex((r) => isSameRoutine(sess, { routineId: r.id, title: r.name }));
    if (idx >= 0) return routines[(idx + 1) % routines.length].id;
  }
  return null;
}

// "oggi", "ieri", "5 giorni fa"
export function daysAgoLabel(iso: string, today: string = localDateStr()): string {
  const days = Math.round(
    (parseLocalDate(today).getTime() - parseLocalDate(localDateStr(new Date(iso))).getTime()) / 86400000
  );
  if (days <= 0) return 'oggi';
  if (days === 1) return 'ieri';
  return `${days} giorni fa`;
}

export interface NewRecord {
  exerciseId: string;
  name: string;
  // peso massimo, massimale stimato (più ripetizioni), oppure ripetizioni/tempo a corpo libero
  kind: 'weight' | 'est' | 'reps';
  unit: SetUnit;
  value: number;
  before: number;
}

// Record battuti in un allenamento rispetto a tutti quelli precedenti.
// La prima volta di un esercizio non conta come record.
export function getNewRecords(session: WorkoutSession, previous: WorkoutSession[]): NewRecord[] {
  const out: NewRecord[] = [];
  const seen = new Set<string>();
  for (const ex of session.exercises) {
    if (seen.has(ex.exerciseId)) continue;
    seen.add(ex.exerciseId);
    const cur = getExerciseHistory([session], ex.exerciseId)[0];
    const old = getExerciseHistory(previous, ex.exerciseId);
    if (!cur || old.length === 0) continue;
    const oldBest = bestEntry(old)!;
    const oldMax = oldBest.maxWeight;
    const oldEst = Math.max(...old.map((h) => h.est1RM));
    const base = { exerciseId: ex.exerciseId, name: ex.name, unit: cur.unit };
    if (cur.maxWeight > oldMax) out.push({ ...base, kind: 'weight', value: cur.maxWeight, before: oldMax });
    else if (isRecordEntry(cur, old)) out.push({ ...base, kind: 'reps', value: cur.bestSet.reps, before: oldBest.bestSet.reps });
    else if (cur.est1RM > oldEst) out.push({ ...base, kind: 'est', value: cur.est1RM, before: oldEst });
  }
  return out;
}

export function sessionVolume(session: WorkoutSession): number {
  return Math.round(
    session.exercises.reduce(
      // Peso × secondi non è un volume: gli esercizi a tempo restano fuori
      (v, ex) => v + (ex.unit && ex.unit !== 'reps' ? 0 : ex.sets.reduce((n, s) => n + (isWorkSet(s) ? (s.weight || 0) * (s.reps || 0) : 0), 0)),
      0
    )
  );
}
