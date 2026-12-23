import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Flame } from 'lucide-react';
import { WorkoutSession } from '../../types';
import { getMuscleSets, getWeekOverview } from '../../utils/insights';
import { haptic } from '../../utils/platform';
import { CATEGORY_LABELS } from './ExercisePicker';

const DAY_LETTERS = ['L', 'M', 'M', 'G', 'V', 'S', 'D'];

// La settimana in un colpo d'occhio: giorni allenati e settimane di fila
export const WeekCard: React.FC<{ sessions: WorkoutSession[] }> = ({ sessions }) => {
  const week = useMemo(() => getWeekOverview(sessions), [sessions]);
  const muscles = useMemo(() => getMuscleSets(sessions), [sessions]);
  const [open, setOpen] = useState(false);
  const top = Math.max(10, ...muscles.map((m) => Math.max(m.sets, m.previous)));

  return (
    <div className="ios-glass-card rounded-2xl p-4 shadow-lg">
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="text-sm font-extrabold text-white">
          {week.count === 0
            ? 'Questa settimana ancora niente'
            : `${week.count} ${week.count === 1 ? 'allenamento' : 'allenamenti'} questa settimana`}
        </div>
        {week.streak >= 2 && (
          <span className="shrink-0 flex items-center gap-1 text-xs font-bold text-amber-400">
            <Flame className="w-4 h-4" />
            {week.streak} settimane di fila
          </span>
        )}
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {week.days.map((d, i) => (
          <div key={d.date} className="flex flex-col items-center gap-1">
            <span className={`text-[11px] font-bold ${d.isToday ? 'text-emerald-400' : 'text-slate-500'}`}>
              {DAY_LETTERS[i]}
            </span>
            <span
              aria-label={d.trained ? 'allenato' : 'non allenato'}
              className={`w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold ${
                d.trained
                  ? 'bg-emerald-500 text-slate-950'
                  : d.isToday
                    ? 'border-2 border-emerald-500/60 text-slate-300'
                    : 'bg-slate-800/60 text-slate-500'
              }`}
            >
              {d.trained ? <Check className="w-4 h-4 stroke-[3]" /> : Number(d.date.slice(8))}
            </span>
          </div>
        ))}
      </div>

      <button
        onClick={() => { haptic(8); setOpen(!open); }}
        aria-expanded={open}
        className="mt-3 -mb-1 w-full min-h-10 flex items-center justify-between text-xs font-bold text-slate-300 border-t border-slate-800/80 pt-2"
      >
        Serie per muscolo
        {open ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
      </button>
      {open && (
        <div className="mt-2 space-y-2">
          {muscles.map((m) => (
            <div key={m.category} className="flex items-center gap-3 text-xs">
              <span className="w-16 shrink-0 font-bold text-slate-300">{CATEGORY_LABELS[m.category]}</span>
              <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                <div className="h-full rounded-full bg-emerald-400" style={{ width: `${(m.sets / top) * 100}%` }} />
              </div>
              <span className="w-24 shrink-0 text-right font-mono">
                <span className="font-bold text-white">{m.sets}</span>
                <span className="text-slate-400"> · prima {m.previous}</span>
              </span>
            </div>
          ))}
          <p className="text-[11px] text-slate-400">Serie fatte questa settimana e, dopo il punto, quella prima. Il riscaldamento non conta.</p>
        </div>
      )}
    </div>
  );
};
