import React from 'react';
import { ArrowUp, Trophy } from 'lucide-react';
import { WorkoutSession } from '../../types';
import { NewRecord } from '../../utils/insights';
import { formatAmount, formatKg, formatShortDate, isWorkSet } from '../../utils/workoutHelpers';
import { BottomSheet } from '../DietTab/BottomSheet';

export interface WorkoutSummary {
  session: WorkoutSession;
  records: NewRecord[];
  previous: WorkoutSession | null; // la volta prima della stessa scheda
}

interface WorkoutSummarySheetProps {
  summary: WorkoutSummary;
  onClose: () => void;
}

// Com'è andata, appena tocchi "Termina"
export const WorkoutSummarySheet: React.FC<WorkoutSummarySheetProps> = ({ summary, onClose }) => {
  const { session, records, previous } = summary;
  const doneSets = session.exercises.reduce((n, ex) => n + ex.sets.filter(isWorkSet).length, 0);
  const diff = previous ? session.totalVolumeKg - previous.totalVolumeKg : 0;

  const tiles = [
    { label: 'Durata', value: String(Math.round(session.durationSeconds / 60)), unit: 'min' },
    { label: 'Serie', value: String(doneSets), unit: '' },
    { label: 'Volume', value: session.totalVolumeKg.toLocaleString('it-IT'), unit: 'kg' }
  ];

  return (
    <BottomSheet
      title="Allenamento salvato"
      subtitle={session.title}
      onClose={onClose}
      footer={
        <button
          onClick={onClose}
          className="w-full py-3.5 rounded-2xl bg-emerald-500 text-slate-950 font-black text-sm active:scale-95 transition"
        >
          Fatto
        </button>
      }
    >
      <div className="p-4 space-y-4">
        <div className="grid grid-cols-3 gap-2">
          {tiles.map((t) => (
            <div key={t.label} className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800">
              <div className="text-[11px] font-bold text-slate-400">{t.label}</div>
              <div className="text-lg font-black text-white font-mono mt-0.5">
                {t.value}
                {t.unit && <span className="text-xs text-slate-400"> {t.unit}</span>}
              </div>
            </div>
          ))}
        </div>

        {previous && (
          <p className="text-[13px] text-slate-300 px-1">
            {diff === 0
              ? 'Stesso volume dell’ultima volta'
              : `${Math.abs(diff).toLocaleString('it-IT')} kg di volume in ${diff > 0 ? 'più' : 'meno'} dell’ultima volta`}
            {' '}({formatShortDate(previous.date)}).
          </p>
        )}

        {records.length > 0 && (
          <div className="space-y-2">
            <h4 className="flex items-center gap-1.5 text-sm font-extrabold text-amber-400 px-1">
              <Trophy className="w-4 h-4" />
              {records.length === 1 ? 'Un record nuovo' : `${records.length} record nuovi`}
            </h4>
            {records.map((r) => (
              <div
                key={r.exerciseId}
                className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white">{r.name}</div>
                  <div className="text-[11px] text-slate-400">
                    {r.kind === 'weight' ? 'Peso massimo' : r.kind === 'est' ? 'Massimale stimato' : r.unit === 'reps' ? 'Più ripetizioni' : 'Più tempo'}, prima{' '}
                    {r.kind === 'reps' ? formatAmount(r.before, r.unit) : `${formatKg(r.before)} kg`}
                  </div>
                </div>
                <div className="shrink-0 flex items-center gap-1 text-base font-black font-mono text-amber-300">
                  <ArrowUp className="w-4 h-4" />
                  {r.kind === 'reps' ? (r.unit === 'reps' ? `${r.value} rip.` : formatAmount(r.value, r.unit)) : `${formatKg(r.value)} kg`}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </BottomSheet>
  );
};
