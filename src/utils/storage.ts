import {
  DEFAULT_EXERCISES,
  DEFAULT_ROUTINES,
  DEFAULT_SAVED_FOODS,
  DEFAULT_USER_PROFILE
} from './defaults';
import {
  DailyDietLog,
  ExerciseDefinition,
  FullAppDataBackup,
  SavedFood,
  UserProfile,
  WeightRecord,
  WorkoutRoutine,
  WorkoutSession
} from '../types';
import { localDateStr } from './date';
import { shareOrDownloadFile } from './share';

const STORAGE_KEYS = {
  PROFILE: 'fitpulse_profile',
  ROUTINES: 'fitpulse_routines',
  EXERCISES: 'fitpulse_exercises',
  SESSIONS: 'fitpulse_sessions',
  ACTIVE_WORKOUT: 'fitpulse_active_workout',
  DIET_PREFIX: 'fitpulse_diet_',
  SAVED_FOODS: 'fitpulse_saved_foods',
  WEIGHT_RECORDS: 'fitpulse_weight_records',
  // Segna che le schede iniziali sono già state proposte una volta:
  // prima, se ne cancellavi una, al riavvio tornavano tutte.
  ROUTINES_SEEDED: 'fitpulse_routines_seeded_v2',
  // Di chi è il telefono: 'franz' tiene le schede del crociato, 'altro' (Giovanni) le toglie
  OWNER: 'fitpulse_owner',
  // Esercizi iniziali cancellati apposta: non vanno rimessi al riavvio
  EXERCISES_REMOVED: 'fitpulse_exercises_removed',
  FRANZ_EXERCISES_CLEANED: 'fitpulse_franz_exercises_cleaned',
  // Quando è stato salvato l'ultimo backup, e fino a quando non riproporlo
  LAST_BACKUP: 'fitpulse_last_backup',
  BACKUP_SNOOZE: 'fitpulse_backup_snooze',
  // Recupero in corso: resta se il telefono chiude l'app
  REST: 'fitpulse_rest',
  REST_PUSH: 'fitpulse_rest_push'
};

export type PhoneOwner = 'franz' | 'altro';

// Le 3 schede "Tutela Crociato" sono di Franz
export const isFranzRoutineId = (id: string) => id.startsWith('routine_day');

// Safe JSON parser
function safeGet<T>(key: string, fallback: T): T {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : fallback;
  } catch (e) {
    console.error(`Failed to read ${key}`, e);
    return fallback;
  }
}

// Avvisa App quando il telefono non riesce più a salvare (memoria piena), e quando torna a farlo:
// prima l'errore finiva solo in console e il dato sembrava registrato
let writeFailed = false;
const listeners = new Set<(failed: boolean) => void>();
export function onStorageFailure(cb: (failed: boolean) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
function setWriteFailed(failed: boolean) {
  if (failed === writeFailed) return;
  writeFailed = failed;
  listeners.forEach((l) => l(failed));
}

function safeSet<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error(`Failed to write ${key}`, e);
    setWriteFailed(true);
  }
}

