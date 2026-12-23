import React, { useMemo } from 'react';
import { Check, Flame } from 'lucide-react';
import { WorkoutSession } from '../../types';
import { getWeekOverview } from '../../utils/insights';

const DAY_LETTERS = ['L', 'M', 'M', 'G', 'V', 'S', 'D'];

// La settimana in un colpo d'occhio: giorni allenati e settimane di fila
export const WeekCard: React.FC<{ sessions: WorkoutSession[] }> = ({ sessions }) => {
  const week = useMemo(() => getWeekOverview(sessions), [sessions]);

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
    </div>
  );
};
