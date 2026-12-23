import React, { useMemo, useState } from 'react';
import { X, Trophy, TrendingUp, ArrowUp, ArrowDown, Minus } from 'lucide-react';
import { ExerciseDefinition, WorkoutSession } from '../types';
import {
  bestEntry,
  compareEntries,
  ExerciseHistoryEntry,
  formatAmount,
  formatKg,
  formatSetLong,
  formatSetShort,
  formatShortDate,
  formatSignedKg,
  getExerciseHistory
} from '../utils/workoutHelpers';
import { haptic } from '../utils/platform';
import { CATEGORY_LABELS } from './WorkoutTab/ExercisePicker';

interface ExerciseProgressSheetProps {
  exerciseId: string;
  fallbackName?: string;
  exercisesLibrary: ExerciseDefinition[];
  sessions: WorkoutSession[];
  onClose: () => void;
}

type Metric = 'max' | 'est' | 'reps'; // reps = ripetizioni o tempo, per gli esercizi senza pesi

// Variazione rispetto alla volta prima, con icona e testo (mai solo colore)
export const DeltaBadge: React.FC<{ cur: ExerciseHistoryEntry; prev?: ExerciseHistoryEntry }> = ({ cur, prev }) => {
  const c = compareEntries(cur, prev);
  if (c.kind === 'first') {
    return <span className="text-[10px] font-bold text-slate-500 uppercase">prima volta</span>;
  }
  if (c.kind === 'same') {
    return (
      <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-slate-400">
        <Minus className="w-3 h-3" /> uguale
      </span>
    );
  }
  const up = c.diff > 0;
  const text = c.kind === 'weight' ? formatSignedKg(c.diff) : `${up ? '+' : '−'}${Math.abs(c.diff)}${cur.unit === 'seconds' ? ' s' : cur.unit === 'minutes' ? ' min' : ' rep'}`;
  return (
    <span className={`inline-flex items-center gap-0.5 text-[11px] font-bold ${up ? 'text-emerald-400' : 'text-amber-400'}`}>
      {up ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />}
      {text}
    </span>
  );
};

const ProgressChart: React.FC<{ entries: ExerciseHistoryEntry[]; metric: Metric }> = ({ entries, metric }) => {
  // In ordine di tempo, ultime 12 sessioni
  const points = useMemo(() => entries.slice(0, 12).reverse(), [entries]);
  const [selected, setSelected] = useState<number>(points.length - 1);

  const W = 320;
  const H = 150;
  const padL = 34;
  const padR = 12;
  const padT = 14;
  const padB = 24;

  const values = points.map((p) => (metric === 'reps' ? p.bestSet.reps : metric === 'max' ? p.maxWeight : p.est1RM));
  const label = metric === 'max' ? 'Peso massimo' : metric === 'est' ? 'Massimale stimato' : 'Serie migliore';
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (min === max) {
    min = Math.max(0, min - 5);
    max = max + 5;
  }
  const span = max - min;
  min = Math.max(0, min - span * 0.15);
  max = max + span * 0.15;

  const x = (i: number) =>
    points.length === 1 ? padL + (W - padL - padR) / 2 : padL + (i * (W - padL - padR)) / (points.length - 1);
  const y = (v: number) => padT + (1 - (v - min) / (max - min)) * (H - padT - padB);

  const path = values.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const gridValues = [min, (min + max) / 2, max];
  const sel = Math.min(selected, points.length - 1);
  const selEntry = points[sel];

  return (
    <div>
      {/* Dettaglio del punto scelto */}
      <div className="flex items-baseline justify-between px-1 mb-1 min-h-[36px]">
        {selEntry && (
          <>
            <div>
              <div className="text-[11px] text-slate-400">{formatShortDate(selEntry.date)}</div>
              <div className="text-sm font-bold text-white font-mono">
                {formatSetLong(selEntry.bestSet, selEntry.unit)}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-slate-400">{label}</div>
              <div className="text-sm font-black text-emerald-400 font-mono">{metric === 'reps' ? formatAmount(values[sel], selEntry.unit) : `${formatKg(values[sel])} kg`}</div>
            </div>
          </>
        )}
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto touch-none select-none" role="img"
        aria-label={`Andamento ${label.toLowerCase()} nelle ultime ${points.length} sessioni`}>
        {gridValues.map((g, i) => (
          <g key={i}>
            <line x1={padL} x2={W - padR} y1={y(g)} y2={y(g)} stroke="rgb(51 65 85 / 0.5)" strokeWidth={1} />
            <text x={padL - 6} y={y(g) + 3.5} textAnchor="end" fontSize={10} fill="rgb(148 163 184)" fontFamily="ui-monospace, monospace">
              {formatKg(Math.round(g * 2) / 2)}
            </text>
          </g>
        ))}
        {points.length > 0 && (
          <>
            <text x={x(0)} y={H - 6} textAnchor={points.length === 1 ? 'middle' : 'start'} fontSize={10} fill="rgb(148 163 184)">
              {formatShortDate(points[0].date)}
            </text>
            {points.length > 1 && (
              <text x={x(points.length - 1)} y={H - 6} textAnchor="end" fontSize={10} fill="rgb(148 163 184)">
                {formatShortDate(points[points.length - 1].date)}
              </text>
            )}
          </>
        )}

        {/* Linea guida del punto scelto */}
        {selEntry && (
          <line x1={x(sel)} x2={x(sel)} y1={padT} y2={H - padB} stroke="rgb(148 163 184 / 0.35)" strokeWidth={1} strokeDasharray="3 3" />
        )}

        <path d={path} fill="none" stroke="rgb(52 211 153)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />

        {values.map((v, i) => (
          <circle
            key={i}
            cx={x(i)}
            cy={y(v)}
            r={i === sel ? 5.5 : 4}
            fill={i === sel ? 'rgb(52 211 153)' : 'rgb(15 23 42)'}
            stroke="rgb(52 211 153)"
            strokeWidth={2}
          />
        ))}

        {/* Zone di tocco più larghe dei punti */}
        {points.map((_, i) => {
          const half = points.length === 1 ? W / 2 : (W - padL - padR) / (points.length - 1) / 2;
          return (
            <rect
              key={i}
              x={x(i) - half}
              y={0}
              width={half * 2}
              height={H}
              fill="transparent"
              onPointerDown={() => { haptic(5); setSelected(i); }}
              onPointerEnter={() => setSelected(i)}
            />
          );
        })}
      </svg>
    </div>
  );
};

