import React, { useMemo, useState } from 'react';
import {
  Play,
  Plus,
  Dumbbell,
  Clock,
  ChevronRight,
  Edit2,
  Trash2,
  Layers,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Share2,
  Download,
  BookOpen
} from 'lucide-react';
import {
  ExerciseDefinition,
  MuscleCategory,
  WorkoutRoutine,
  WorkoutSession
} from '../../types';
import { WORKOUT_GUIDELINES } from '../../utils/defaults';
import { RoutineManagerModal } from './RoutineManagerModal';
import { ExerciseLibraryModal } from './ExerciseLibraryModal';
import { buildRoutineShareLink, parseRoutineShare, SharedRoutinePayload, shareLink } from '../../utils/share';
import { haptic } from '../../utils/platform';
import { Storage } from '../../utils/storage';
import { daysAgoLabel, getLastSessionOfRoutine, getNextRoutineId } from '../../utils/insights';
import { WeekCard } from './WeekCard';

interface WorkoutTabProps {
  activeWorkout: WorkoutSession | null;
  routines: WorkoutRoutine[];
  exercisesLibrary: ExerciseDefinition[];
  completedSessions: WorkoutSession[];
  onStartFreeWorkout: () => void;
  onStartRoutineWorkout: (routine: WorkoutRoutine) => void;
  onResumeWorkout: () => void;
  onSaveRoutine: (routine: WorkoutRoutine) => void;
  onDeleteRoutine: (id: string) => void;
  onAddNewExercise: (name: string, category: MuscleCategory) => ExerciseDefinition;
  onViewHistory: () => void;
  onImportSharedRoutine: (shared: SharedRoutinePayload) => boolean;
  onUpdateExercise: (exercise: ExerciseDefinition) => void;
  onDeleteExercise: (id: string) => void;
  defaultRestSeconds: number;
}