export const Storage = {
  // --- USER PROFILE ---
  getProfile(): UserProfile {
    return safeGet<UserProfile>(STORAGE_KEYS.PROFILE, DEFAULT_USER_PROFILE);
  },
  saveProfile(profile: UserProfile): void {
    safeSet(STORAGE_KEYS.PROFILE, profile);
  },

  // --- EXERCISES ---
  getExercises(): ExerciseDefinition[] {
    const saved = safeGet<ExerciseDefinition[]>(STORAGE_KEYS.EXERCISES, DEFAULT_EXERCISES);
    const existingIds = new Set(saved.map(e => e.id));
    const removed = new Set(safeGet<string[]>(STORAGE_KEYS.EXERCISES_REMOVED, []));
    const missing = DEFAULT_EXERCISES.filter(e => !existingIds.has(e.id) && !removed.has(e.id));
    if (missing.length > 0) {
      const merged = [...missing, ...saved];
      this.saveExercises(merged);
      return merged;
    }
    return saved;
  },
  saveExercises(exercises: ExerciseDefinition[]): void {
    safeSet(STORAGE_KEYS.EXERCISES, exercises);
  },
  markExerciseRemoved(id: string): void {
    if (!DEFAULT_EXERCISES.some(e => e.id === id)) return;
    const removed = safeGet<string[]>(STORAGE_KEYS.EXERCISES_REMOVED, []);
    if (!removed.includes(id)) safeSet(STORAGE_KEYS.EXERCISES_REMOVED, [...removed, id]);
  },
  addExercise(exercise: ExerciseDefinition): ExerciseDefinition[] {
    const all = this.getExercises();
    const updated = [exercise, ...all.filter(e => e.id !== exercise.id)];
    this.saveExercises(updated);
    return updated;
  },

  // --- ROUTINES ---
  getRoutines(): WorkoutRoutine[] {
    const saved = safeGet<WorkoutRoutine[]>(STORAGE_KEYS.ROUTINES, DEFAULT_ROUTINES);
    if (localStorage.getItem(STORAGE_KEYS.ROUTINES_SEEDED)) return saved;

    localStorage.setItem(STORAGE_KEYS.ROUTINES_SEEDED, '1');
    const hasPdfRoutines = saved.some(r => r.id === 'routine_day1_upper');
    if (!hasPdfRoutines) {
      // Le 3 schede del PDF in cima, una volta sola
      const merged = [...DEFAULT_ROUTINES, ...saved.filter(r => !DEFAULT_ROUTINES.some(d => d.id === r.id))];
      this.saveRoutines(merged);
      return merged;
    }
    this.saveRoutines(saved);
    return saved;
  },
  saveRoutines(routines: WorkoutRoutine[]): void {
    safeSet(STORAGE_KEYS.ROUTINES, routines);
  },
  saveRoutine(routine: WorkoutRoutine): WorkoutRoutine[] {
    const all = this.getRoutines();
    const exists = all.some(r => r.id === routine.id);
    const updated = exists ? all.map(r => (r.id === routine.id ? routine : r)) : [...all, routine];
    this.saveRoutines(updated);
    return updated;
  },
  deleteRoutine(id: string): WorkoutRoutine[] {
    const all = this.getRoutines().filter(r => r.id !== id);
    this.saveRoutines(all);
    return all;
  },

  // --- DI CHI È IL TELEFONO ---
  getOwner(): PhoneOwner | null {
    const v = localStorage.getItem(STORAGE_KEYS.OWNER);
    return v === 'franz' || v === 'altro' ? v : null;
  },
  setOwner(owner: PhoneOwner): void {
    localStorage.setItem(STORAGE_KEYS.OWNER, owner);
  },
  // Toglie solo le schede di Franz: schede, esercizi e storico dell'utente restano
  removeFranzRoutines(): WorkoutRoutine[] {
    const kept = this.getRoutines().filter(r => !isFranzRoutineId(r.id));
    this.saveRoutines(kept);
    return kept;
  },

  // Toglie gli esercizi presi dalle schede di Franz, tranne quelli che l'utente
  // ha messo in una sua scheda o ha già fatto (lo storico resta intero).
  // Una volta sola: dopo, l'utente può riaggiungerli a mano.
  removeFranzExercises(): ExerciseDefinition[] {
    const all = this.getExercises();
    if (localStorage.getItem(STORAGE_KEYS.FRANZ_EXERCISES_CLEANED)) return all;
    const franzIds = new Set(DEFAULT_ROUTINES.flatMap(r => r.exercises.map(e => e.exerciseId)));
    const used = new Set<string>();
    this.getRoutines()
      .filter(r => !isFranzRoutineId(r.id))
      .forEach(r => (r.exercises || []).forEach(e => used.add(e.exerciseId)));
    this.getSessions().forEach(s => (s.exercises || []).forEach(e => used.add(e.exerciseId)));
    (this.getActiveWorkout()?.exercises || []).forEach(e => used.add(e.exerciseId));
    const toRemove = [...franzIds].filter(id => !used.has(id));
    const removed = safeGet<string[]>(STORAGE_KEYS.EXERCISES_REMOVED, []);
    safeSet(STORAGE_KEYS.EXERCISES_REMOVED, [...new Set([...removed, ...toRemove])]);
    const kept = all.filter(e => !toRemove.includes(e.id));
    this.saveExercises(kept);
    localStorage.setItem(STORAGE_KEYS.FRANZ_EXERCISES_CLEANED, '1');
    return kept;
  },

  // --- ACTIVE WORKOUT ---
  getActiveWorkout(): WorkoutSession | null {
    return safeGet<WorkoutSession | null>(STORAGE_KEYS.ACTIVE_WORKOUT, null);
  },
  saveActiveWorkout(workout: WorkoutSession | null): void {
    safeSet(STORAGE_KEYS.ACTIVE_WORKOUT, workout);
  },

  // --- RECUPERO IN CORSO ---
  getRest<T>(): T | null {
    return safeGet<T | null>(STORAGE_KEYS.REST, null);
  },
  saveRest(rest: unknown): void {
    if (rest) safeSet(STORAGE_KEYS.REST, rest);
    else localStorage.removeItem(STORAGE_KEYS.REST);
  },
  getRestPush(): boolean {
    return safeGet<boolean>(STORAGE_KEYS.REST_PUSH, false);
  },
  setRestPush(on: boolean): void {
    safeSet(STORAGE_KEYS.REST_PUSH, on);
  },
  // Riprova a salvare tutto quello che è a schermo; l'avviso sparisce solo se riesce
  retryWrites(write: () => void): void {
    setWriteFailed(false);
    write();
  },

  // --- COMPLETED WORKOUT SESSIONS ---
  getSessions(): WorkoutSession[] {
    return safeGet<WorkoutSession[]>(STORAGE_KEYS.SESSIONS, []);
  },
  saveSessions(sessions: WorkoutSession[]): void {
    safeSet(STORAGE_KEYS.SESSIONS, sessions);
  },
  addSession(session: WorkoutSession): WorkoutSession[] {
    const all = this.getSessions();
    const updated = [session, ...all.filter(s => s.id !== session.id)];
    this.saveSessions(updated);
    return updated;
  },
  deleteSession(id: string): WorkoutSession[] {
    const all = this.getSessions().filter(s => s.id !== id);
    this.saveSessions(all);
    return all;
  },

  // --- DIET LOGS ---
  getDietLog(date: string): DailyDietLog {
    const key = `${STORAGE_KEYS.DIET_PREFIX}${date}`;
    const defaultLog: DailyDietLog = {
      date,
      meals: {
        breakfast: [],
        lunch: [],
        dinner: [],
        snack: []
      },
      waterMl: 0
    };
    return safeGet<DailyDietLog>(key, defaultLog);
  },
  saveDietLog(date: string, log: DailyDietLog): void {
    const key = `${STORAGE_KEYS.DIET_PREFIX}${date}`;
    safeSet(key, log);
  },
  getAllDietLogs(): Record<string, DailyDietLog> {
    const logs: Record<string, DailyDietLog> = {};
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(STORAGE_KEYS.DIET_PREFIX)) {
        const date = key.replace(STORAGE_KEYS.DIET_PREFIX, '');
        const log = safeGet<DailyDietLog | null>(key, null);
        if (log) logs[date] = log;
      }
    }
    return logs;
  },

  // --- SAVED FOODS ---
  getSavedFoods(): SavedFood[] {
    return safeGet<SavedFood[]>(STORAGE_KEYS.SAVED_FOODS, DEFAULT_SAVED_FOODS);
  },
  saveSavedFoods(foods: SavedFood[]): void {
    safeSet(STORAGE_KEYS.SAVED_FOODS, foods);
  },
  addSavedFood(food: SavedFood): SavedFood[] {
    const all = this.getSavedFoods();
    const updated = [food, ...all.filter(f => f.id !== food.id)];
    this.saveSavedFoods(updated);
    return updated;
  },
  deleteSavedFood(id: string): SavedFood[] {
    const all = this.getSavedFoods().filter(f => f.id !== id);
    this.saveSavedFoods(all);
    return all;
  },

  // --- WEIGHT RECORDS ---
  getWeightRecords(): WeightRecord[] {
    return safeGet<WeightRecord[]>(STORAGE_KEYS.WEIGHT_RECORDS, []);
  },
  saveWeightRecord(record: WeightRecord): WeightRecord[] {
    const all = this.getWeightRecords().filter(r => r.date !== record.date);
    const updated = [...all, record].sort((a, b) => a.date.localeCompare(b.date));
    safeSet(STORAGE_KEYS.WEIGHT_RECORDS, updated);
    return updated;
  },

  deleteWeightRecord(date: string): WeightRecord[] {
    const updated = this.getWeightRecords().filter(r => r.date !== date);
    safeSet(STORAGE_KEYS.WEIGHT_RECORDS, updated);
    return updated;
  },

  // --- FULL BACKUP (EXPORT & IMPORT) ---
  createBackup(): FullAppDataBackup {
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      profile: this.getProfile(),
      routines: this.getRoutines(),
      exercises: this.getExercises(),
      workoutSessions: this.getSessions(),
      activeWorkout: this.getActiveWorkout(),
      dietLogs: this.getAllDietLogs(),
      savedFoods: this.getSavedFoods(),
      weightRecords: this.getWeightRecords(),
      removedExercises: safeGet<string[]>(STORAGE_KEYS.EXERCISES_REMOVED, []),
      owner: this.getOwner()
    };
  },

  restoreBackup(backup: FullAppDataBackup): boolean {
    try {
      if (!backup || !backup.version) return false;
      if (backup.profile) this.saveProfile(backup.profile);
      // Prima degli esercizi: quelli cancellati apposta non devono tornare
      if (backup.removedExercises) safeSet(STORAGE_KEYS.EXERCISES_REMOVED, backup.removedExercises);
      if (backup.owner) {
        this.setOwner(backup.owner);
        if (backup.owner === 'altro') localStorage.setItem(STORAGE_KEYS.FRANZ_EXERCISES_CLEANED, '1');
      }
      if (backup.routines) {
        this.saveRoutines(backup.routines);
        localStorage.setItem(STORAGE_KEYS.ROUTINES_SEEDED, '1');
      }
      if (backup.exercises) this.saveExercises(backup.exercises);
      if (backup.workoutSessions) this.saveSessions(backup.workoutSessions);
      if (backup.activeWorkout !== undefined) this.saveActiveWorkout(backup.activeWorkout);
      if (backup.savedFoods) this.saveSavedFoods(backup.savedFoods);
      // Quello che c'è nel file è già al sicuro: niente promemoria subito dopo
      const exportedAt = Date.parse(backup.exportedAt);
      if (exportedAt) safeSet(STORAGE_KEYS.LAST_BACKUP, exportedAt);
      if (backup.weightRecords) safeSet(STORAGE_KEYS.WEIGHT_RECORDS, backup.weightRecords);

      if (backup.dietLogs) {
        Object.entries(backup.dietLogs).forEach(([date, log]) => {
          this.saveDietLog(date, log);
        });
      }
      return true;
    } catch (e) {
      console.error('Backup restore failed:', e);
      return false;
    }
  },

  async exportBackupToFile(): Promise<boolean> {
    const backup = this.createBackup();
    const jsonStr = JSON.stringify(backup, null, 2);
    const fileName = `fitpulse-backup-${localDateStr()}.json`;
    const saved = await shareOrDownloadFile(fileName, jsonStr);
    if (saved) safeSet(STORAGE_KEYS.LAST_BACKUP, Date.now());
    return saved;
  },

  // I dati stanno solo sul telefono: dopo 6 allenamenti senza backup lo si ricorda.
  // Risponde quanti allenamenti sono scoperti, o 0 se non c'è da dire niente.
  sessionsToBackup(sessions: WorkoutSession[]): number {
    if (Date.now() < safeGet<number>(STORAGE_KEYS.BACKUP_SNOOZE, 0)) return 0;
    const last = safeGet<number>(STORAGE_KEYS.LAST_BACKUP, 0);
    const uncovered = sessions.filter(s => (s.endTime ?? s.startTime) > last).length;
    return uncovered >= 6 ? uncovered : 0;
  },
  snoozeBackup(): void {
    safeSet(STORAGE_KEYS.BACKUP_SNOOZE, Date.now() + 7 * 24 * 60 * 60 * 1000);
  },

  resetAllData(): void {
    localStorage.clear();
  }
};
