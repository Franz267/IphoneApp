import React, { useState } from 'react';
import { X, Plus, Trash2, ChevronUp, ChevronDown, Link2 } from 'lucide-react';
import { ExerciseDefinition, MuscleCategory, WorkoutRoutine } from '../../types';
import { NumberField } from '../NumberField';
import { ExercisePicker } from './ExercisePicker';

interface RoutineManagerModalProps {
  routineToEdit?: WorkoutRoutine | null;
  exercisesLibrary: ExerciseDefinition[];
  onAddNewExercise: (name: string, category: MuscleCategory) => ExerciseDefinition;
  onSave: (routine: WorkoutRoutine) => void;
  onClose: () => void;
}

export const RoutineManagerModal: React.FC<RoutineManagerModalProps> = ({
  routineToEdit,
  exercisesLibrary,
  onAddNewExercise,
  onSave,
  onClose
}) => {
  const [name, setName] = useState<string>(routineToEdit?.name || '');
  const [description, setDescription] = useState<string>(routineToEdit?.description || '');
  const [selectedExercises, setSelectedExercises] = useState<
    { exerciseId: string; targetSets: number; targetReps: string; targetWeight?: number; supersetWithNext?: boolean }[]
  >(routineToEdit?.exercises || []);

  const [pickerOpen, setPickerOpen] = useState(false);

  const handleAddExercise = (exerciseId: string) => {
    setSelectedExercises([
      ...selectedExercises,
      { exerciseId, targetSets: 3, targetReps: exercisesLibrary.find((e) => e.id === exerciseId)?.unit === 'seconds' ? '30' : '10' }
    ]);
    setPickerOpen(false);
  };

  const handleRemoveExercise = (index: number) => {
    setSelectedExercises(selectedExercises.filter((_, i) => i !== index));
  };

  const handleMove = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= selectedExercises.length) return;
    const copy = [...selectedExercises];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    setSelectedExercises(copy);
  };

  const handleUpdateExercise = (
    index: number,
    field: 'targetSets' | 'targetReps' | 'targetWeight' | 'supersetWithNext',
    val: any
  ) => {
    setSelectedExercises(
      selectedExercises.map((item, idx) => (idx === index ? { ...item, [field]: val } : item))
    );
  };

  // Uscendo con modifiche non salvate si chiede prima: un tocco sbagliato buttava la scheda
  const handleClose = () => {
    const dirty =
      name !== (routineToEdit?.name || '') ||
      description !== (routineToEdit?.description || '') ||
      JSON.stringify(selectedExercises) !== JSON.stringify(routineToEdit?.exercises || []);
    if (dirty && !confirm('Uscire senza salvare la scheda?')) return;
    onClose();
  };

  const handleSave = () => {
    if (!name.trim()) {
      alert('Inserisci un nome per la scheda (es. Push Day)');
      return;
    }
    if (selectedExercises.length === 0) {
      alert('Aggiungi almeno un esercizio alla scheda.');
      return;
    }
    const routine: WorkoutRoutine = {
      id: routineToEdit?.id || 'routine_' + Date.now(),
      name: name.trim(),
      description: description.trim(),
      // Campo serie lasciato vuoto: 3
      exercises: selectedExercises.map((e) => ({ ...e, targetSets: Math.min(20, e.targetSets || 3) }))
    };
    onSave(routine);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex flex-col justify-end">
      <div className="bg-slate-900 border-t border-slate-800 rounded-t-[28px] max-h-[90vh] flex flex-col shadow-2xl animate-in slide-in-from-bottom duration-250 pb-[calc(env(safe-area-inset-bottom,0px)+1.5rem)]">
        {/* iOS Drag Handle */}
        <div className="w-10 h-1 bg-slate-700/80 rounded-full mx-auto my-2.5" />

        <div className="px-4 pb-3 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="font-extrabold text-[17px] text-white">
              {routineToEdit ? 'Modifica Scheda' : 'Nuova Scheda Allenamento'}
            </h3>
            <p className="text-xs text-slate-400">Personalizza la tua routine</p>
          </div>
          <button
            onClick={handleClose}
            aria-label="Chiudi"
            className="w-8 h-8 rounded-full bg-slate-800 text-slate-400 flex items-center justify-center active:scale-90"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto ios-scroll p-4 space-y-4">
          <div>
            <label className="text-xs font-bold text-slate-400 block mb-1">
              Nome Scheda *
            </label>
            <input
              type="text"
              placeholder="Es. Gambe & Spalle, Upper Body..."
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-[16px] text-white outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-slate-400 block mb-1">
              Descrizione o Obiettivo (opzionale)
            </label>
            <input
              type="text"
              placeholder="Es. Focus ipertrofia, recupero 90s..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-[16px] text-white outline-none focus:border-emerald-500"
            />
          </div>

          {/* Exercise list */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-slate-400">
                Esercizi inclusi ({selectedExercises.length})
              </label>
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="text-xs font-bold text-emerald-400 flex items-center gap-1 active:scale-95"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Aggiungi Esercizio</span>
              </button>
            </div>

            <div className="space-y-2">
              {selectedExercises.length === 0 && (
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="w-full p-4 rounded-2xl border border-dashed border-slate-700 text-xs text-slate-400 active:scale-[0.98]"
                >
                  Nessun esercizio: tocca qui per aggiungerne (puoi anche crearne di nuovi)
                </button>
              )}
              {selectedExercises.map((item, idx) => {
                const exDef = exercisesLibrary.find((e) => e.id === item.exerciseId);
                return (
                  <div
                    key={idx}
                    className="p-3 bg-slate-950/70 border border-slate-800 rounded-2xl flex items-center justify-between gap-2"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-sm text-white truncate">
                        {exDef ? exDef.name : item.exerciseId}
                      </div>
                      <div className="flex items-center gap-2 mt-1 text-xs text-slate-400 flex-wrap">
                        <label className="flex items-center gap-1">
                          <span>Set:</span>
                          <NumberField
                            decimals={false}
                            aria-label={`Serie esercizio ${idx + 1}`}
                            value={item.targetSets}
                            onValueChange={(v) => handleUpdateExercise(idx, 'targetSets', v)}
                            className="w-12 px-1.5 py-1 bg-slate-900 border border-slate-700 rounded text-center text-white text-[16px]"
                          />
                        </label>
                        <label className="flex items-center gap-1">
                          <span>{exDef?.unit === 'seconds' ? 'Secondi:' : exDef?.unit === 'minutes' ? 'Minuti:' : 'Reps:'}</span>
                          <input
                            type="text"
                            value={item.targetReps}
                            onChange={(e) =>
                              handleUpdateExercise(idx, 'targetReps', e.target.value)
                            }
                            className="w-16 px-1.5 py-1 bg-slate-900 border border-slate-700 rounded text-center text-white text-[16px]"
                          />
                        </label>
                        <label className="flex items-center gap-1">
                          <span>Kg:</span>
                          <NumberField
                            placeholder="—"
                            aria-label={`Kg esercizio ${idx + 1}`}
                            value={item.targetWeight ?? 0}
                            onValueChange={(v) => handleUpdateExercise(idx, 'targetWeight', v || undefined)}
                            className="w-16 px-1.5 py-1 bg-slate-900 border border-slate-700 rounded text-center text-white text-[16px]"
                          />
                        </label>
                      </div>
                      {idx < selectedExercises.length - 1 && (
                        <button
                          type="button"
                          onClick={() => handleUpdateExercise(idx, 'supersetWithNext', !item.supersetWithNext || undefined)}
                          aria-pressed={!!item.supersetWithNext}
                          className={`mt-2 px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border active:scale-95 transition ${
                            item.supersetWithNext ? 'border-sky-400/60 text-sky-300 bg-sky-500/10' : 'border-slate-800 text-slate-400'
                          }`}
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          {item.supersetWithNext ? 'In superserie con il prossimo' : 'Superserie con il prossimo'}
                        </button>
                      )}
                    </div>

                    <div className="flex flex-col">
                      <button
                        type="button"
                        onClick={() => handleMove(idx, -1)}
                        disabled={idx === 0}
                        className="p-1 text-slate-500 disabled:opacity-20 active:scale-90"
                        title="Sposta su"
                      >
                        <ChevronUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMove(idx, 1)}
                        disabled={idx === selectedExercises.length - 1}
                        className="p-1 text-slate-500 disabled:opacity-20 active:scale-90"
                        title="Sposta giù"
                      >
                        <ChevronDown className="w-4 h-4" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveExercise(idx)}
                      className="p-2 text-slate-500 hover:text-red-400 rounded-xl hover:bg-slate-800 active:scale-90"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bottom Save Action */}
        <div className="px-4 pt-3 border-t border-slate-800 flex gap-2">
          <button
            onClick={handleClose}
            className="flex-1 py-3.5 rounded-2xl bg-slate-800 text-slate-300 font-bold text-sm active:scale-95 transition"
          >
            Annulla
          </button>
          <button
            onClick={handleSave}
            className="flex-1 py-3.5 rounded-2xl bg-emerald-500 text-slate-950 font-bold text-sm shadow-lg shadow-emerald-500/25 active:scale-95 transition"
          >
            Salva Scheda
          </button>
        </div>

      </div>

      {pickerOpen && (
        <ExercisePicker
          title="Aggiungi alla scheda"
          exercisesLibrary={exercisesLibrary}
          onCreate={onAddNewExercise}
          onSelect={(ex) => handleAddExercise(ex.id)}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </div>
  );
};
