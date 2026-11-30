import React, { useMemo, useState } from 'react';
import { Plus, X, Search } from 'lucide-react';
import { ExerciseDefinition, MuscleCategory } from '../../types';
import { haptic } from '../../utils/platform';

export const CATEGORY_LABELS: Record<MuscleCategory, string> = {
  petto: 'Petto',
  schiena: 'Schiena',
  gambe: 'Gambe',
  spalle: 'Spalle',
  braccia: 'Braccia',
  addome: 'Addome',
  cardio: 'Cardio',
  altro: 'Altro'
};

const CATEGORIES = Object.keys(CATEGORY_LABELS) as MuscleCategory[];

interface ExercisePickerProps {
  title: string;
  exercisesLibrary: ExerciseDefinition[];
  onSelect: (exercise: ExerciseDefinition) => void;
  onCreate: (name: string, category: MuscleCategory) => ExerciseDefinition;
  onClose: () => void;
}

// Foglio a comparsa dal basso: cerca un esercizio, filtralo per muscolo
// o creane uno nuovo con il suo gruppo muscolare.
export const ExercisePicker: React.FC<ExercisePickerProps> = ({
  title,
  exercisesLibrary,
  onSelect,
  onCreate,
  onClose
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<MuscleCategory | 'tutti'>('tutti');
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<MuscleCategory>('petto');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exercisesLibrary.filter(
      (ex) =>
        (filter === 'tutti' || ex.category === filter) &&
        (!q || ex.name.toLowerCase().includes(q))
    );
  }, [exercisesLibrary, search, filter]);

  const openCreate = () => {
    haptic(8);
    setNewName(search.trim());
    if (filter !== 'tutti') setNewCategory(filter);
    setCreating(true);
  };

  const confirmCreate = () => {
    const name = newName.trim();
    if (!name) return;
    haptic(12);
    const created = onCreate(name, newCategory);
    onSelect(created);
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[60] flex flex-col justify-end" onClick={onClose}>
      <div
        className="bg-slate-900 border-t border-slate-800 rounded-t-[28px] h-[85vh] flex flex-col shadow-2xl pb-[calc(env(safe-area-inset-bottom,0px)+1rem)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-slate-700/80 rounded-full mx-auto my-2.5" />

        <div className="px-4 pb-3 flex items-center justify-between border-b border-slate-800">
          <div>
            <h3 className="font-extrabold text-base text-white">{creating ? 'Nuovo esercizio' : title}</h3>
            <p className="text-xs text-slate-400">
              {creating ? 'Dagli un nome e scegli il muscolo' : 'Cerca nella libreria o creane uno tuo'}
            </p>
          </div>
          <button
            onClick={creating ? () => setCreating(false) : onClose}
            className="w-8 h-8 rounded-full bg-slate-800 text-slate-400 flex items-center justify-center active:scale-90"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {creating ? (
          <div className="flex-1 overflow-y-auto ios-scroll p-4 space-y-4">
            <div>
              <label className="text-xs font-bold text-slate-400 block mb-1">Nome esercizio</label>
              <input
                type="text"
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Es. Panca inclinata manubri"
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-[16px] text-white outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-400 block mb-1.5">Gruppo muscolare</label>
              <div className="grid grid-cols-4 gap-1.5">
                {CATEGORIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => { haptic(6); setNewCategory(c); }}
                    className={`py-2 rounded-xl text-xs font-bold border transition active:scale-95 ${
                      newCategory === c
                        ? 'bg-emerald-500 text-slate-950 border-emerald-500'
                        : 'bg-slate-950 text-slate-300 border-slate-800'
                    }`}
                  >
                    {CATEGORY_LABELS[c]}
                  </button>
                ))}
              </div>
            </div>
            <button
              onClick={confirmCreate}
              disabled={!newName.trim()}
              className="w-full py-3.5 rounded-2xl bg-emerald-500 disabled:opacity-40 text-slate-950 font-black text-sm shadow-lg shadow-emerald-500/20 active:scale-95 transition"
            >
              Crea e aggiungi
            </button>
          </div>
        ) : (
          <>
            <div className="p-3 border-b border-slate-800 space-y-2.5">
              <div className="flex items-center gap-2 px-3 bg-slate-950 border border-slate-700/80 rounded-xl focus-within:border-emerald-500">
                <Search className="w-4 h-4 text-slate-500 shrink-0" />
                <input
                  type="text"
                  placeholder="Cerca (Panca, Squat, Trazioni)..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full py-2.5 bg-transparent text-[16px] text-white placeholder-slate-500 outline-none"
                />
              </div>
              <div className="flex gap-1.5 overflow-x-auto ios-scroll -mx-3 px-3 pb-0.5">
                {(['tutti', ...CATEGORIES] as const).map((c) => (
                  <button
                    key={c}
                    onClick={() => { haptic(6); setFilter(c); }}
                    className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold border transition ${
                      filter === c
                        ? 'bg-emerald-500 text-slate-950 border-emerald-500'
                        : 'bg-slate-950 text-slate-400 border-slate-800'
                    }`}
                  >
                    {c === 'tutti' ? 'Tutti' : CATEGORY_LABELS[c]}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto ios-scroll p-4 space-y-2">
              <button
                onClick={openCreate}
                className="w-full p-3 rounded-2xl border border-dashed border-emerald-500/50 text-emerald-400 font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition"
              >
                <Plus className="w-4 h-4" />
                <span>{search.trim() ? `Crea "${search.trim()}"` : 'Crea nuovo esercizio'}</span>
              </button>

              {filtered.map((ex) => (
                <button
                  key={ex.id}
                  onClick={() => { haptic(10); onSelect(ex); }}
                  className="w-full text-left p-3 rounded-2xl bg-slate-950/70 border border-slate-800/80 flex items-center justify-between gap-2 active:scale-[0.98] transition"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-white">{ex.name}</div>
                    <span className="text-[10px] uppercase font-bold text-emerald-400">
                      {CATEGORY_LABELS[ex.category] ?? ex.category}
                    </span>
                  </div>
                  <Plus className="w-4 h-4 text-emerald-400 shrink-0" />
                </button>
              ))}

              {filtered.length === 0 && (
                <p className="py-4 text-center text-xs text-slate-400">
                  Nessun esercizio trovato: crealo con il tasto qui sopra.
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
