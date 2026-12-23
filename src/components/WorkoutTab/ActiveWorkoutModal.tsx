import React, { useState, useEffect } from 'react';
import {
  Check,
  Plus,
  Trash2,
  Clock,
  Dumbbell,
  X,
  ChevronDown,
  ChevronUp,
  Trophy,
  MoreHorizontal,
  Pencil,
  Repeat,
  TrendingUp,
  ArrowUp,
  ArrowDown,
  Target,
  History,
  StickyNote,
  Flame,
  Link2,
  Unlink
} from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  ExerciseDefinition,
  MuscleCategory,
  WorkoutExercise,
  WorkoutSession,
  WorkoutSet
} from '../../types';
import { soundManager } from '../../utils/audio';
import { ExercisePicker, CATEGORY_LABELS } from './ExercisePicker';
import { formatKg, formatSetLong, formatSetShort, formatShortDate, getLastPerformance, getLastSessionFor, newId, shouldIncreaseWeight, shouldRestAfter, topOfRange } from '../../utils/workoutHelpers';
import { sessionVolume } from '../../utils/insights';
import { NumberField } from '../NumberField';
import { BottomSheet } from '../DietTab/BottomSheet';
import { ExerciseProgressSheet } from '../ExerciseProgressSheet';
import { haptic } from '../../utils/platform';
import { useWakeLock } from '../../utils/wakeLock';

interface ActiveWorkoutModalProps {
  workout: WorkoutSession;
  exercisesLibrary: ExerciseDefinition[];
  pastSessions: WorkoutSession[];
  onMinimize: () => void;
  soundEnabled: boolean;
  defaultRestSeconds: number;
  onUpdateWorkout: (workout: WorkoutSession) => void;
  onFinishWorkout: (workout: WorkoutSession) => void;
  onCancelWorkout: () => void;
  onAddNewExerciseToLibrary: (name: string, category: MuscleCategory) => ExerciseDefinition;
  onRenameExercise: (exerciseDefId: string, newName: string) => void;
  onSaveExerciseNote: (exerciseDefId: string, note: string) => void;
  onStartRest: (seconds: number) => void;
  restTimer: React.ReactNode;
}

