import React, { useState } from 'react';
import { ChevronDown, TrendingUp } from 'lucide-react';
import { UserProfile } from '../../types';
import { parseLocalDate } from '../../utils/date';
import { haptic } from '../../utils/platform';
import { WeekSummary } from '../../utils/dietWeek';
import { fmt } from './dietUtils';

interface WeekSummaryCardProps {
  summary: WeekSummary;
  profile: UserProfile;
  today: string;
  showWeight: boolean;
}

const BAR_AREA = 64;

const shortDate = (d: string) => parseLocalDate(d).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
const weekday = (d: string) => parseLocalDate(d).toLocaleDateString('it-IT', { weekday: 'short' });
const signed = (n: number, decimals = 0) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmt(Math.abs(n), decimals)}`;

export const WeekSummaryCard: React.FC<WeekSummaryCardProps> = ({ summary, profile, today, showWeight }) => {
  const [open, setOpen] = useState(false);
  const { days, loggedDays, avgCalories, avgProtein, weight, end } = summary;
  const kcalTarget = Math.max(0, Number(profile.targetCalories) || 0);
  const proteinTarget = Math.max(0, Number(profile.targetProtein) || 0);
  const scale = Math.max(kcalTarget, ...days.map((d) => d.calories), 1);

  const weightText = !weight
    ? 'nessuna pesata'
    : weight.deltaKg === undefined
      ? `${fmt(weight.last.weightKg)} kg`
      : weight.deltaKg === 0
        ? 'stabile'
        : `${signed(weight.deltaKg, 1)} kg`;

  const stat = (label: string, value: number, unit: string, target: number, cls: string) => (
    <div className="bg-slate-950/70 border border-slate-800/60 rounded-2xl p-3">
      <div className={`text-[11px] font-bold ${cls}`}>{label}</div>
      <div className="text-lg font-black font-mono text-white leading-tight">
        {value}
        <span className="text-xs font-bold text-slate-500"> {unit}</span>
      </div>
      {target > 0 && (
        <div className="text-[11px] text-slate-400">
          {value === target ? 'come l’obiettivo' : `${signed(value - target)} su ${target}`}
        </div>
      )}
    </div>
  );

  return (
    <section aria-label="Riepilogo settimana" className="ios-glass-card rounded-2xl overflow-hidden">
      <button
        type="button"
        onClick={() => { haptic(6); setOpen((o) => !o); }}
        aria-expanded={open}
        className="w-full p-3.5 flex items-center gap-3 text-left active:bg-slate-800/40 transition"
      >
        <div className="w-10 h-10 shrink-0 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
          <TrendingUp className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-xs font-bold text-slate-400">
            {end === today ? 'Media ultimi 7 giorni' : `Media dei 7 giorni fino al ${shortDate(end)}`}
            <span className="font-medium text-slate-500"> · {loggedDays} segnati</span>
          </div>
          <div className="text-sm font-bold text-white truncate">
            {avgCalories} kcal <span className="text-slate-500">·</span> {avgProtein} g prot.
            {showWeight && weight && (
              <>
                {' '}<span className="text-slate-500">·</span> {weightText}
              </>
            )}
          </div>
        </div>
        <ChevronDown className={`w-5 h-5 shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="px-3.5 pb-3.5 space-y-3">
          <div>
            <div className="relative grid grid-cols-7 gap-1.5 items-end" style={{ height: BAR_AREA }}>
              {kcalTarget > 0 && (
                <div
                  className="absolute inset-x-0 border-t border-dashed border-slate-500/70 pointer-events-none"
                  style={{ bottom: (kcalTarget / scale) * BAR_AREA }}
                />
              )}
              {days.map((d) => (
                <div
                  key={d.date}
                  role="img"
                  aria-label={`${weekday(d.date)} ${shortDate(d.date)}: ${d.logged ? `${d.calories} kcal` : 'niente segnato'}`}
                  className={`rounded-t-md ${
                    !d.logged
                      ? 'bg-slate-800'
                      : kcalTarget > 0 && d.calories > kcalTarget
                        ? 'bg-red-400'
                        : 'bg-emerald-400'
                  }`}
                  style={{ height: d.logged ? Math.max(4, (d.calories / scale) * BAR_AREA) : 3 }}
                />
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5 mt-1" aria-hidden="true">
              {days.map((d) => (
                <div key={d.date} className="text-center">
                  <div className="text-[10px] font-mono text-slate-400">{d.logged ? d.calories : '–'}</div>
                  <div className={`text-[10px] font-bold ${d.date === today ? 'text-emerald-400' : 'text-slate-500'}`}>
                    {weekday(d.date)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className={`grid gap-2 ${showWeight ? 'grid-cols-3' : 'grid-cols-2'}`}>
            {stat('Calorie', avgCalories, 'kcal', kcalTarget, 'text-emerald-400')}
            {stat('Proteine', avgProtein, 'g', proteinTarget, 'text-sky-400')}
            {showWeight && (
              <div className="bg-slate-950/70 border border-slate-800/60 rounded-2xl p-3">
                <div className="text-[11px] font-bold text-slate-300">Peso</div>
                <div className={`font-black text-white leading-tight ${weight ? 'text-lg font-mono' : 'text-xs py-1'}`}>
                  {weightText}
                </div>
                {weight && (
                  <div className="text-[11px] text-slate-400">
                    {weight.first
                      ? `${fmt(weight.first.weightKg)} → ${fmt(weight.last.weightKg)}, dal ${shortDate(weight.first.date)}`
                      : 'una sola pesata'}
                  </div>
                )}
              </div>
            )}
          </div>

          <p className="text-[11px] text-slate-500">
            Media al giorno su {loggedDays} giorni con pasti segnati{summary.skipsToday ? ', senza oggi che non è finito' : ''}. I giorni
            vuoti non contano.{kcalTarget > 0 ? ' La linea tratteggiata è l’obiettivo di calorie.' : ''}
          </p>
        </div>
      )}
    </section>
  );
};
