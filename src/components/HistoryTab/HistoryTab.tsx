import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Clock,
  Dumbbell,
  Trophy,
  Trash2,
  ChevronDown,
  ChevronUp,
  Scale,
  ChevronRight,
  Pencil
} from 'lucide-react';
import { ExerciseDefinition, WeightRecord, WorkoutSession } from '../../types';
import { bestEntry, ExerciseHistoryEntry, formatAmount, formatKg, formatSetLong, formatSetShort, formatShortDate, getExerciseHistory, isRecordEntry } from '../../utils/workoutHelpers';
import { haptic } from '../../utils/platform';
import { DeltaBadge, ExerciseProgressSheet } from '../ExerciseProgressSheet';
import { NumberField } from '../NumberField';
import { EditSessionSheet } from './EditSessionSheet';
import { WeightChart } from './WeightChart';
import { WeightRecordSheet } from './WeightRecordSheet';

interface HistoryTabProps {
  sessions: WorkoutSession[];
  exercisesLibrary: ExerciseDefinition[];
  weightRecords: WeightRecord[];
  onDeleteSession: (id: string) => void;
  onUpdateSession: (session: WorkoutSession) => void;
  onAddWeightRecord: (weight: number) => void;
  onEditWeightRecord: (date: string, weight: number | null) => void;
}

