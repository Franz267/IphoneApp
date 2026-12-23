import React, { useState, useEffect, useRef } from 'react';
import { localDateStr } from './utils/date';
import { getLastPerformance, getLastWarmups, newId } from './utils/workoutHelpers';
import { getLastSessionOfRoutine, getNewRecords } from './utils/insights';
import { clearLocationHash, readRoutineFromLocationHash, SharedRoutinePayload } from './utils/share';
import { isFranzRoutineId, onStorageFailure, PhoneOwner, Storage } from './utils/storage';
import {
  DailyDietLog,
  ExerciseDefinition,
  MuscleCategory,
  SavedFood,
  UserProfile,
  WeightRecord,
  WorkoutRoutine,
  WorkoutSession
} from './types';
import { Header } from './components/Header';
import { BottomNav, TabType } from './components/BottomNav';
import { WorkoutTab } from './components/WorkoutTab/WorkoutTab';
import { ActiveWorkoutModal } from './components/WorkoutTab/ActiveWorkoutModal';
import { DietTab } from './components/DietTab/DietTab';
import { HistoryTab } from './components/HistoryTab/HistoryTab';
import { SettingsTab } from './components/SettingsTab/SettingsTab';
import { OwnerSheet } from './components/OwnerSheet';
import { restorableRest, RestTimerOverlay, RestTimerState, startRest } from './components/WorkoutTab/RestTimerOverlay';
import { cancelRestPush, scheduleRestPush } from './utils/restPush';
import { WorkoutSummary, WorkoutSummarySheet } from './components/WorkoutTab/WorkoutSummarySheet';