export const WorkoutTab: React.FC<WorkoutTabProps> = ({
  activeWorkout,
  routines,
  exercisesLibrary,
  completedSessions,
  onStartFreeWorkout,
  onStartRoutineWorkout,
  onResumeWorkout,
  onSaveRoutine,
  onDeleteRoutine,
  onAddNewExercise,
  onViewHistory,
  onImportSharedRoutine,
  onUpdateExercise,
  onDeleteExercise,
  defaultRestSeconds
}) => {
  const [editingRoutine, setEditingRoutine] = useState<WorkoutRoutine | null | 'new'>(null);
  const [showGuidelines, setShowGuidelines] = useState<boolean>(false);

  const triggerHaptic = (ms = 10) => haptic(ms);
  const [shareNotice, setShareNotice] = useState<string | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);

  // Le regole del PDF valgono solo per la scheda del crociato
  const hasPdfPlan = routines.some((r) => r.id.startsWith('routine_day'));

  const handleShareRoutine = async (routine: WorkoutRoutine) => {
    triggerHaptic(10);
    const url = buildRoutineShareLink(routine, exercisesLibrary);
    const res = await shareLink(
      `Scheda ${routine.name}`,
      `Ti passo la mia scheda "${routine.name}" per FitPulse: apri il link per importarla.`,
      url
    );
    if (res === 'copied') setShareNotice('Link copiato: incollalo in chat al tuo amico.');
    else if (res === 'failed') setShareNotice('Non sono riuscito a condividere il link.');
    if (res !== 'shared') setTimeout(() => setShareNotice(null), 3500);
  };

  const handleImportFromText = () => {
    triggerHaptic(8);
    const text = prompt('Incolla qui il link della scheda che ti hanno mandato:');
    if (!text) return;
    const shared = parseRoutineShare(text);
    if (!shared) {
      alert('Il link non sembra una scheda FitPulse valida.');
      return;
    }
    onImportSharedRoutine(shared);
  };

  const nextRoutineId = useMemo(() => getNextRoutineId(completedSessions, routines), [completedSessions, routines]);

  // Promemoria del backup: i dati stanno solo su questo telefono
  const [toBackup, setToBackup] = useState(() => Storage.sessionsToBackup(completedSessions));
  const handleBackupNow = async () => {
    triggerHaptic(12);
    try {
      if (await Storage.exportBackupToFile()) setToBackup(0);
    } catch {
      alert('Backup non riuscito: riprova da Profilo, "Esporta Backup".');
    }
  };
  const handleBackupLater = () => {
    triggerHaptic(8);
    Storage.snoozeBackup();
    setToBackup(0);
  };

  const totalWorkouts = completedSessions.length;
  const recentWorkouts = completedSessions.slice(0, 3);

  return (
    <div className="space-y-4 pb-28">
      {/* Active Workout Resume Card (if any ongoing) */}
      {activeWorkout && (
        <div className="bg-gradient-to-r from-emerald-600 to-teal-700 rounded-3xl p-5 shadow-xl shadow-emerald-950/40 text-slate-950 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider bg-slate-950 text-emerald-400 px-2.5 py-1 rounded-full">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse mr-1 align-middle" />In corso
              </span>
              <h3 className="text-xl font-black mt-2 text-white">{activeWorkout.title}</h3>
              <p className="text-xs text-emerald-100 mt-0.5">
                {activeWorkout.exercises.length} esercizi ·{' '}
                {activeWorkout.exercises.reduce((n, ex) => n + ex.sets.filter((st) => st.completed).length, 0)}/
                {activeWorkout.exercises.reduce((n, ex) => n + ex.sets.length, 0)} serie fatte
              </p>
            </div>
            <button
              onClick={() => { triggerHaptic(15); onResumeWorkout(); }}
              className="px-5 py-3 rounded-2xl bg-slate-950 text-white font-extrabold text-sm flex items-center gap-2 shadow-2xl active:scale-95 transition"
            >
              <span>Riprendi</span>
              <Play className="w-4 h-4 fill-current" />
            </button>
          </div>
        </div>
      )}

      {totalWorkouts > 0 && <WeekCard sessions={completedSessions} />}

      {toBackup > 0 && !activeWorkout && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25">
          <div className="text-sm font-extrabold text-white">Salva una copia dei tuoi dati</div>
          <p className="text-xs text-slate-300 mt-1">
            {toBackup} allenamenti sono solo su questo telefono: se lo perdi o cancelli i dati del browser, spariscono.
          </p>
          <div className="flex gap-2 mt-3">
            <button
              onClick={handleBackupLater}
              className="flex-1 py-2.5 rounded-xl bg-slate-800 text-slate-300 font-bold text-xs active:scale-95 transition"
            >
              Tra una settimana
            </button>
            <button
              onClick={handleBackupNow}
              className="flex-1 py-2.5 rounded-xl bg-amber-400 text-slate-950 font-black text-xs active:scale-95 transition"
            >
              Salva ora
            </button>
          </div>
        </div>
      )}

      {/* Program Guidelines Card (Tutela Crociato & Progressione PDF) */}
      {hasPdfPlan && (
      <div className="ios-glass-card rounded-2xl p-4 shadow-lg border border-emerald-500/30">
        <div
          onClick={() => { triggerHaptic(8); setShowGuidelines(!showGuidelines); }}
          className="flex items-center justify-between cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h4 className="font-extrabold text-sm text-white flex items-center gap-1.5">
                Scheda 3 Giorni • Tutela Crociato
              </h4>
              <p className="text-[11px] text-slate-400">
                Regole RIR 1-2, progressione e riscaldamento ginocchio
              </p>
            </div>
          </div>
          {showGuidelines ? (
            <ChevronUp className="w-4 h-4 text-slate-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400" />
          )}
        </div>

        {showGuidelines && (
          <div className="mt-3 pt-3 border-t border-slate-800 space-y-2.5 text-xs text-slate-300">
            {WORKOUT_GUIDELINES.rules.map((rule, idx) => (
              <div key={idx} className="p-2.5 bg-slate-950/60 rounded-xl border border-slate-800/80">
                <div className="font-bold text-emerald-400 mb-0.5">{rule.title}</div>
                <div className="text-slate-300 text-[11px] leading-relaxed">{rule.desc}</div>
              </div>
            ))}
          </div>
        )}
      </div>
      )}

      {/* Hero Quick Action */}
      <div className="flex gap-3">
        <button
          onClick={() => { triggerHaptic(12); onStartFreeWorkout(); }}
          className="flex-1 p-4 rounded-3xl ios-glass-card hover:border-emerald-500/40 flex items-center justify-between group active:scale-[0.98] transition shadow-lg"
        >
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 group-hover:scale-105 transition">
              <Plus className="w-6 h-6 stroke-[2.5]" />
            </div>
            <div className="text-left">
              <div className="font-extrabold text-white text-[16px]">Allenamento Libero</div>
              <div className="text-xs text-slate-400">Registra serie e carichi al volo</div>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-slate-500 group-hover:text-emerald-400 transition" />
        </button>
      </div>

      <button
        onClick={() => { triggerHaptic(8); setLibraryOpen(true); }}
        className="w-full px-4 py-3 rounded-2xl ios-glass-card flex items-center justify-between active:scale-[0.98] transition"
      >
        <div className="flex items-center gap-3">
          <BookOpen className="w-5 h-5 text-emerald-400" />
          <div className="text-left">
            <div className="font-bold text-sm text-white">I tuoi esercizi</div>
            <div className="text-[11px] text-slate-400">{exercisesLibrary.length} in libreria · rinomina, recupero, progressi</div>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-slate-500" />
      </button>

      {/* Routines / Schede Section */}
      <div>
        <div className="flex items-center justify-between mb-3 px-1">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-emerald-400" />
            <h3 className="font-extrabold text-[17px] text-white tracking-tight whitespace-nowrap">Le Tue Schede</h3>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={handleImportFromText}
              className="flex items-center gap-1 text-xs font-bold text-slate-300 px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 active:scale-90 transition"
              title="Importa una scheda ricevuta"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Importa</span>
            </button>
            <button
              onClick={() => { triggerHaptic(8); setEditingRoutine('new'); }}
              className="flex items-center gap-1 text-xs font-bold text-emerald-400 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 active:scale-90 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="whitespace-nowrap">Nuova</span>
            </button>
          </div>
        </div>

        {shareNotice && (
          <div className="mb-2.5 p-3 bg-slate-800/80 border border-slate-700 rounded-xl text-xs text-emerald-400 font-semibold">
            {shareNotice}
          </div>
        )}

        {routines.length === 0 && (
          <div className="p-5 rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 text-center text-xs text-slate-400">
            Nessuna scheda. Tocca <strong className="text-emerald-400">Nuova Scheda</strong> per creare la tua,
            oppure <strong className="text-slate-200">Importa</strong> per usare quella di un amico.
          </div>
        )}

        <div className="space-y-2.5">
          {routines.map((routine) => {
            const lastDone = getLastSessionOfRoutine(completedSessions, routine);
            const isNext = routine.id === nextRoutineId;
            return (
            <div
              key={routine.id}
              className={`ios-glass-card rounded-2xl p-4 shadow-lg transition ${isNext ? 'ring-1 ring-emerald-500/60' : ''}`}
            >
              {isNext && <div className="text-xs font-bold text-emerald-400 mb-1">Oggi tocca a questa</div>}
              <h4 className="font-extrabold text-[16px] text-white tracking-tight">{routine.name}</h4>
              {routine.description && (
                <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">
                  {routine.description}
                </p>
              )}
              <div className="flex items-center justify-between mt-3">
                <span className="text-[11px] text-slate-400 leading-snug">
                  <span className="block font-bold text-emerald-400">{routine.exercises.length} esercizi</span>
                  {lastDone ? `Fatta ${daysAgoLabel(lastDone.date)}` : 'Mai fatta'}
                </span>

                <div className="flex items-center gap-0.5">
                  <button
                    onClick={() => handleShareRoutine(routine)}
                    className="p-2 text-slate-400 hover:text-white rounded-xl active:scale-90 transition"
                    title="Condividi con un amico"
                  >
                    <Share2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => { triggerHaptic(8); setEditingRoutine(routine); }}
                    className="p-2 text-slate-400 hover:text-white rounded-xl active:scale-90 transition"
                    title="Modifica"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => {
                      if (confirm(`Eliminare la scheda "${routine.name}"?`)) {
                        triggerHaptic(12);
                        onDeleteRoutine(routine.id);
                      }
                    }}
                    className="p-2 text-slate-500 hover:text-red-400 rounded-xl active:scale-90 transition"
                    title="Elimina"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => { triggerHaptic(15); onStartRoutineWorkout(routine); }}
                    className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs shadow-md shadow-emerald-500/25 active:scale-90 transition ml-1"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Inizia</span>
                  </button>
                </div>
              </div>
            </div>
            );
          })}
        </div>
      </div>

      {/* Recent Workouts Widget */}
      {totalWorkouts > 0 && <div>
        <div className="flex items-center justify-between mb-3 px-1">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-emerald-400" />
            <h3 className="font-extrabold text-[17px] text-white tracking-tight">Ultimi Allenamenti</h3>
          </div>
          {totalWorkouts > 0 && (
            <button
              onClick={() => { triggerHaptic(8); onViewHistory(); }}
              className="text-xs font-bold text-slate-400 hover:text-emerald-400 active:scale-95 transition"
            >
              Vedi Tutti ({totalWorkouts})
            </button>
          )}
        </div>

        <div className="space-y-2">
          {recentWorkouts.map((sess) => {
            const dateFormatted = new Date(sess.date).toLocaleDateString('it-IT', {
              weekday: 'short',
              day: 'numeric',
              month: 'short'
            });
            return (
              <div
                key={sess.id}
                className="p-3.5 ios-glass-card rounded-2xl flex items-center justify-between"
              >
                <div>
                  <div className="font-extrabold text-sm text-white">{sess.title}</div>
                  <div className="flex items-center gap-2.5 mt-0.5 text-xs text-slate-400">
                    <span>{dateFormatted}</span>
                    <span>•</span>
                    <span>{Math.round(sess.durationSeconds / 60)} min</span>
                    <span>•</span>
                    <span className="text-emerald-400 font-bold">{sess.totalVolumeKg} kg</span>
                  </div>
                </div>
                <div className="text-xs font-bold text-slate-400 px-2.5 py-1 bg-slate-800/80 rounded-xl">
                  {sess.exercises.length} es.
                </div>
              </div>
            );
          })}
        </div>
      </div>}

      {libraryOpen && (
        <ExerciseLibraryModal
          exercisesLibrary={exercisesLibrary}
          routines={routines}
          sessions={completedSessions}
          defaultRestSeconds={defaultRestSeconds}
          onCreate={onAddNewExercise}
          onUpdate={onUpdateExercise}
          onDelete={onDeleteExercise}
          onClose={() => setLibraryOpen(false)}
        />
      )}

      {/* Routine Manager Modal */}
      {editingRoutine && (
        <RoutineManagerModal
          routineToEdit={editingRoutine === 'new' ? null : editingRoutine}
          exercisesLibrary={exercisesLibrary}
          onAddNewExercise={onAddNewExercise}
          onSave={onSaveRoutine}
          onClose={() => setEditingRoutine(null)}
        />
      )}
    </div>
  );
};