export const HistoryTab: React.FC<HistoryTabProps> = ({
  sessions,
  exercisesLibrary,
  weightRecords,
  onDeleteSession,
  onUpdateSession,
  onAddWeightRecord,
  onEditWeightRecord
}) => {
  const [editingWeight, setEditingWeight] = useState<WeightRecord | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<'workouts' | 'prs' | 'weight'>('workouts');
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [inputWeight, setInputWeight] = useState<number>(0);
  const [editingSession, setEditingSession] = useState<WorkoutSession | null>(null);

  const triggerHaptic = (ms = 10) => {
    try {
      if ('vibrate' in navigator) navigator.vibrate(ms);
    } catch {}
  };

  const [progressFor, setProgressFor] = useState<{ exerciseId: string; name: string } | null>(null);

  // Storico di ogni esercizio, dal più recente (per confronti, record e progressi)
  const historyByExercise = useMemo(() => {
    const ids = new Set<string>();
    sessions.forEach((s) => s.exercises.forEach((ex) => ids.add(ex.exerciseId)));
    const m: Record<string, ExerciseHistoryEntry[]> = {};
    ids.forEach((id) => {
      const h = getExerciseHistory(sessions, id);
      if (h.length > 0) m[id] = h;
    });
    return m;
  }, [sessions]);

  const nameOf = (exerciseId: string, fallback: string) =>
    exercisesLibrary.find((e) => e.id === exerciseId)?.name ?? fallback;

  // Confronto di un esercizio di una sessione con la volta prima
  const entryInSession = (exerciseId: string, sessionId: string) => {
    const h = historyByExercise[exerciseId];
    if (!h) return null;
    const idx = h.findIndex((e) => e.sessionId === sessionId);
    if (idx < 0) return null;
    const older = h.slice(idx + 1);
    const isRecord = isRecordEntry(h[idx], older);
    return { cur: h[idx], prev: h[idx + 1], isRecord };
  };

  const lastNameById: Record<string, string> = {};
  sessions.slice().reverse().forEach((s) => s.exercises.forEach((ex) => { lastNameById[ex.exerciseId] = ex.name; }));

  const prList = Object.entries(historyByExercise)
    .map(([id, h]) => {
      const record = bestEntry(h)!;
      return { id, name: nameOf(id, lastNameById[id] ?? 'Esercizio'), record, latest: h[0], prev: h[1], count: h.length };
    })
    .filter((r) => r.record.maxWeight > 0 || r.record.bestSet.reps > 0)
    .sort((a, b) => a.name.localeCompare(b.name, 'it'));

  const handleSaveWeight = (e: React.FormEvent) => {
    e.preventDefault();
    const w = inputWeight;
    if (w > 20 && w < 300) {
      triggerHaptic(15);
      onAddWeightRecord(w);
      setInputWeight(0);
      // Il campo si aggiorna da fuori solo se non è attivo: così si chiude anche la tastiera
      (document.activeElement as HTMLElement | null)?.blur();
    }
  };

  const latestWeight = weightRecords.length > 0 ? weightRecords[weightRecords.length - 1] : null;

  return (
    <div className="space-y-4 pb-28">
      {/* iOS Segmented Control */}
      <div className="grid grid-cols-3 p-1 bg-slate-950 border border-slate-800 rounded-2xl">
        <button
          onClick={() => { triggerHaptic(8); setActiveSubTab('workouts'); }}
          className={`py-2 text-xs font-bold rounded-xl transition active:scale-95 ${
            activeSubTab === 'workouts'
              ? 'bg-slate-800 text-white shadow-md'
              : 'text-slate-400'
          }`}
        >
          Allenamenti ({sessions.length})
        </button>
        <button
          onClick={() => { triggerHaptic(8); setActiveSubTab('prs'); }}
          className={`py-2 text-xs font-bold rounded-xl transition active:scale-95 ${
            activeSubTab === 'prs'
              ? 'bg-slate-800 text-white shadow-md'
              : 'text-slate-400'
          }`}
        >
          Record (PR) 🏆
        </button>
        <button
          onClick={() => { triggerHaptic(8); setActiveSubTab('weight'); }}
          className={`py-2 text-xs font-bold rounded-xl transition active:scale-95 ${
            activeSubTab === 'weight'
              ? 'bg-slate-800 text-white shadow-md'
              : 'text-slate-400'
          }`}
        >
          Peso Corporeo
        </button>
      </div>

      {/* Subtab 1: Workouts History */}
      {activeSubTab === 'workouts' && (
        <div className="space-y-2.5">
          {sessions.map((sess) => {
            const isExpanded = expandedSessionId === sess.id;
            const formattedDate = new Date(sess.date).toLocaleDateString('it-IT', {
              weekday: 'short',
              day: 'numeric',
              month: 'long'
            });

            return (
              <div
                key={sess.id}
                className="ios-glass-card rounded-2xl overflow-hidden shadow-lg transition"
              >
                <div
                  onClick={() => {
                    triggerHaptic(8);
                    setExpandedSessionId(isExpanded ? null : sess.id);
                  }}
                  className="p-4 flex items-center justify-between cursor-pointer active:bg-slate-800 transition"
                >
                  <div>
                    <h4 className="font-extrabold text-[16px] text-white tracking-tight">{sess.title}</h4>
                    <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-400">
                      <span>{formattedDate}</span>
                      <span>•</span>
                      <span>{Math.round(sess.durationSeconds / 60)} min</span>
                      <span>•</span>
                      <span className="text-emerald-400 font-bold">{sess.totalVolumeKg} kg vol</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (confirm(`Eliminare la sessione "${sess.title}"?`)) {
                          triggerHaptic(12);
                          onDeleteSession(sess.id);
                        }
                      }}
                      className="p-2 text-slate-500 hover:text-red-400 rounded-xl active:scale-90"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    {isExpanded ? (
                      <ChevronUp className="w-5 h-5 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-5 h-5 text-slate-400" />
                    )}
                  </div>
                </div>

                {/* Expanded Details */}
                {isExpanded && (
                  <div className="px-4 pb-4 pt-1 border-t border-slate-800/80 space-y-3 bg-slate-950/40">
                    {sess.exercises.map((ex) => {
                      const cmp = entryInSession(ex.exerciseId, sess.id);
                      return (
                        <div key={ex.id} className="pt-2">
                          <button
                            onClick={() => { haptic(8); setProgressFor({ exerciseId: ex.exerciseId, name: ex.name }); }}
                            className="w-full flex items-center justify-between gap-2 text-left active:opacity-70"
                          >
                            <span className="font-bold text-xs text-slate-200 flex items-center gap-1.5 min-w-0">
                              <span className="truncate">{ex.name}</span>
                              {cmp?.isRecord && <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-label="record" />}
                            </span>
                            {cmp && <DeltaBadge cur={cmp.cur} prev={cmp.prev} />}
                          </button>
                          <div className="flex flex-wrap gap-1.5 mt-1.5">
                            {ex.sets.map((st) => (
                              <span
                                key={st.id}
                                className={`text-[11px] px-2.5 py-1 rounded-lg font-mono ${
                                  st.completed
                                    ? 'bg-slate-900 border border-emerald-500/40 text-emerald-300 font-bold'
                                    : 'bg-slate-900/60 text-slate-600 line-through'
                                }`}
                              >
                                {st.isWarmup && <span className="text-orange-400">R </span>}
                                {formatSetLong(st, ex.unit)}
                              </span>
                            ))}
                          </div>
                          {cmp?.prev && (
                            <div className="text-[10px] text-slate-500 mt-1 font-mono">
                              Volta prima ({formatShortDate(cmp.prev.date)}): {cmp.prev.sets.map((x) => formatSetShort(x, ex.unit)).join(' · ')}
                            </div>
                          )}
                        </div>
                      );
                    })}
                    <button
                      onClick={() => { haptic(8); setEditingSession(sess); }}
                      className="w-full py-2.5 rounded-xl bg-slate-800 text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 active:scale-[0.98] transition"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Correggi pesi e ripetizioni
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {sessions.length === 0 && (
            <div className="p-8 text-center rounded-2xl border border-dashed border-slate-800 bg-slate-900/30">
              <Dumbbell className="w-10 h-10 text-slate-600 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-300">Nessun allenamento registrato</p>
              <p className="text-xs text-slate-500 mt-1">
                Completa il tuo primo workout dalla scheda Palestra per vederlo qui!
              </p>
            </div>
          )}
        </div>
      )}

      {/* Subtab 2: PRs (Personal Records) */}
      {activeSubTab === 'prs' && (
        <div className="space-y-3">
          <div className="p-4 bg-gradient-to-r from-amber-500/10 to-orange-500/10 border border-amber-500/20 rounded-2xl">
            <div className="flex items-center gap-2 text-amber-400 font-bold text-sm">
              <Trophy className="w-4 h-4" />
              <span>I Tuoi Massimali Raggiunti</span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Il carico più pesante per ogni esercizio, o le ripetizioni e il tempo se è senza pesi. Tocca un esercizio per vedere grafico e sessioni.
            </p>
          </div>

          <div className="space-y-2">
            {prList.map((r) => (
              <button
                key={r.id}
                onClick={() => { haptic(8); setProgressFor({ exerciseId: r.id, name: r.name }); }}
                className="w-full text-left p-3.5 ios-glass-card rounded-2xl flex items-center justify-between gap-3 active:scale-[0.98] transition"
              >
                <div className="min-w-0">
                  <h4 className="font-bold text-sm text-white">{r.name}</h4>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Ultima: {formatSetShort(r.latest.bestSet, r.latest.unit)} · {formatShortDate(r.latest.date)}
                  </div>
                  <div className="mt-1"><DeltaBadge cur={r.latest} prev={r.prev} /></div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right">
                    <div className="text-xl font-black font-mono text-emerald-400">
                      {r.record.maxWeight > 0 ? `${formatKg(r.record.maxWeight)} kg` : formatSetLong(r.record.bestSet, r.record.unit)}
                    </div>
                    <span className="text-[10px] uppercase font-bold text-amber-400">
                      Record{r.record.maxWeight > 0 ? ` × ${formatAmount(r.record.bestSet.reps, r.record.unit)}` : ''}
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-500" />
                </div>
              </button>
            ))}

            {prList.length === 0 && (
              <div className="p-8 text-center text-xs text-slate-500">
                Completa serie con carichi negli allenamenti per vedere qui i tuoi record!
              </div>
            )}
          </div>
        </div>
      )}

      {/* Subtab 3: Bodyweight Tracking */}
      {activeSubTab === 'weight' && (
        <div className="space-y-3">
          <form
            onSubmit={handleSaveWeight}
            className="p-3.5 ios-glass-card rounded-2xl flex items-center gap-3"
          >
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              <Scale className="w-5 h-5" />
            </div>
            <div className="flex-1">
              <NumberField
                placeholder="Es. 74,5 kg"
                aria-label="Peso in kg"
                value={inputWeight}
                onValueChange={setInputWeight}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-[16px] font-bold text-white font-mono outline-none focus:border-emerald-500"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 bg-emerald-500 text-slate-950 font-bold text-xs rounded-xl active:scale-95 transition"
            >
              Registra
            </button>
          </form>

          {latestWeight && (
            <div className="p-4 ios-glass-card rounded-2xl flex items-center justify-between">
              <div>
                <span className="text-xs text-slate-400">Ultimo peso registrato</span>
                <div className="text-2xl font-black font-mono text-white mt-0.5">
                  {formatKg(latestWeight.weightKg)} kg
                </div>
              </div>
              <span className="text-xs text-slate-400 font-mono">
                {new Date(latestWeight.date).toLocaleDateString('it-IT')}
              </span>
            </div>
          )}

          <WeightChart records={weightRecords} />

          <div className="space-y-2">
            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider px-1">
              Storico Pesate ({weightRecords.length})
            </h4>
            {weightRecords.slice().reverse().map((r) => (
              <button
                key={r.date}
                onClick={() => { haptic(8); setEditingWeight(r); }}
                aria-label={`Correggi la pesata del ${r.date}`}
                className="w-full active:bg-slate-800 transition p-3 bg-slate-950/70 border border-slate-800/60 rounded-xl flex items-center justify-between"
              >
                <span className="text-xs text-slate-300">
                  {new Date(r.date).toLocaleDateString('it-IT', {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short'
                  })}
                </span>
                <span className="font-mono font-bold text-sm text-emerald-400 flex items-center gap-2">
                  {formatKg(r.weightKg)} kg
                  <Pencil className="w-3.5 h-3.5 text-slate-500" />
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
      {editingWeight && (
        <WeightRecordSheet
          record={editingWeight}
          onSave={(kg) => onEditWeightRecord(editingWeight.date, kg)}
          onDelete={() => onEditWeightRecord(editingWeight.date, null)}
          onClose={() => setEditingWeight(null)}
        />
      )}
      {editingSession && (
        <EditSessionSheet
          session={editingSession}
          onSave={onUpdateSession}
          onClose={() => setEditingSession(null)}
        />
      )}
      {progressFor && (
        <ExerciseProgressSheet
          exerciseId={progressFor.exerciseId}
          fallbackName={progressFor.name}
          exercisesLibrary={exercisesLibrary}
          sessions={sessions}
          onClose={() => setProgressFor(null)}
        />
      )}
    </div>
  );
};