export const ExerciseProgressSheet: React.FC<ExerciseProgressSheetProps> = ({
  exerciseId,
  fallbackName,
  exercisesLibrary,
  sessions,
  onClose
}) => {
  const [metric, setMetric] = useState<Metric>('max');
  const def = exercisesLibrary.find((e) => e.id === exerciseId);
  const name = def?.name ?? fallbackName ?? 'Esercizio';
  const history = useMemo(() => getExerciseHistory(sessions, exerciseId), [sessions, exerciseId]);

  const record = bestEntry(history);
  // Corpo libero o a tempo: contano ripetizioni e secondi, non i kg
  const byReps = !!record && (record.maxWeight === 0 || record.unit !== 'reps');
  const best1RM = history.reduce((m, h) => Math.max(m, h.est1RM), 0);

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[70] flex flex-col justify-end" onClick={onClose}>
      <div
        className="bg-slate-900 border-t border-slate-800 rounded-t-[28px] max-h-[90vh] flex flex-col shadow-2xl pb-[calc(env(safe-area-inset-bottom,0px)+1rem)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-slate-700/80 rounded-full mx-auto my-2.5" />
        <div className="px-4 pb-3 flex items-start justify-between gap-3 border-b border-slate-800">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-emerald-400 text-[11px] font-bold uppercase tracking-wider">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Progressi</span>
            </div>
            <h3 className="font-extrabold text-[17px] text-white leading-tight mt-0.5">{name}</h3>
            {def && (
              <span className="text-[10px] uppercase font-bold text-slate-400">{CATEGORY_LABELS[def.category] ?? def.category}</span>
            )}
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-800 text-slate-400 flex items-center justify-center active:scale-90 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto ios-scroll p-4 space-y-4">
          {history.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">
              Non hai ancora completato serie di questo esercizio.
              <br />
              <span className="text-xs text-slate-500">Spunta le serie durante l'allenamento e qui vedrai i progressi.</span>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2">
                <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800">
                  <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-amber-400">
                    <Trophy className="w-3 h-3" /> Record
                  </div>
                  <div className="text-lg font-black text-white font-mono mt-0.5">
                    {byReps ? formatSetShort(record!.bestSet, record!.unit) : <>{formatKg(record!.maxWeight)}<span className="text-xs text-slate-400"> kg</span></>}
                  </div>
                  <div className="text-[10px] text-slate-500">{byReps ? '' : `× ${record!.bestSet.reps} · `}{formatShortDate(record!.date)}</div>
                </div>
                <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[10px] font-bold uppercase text-slate-400">{byReps ? 'Ultima volta' : 'Massimale stim.'}</div>
                  <div className="text-lg font-black text-white font-mono mt-0.5">
                    {byReps ? formatSetShort(history[0].bestSet, history[0].unit) : <>{formatKg(best1RM)}<span className="text-xs text-slate-400"> kg</span></>}
                  </div>
                  <div className="text-[10px] text-slate-500">{byReps ? formatShortDate(history[0].date) : 'per 1 ripetizione'}</div>
                </div>
                <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Sessioni</div>
                  <div className="text-lg font-black text-white font-mono mt-0.5">{history.length}</div>
                  <div className="text-[10px] text-slate-500">dal {formatShortDate(history[history.length - 1].date)}</div>
                </div>
              </div>

              {history.length >= 2 && (
                <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800">
                  {!byReps && <div className="grid grid-cols-2 p-0.5 bg-slate-900 border border-slate-800 rounded-xl mb-2">
                    {(['max', 'est'] as const).map((m) => (
                      <button
                        key={m}
                        onClick={() => { haptic(6); setMetric(m); }}
                        className={`py-1.5 text-[11px] font-bold rounded-lg transition ${metric === m ? 'bg-slate-700 text-white' : 'text-slate-400'}`}
                      >
                        {m === 'max' ? 'Peso massimo' : 'Massimale stimato'}
                      </button>
                    ))}
                  </div>}
                  <ProgressChart key={metric} entries={history} metric={byReps ? 'reps' : metric} />
                </div>
              )}

              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider px-1">Tutte le sessioni</h4>
                {history.map((h, i) => (
                  <div key={h.sessionId} className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800/80">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-200">
                        {new Date(h.date).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' })}
                      </span>
                      <DeltaBadge cur={h} prev={history[i + 1]} />
                    </div>
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {h.sets.map((s, j) => (
                        <span key={j} className="text-[11px] px-2 py-0.5 rounded-lg font-mono bg-slate-900 border border-slate-700/80 text-slate-200">
                          {formatSetShort(s, h.unit)}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
