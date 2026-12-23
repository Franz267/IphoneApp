import React, { useMemo, useState } from 'react';
import { X, Search, ChevronRight, Trash2, Plus, TrendingUp } from 'lucide-react';
import { ExerciseDefinition, MuscleCategory, SetUnit, WorkoutRoutine, WorkoutSession } from '../../types';
import { CATEGORY_LABELS } from './ExercisePicker';
import { haptic } from '../../utils/platform';
import { NumberField } from '../NumberField';
import { ExerciseProgressSheet } from '../ExerciseProgressSheet';

const UNITS: [SetUnit, string][] = [['reps', 'Ripetizioni'], ['seconds', 'Secondi'], ['minutes', 'Minuti']];

const CATEGORIES = Object.keys(CATEGORY_LABELS) as MuscleCategory[];

interface ExerciseLibraryModalProps {
  exercisesLibrary: ExerciseDefinition[];
  routines: WorkoutRoutine[];
  sessions: WorkoutSession[];
  defaultRestSeconds: number;
  onCreate: (name: string, category: MuscleCategory) => ExerciseDefinition;
  onUpdate: (exercise: ExerciseDefinition) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

// "I tuoi esercizi": rinomina, cambia muscolo e recupero, elimina
export const ExerciseLibraryModal: React.FC<ExerciseLibraryModalProps> = ({
  exercisesLibrary,
  routines,
  sessions,
  defaultRestSeconds,
  onCreate,
  onUpdate,
  onDelete,
  onClose
}) => {
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<ExerciseDefinition | null>(null);
  const [progressId, setProgressId] = useState<string | null>(null);

  const usage = useMemo(() => {
    const m: Record<string, number> = {};
    sessions.forEach((s) => s.exercises.forEach((ex) => {
      if (ex.sets.some((x) => x.completed)) m[ex.exerciseId] = (m[ex.exerciseId] || 0) + 1;
    }));
    return m;
  }, [sessions]);

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = exercisesLibrary.filter((e) => !q || e.name.toLowerCase().includes(q));
    return CATEGORIES.map((c) => ({
      category: c,
      items: list.filter((e) => e.category === c).sort((a, b) => a.name.localeCompare(b.name, 'it'))
    })).filter((g) => g.items.length > 0);
  }, [exercisesLibrary, search]);

  const routinesUsing = (id: string) => routines.filter((r) => r.exercises.some((re) => re.exerciseId === id));

  const saveEditing = () => {
    if (!editing || !editing.name.trim()) return;
    haptic(12);
    onUpdate({ ...editing, name: editing.name.trim(), increment: editing.increment || undefined });
    setEditing(null);
  };

  const deleteEditing = () => {
    if (!editing) return;
    const used = routinesUsing(editing.id);
    const msg = used.length > 0
      ? `Eliminare "${editing.name}"? Verrà tolto anche da: ${used.map((r) => r.name).join(', ')}. Lo storico resta.`
      : `Eliminare "${editing.name}"? Lo storico resta.`;
    if (!confirm(msg)) return;
    haptic(15);
    onDelete(editing.id);
    setEditing(null);
  };

  const createNew = () => {
    haptic(10);
    const created = onCreate(search.trim() || 'Nuovo esercizio', 'altro');
    setEditing(created);
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex flex-col justify-end" onClick={onClose}>
      <div
        className="bg-slate-900 border-t border-slate-800 rounded-t-[28px] h-[90vh] flex flex-col shadow-2xl pb-[calc(env(safe-area-inset-bottom,0px)+1rem)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-slate-700/80 rounded-full mx-auto my-2.5" />
        <div className="px-4 pb-3 flex items-center justify-between border-b border-slate-800">
          <div>
            <h3 className="font-extrabold text-[17px] text-white">I tuoi esercizi</h3>
            <p className="text-xs text-slate-400">{exercisesLibrary.length} in libreria · tocca per modificare</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-slate-800 text-slate-400 flex items-center justify-center active:scale-90">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 border-b border-slate-800 flex gap-2">
          <div className="flex-1 flex items-center gap-2 px-3 bg-slate-950 border border-slate-700/80 rounded-xl focus-within:border-emerald-500">
            <Search className="w-4 h-4 text-slate-500 shrink-0" />
            <input
              type="text"
              placeholder="Cerca esercizio..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full py-2.5 bg-transparent text-[16px] text-white placeholder-slate-500 outline-none"
            />
          </div>
          <button
            onClick={createNew}
            className="px-3 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs flex items-center gap-1 active:scale-95"
          >
            <Plus className="w-4 h-4" /> Nuovo
          </button>
        </div>

        <div className="flex-1 overflow-y-auto ios-scroll p-4 space-y-4">
          {grouped.map((g) => (
            <div key={g.category}>
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 mb-1.5 px-1">
                {CATEGORY_LABELS[g.category]}
              </h4>
              <div className="space-y-1.5">
                {g.items.map((ex) => (
                  <button
                    key={ex.id}
                    onClick={() => { haptic(8); setEditing({ ...ex }); }}
                    className="w-full text-left p-3 rounded-2xl bg-slate-950/70 border border-slate-800/80 flex items-center justify-between gap-2 active:scale-[0.98] transition"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-white">{ex.name}</div>
                      <div className="text-[11px] text-slate-500">
                        Recupero {ex.defaultRestSeconds ?? defaultRestSeconds}s
                        {usage[ex.id] ? ` · fatto ${usage[ex.id]} ${usage[ex.id] === 1 ? 'volta' : 'volte'}` : ''}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          ))}
          {grouped.length === 0 && (
            <p className="py-6 text-center text-xs text-slate-400">Nessun esercizio trovato: crealo con "Nuovo".</p>
          )}
        </div>
      </div>

      {/* Modifica esercizio */}
      {editing && (
        <div className="fixed inset-0 bg-black/70 z-[60] flex items-end" onClick={(e) => { e.stopPropagation(); setEditing(null); }}>
          <div
            className="w-full bg-slate-900 border-t border-slate-800 rounded-t-[28px] p-4 pb-[calc(env(safe-area-inset-bottom,0px)+1rem)] space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base text-white">Modifica esercizio</h3>
              {usage[editing.id] ? (
                <button
                  onClick={() => setProgressId(editing.id)}
                  className="flex items-center gap-1 text-xs font-bold text-emerald-400 px-2.5 py-1.5 rounded-xl bg-slate-800 active:scale-95"
                >
                  <TrendingUp className="w-3.5 h-3.5" /> Progressi
                </button>
              ) : null}
            </div>
            <div>
              <label className="text-xs font-bold text-slate-400 block mb-1">Nome</label>
              <input
                type="text"
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                className="w-full px-3.5 py-3 bg-slate-950 border border-slate-700 rounded-xl text-[16px] text-white outline-none focus:border-emerald-500"
              />
              <p className="text-[11px] text-slate-500 mt-1">Il nome nuovo vale anche nelle schede e nello storico.</p>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-400 block mb-1">Appunto</label>
              <input
                type="text"
                value={editing.note ?? ''}
                onChange={(e) => setEditing({ ...editing, note: e.target.value || undefined })}
                placeholder="Es. sedile al 4, presa stretta"
                className="w-full px-3.5 py-3 bg-slate-950 border border-slate-700 rounded-xl text-[16px] text-white placeholder-slate-500 outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-400 block mb-1.5">Gruppo muscolare</label>
              <div className="grid grid-cols-4 gap-1.5">
                {CATEGORIES.map((c) => (
                  <button
                    key={c}
                    onClick={() => { haptic(6); setEditing({ ...editing, category: c }); }}
                    className={`py-2 rounded-xl text-xs font-bold border transition active:scale-95 ${
                      editing.category === c ? 'bg-emerald-500 text-slate-950 border-emerald-500' : 'bg-slate-950 text-slate-300 border-slate-800'
                    }`}
                  >
                    {CATEGORY_LABELS[c]}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-400 block mb-1.5">Cosa conti in ogni serie</label>
              <div className="grid grid-cols-3 gap-1.5">
                {UNITS.map(([u, label]) => (
                  <button
                    key={u}
                    onClick={() => { haptic(6); setEditing({ ...editing, unit: u === 'reps' ? undefined : u }); }}
                    className={`py-2.5 rounded-xl text-xs font-bold border transition active:scale-95 ${
                      (editing.unit ?? 'reps') === u ? 'bg-emerald-500 text-slate-950 border-emerald-500' : 'bg-slate-950 text-slate-300 border-slate-800'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {(editing.unit ?? 'reps') === 'reps' && (
              <div>
                <label className="text-xs font-bold text-slate-400 block mb-1">Quando chiudi tutte le serie, aumenta di (kg)</label>
                <div className="flex items-center gap-2">
                  <div className="w-24 bg-slate-950 border border-slate-700 rounded-xl focus-within:border-emerald-500">
                    <NumberField
                      value={editing.increment ?? 2.5}
                      onValueChange={(v) => setEditing({ ...editing, increment: v })}
                      aria-label="Aumento in kg"
                      className="w-full text-center py-2.5 bg-transparent text-[16px] font-bold text-white font-mono outline-none"
                    />
                  </div>
                  {[1, 2, 2.5, 5].map((kg) => (
                    <button
                      key={kg}
                      onClick={() => { haptic(6); setEditing({ ...editing, increment: kg }); }}
                      className={`flex-1 py-2.5 rounded-xl text-xs font-bold border ${
                        (editing.increment ?? 2.5) === kg ? 'border-emerald-500 text-emerald-400' : 'border-slate-800 text-slate-400'
                      }`}
                    >
                      {String(kg).replace('.', ',')}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div>
              <label className="text-xs font-bold text-slate-400 block mb-1">Recupero tra le serie (secondi)</label>
              <div className="flex items-center gap-2">
                <div className="w-24 bg-slate-950 border border-slate-700 rounded-xl focus-within:border-emerald-500">
                  <NumberField
                    value={editing.defaultRestSeconds ?? defaultRestSeconds}
                    decimals={false}
                    emptyWhenZero={false}
                    onValueChange={(v) => setEditing({ ...editing, defaultRestSeconds: v })}
                    className="w-full text-center py-2.5 bg-transparent text-[16px] font-bold text-white font-mono outline-none"
                  />
                </div>
                {[60, 90, 120, 180].map((sec) => (
                  <button
                    key={sec}
                    onClick={() => { haptic(6); setEditing({ ...editing, defaultRestSeconds: sec }); }}
                    className={`flex-1 py-2.5 rounded-xl text-xs font-bold border ${
                      (editing.defaultRestSeconds ?? defaultRestSeconds) === sec ? 'border-emerald-500 text-emerald-400' : 'border-slate-800 text-slate-400'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                onClick={deleteEditing}
                className="w-12 rounded-2xl bg-red-950/40 border border-red-500/30 text-red-400 flex items-center justify-center active:scale-95"
                aria-label="Elimina esercizio"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <button onClick={() => setEditing(null)} className="flex-1 py-3 rounded-2xl bg-slate-800 text-slate-300 font-bold text-sm active:scale-95">
                Annulla
              </button>
              <button
                onClick={saveEditing}
                disabled={!editing.name.trim()}
                className="flex-1 py-3 rounded-2xl bg-emerald-500 disabled:opacity-40 text-slate-950 font-black text-sm active:scale-95"
              >
                Salva
              </button>
            </div>
          </div>
        </div>
      )}

      {progressId && (
        <ExerciseProgressSheet
          exerciseId={progressId}
          exercisesLibrary={exercisesLibrary}
          sessions={sessions}
          onClose={() => setProgressId(null)}
        />
      )}
    </div>
  );
};