export const ActiveWorkoutModal: React.FC<ActiveWorkoutModalProps> = ({
  workout,
  exercisesLibrary,
  pastSessions,
  onMinimize,
  soundEnabled,
  defaultRestSeconds,
  onUpdateWorkout,
  onFinishWorkout,
  onCancelWorkout,
  onAddNewExerciseToLibrary,
  onRenameExercise,
  onSaveExerciseNote,
  onStartRest,
  restTimer
}) => {
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(() => {
    return Math.floor((Date.now() - workout.startTime) / 1000);
  });
  const [showAddExerciseModal, setShowAddExerciseModal] = useState<boolean>(false);
  const [noteFor, setNoteFor] = useState<{ exerciseId: string; name: string; text: string } | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null); // id dell'esercizio nella sessione
  const [swapFor, setSwapFor] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{ weId: string; name: string; everywhere: boolean } | null>(null);
  const [progressFor, setProgressFor] = useState<{ exerciseId: string; name: string } | null>(null);

  // Schermo sempre acceso mentre ti alleni
  useWakeLock(true);

  useEffect(() => {
    const interval = setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - workout.startTime) / 1000));
    }, 1000);
    return () => clearInterval(interval);
  }, [workout.startTime]);

  const triggerHaptic = (ms = 10) => haptic(ms);

  const noteOf = (exerciseDefId: string) => exercisesLibrary.find((e) => e.id === exerciseDefId)?.note;
  const openNote = (ex: WorkoutExercise) =>
    setNoteFor({ exerciseId: ex.exerciseId, name: ex.name, text: noteOf(ex.exerciseId) ?? '' });

  // I numeri "dell'ultima volta" vengono prima da questa stessa scheda
  const scope = { routineId: workout.routineId, title: workout.title };

  const restSecondsFor = (exerciseDefId: string) =>
    exercisesLibrary.find((e) => e.id === exerciseDefId)?.defaultRestSeconds || defaultRestSeconds;

  const formatTimer = (totalSeconds: number) => {
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    if (hrs > 0) {
      return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleAddSet = (exerciseId: string) => {
    triggerHaptic(12);
    const updatedExercises = workout.exercises.map(ex => {
      if (ex.id !== exerciseId) return ex;
      const lastSet = ex.sets[ex.sets.length - 1];
      const newSet: WorkoutSet = {
        id: newId('set'),
        setNumber: ex.sets.length + 1,
        weight: lastSet ? lastSet.weight : 20,
        reps: lastSet ? lastSet.reps : 10,
        completed: false
      };
      return { ...ex, sets: [...ex.sets, newSet] };
    });

    onUpdateWorkout({
      ...workout,
      exercises: updatedExercises,
      durationSeconds: elapsedSeconds
    });
  };

  // Serie leggera in cima, a metà peso: non conta per record e volume
  const handleAddWarmup = (exerciseId: string) => {
    triggerHaptic(12);
    save(workout.exercises.map(ex => {
      if (ex.id !== exerciseId) return ex;
      const work = ex.sets.find(s => !s.isWarmup);
      const at = ex.sets.filter(s => s.isWarmup).length;
      const warmup: WorkoutSet = {
        id: newId('set'),
        setNumber: at + 1,
        weight: work ? Math.round((work.weight * 0.5) / 2.5) * 2.5 : 0,
        reps: work ? work.reps : 10,
        completed: false,
        isWarmup: true
      };
      const sets = [...ex.sets.slice(0, at), warmup, ...ex.sets.slice(at)];
      return { ...ex, sets: sets.map((s, i) => ({ ...s, setNumber: i + 1 })) };
    }));
  };

  const handleToggleWarmup = (exerciseId: string, setId: string) => {
    triggerHaptic(8);
    save(workout.exercises.map(ex =>
      ex.id !== exerciseId ? ex : { ...ex, sets: ex.sets.map(s => (s.id === setId ? { ...s, isWarmup: !s.isWarmup } : s)) }
    ));
  };

  const handleToggleSuperset = (exerciseId: string) => {
    triggerHaptic(12);
    save(workout.exercises.map(ex => (ex.id === exerciseId ? { ...ex, supersetWithNext: !ex.supersetWithNext } : ex)));
  };

  const handleToggleSetCompleted = (exerciseId: string, setId: string) => {
    let nowCompleted = false;
    let restSeconds = defaultRestSeconds;
    const updatedExercises = workout.exercises.map(ex => {
      if (ex.id !== exerciseId) return ex;
      restSeconds = restSecondsFor(ex.exerciseId);
      const updatedSets = ex.sets.map(s => {
        if (s.id === setId) {
          nowCompleted = !s.completed;
          return { ...s, completed: nowCompleted };
        }
        return s;
      });
      return { ...ex, sets: updatedSets };
    });

    if (nowCompleted) {
      triggerHaptic(20);
      if (soundEnabled) soundManager.playCheck();
      // Il timer riparte da capo a ogni serie spuntata, con il recupero dell'esercizio
      // (in una superserie si riposa solo a giro finito)
      if (shouldRestAfter(updatedExercises, exerciseId, setId)) onStartRest(restSeconds);
    } else {
      triggerHaptic(8);
    }

    onUpdateWorkout({
      ...workout,
      exercises: updatedExercises,
      durationSeconds: elapsedSeconds
    });
  };

  const handleUpdateSet = (exerciseId: string, setId: string, field: 'weight' | 'reps', value: number) => {
    const updatedExercises = workout.exercises.map(ex => {
      if (ex.id !== exerciseId) return ex;
      return {
        ...ex,
        sets: ex.sets.map(s => (s.id === setId ? { ...s, [field]: value } : s))
      };
    });

    onUpdateWorkout({
      ...workout,
      exercises: updatedExercises,
      durationSeconds: elapsedSeconds
    });
  };

  const handleRemoveSet = (exerciseId: string, setId: string) => {
    triggerHaptic(8);
    const updatedExercises = workout.exercises.map(ex => {
      if (ex.id !== exerciseId) return ex;
      const filtered = ex.sets.filter(s => s.id !== setId);
      const renumbered = filtered.map((s, idx) => ({ ...s, setNumber: idx + 1 }));
      return { ...ex, sets: renumbered };
    });

    onUpdateWorkout({
      ...workout,
      exercises: updatedExercises,
      durationSeconds: elapsedSeconds
    });
  };

  const save = (exercises: WorkoutExercise[]) =>
    onUpdateWorkout({ ...workout, exercises, durationSeconds: elapsedSeconds });

  const handleRemoveExercise = (exerciseId: string) => {
    const ex = workout.exercises.find(e => e.id === exerciseId);
    const done = ex ? ex.sets.filter(s => s.completed).length : 0;
    if (done > 0 && !confirm(`Togliere "${ex?.name}"? Hai già segnato ${done} serie.`)) return;
    triggerHaptic(15);
    save(workout.exercises.filter(e => e.id !== exerciseId));
  };

  const handleMoveExercise = (exerciseId: string, dir: -1 | 1) => {
    const idx = workout.exercises.findIndex(e => e.id === exerciseId);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= workout.exercises.length) return;
    triggerHaptic(8);
    const copy = [...workout.exercises];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    save(copy);
  };

  // Copia nella serie i valori della stessa serie dell'ultima volta
  const handleCopyPrevious = (exerciseId: string, setId: string, prev: WorkoutSet) => {
    triggerHaptic(8);
    save(workout.exercises.map(ex =>
      ex.id !== exerciseId ? ex : {
        ...ex,
        sets: ex.sets.map(s => (s.id === setId ? { ...s, weight: prev.weight, reps: prev.reps } : s))
      }
    ));
  };

  // Mette il peso consigliato nelle serie ancora da fare
  const handleApplyWeight = (exerciseId: string, weight: number) => {
    triggerHaptic(12);
    save(workout.exercises.map(ex =>
      ex.id !== exerciseId ? ex : { ...ex, sets: ex.sets.map(s => (s.completed || s.isWarmup ? s : { ...s, weight })) }
    ));
  };

  // Cambia esercizio (es. macchina occupata). Le serie già fatte restano
  // all'esercizio di prima: quelle che mancano passano al nuovo, con i suoi pesi.
  // (Prima le serie fatte finivano sotto il nuovo esercizio e ne sporcavano lo storico.)
  const handleSwapExercise = (exerciseId: string, exDef: ExerciseDefinition) => {
    triggerHaptic(12);
    const last = getLastPerformance(pastSessions, exDef.id, scope);
    const withLast = (all: WorkoutSet[]) =>
      // Il riscaldamento era per l'esercizio di prima: al nuovo passano le serie vere
      (all.some(s => !s.isWarmup) ? all.filter(s => !s.isWarmup) : all).map((s, i) => {
        const p = last ? last[Math.min(i, last.length - 1)] : null;
        return {
          ...s,
          id: newId('set') + '_' + i,
          setNumber: i + 1,
          completed: false,
          isWarmup: undefined,
          // Mai fatto: niente pesi presi dall'esercizio di prima, il peso lo scrivi tu
          ...(p ? { weight: p.weight, reps: p.reps } : { weight: 0 })
        };
      });
    const out: WorkoutExercise[] = [];
    for (const ex of workout.exercises) {
      if (ex.id !== exerciseId) { out.push(ex); continue; }
      const done = ex.sets.filter(s => s.completed);
      const todo = ex.sets.filter(s => !s.completed);
      const swapped: WorkoutExercise = {
        ...ex,
        exerciseId: exDef.id,
        name: exDef.name,
        category: exDef.category,
        unit: exDef.unit,
        sets: withLast(todo.length > 0 ? todo : [ex.sets[ex.sets.length - 1]])
      };
      if (done.length === 0) {
        out.push({ ...swapped, id: ex.id });
      } else {
        out.push({ ...ex, supersetWithNext: undefined, sets: done.map((s, i) => ({ ...s, setNumber: i + 1 })) });
        out.push({ ...swapped, id: newId('we') });
      }
    }
    save(out);
    setSwapFor(null);
  };

  const handleRenameConfirm = () => {
    if (!renaming) return;
    const name = renaming.name.trim();
    if (!name) return;
    triggerHaptic(12);
    const ex = workout.exercises.find(e => e.id === renaming.weId);
    if (!ex) { setRenaming(null); return; }
    if (renaming.everywhere) {
      // Libreria, schede e storico: ci pensa App, che aggiorna anche questo allenamento
      onRenameExercise(ex.exerciseId, name);
    } else {
      save(workout.exercises.map(e => (e.id === renaming.weId ? { ...e, name } : e)));
    }
    setRenaming(null);
  };

  const handleSelectExercise = (exDef: ExerciseDefinition) => {
    triggerHaptic(12);
    // Stesse serie e pesi dell'ultima volta, se l'hai già fatto
    const last = getLastPerformance(pastSessions, exDef.id, scope);
    const sets: WorkoutSet[] = last
      ? last.map((s, i) => ({ id: newId('set') + '_' + i, setNumber: i + 1, weight: s.weight, reps: s.reps, completed: false }))
      : [{ id: newId('set'), setNumber: 1, weight: 20, reps: 10, completed: false }];
    const newEx: WorkoutExercise = {
      id: newId('we'),
      exerciseId: exDef.id,
      name: exDef.name,
      category: exDef.category,
      unit: exDef.unit,
      sets
    };

    save([...workout.exercises, newEx]);
    setShowAddExerciseModal(false);
  };

  const handleFinish = () => {
    const doneSets = workout.exercises.reduce((n, ex) => n + ex.sets.filter(s => s.completed).length, 0);
    if (doneSets === 0 && !confirm("Non hai spuntato nessuna serie. Salvare comunque l'allenamento?")) return;

    triggerHaptic(35);
    try {
      confetti({
        particleCount: 80,
        spread: 60,
        origin: { y: 0.6 }
      });
    } catch {
      // Ignore
    }

    if (soundEnabled) {
      soundManager.playWorkoutFinished();
    }

    onFinishWorkout({
      ...workout,
      completed: true,
      endTime: Date.now(),
      durationSeconds: elapsedSeconds,
      totalVolumeKg: sessionVolume(workout)
    });
  };


  const menuExercise = workout.exercises.find(e => e.id === menuFor) || null;
  const menuIndex = menuExercise ? workout.exercises.indexOf(menuExercise) : -1;

  const menuActions: { icon: typeof Pencil; label: string; onClick: () => void; danger?: boolean }[] = menuExercise
    ? [
        { icon: TrendingUp, label: 'Progressi e sessioni precedenti', onClick: () => setProgressFor({ exerciseId: menuExercise.exerciseId, name: menuExercise.name }) },
        ...(exercisesLibrary.some(e => e.id === menuExercise.exerciseId)
          ? [{ icon: StickyNote, label: 'Appunto (es. sedile al 4)', onClick: () => openNote(menuExercise) }]
          : []),
        { icon: Pencil, label: 'Rinomina', onClick: () => setRenaming({ weId: menuExercise.id, name: menuExercise.name, everywhere: true }) },
        { icon: Repeat, label: 'Cambia esercizio (macchina occupata?)', onClick: () => setSwapFor(menuExercise.id) },
        ...(menuIndex < workout.exercises.length - 1
          ? [menuExercise.supersetWithNext
              ? { icon: Unlink, label: 'Sciogli la superserie', onClick: () => handleToggleSuperset(menuExercise.id) }
              : { icon: Link2, label: 'Superserie con il prossimo', onClick: () => handleToggleSuperset(menuExercise.id) }]
          : []),
        ...(menuIndex > 0 ? [{ icon: ChevronUp, label: 'Sposta su', onClick: () => handleMoveExercise(menuExercise.id, -1) }] : []),
        ...(menuIndex < workout.exercises.length - 1 ? [{ icon: ChevronDown, label: 'Sposta giù', onClick: () => handleMoveExercise(menuExercise.id, 1) }] : []),
        { icon: Trash2, label: 'Togli da questo allenamento', danger: true, onClick: () => handleRemoveExercise(menuExercise.id) }
      ]
    : [];

  return (
    <div className="fixed inset-0 bg-slate-950 z-50 flex flex-col overflow-hidden">
      {/* Barra in alto */}
      <div className="ios-glass border-b border-slate-800/80 shadow-lg">
        {/* Spazio per la barra di stato (più alto su iPhone per notch e Dynamic Island) */}
        <div className="status-bar-spacer w-full select-none pointer-events-none" />
        <div className="px-4 pb-3 pt-1 flex items-center justify-between">
          <div className="flex-1 mr-2 min-w-0">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping shrink-0" />
              <input
                type="text"
                value={workout.title}
                onChange={e => onUpdateWorkout({ ...workout, title: e.target.value })}
                className="bg-transparent font-extrabold text-[17px] text-white outline-none w-full border-b border-transparent focus:border-emerald-500 transition-colors"
                placeholder="Nome Allenamento"
              />
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-400 font-mono mt-0.5">
              <Clock className="w-3.5 h-3.5 text-emerald-400" />
              <span>{formatTimer(elapsedSeconds)}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Chiudi = riduci: l'allenamento resta salvato e in corso */}
            <button
              onClick={() => { triggerHaptic(8); onMinimize(); }}
              className="flex items-center gap-1 px-3 py-2 text-xs font-bold text-slate-300 rounded-xl bg-slate-800/80 active:scale-95 transition"
              title="Chiudi: l'allenamento resta in corso"
            >
              <ChevronDown className="w-4 h-4" />
              <span>Chiudi</span>
            </button>
            <button
              onClick={handleFinish}
              className="flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-xs rounded-xl shadow-lg shadow-emerald-500/25 active:scale-95 transition"
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>Termina</span>
            </button>
          </div>
        </div>
      </div>

      {/* Esercizi */}
      <div className="flex-1 overflow-y-auto ios-scroll p-4 space-y-4 pb-[calc(env(safe-area-inset-bottom,0px)+9rem)]">
        {workout.exercises.length === 0 ? (
          <div className="text-center py-14 px-4 rounded-3xl border border-dashed border-slate-800 bg-slate-900/40">
            <Dumbbell className="w-12 h-12 text-slate-600 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-200">Nessun esercizio ancora inserito</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-xs mx-auto">
              Aggiungi il tuo primo esercizio per iniziare a registrare pesi e ripetizioni!
            </p>
            <button
              onClick={() => setShowAddExerciseModal(true)}
              className="mt-4 inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-emerald-500 text-slate-950 font-bold text-sm shadow-lg shadow-emerald-500/25 active:scale-95 transition"
            >
              <Plus className="w-4 h-4" />
              <span>Aggiungi Esercizio</span>
            </button>
          </div>
        ) : (
          workout.exercises.map((exercise, exIndex) => {
            const lastSession = getLastSessionFor(pastSessions, exercise.exerciseId, scope);
            const last = lastSession ? lastSession.sets : null;
            const top = topOfRange(exercise.targetReps);
            const unit = exercise.unit ?? 'reps';
            const workCount = exercise.sets.filter(s => !s.isWarmup).length;
            const suggestIncrease = unit === 'reps' && shouldIncreaseWeight(last, exercise.targetReps, workCount);
            const increment = exercisesLibrary.find(e => e.id === exercise.exerciseId)?.increment ?? 2.5;
            const nextWeight = last ? Math.round((last[0].weight + increment) * 100) / 100 : 0;
            const linkedNext = !!exercise.supersetWithNext && exIndex < workout.exercises.length - 1;
            const doneCount = exercise.sets.filter(s => s.completed).length;
            return (
              <React.Fragment key={exercise.id}>
              <div className={`ios-glass-card rounded-2xl p-4 shadow-xl ${linkedNext || workout.exercises[exIndex - 1]?.supersetWithNext ? 'ring-1 ring-sky-400/50' : ''}`}>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <button
                    onClick={() => { triggerHaptic(8); setProgressFor({ exerciseId: exercise.exerciseId, name: exercise.name }); }}
                    className="text-left min-w-0 flex-1 active:opacity-70"
                    title="Vedi i progressi"
                  >
                    <h4 className="font-extrabold text-[16px] text-white tracking-tight leading-snug">{exercise.name}</h4>
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                      <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-slate-800/80 text-emerald-400">
                        {CATEGORY_LABELS[exercise.category] ?? exercise.category}
                      </span>
                      {exercise.targetReps && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800/80 text-slate-300">
                          <Target className="w-3 h-3" /> {workCount} × {exercise.targetReps}{unit === 'seconds' ? ' s' : unit === 'minutes' ? ' min' : ''}
                        </span>
                      )}
                      <span className="text-[10px] font-bold text-slate-500">{doneCount}/{exercise.sets.length} fatte</span>
                    </div>
                  </button>
                  <button
                    onClick={() => { triggerHaptic(8); setMenuFor(exercise.id); }}
                    className="w-9 h-9 -mr-1 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 flex items-center justify-center active:scale-90 transition shrink-0"
                    title="Altre azioni"
                    aria-label="Altre azioni"
                  >
                    <MoreHorizontal className="w-5 h-5" />
                  </button>
                </div>

                {noteOf(exercise.exerciseId) && (
                  <button
                    onClick={() => { triggerHaptic(8); openNote(exercise); }}
                    className="w-full mb-2.5 flex items-start gap-2 text-left text-[13px] text-amber-200 active:opacity-70"
                  >
                    <StickyNote className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span className="whitespace-pre-wrap break-words min-w-0">{noteOf(exercise.exerciseId)}</span>
                  </button>
                )}

                {/* Cosa hai fatto l'ultima volta, serie per serie */}
                {lastSession ? (
                  <div className="mb-2.5 p-2.5 rounded-xl bg-slate-950/60 border border-slate-800">
                    <div className="flex items-start gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <History className={`w-3.5 h-3.5 shrink-0 ${lastSession.sameRoutine || !workout.routineId ? 'text-emerald-400' : 'text-amber-400'}`} />
                      <span>
                        {lastSession.sameRoutine
                          ? <>Ultima volta in questa scheda · {formatShortDate(lastSession.date)}</>
                          : workout.routineId
                            ? <>Mai fatto in questa scheda · <span className="normal-case">l'ultima volta in "{lastSession.title}"</span>, {formatShortDate(lastSession.date)}</>
                            : <>Ultima volta · {formatShortDate(lastSession.date)} · <span className="normal-case">"{lastSession.title}"</span></>}
                      </span>
                    </div>
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                      {lastSession.sets.map((s, i) => (
                        <div key={s.id + '_' + i} className="flex items-baseline gap-1.5 px-2 py-1.5 rounded-lg bg-slate-800/70">
                          <span className="text-[11px] font-bold text-slate-400">{i + 1}ª serie</span>
                          <span className="text-[13px] font-extrabold text-white font-mono">
                            {formatSetLong(s, unit)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="mb-2.5 text-[11px] text-slate-500">Prima volta: nessun allenamento precedente con questo esercizio.</div>
                )}

                {suggestIncrease && last && (
                  <div className="mb-2.5 flex items-center gap-2 p-2.5 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-[11px] text-emerald-200">
                    <ArrowUp className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="flex-1">
                      L'ultima volta hai chiuso tutte le serie a {top} con {formatKg(last[0].weight)} kg:
                      oggi prova <strong className="text-white">+{formatKg(increment)} kg</strong>.
                    </span>
                    {exercise.sets.some(s => !s.completed && !s.isWarmup && s.weight !== nextWeight) && (
                      <button
                        onClick={() => handleApplyWeight(exercise.id, nextWeight)}
                        className="shrink-0 px-3 py-2 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs active:scale-95 transition"
                      >
                        Metti {formatKg(nextWeight)}
                      </button>
                    )}
                  </div>
                )}

                {/* Intestazione tabella serie */}
                <div className="grid grid-cols-12 gap-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5 px-1">
                  <span className="col-span-1 text-center">#</span>
                  <span className="col-span-3 text-center">Ultima</span>
                  <span className="col-span-3 text-center">Kg</span>
                  <span className="col-span-3 text-center">{unit === 'seconds' ? 'Secondi' : unit === 'minutes' ? 'Minuti' : 'Reps'}</span>
                  <span className="col-span-2 text-center">Fatto</span>
                </div>

                <div className="space-y-1.5">
                  {exercise.sets.map((set, i) => {
                    // Il riscaldamento non si confronta: la numerazione conta solo le serie vere
                    const workIndex = exercise.sets.slice(0, i).filter(s => !s.isWarmup).length;
                    const prev = last && !set.isWarmup ? last[workIndex] : undefined;
                    const better = !!prev && (set.weight > prev.weight || (set.weight === prev.weight && set.reps > prev.reps));
                    const worse = !!prev && (set.weight < prev.weight || (set.weight === prev.weight && set.reps < prev.reps));
                    return (
                      <div
                        key={set.id}
                        className={`grid grid-cols-12 gap-1.5 items-center p-1 rounded-xl transition ${
                          set.completed
                            ? 'bg-emerald-950/30 border border-emerald-500/40'
                            : 'bg-slate-900/60 border border-slate-800/80'
                        }`}
                      >
                        {/* Tocca il numero per segnare la serie come riscaldamento */}
                        <button
                          onClick={() => handleToggleWarmup(exercise.id, set.id)}
                          aria-label={set.isWarmup ? 'Riscaldamento: tocca per farla contare' : `Serie ${workIndex + 1}: tocca per segnarla come riscaldamento`}
                          className={`col-span-1 h-10 rounded-lg text-center font-bold text-xs font-mono active:bg-slate-800 ${set.isWarmup ? 'text-orange-400' : 'text-slate-400'}`}
                        >
                          {set.isWarmup ? 'R' : workIndex + 1}
                        </button>

                        {/* Serie dell'ultima volta: toccala per copiarla */}
                        <button
                          disabled={!prev}
                          onClick={() => prev && handleCopyPrevious(exercise.id, set.id, prev)}
                          className="col-span-3 h-10 rounded-lg flex items-center justify-center gap-0.5 text-[12px] font-mono text-slate-300 enabled:active:bg-slate-800 enabled:active:scale-95 transition"
                          title={prev ? "Copia i valori dell'ultima volta" : undefined}
                        >
                          {prev ? (
                            <>
                              <span>{formatSetShort(prev, unit)}</span>
                              {better && <ArrowUp className="w-3 h-3 text-emerald-400 shrink-0" aria-label="meglio dell'ultima volta" />}
                              {worse && <ArrowDown className="w-3 h-3 text-amber-400 shrink-0" aria-label="sotto l'ultima volta" />}
                            </>
                          ) : (
                            <span className="text-slate-600">—</span>
                          )}
                        </button>

                        <div className="col-span-3 bg-slate-950 rounded-lg border border-slate-700/80 focus-within:border-emerald-500">
                          <NumberField
                            value={set.weight}
                            onValueChange={(v) => handleUpdateSet(exercise.id, set.id, 'weight', v)}
                            placeholder="0"
                            aria-label={`Kg serie ${set.setNumber}`}
                            className="w-full text-center h-10 font-bold text-[16px] text-white bg-transparent outline-none font-mono"
                          />
                        </div>

                        <div className="col-span-3 bg-slate-950 rounded-lg border border-slate-700/80 focus-within:border-emerald-500">
                          <NumberField
                            value={set.reps}
                            decimals={false}
                            onValueChange={(v) => handleUpdateSet(exercise.id, set.id, 'reps', v)}
                            placeholder="0"
                            aria-label={`${unit === 'seconds' ? 'Secondi' : unit === 'minutes' ? 'Minuti' : 'Ripetizioni'} serie ${set.setNumber}`}
                            className="w-full text-center h-10 font-bold text-[16px] text-white bg-transparent outline-none font-mono"
                          />
                        </div>

                        <div className="col-span-2 flex items-center justify-center">
                          <button
                            onClick={() => handleToggleSetCompleted(exercise.id, set.id)}
                            className={`w-10 h-10 rounded-xl flex items-center justify-center transition active:scale-90 ${
                              set.completed
                                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/30'
                                : 'bg-slate-800 text-slate-500 hover:text-slate-200'
                            }`}
                            aria-label={set.completed ? 'Segna come non fatta' : 'Segna come fatta'}
                          >
                            <Check className="w-5 h-5 stroke-[3]" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-3 flex items-center justify-between pt-2 border-t border-slate-800/80">
                  <button
                    onClick={() => handleAddSet(exercise.id)}
                    className="flex items-center gap-1.5 text-xs font-bold text-emerald-400 py-1.5 px-2.5 rounded-xl hover:bg-slate-800 active:scale-95 transition"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Aggiungi Serie</span>
                  </button>
                  <button
                    onClick={() => handleAddWarmup(exercise.id)}
                    className="flex items-center gap-1 text-xs font-bold text-orange-400 py-1.5 px-2 rounded-xl active:scale-95 transition"
                  >
                    <Flame className="w-3.5 h-3.5" />
                    <span>Riscaldamento</span>
                  </button>

                  {exercise.sets.length > 1 && (
                    <button
                      onClick={() => handleRemoveSet(exercise.id, exercise.sets[exercise.sets.length - 1].id)}
                      className="text-xs text-slate-500 hover:text-slate-400 py-1 px-2 active:scale-95 transition"
                    >
                      Rimuovi ultima
                    </button>
                  )}
                </div>
              </div>
              {linkedNext && (
                <div className="!my-1.5 flex items-center justify-center gap-1.5 text-xs font-bold text-sky-300">
                  <Link2 className="w-3.5 h-3.5" />
                  Superserie: passa subito al prossimo
                </div>
              )}
              </React.Fragment>
            );
          })
        )}

        {workout.exercises.length > 0 && (
          <button
            onClick={() => setShowAddExerciseModal(true)}
            className="w-full py-4 rounded-2xl border border-dashed border-slate-700 hover:border-emerald-500/50 bg-slate-900/50 text-slate-300 font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition shadow-lg"
          >
            <Plus className="w-4 h-4 text-emerald-400" />
            <span>Aggiungi Altro Esercizio</span>
          </button>
        )}

        {/* Scartare è un'azione a parte, lontana da "Termina" e da "Chiudi" */}
        <div className="pt-6 text-center">
          <button
            onClick={onCancelWorkout}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-500 hover:text-red-400 rounded-xl active:scale-95 transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Scarta allenamento</span>
          </button>
        </div>
      </div>

      {/* Timer di recupero */}
      {restTimer}

      {/* Appunto sull'esercizio: resta per tutte le volte dopo */}
      {noteFor && (
        <BottomSheet
          title="Appunto"
          subtitle={noteFor.name}
          zIndex="z-[60]"
          onClose={() => setNoteFor(null)}
          footer={
            <button
              onClick={() => { triggerHaptic(12); onSaveExerciseNote(noteFor.exerciseId, noteFor.text); setNoteFor(null); }}
              className="w-full py-3.5 rounded-2xl bg-emerald-500 text-slate-950 font-black text-sm active:scale-95 transition"
            >
              Salva appunto
            </button>
          }
        >
          <div className="p-4">
            <textarea
              autoFocus
              rows={3}
              value={noteFor.text}
              onChange={(e) => setNoteFor({ ...noteFor, text: e.target.value })}
              placeholder="Es. sedile al 4, presa stretta"
              aria-label="Appunto sull'esercizio"
              className="w-full px-3.5 py-3 bg-slate-950 border border-slate-700 rounded-xl text-white placeholder-slate-500 outline-none focus:border-emerald-500 resize-none"
            />
            <p className="text-xs text-slate-400 mt-2">Lo ritrovi ogni volta che fai questo esercizio.</p>
          </div>
        </BottomSheet>
      )}

      {/* Menu azioni dell'esercizio */}
      {menuExercise && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[60] flex flex-col justify-end" onClick={() => setMenuFor(null)}>
          <div
            className="bg-slate-900 border-t border-slate-800 rounded-t-[28px] p-3 pb-[calc(env(safe-area-inset-bottom,0px)+1rem)] space-y-1"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-slate-700/80 rounded-full mx-auto mb-2" />
            <div className="px-2 pb-2 text-sm font-extrabold text-white truncate">{menuExercise.name}</div>
            {menuActions.map(({ icon: Icon, label, onClick, danger }) => (
              <button
                key={label}
                onClick={() => { triggerHaptic(8); setMenuFor(null); onClick(); }}
                className={`w-full flex items-center gap-3 px-3 py-3.5 rounded-2xl text-sm font-bold active:bg-slate-800 transition ${danger ? 'text-red-400' : 'text-slate-100'}`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Rinomina esercizio */}
      {renaming && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[60] flex items-end justify-center" onClick={() => setRenaming(null)}>
          <div
            className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-t-[28px] p-4 pb-[calc(env(safe-area-inset-bottom,0px)+1rem)] space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-extrabold text-base text-white">Rinomina esercizio</h3>
            <input
              type="text"
              autoFocus
              value={renaming.name}
              onChange={(e) => setRenaming({ ...renaming, name: e.target.value })}
              onKeyDown={(e) => { if (e.key === 'Enter') handleRenameConfirm(); }}
              className="w-full px-3.5 py-3 bg-slate-950 border border-slate-700 rounded-xl text-[16px] text-white outline-none focus:border-emerald-500"
            />
            <div className="grid grid-cols-1 gap-1.5">
              {[
                { v: true, title: 'Ovunque', desc: 'Nella libreria, nelle schede e nello storico: i progressi restano uniti' },
                { v: false, title: 'Solo in questo allenamento', desc: 'Altrove resta il nome di prima' }
              ].map(o => (
                <button
                  key={String(o.v)}
                  onClick={() => { triggerHaptic(6); setRenaming({ ...renaming, everywhere: o.v }); }}
                  className={`text-left p-3 rounded-2xl border transition ${renaming.everywhere === o.v ? 'border-emerald-500 bg-emerald-950/30' : 'border-slate-800 bg-slate-950/60'}`}
                >
                  <div className="text-sm font-bold text-white">{o.title}</div>
                  <div className="text-[11px] text-slate-400">{o.desc}</div>
                </button>
              ))}
            </div>
            <div className="flex gap-2 pt-1">
              <button onClick={() => setRenaming(null)} className="flex-1 py-3 rounded-2xl bg-slate-800 text-slate-300 font-bold text-sm active:scale-95 transition">
                Lascia stare
              </button>
              <button
                onClick={handleRenameConfirm}
                disabled={!renaming.name.trim()}
                className="flex-1 py-3 rounded-2xl bg-emerald-500 disabled:opacity-40 text-slate-950 font-black text-sm active:scale-95 transition"
              >
                Salva nome
              </button>
            </div>
          </div>
        </div>
      )}

      {showAddExerciseModal && (
        <ExercisePicker
          title="Scegli Esercizio"
          exercisesLibrary={exercisesLibrary}
          onCreate={onAddNewExerciseToLibrary}
          onSelect={handleSelectExercise}
          onClose={() => setShowAddExerciseModal(false)}
        />
      )}

      {swapFor && (
        <ExercisePicker
          title="Cambia con..."
          exercisesLibrary={exercisesLibrary}
          onCreate={onAddNewExerciseToLibrary}
          onSelect={(ex) => handleSwapExercise(swapFor, ex)}
          onClose={() => setSwapFor(null)}
        />
      )}

      {progressFor && (
        <ExerciseProgressSheet
          exerciseId={progressFor.exerciseId}
          fallbackName={progressFor.name}
          exercisesLibrary={exercisesLibrary}
          sessions={pastSessions}
          onClose={() => setProgressFor(null)}
        />
      )}
    </div>
  );
};
