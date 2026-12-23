// Riepilogo degli ultimi 7 giorni di dieta, con il peso dello stesso periodo.
import { DailyDietLog, FoodItem, WeightRecord } from '../types';
import { shiftLocalDate } from './date';

export const WEEK_DAYS = 7;

export interface WeekDay {
  date: string;
  logged: boolean; // c'è almeno un alimento (la sola acqua non conta)
  calories: number;
  protein: number;
}

export interface WeekWeight {
  last: WeightRecord;
  first?: WeightRecord; // assente se c'è una sola pesata
  deltaKg?: number;
}

export interface WeekSummary {
  start: string;
  end: string;
  days: WeekDay[];
  loggedDays: number; // giorni contati nella media
  skipsToday: boolean;
  avgCalories: number;
  avgProtein: number;
  weight: WeekWeight | null;
}

// Il peso di partenza è l'ultima pesata prima del periodo (al massimo una settimana
// prima, per chi si pesa una volta a settimana), altrimenti la prima del periodo.
export function weekWeight(records: WeightRecord[], start: string, end: string): WeekWeight | null {
  const valid = records
    .filter((r) => r && typeof r.date === 'string' && Number(r.weightKg) > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  const inside = valid.filter((r) => r.date >= start && r.date <= end);
  if (inside.length === 0) return null;
  const last = inside[inside.length - 1];
  const oldest = shiftLocalDate(start, -WEEK_DAYS);
  const before = valid.filter((r) => r.date < start && r.date >= oldest).pop();
  // Una pesata proprio il primo giorno vale più di una precedente
  const first = inside[0].date === start ? inside[0] : before ?? inside[0];
  if (first.date === last.date) return { last };
  return { first, last, deltaKg: Math.round((Number(last.weightKg) - Number(first.weightKg)) * 10) / 10 };
}

export function buildWeekSummary(
  end: string,
  getLog: (date: string) => DailyDietLog | null | undefined,
  weightRecords: WeightRecord[] = [],
  today?: string
): WeekSummary {
  const days: WeekDay[] = [];
  for (let i = WEEK_DAYS - 1; i >= 0; i--) {
    const date = shiftLocalDate(end, -i);
    const foods = Object.values(getLog(date)?.meals || {})
      .flatMap((m) => (Array.isArray(m) ? (m as FoodItem[]) : []))
      .filter(Boolean);
    days.push({
      date,
      logged: foods.length > 0,
      calories: Math.round(foods.reduce((t, f) => t + (Number(f.calories) || 0), 0)),
      protein: foods.reduce((t, f) => t + (Number(f.protein) || 0), 0)
    });
  }
  // Oggi non è finito: a metà giornata abbasserebbe la media. Conta solo se mancano altri giorni.
  const all = days.filter((d) => d.logged);
  const finished = all.filter((d) => d.date !== today);
  const skipsToday = finished.length >= 2 && finished.length < all.length;
  const logged = skipsToday ? finished : all;
  const avg = (key: 'calories' | 'protein') =>
    logged.length ? Math.round(logged.reduce((t, d) => t + d[key], 0) / logged.length) : 0;
  const start = days[0].date;
  return {
    start,
    end,
    days,
    loggedDays: logged.length,
    skipsToday,
    avgCalories: avg('calories'),
    avgProtein: avg('protein'),
    weight: weekWeight(weightRecords, start, end)
  };
}