export default function App() {
  const [currentTab, setCurrentTab] = useState<TabType>('workout');

  // Loaded state from LocalStorage / IndexedDB
  const [profile, setProfile] = useState<UserProfile>(() => Storage.getProfile());
  // Su un telefono che non è di Franz, via anche gli esercizi delle sue schede
  // (anche per chi ha già risposto alla domanda con la versione precedente)
  const [exercisesLibrary, setExercisesLibrary] = useState<ExerciseDefinition[]>(() =>
    Storage.getOwner() === 'altro' ? Storage.removeFranzExercises() : Storage.getExercises()
  );
  const [routines, setRoutines] = useState<WorkoutRoutine[]>(() => Storage.getRoutines());
  const [sessions, setSessions] = useState<WorkoutSession[]>(() => Storage.getSessions());
  const [activeWorkout, setActiveWorkout] = useState<WorkoutSession | null>(() =>
    Storage.getActiveWorkout()
  );
  const [savedFoods, setSavedFoods] = useState<SavedFood[]>(() => Storage.getSavedFoods());
  const [weightRecords, setWeightRecords] = useState<WeightRecord[]>(() =>
    Storage.getWeightRecords()
  );

  // Di chi è il telefono: chi non è Franz non deve trovarsi le sue schede
  const [owner, setOwner] = useState<PhoneOwner | null>(() => Storage.getOwner());
  const [ownerLater, setOwnerLater] = useState(false);
  const askOwner = !owner && !ownerLater && routines.some(r => isFranzRoutineId(r.id));
  const handleChooseOwner = (choice: PhoneOwner) => {
    Storage.setOwner(choice);
    setOwner(choice);
    if (choice === 'altro') {
      setRoutines(Storage.removeFranzRoutines());
      setExercisesLibrary(Storage.removeFranzExercises());
    }
  };

  // Nutrition state for currently selected date
  const todayStr = localDateStr();
  const [currentDate, setCurrentDate] = useState<string>(todayStr);
  const [dietLog, setDietLog] = useState<DailyDietLog>(() => Storage.getDietLog(todayStr));

  // Allenamento aperto a tutto schermo o ridotto (per guardare Dieta/Storico nel frattempo)
  const [workoutOpen, setWorkoutOpen] = useState<boolean>(() => Storage.getActiveWorkout() !== null);

  // Recupero tra le serie: sta qui per continuare anche con l'allenamento ridotto
  const [rest, setRest] = useState<RestTimerState | null>(() =>
    Storage.getActiveWorkout() ? restorableRest(Storage.getRest<RestTimerState>()) : null
  );
  useEffect(() => {
    Storage.saveRest(rest);
    // Con le notifiche accese, il telefono avvisa anche a schermo bloccato
    if (rest && rest.pausedLeft === null) scheduleRestPush(rest.endAt);
    else cancelRestPush();
  }, [rest]);

  // Memoria del telefono piena: si dice subito, invece di far credere che sia salvato
  const [storageFull, setStorageFull] = useState(false);
  useEffect(() => onStorageFailure(setStorageFull), []);
  // Riepilogo mostrato dopo "Termina"
  const [summary, setSummary] = useState<WorkoutSummary | null>(null);

  // Scheda ricevuta da un amico tramite link
  useEffect(() => {
    const shared = readRoutineFromLocationHash();
    if (!shared) return;
    clearLocationHash();
    // Lascia disegnare la pagina prima della domanda
    setTimeout(() => handleImportSharedRoutine(shared), 300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Se l'app resta aperta oltre mezzanotte, al rientro "oggi" diventa il giorno nuovo
  const lastToday = useRef(todayStr);
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      const now = localDateStr();
      if (now === lastToday.current) return;
      const wasToday = lastToday.current;
      lastToday.current = now;
      setCurrentDate(d => (d === wasToday ? now : d));
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  // Sync diet log when selected date changes
  useEffect(() => {
    setDietLog(Storage.getDietLog(currentDate));
  }, [currentDate]);

  // Sync active workout state to storage
  useEffect(() => {
    Storage.saveActiveWorkout(activeWorkout);
  }, [activeWorkout]);

  // Sync profile state
  const handleUpdateProfile = (newProfile: UserProfile) => {
    setProfile(newProfile);
    Storage.saveProfile(newProfile);
  };

  // Workout Actions
  const handleStartFreeWorkout = () => {
    const newSession: WorkoutSession = {
      id: 'ws_' + Date.now(),
      date: new Date().toISOString(),
      title: 'Allenamento Libero',
      startTime: Date.now(),
      durationSeconds: 0,
      exercises: [],
      totalVolumeKg: 0,
      completed: false
    };
    setActiveWorkout(newSession);
    setWorkoutOpen(true);
  };

  const handleStartRoutineWorkout = (routine: WorkoutRoutine) => {
    const initialExercises = routine.exercises.map((re) => {
      const exDef = exercisesLibrary.find((e) => e.id === re.exerciseId);
      const setsCount = re.targetSets || 3;
      // Si riparte dai pesi dell'ultima volta di questa scheda (o dello stesso esercizio
      // altrove); se è la prima volta, da quelli scritti nella scheda
      const last = getLastPerformance(sessions, re.exerciseId, { routineId: routine.id, title: routine.name });
      const warmups = getLastWarmups(sessions, re.exerciseId, { routineId: routine.id, title: routine.name });
      const workSets = Array.from({ length: setsCount }, (_, i) => {
        const prev = last ? last[Math.min(i, last.length - 1)] : null;
        return {
          id: newId('set') + '_' + i,
          setNumber: i + 1,
          weight: prev ? prev.weight : re.targetWeight ?? 20,
          reps: prev ? prev.reps : parseInt(re.targetReps, 10) || 10,
          completed: false
        };
      });
      const sets = [
        ...warmups.map((w, i) => ({ id: newId('set') + '_r' + i, setNumber: 0, weight: w.weight, reps: w.reps, completed: false, isWarmup: true })),
        ...workSets
      ].map((s, i) => ({ ...s, setNumber: i + 1 }));

      return {
        id: 'we_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
        exerciseId: re.exerciseId,
        name: exDef ? exDef.name : 'Esercizio',
        category: exDef ? exDef.category : ('altro' as MuscleCategory),
        unit: exDef?.unit,
        supersetWithNext: re.supersetWithNext,
        targetReps: re.targetReps,
        sets
      };
    });

    const newSession: WorkoutSession = {
      id: 'ws_' + Date.now(),
      date: new Date().toISOString(),
      title: routine.name,
      routineId: routine.id,
      startTime: Date.now(),
      durationSeconds: 0,
      exercises: initialExercises,
      totalVolumeKg: 0,
      completed: false
    };

    setActiveWorkout(newSession);
    setWorkoutOpen(true);
  };

  const handleUpdateActiveWorkout = (updated: WorkoutSession) => {
    setActiveWorkout(updated);
  };

  const handleFinishActiveWorkout = (completedWorkout: WorkoutSession) => {
    const { routineId, title } = completedWorkout;
    setSummary({
      session: completedWorkout,
      records: getNewRecords(completedWorkout, sessions),
      previous: routineId ? getLastSessionOfRoutine(sessions, { id: routineId, name: title, exercises: [] }) : null
    });
    const updatedSessions = Storage.addSession(completedWorkout);
    setSessions(updatedSessions);
    setRest(null);
    setActiveWorkout(null);
    setWorkoutOpen(false);
    setCurrentTab('history');
  };

  // Scartare un allenamento si può annullare: resta da parte per qualche secondo
  const [discarded, setDiscarded] = useState<WorkoutSession | null>(null);
  useEffect(() => {
    if (!discarded) return;
    const t = setTimeout(() => setDiscarded(null), 10000);
    return () => clearTimeout(t);
  }, [discarded]);

  const handleCancelActiveWorkout = () => {
    if (!activeWorkout) return;
    const done = activeWorkout.exercises.reduce((n, ex) => n + ex.sets.filter(s => s.completed).length, 0);
    const msg = done > 0
      ? `Scartare l'allenamento? Hai già segnato ${done} serie: non finiranno nello storico.`
      : "Scartare l'allenamento?";
    if (!confirm(msg)) return;
    setDiscarded({ ...activeWorkout, durationSeconds: Math.floor((Date.now() - activeWorkout.startTime) / 1000) });
    setRest(null);
    setActiveWorkout(null);
    setWorkoutOpen(false);
  };

  const handleRestoreDiscarded = () => {
    if (!discarded) return;
    if (activeWorkout && !confirm("C'è già un allenamento in corso: sostituirlo con quello scartato?")) return;
    setActiveWorkout(discarded);
    setWorkoutOpen(true);
    setCurrentTab('workout');
    setDiscarded(null);
  };

  // Routine management
  const handleSaveRoutine = (routine: WorkoutRoutine) => {
    const updated = Storage.saveRoutine(routine);
    setRoutines(updated);
  };

  const handleDeleteRoutine = (id: string) => {
    const updated = Storage.deleteRoutine(id);
    setRoutines(updated);
  };

  const handleAddNewExercise = (name: string, category: MuscleCategory): ExerciseDefinition => {
    const existing = exercisesLibrary.find(e => e.name.trim().toLowerCase() === name.trim().toLowerCase());
    if (existing) return existing;
    const newEx: ExerciseDefinition = {
      id: newId('ex'),
      name,
      category,
      defaultRestSeconds: 90
    };
    const updated = Storage.addExercise(newEx);
    setExercisesLibrary(updated);
    return newEx;
  };

  // Diet management
  const handleUpdateDietLog = (date: string, log: DailyDietLog) => {
    Storage.saveDietLog(date, log);
    setDietLog(log);
  };

  const handleSaveNewFavoriteFood = (food: SavedFood) => {
    const updated = Storage.addSavedFood(food);
    setSavedFoods(updated);
  };

  // Rinomina un esercizio ovunque: libreria, schede (lo trovano per id),
  // storico e allenamento in corso, così i progressi restano uniti
  const handleRenameExercise = (exerciseDefId: string, newName: string) => {
    const name = newName.trim();
    if (!name) return;
    const lib = exercisesLibrary.map(e => (e.id === exerciseDefId ? { ...e, name } : e));
    Storage.saveExercises(lib);
    setExercisesLibrary(lib);

    const renamedSessions = sessions.map(sess =>
      sess.exercises.some(ex => ex.exerciseId === exerciseDefId)
        ? { ...sess, exercises: sess.exercises.map(ex => (ex.exerciseId === exerciseDefId ? { ...ex, name } : ex)) }
        : sess
    );
    Storage.saveSessions(renamedSessions);
    setSessions(renamedSessions);

    if (activeWorkout) {
      setActiveWorkout({
        ...activeWorkout,
        exercises: activeWorkout.exercises.map(ex => (ex.exerciseId === exerciseDefId ? { ...ex, name } : ex))
      });
    }
  };

  const handleUpdateExerciseDef = (updated: ExerciseDefinition) => {
    if (updated.name !== exercisesLibrary.find(e => e.id === updated.id)?.name) {
      handleRenameExercise(updated.id, updated.name);
    }
    const lib = Storage.getExercises().map(e => (e.id === updated.id ? updated : e));
    Storage.saveExercises(lib);
    setExercisesLibrary(lib);
    // Categoria e tipo (ripetizioni/tempo) si aggiornano anche nello storico
    const sess = Storage.getSessions().map(s => ({
      ...s,
      exercises: s.exercises.map(ex => (ex.exerciseId === updated.id ? { ...ex, category: updated.category, unit: updated.unit } : ex))
    }));
    Storage.saveSessions(sess);
    setSessions(sess);
    setActiveWorkout(w => w && {
      ...w,
      exercises: w.exercises.map(ex => (ex.exerciseId === updated.id ? { ...ex, category: updated.category, unit: updated.unit } : ex))
    });
  };

  const handleSaveExerciseNote = (id: string, note: string) => {
    const lib = exercisesLibrary.map(e => (e.id === id ? { ...e, note: note.trim() || undefined } : e));
    Storage.saveExercises(lib);
    setExercisesLibrary(lib);
  };

  const handleDeleteExerciseDef = (id: string) => {
    const lib = exercisesLibrary.filter(e => e.id !== id);
    Storage.saveExercises(lib);
    Storage.markExerciseRemoved(id);
    setExercisesLibrary(lib);
    // Toglie l'esercizio dalle schede; lo storico resta com'è
    const rts = routines.map(r => ({ ...r, exercises: r.exercises.filter(re => re.exerciseId !== id) }));
    Storage.saveRoutines(rts);
    setRoutines(rts);
  };

  // History & Weight actions
  const handleDeleteSession = (id: string) => {
    const updated = Storage.deleteSession(id);
    setSessions(updated);
  };

  const handleUpdateSession = (session: WorkoutSession) => {
    const updated = sessions.map(s => (s.id === session.id ? session : s));
    Storage.saveSessions(updated);
    setSessions(updated);
  };

  const handleAddWeightRecord = (weightKg: number) => {
    const updated = Storage.saveWeightRecord({
      date: localDateStr(),
      weightKg
    });
    setWeightRecords(updated);
    // Also update profile current weight
    handleUpdateProfile({ ...profile, currentWeightKg: weightKg });
  };

  // Correzione di una pesata già registrata (weightKg null = eliminata)
  const handleEditWeightRecord = (date: string, weightKg: number | null) => {
    const updated = weightKg === null ? Storage.deleteWeightRecord(date) : Storage.saveWeightRecord({ date, weightKg });
    setWeightRecords(updated);
    handleUpdateProfile({ ...profile, currentWeightKg: updated[updated.length - 1]?.weightKg });
  };

  const handleRetryStorage = () =>
    Storage.retryWrites(() => {
      Storage.saveSessions(sessions);
      Storage.saveActiveWorkout(activeWorkout);
      Storage.saveRoutines(routines);
      Storage.saveExercises(exercisesLibrary);
      Storage.saveSavedFoods(savedFoods);
      Storage.saveProfile(profile);
      Storage.saveDietLog(currentDate, dietLog);
      weightRecords.forEach(r => Storage.saveWeightRecord(r));
    });

  // Import di una scheda condivisa (link o codice incollato)
  function handleImportSharedRoutine(shared: SharedRoutinePayload): boolean {
    const { routine, exercises } = shared;
    if (!confirm(`Importare la scheda "${routine.name}" (${routine.exercises.length} esercizi)?`)) return false;

    // Aggiunge alla libreria gli esercizi che mancano
    let library = Storage.getExercises();
    exercises.forEach((ex) => {
      if (!library.some((e) => e.id === ex.id)) {
        library = Storage.addExercise(ex);
      }
    });
    setExercisesLibrary(library);

    const imported: WorkoutRoutine = { ...routine, id: newId('routine') };
    const updated = Storage.saveRoutine(imported);
    setRoutines(updated);
    setCurrentTab('workout');
    return true;
  }

  // Restore action
  const handleDataRestored = () => {
    setOwner(Storage.getOwner());
    setRest(null);
    setProfile(Storage.getProfile());
    setExercisesLibrary(Storage.getExercises());
    setRoutines(Storage.getRoutines());
    setSessions(Storage.getSessions());
    setActiveWorkout(Storage.getActiveWorkout());
    setWorkoutOpen(false);
    setSavedFoods(Storage.getSavedFoods());
    setWeightRecords(Storage.getWeightRecords());
    setDietLog(Storage.getDietLog(currentDate));
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans select-none safe-top safe-bottom">
      {/* Top Header */}
      <Header
        activeTab={currentTab}
        hasActiveWorkout={activeWorkout !== null}
        restTimer={activeWorkout && !workoutOpen && rest ? (
          <RestTimerOverlay
            key={rest.runId}
            compact
            rest={rest}
            soundEnabled={profile.soundEnabled}
            onChange={setRest}
            onClose={() => setRest(null)}
            onOpen={() => setWorkoutOpen(true)}
          />
        ) : undefined}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-md w-full mx-auto px-4 pt-4">
        {currentTab === 'workout' && (
          <WorkoutTab
            activeWorkout={activeWorkout}
            routines={routines}
            exercisesLibrary={exercisesLibrary}
            completedSessions={sessions}
            onStartFreeWorkout={handleStartFreeWorkout}
            onStartRoutineWorkout={handleStartRoutineWorkout}
            onResumeWorkout={() => setWorkoutOpen(true)}
            onImportSharedRoutine={handleImportSharedRoutine}
            onUpdateExercise={handleUpdateExerciseDef}
            onDeleteExercise={handleDeleteExerciseDef}
            defaultRestSeconds={profile.defaultRestSeconds}
            onSaveRoutine={handleSaveRoutine}
            onDeleteRoutine={handleDeleteRoutine}
            onAddNewExercise={handleAddNewExercise}
            onViewHistory={() => setCurrentTab('history')}
          />
        )}

        {currentTab === 'diet' && (
          <DietTab
            currentDate={currentDate}
            dietLog={dietLog}
            profile={profile}
            savedFoods={savedFoods}
            weightRecords={weightRecords}
            onDateChange={setCurrentDate}
            onUpdateDietLog={handleUpdateDietLog}
            onSaveNewFavoriteFood={handleSaveNewFavoriteFood}
            onDeleteSavedFood={(id) => setSavedFoods(Storage.deleteSavedFood(id))}
          />
        )}

        {currentTab === 'history' && (
          <HistoryTab
            sessions={sessions}
            exercisesLibrary={exercisesLibrary}
            weightRecords={weightRecords}
            onDeleteSession={handleDeleteSession}
            onUpdateSession={handleUpdateSession}
            onAddWeightRecord={handleAddWeightRecord}
            onEditWeightRecord={handleEditWeightRecord}
          />
        )}

        {currentTab === 'settings' && (
          <SettingsTab
            profile={profile}
            onUpdateProfile={handleUpdateProfile}
            onDataRestored={handleDataRestored}
          />
        )}
      </main>

      {/* Active Workout Modal (when user has an ongoing session) */}
      {activeWorkout && workoutOpen && (
        <ActiveWorkoutModal
          workout={activeWorkout}
          exercisesLibrary={exercisesLibrary}
          pastSessions={sessions}
          onMinimize={() => setWorkoutOpen(false)}
          soundEnabled={profile.soundEnabled}
          defaultRestSeconds={profile.defaultRestSeconds}
          onUpdateWorkout={handleUpdateActiveWorkout}
          onFinishWorkout={handleFinishActiveWorkout}
          onCancelWorkout={handleCancelActiveWorkout}
          onAddNewExerciseToLibrary={handleAddNewExercise}
          onRenameExercise={handleRenameExercise}
          onSaveExerciseNote={handleSaveExerciseNote}
          onStartRest={(seconds) => setRest(startRest(seconds))}
          restTimer={rest && (
            <RestTimerOverlay
              key={rest.runId}
              rest={rest}
              soundEnabled={profile.soundEnabled}
              onChange={setRest}
              onClose={() => setRest(null)}
            />
          )}
        />
      )}

      {summary && <WorkoutSummarySheet summary={summary} onClose={() => setSummary(null)} />}

      {storageFull && (
        <div role="alert" className="fixed left-3 right-3 top-[calc(env(safe-area-inset-top,0px)+0.5rem)] z-[90] max-w-md mx-auto p-3 pl-4 rounded-2xl bg-red-950 border border-red-500/60 shadow-2xl flex items-center gap-3">
          <span className="flex-1 text-xs font-semibold text-red-100">
            Memoria del telefono piena: le ultime modifiche non sono salvate. Libera spazio senza chiudere l'app, poi tocca Riprova.
          </span>
          <button onClick={handleRetryStorage} className="shrink-0 px-3.5 py-2.5 rounded-xl bg-red-500 text-white font-black text-xs active:scale-95 transition">
            Riprova
          </button>
        </div>
      )}

      {/* Avviso dopo aver scartato un allenamento, con "Ripristina" */}
      {discarded && !activeWorkout && (
        <div className="fixed left-3 right-3 bottom-[calc(env(safe-area-inset-bottom,0px)+5.5rem)] z-[45] max-w-md mx-auto">
          <div className="flex items-center justify-between gap-3 p-3 pl-4 rounded-2xl bg-slate-800 border border-slate-700 shadow-2xl">
            <span className="text-xs font-semibold text-slate-200">Allenamento scartato</span>
            <button
              onClick={handleRestoreDiscarded}
              className="px-3.5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs active:scale-95 transition"
            >
              Ripristina
            </button>
          </div>
        </div>
      )}

      {askOwner && !(activeWorkout && workoutOpen) && (
        <OwnerSheet onChoose={handleChooseOwner} onLater={() => setOwnerLater(true)} />
      )}

      {/* Bottom Tab Navigation Bar */}
      <BottomNav
        currentTab={currentTab}
        onChangeTab={(tab) => {
          // Toccare "Palestra" con un allenamento ridotto lo riapre
          if (tab === 'workout' && currentTab === 'workout' && activeWorkout) setWorkoutOpen(true);
          setCurrentTab(tab);
        }}
        hasActiveWorkout={activeWorkout !== null}
      />
    </div>
  );
}
