import { WorkoutRoutine, WorkoutSession } from '../types';
import { localDateStr, parseLocalDate, shiftLocalDate } from './date';
import { getExerciseHistory, isSameRoutine } from './workoutHelpers';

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
  kind: 'weight' | 'est'; // peso massimo, oppure massimale stimato (più ripetizioni)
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
    const oldMax = Math.max(...old.map((h) => h.maxWeight));
    const oldEst = Math.max(...old.map((h) => h.est1RM));
    const base = { exerciseId: ex.exerciseId, name: ex.name };
    if (cur.maxWeight > oldMax) out.push({ ...base, kind: 'weight', value: cur.maxWeight, before: oldMax });
    else if (cur.est1RM > oldEst) out.push({ ...base, kind: 'est', value: cur.est1RM, before: oldEst });
  }
  return out;
}

export function sessionVolume(session: WorkoutSession): number {
  return Math.round(
    session.exercises.reduce(
      (v, ex) => v + ex.sets.reduce((n, s) => n + (s.completed ? (s.weight || 0) * (s.reps || 0) : 0), 0),
      0
    )
  );
}
