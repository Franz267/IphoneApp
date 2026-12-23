import React, { useEffect, useMemo, useRef, useState } from 'react';
import { localDateStr, parseLocalDate, shiftLocalDate } from '../../utils/date';
import { haptic } from '../../utils/platform';
import { Storage } from '../../utils/storage';
import {
  Apple,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Copy,
  Droplets,
  Minus,
  Plus,
  Salad,
  Trash2,
  Utensils
} from 'lucide-react';
import { DailyDietLog, FoodItem, MealType, SavedFood, UserProfile, WeightRecord } from '../../types';
import { buildWeekSummary } from '../../utils/dietWeek';
import { AddFoodModal } from './AddFoodModal';
import { FoodEditSheet } from './FoodEditSheet';
import { MacroInline } from './PortionEditor';
import { WeekSummaryCard } from './WeekSummaryCard';
import { MEAL_LABELS, MEAL_ORDER, fmt, newFoodId, normalizeText, sumValues } from './dietUtils';

interface DietTabProps {
  currentDate: string; // YYYY-MM-DD
  dietLog: DailyDietLog;
  profile: UserProfile;
  savedFoods: SavedFood[];
  onDateChange: (date: string) => void;
  onUpdateDietLog: (date: string, log: DailyDietLog) => void;
  onSaveNewFavoriteFood: (food: SavedFood) => void;
  // Facoltativa: se App la passa, nel foglio "Aggiungi" compare "Togli dai preferiti"
  onDeleteSavedFood?: (id: string) => void;
  // Facoltativa: senza, il riepilogo della settimana non parla del peso
  weightRecords?: WeightRecord[];
}

const MEAL_ICONS: Record<MealType, typeof Coffee> = {
  breakfast: Coffee,
  lunch: Salad,
  dinner: Utensils,
  snack: Apple
};

const WATER_STEP = 250;

// Un passo indietro per pochi secondi dopo aver tolto o copiato qualcosa
interface UndoState {
  date: string;
  mealType: MealType;
  previous: FoodItem[];
  message: string;
}

const emptyMeals = (): DailyDietLog['meals'] => ({ breakfast: [], lunch: [], dinner: [], snack: [] });

export const DietTab: React.FC<DietTabProps> = ({
  currentDate,
  dietLog,
  profile,
  savedFoods,
  onDateChange,
  onUpdateDietLog,
  onSaveNewFavoriteFood,
  onDeleteSavedFood,
  weightRecords
}) => {
  const [modalMealType, setModalMealType] = useState<MealType | null>(null);
  const [editing, setEditing] = useState<{ mealType: MealType; foodId: string } | null>(null);
  const [undo, setUndo] = useState<UndoState | null>(null);
  const undoTimer = useRef<number | undefined>(undefined);

  // App ricarica il diario del nuovo giorno subito dopo il cambio di data:
  // nel frattempo non bisogna scrivere i pasti del giorno prima sotto la data nuova.
  const log: DailyDietLog =
    !dietLog.date || dietLog.date === currentDate ? dietLog : Storage.getDietLog(currentDate);
  const meals = { ...emptyMeals(), ...(log.meals || {}) };
  const waterMl = Math.max(0, Number(log.waterMl) || 0);

  // --- Data ---
  const today = localDateStr();
  const isToday = currentDate === today;

  // App lasciata aperta dopo mezzanotte: se guardavi "oggi", al rientro passa al giorno nuovo
  const lastToday = useRef(today);
  const currentDateRef = useRef(currentDate);
  currentDateRef.current = currentDate;
  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== 'visible') return;
      const now = localDateStr();
      const prev = lastToday.current;
      if (now === prev) return;
      lastToday.current = now;
      if (currentDateRef.current === prev) onDateChange(now);
    };
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, [onDateChange]);

  const dayLabel = (() => {
    if (isToday) return 'Oggi';
    if (currentDate === shiftLocalDate(today, -1)) return 'Ieri';
    if (currentDate === shiftLocalDate(today, 1)) return 'Domani';
    return null;
  })();
  const dateText = parseLocalDate(currentDate).toLocaleDateString('it-IT', {
    weekday: dayLabel ? undefined : 'short',
    day: 'numeric',
    month: 'long'
  });

  const shiftDate = (days: number) => {
    haptic(8);
    onDateChange(shiftLocalDate(currentDate, days));
  };

  // Cambiando giorno il "torna indietro" non vale più
  useEffect(() => {
    setUndo(null);
    setEditing(null);
  }, [currentDate]);
  useEffect(() => () => window.clearTimeout(undoTimer.current), []);

  // --- Totali ---
  const totals = sumValues(MEAL_ORDER.flatMap((m) => meals[m]));
  const target = Math.max(0, Number(profile.targetCalories) || 0);
  const remaining = target - totals.calories;
  const over = target > 0 && remaining < 0;

  // --- Ieri, per "Copia da ieri" ---
  const yesterdayMeals = useMemo(() => {
    const y = Storage.getDietLog(shiftLocalDate(currentDate, -1));
    return { ...emptyMeals(), ...(y.meals || {}) };
  }, [currentDate]);

  // --- Ultimi 7 giorni, fino al giorno che stai guardando (mai nel futuro) ---
  const weekEnd = currentDate > today ? today : currentDate;
  const week = useMemo(
    () => buildWeekSummary(weekEnd, (d) => (d === currentDate ? log : Storage.getDietLog(d)), weightRecords, today),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [weekEnd, currentDate, dietLog, weightRecords, today]
  );

  // --- Scrittura ---
  const writeMeal = (mealType: MealType, list: FoodItem[]) => {
    onUpdateDietLog(currentDate, {
      ...log,
      date: currentDate,
      meals: { ...meals, [mealType]: list }
    });
  };

  const showUndo = (state: UndoState) => {
    setUndo(state);
    window.clearTimeout(undoTimer.current);
    undoTimer.current = window.setTimeout(() => setUndo(null), 5000);
  };

  const clearUndo = () => {
    window.clearTimeout(undoTimer.current);
    setUndo(null);
  };

  const handleAddFood = (mealType: MealType, food: FoodItem, saveToFavorites?: boolean) => {
    clearUndo();
    writeMeal(mealType, [...meals[mealType], food]);

    if (saveToFavorites) {
      // Stesso nome già nei preferiti: lo aggiorna invece di farne un doppione
      const existing = savedFoods.find((s) => normalizeText(s.name) === normalizeText(food.name));
      onSaveNewFavoriteFood({
        ...(existing || {}),
        id: existing?.id ?? 'sf_' + Date.now(),
        name: food.name,
        defaultPortion: food.portion,
        calories: food.calories,
        protein: food.protein,
        carbs: food.carbs,
        fat: food.fat
      });
    }
  };

  const handleUpdateFood = (mealType: MealType, food: FoodItem) => {
    haptic(12);
    clearUndo();
    writeMeal(mealType, meals[mealType].map((f) => (f.id === food.id ? food : f)));
    setEditing(null);
  };

  const handleRemoveFood = (mealType: MealType, foodId: string) => {
    haptic(10);
    const previous = meals[mealType];
    const removed = previous.find((f) => f.id === foodId);
    writeMeal(mealType, previous.filter((f) => f.id !== foodId));
    setEditing(null);
    showUndo({
      date: currentDate,
      mealType,
      previous,
      message: `Tolto: ${removed?.name ?? 'alimento'}`
    });
  };

  const handleCopyFromYesterday = (mealType: MealType) => {
    const source = yesterdayMeals[mealType];
    if (source.length === 0) return;
    haptic(15);
    const previous = meals[mealType];
    writeMeal(mealType, [...previous, ...source.map((f) => ({ ...f, id: newFoodId() }))]);
    showUndo({
      date: currentDate,
      mealType,
      previous,
      message: `Copiati ${source.length} ${source.length === 1 ? 'alimento' : 'alimenti'} da ieri`
    });
  };

  const handleUndo = () => {
    if (!undo || undo.date !== currentDate) return;
    haptic(10);
    writeMeal(undo.mealType, undo.previous);
    clearUndo();
  };

  const handleWater = (ml: number) => {
    haptic(12);
    onUpdateDietLog(currentDate, {
      ...log,
      date: currentDate,
      meals,
      waterMl: Math.max(0, waterMl + ml)
    });
  };

  const editingFood = editing ? meals[editing.mealType].find((f) => f.id === editing.foodId) : undefined;

  // --- Anello delle calorie ---
  const RING = 112;
  const STROKE = 11;
  const radius = (RING - STROKE) / 2;
  const circ = 2 * Math.PI * radius;
  const progress = target > 0 ? Math.min(1, totals.calories / target) : 0;

  const waterTarget = Math.max(0, Number(profile.targetWaterMl) || 0);
  const waterPct = waterTarget > 0 ? Math.min(100, (waterMl / waterTarget) * 100) : 0;
  const waterDone = waterTarget > 0 && waterMl >= waterTarget;

  const macroRows: { label: string; value: number; target: number; bar: string; text: string }[] = [
    { label: 'Proteine', value: totals.protein, target: profile.targetProtein, bar: 'bg-sky-400', text: 'text-sky-400' },
    { label: 'Carbo', value: totals.carbs, target: profile.targetCarbs, bar: 'bg-amber-400', text: 'text-amber-400' },
    { label: 'Grassi', value: totals.fat, target: profile.targetFat, bar: 'bg-rose-400', text: 'text-rose-400' }
  ];

  return (
    <div className="space-y-4 pb-28">
      {/* Giorno */}
      <div className="flex items-center justify-between ios-glass-card rounded-2xl p-1.5 shadow-lg">
        <button
          onClick={() => shiftDate(-1)}
          className="w-11 h-11 rounded-xl text-slate-400 flex items-center justify-center active:bg-slate-800 active:scale-90 transition"
          aria-label="Giorno precedente"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <div className="text-center min-w-0">
          <div className="font-extrabold text-[16px] text-white tracking-tight truncate">
            {dayLabel && <span>{dayLabel}, </span>}
            <span className={dayLabel ? 'text-slate-300 font-bold' : 'capitalize'}>{dateText}</span>
          </div>
          {!isToday && (
            <button
              onClick={() => { haptic(8); onDateChange(today); }}
              className="text-[12px] font-bold text-emerald-400 px-2 py-0.5 active:opacity-60"
            >
              Torna a oggi
            </button>
          )}
        </div>

        <button
          onClick={() => shiftDate(1)}
          className="w-11 h-11 rounded-xl text-slate-400 flex items-center justify-center active:bg-slate-800 active:scale-90 transition"
          aria-label="Giorno successivo"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Riepilogo calorie e macro */}
      <div className="ios-glass-card rounded-3xl p-4 shadow-xl">
        <div className="flex items-center gap-4">
          <div className="relative shrink-0" style={{ width: RING, height: RING }}>
            <svg width={RING} height={RING} className="-rotate-90">
              <circle cx={RING / 2} cy={RING / 2} r={radius} fill="none" strokeWidth={STROKE} className="stroke-slate-800" />
              <circle
                cx={RING / 2}
                cy={RING / 2}
                r={radius}
                fill="none"
                strokeWidth={STROKE}
                strokeLinecap="round"
                strokeDasharray={circ}
                strokeDashoffset={circ * (1 - progress)}
                className={`${over ? 'stroke-red-500' : 'stroke-emerald-400'} transition-[stroke-dashoffset] duration-500`}
                style={{ opacity: progress > 0 ? 1 : 0 }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[22px] font-black font-mono text-white leading-none">{totals.calories}</span>
              <span className="text-[10px] font-bold text-slate-400 mt-1">
                {target > 0 ? `di ${target} kcal` : 'kcal'}
              </span>
            </div>
          </div>

          <div className="min-w-0 flex-1">
            {target > 0 ? (
              <>
                <div className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">
                  {over ? 'Oltre l’obiettivo' : 'Rimangono'}
                </div>
                <div className={`text-[28px] font-black font-mono leading-tight ${over ? 'text-red-400' : 'text-emerald-400'}`}>
                  {Math.abs(remaining)}
                  <span className="text-sm font-bold text-slate-400 ml-1">kcal</span>
                </div>
                <div className="text-[11px] text-slate-500 font-medium">
                  {Math.round(progress * 100)}% dell’obiettivo
                </div>
              </>
            ) : (
              <div className="text-xs text-slate-400">
                Imposta l’obiettivo di calorie nelle Impostazioni.
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-800/80 space-y-2.5">
          {macroRows.map((m) => {
            const t = Math.max(0, Number(m.target) || 0);
            const pct = t > 0 ? Math.min(100, (m.value / t) * 100) : 0;
            return (
              <div key={m.label} className="flex items-center gap-3">
                <span className={`w-16 shrink-0 text-xs font-extrabold ${m.text}`}>{m.label}</span>
                <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full ${m.bar} transition-all duration-300`} style={{ width: `${pct}%` }} />
                </div>
                <span className="w-[86px] shrink-0 text-right text-xs font-mono">
                  <span className="text-white font-bold">{fmt(m.value, 0)}</span>
                  <span className="text-slate-500">{t > 0 ? ` / ${t}` : ''} g</span>
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {week.loggedDays >= 2 && (
        <WeekSummaryCard summary={week} profile={profile} today={today} showWeight={!!weightRecords} />
      )}

      {/* Acqua */}
      <div className="ios-glass-card rounded-2xl p-3.5 space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 shrink-0 rounded-2xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-center text-blue-400">
            <Droplets className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs font-bold text-slate-400">Acqua</span>
              <span className="text-[15px] font-black font-mono text-white">
                {fmt(waterMl / 1000, 2)}
                <span className="text-xs font-bold text-slate-500">
                  {waterTarget > 0 ? ` / ${fmt(waterTarget / 1000, 2)}` : ''} L
                </span>
              </span>
            </div>
            <div className="mt-1.5 h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${waterDone ? 'bg-emerald-400' : 'bg-blue-400'}`}
                style={{ width: `${waterPct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-[48px_1fr_1fr] gap-2">
          <button
            onClick={() => handleWater(-WATER_STEP)}
            disabled={waterMl <= 0}
            aria-label={`Togli ${WATER_STEP} ml`}
            className="h-11 rounded-xl bg-slate-800 text-slate-300 flex items-center justify-center disabled:opacity-30 active:scale-90 transition"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            onClick={() => handleWater(WATER_STEP)}
            className="h-11 rounded-xl bg-blue-500/15 border border-blue-500/30 text-blue-300 font-bold text-sm active:scale-95 transition"
          >
            +{WATER_STEP} ml
          </button>
          <button
            onClick={() => handleWater(WATER_STEP * 2)}
            className="h-11 rounded-xl bg-blue-500/15 border border-blue-500/30 text-blue-300 font-bold text-sm active:scale-95 transition"
          >
            +{WATER_STEP * 2} ml
          </button>
        </div>
      </div>

      {/* Pasti */}
      <div className="space-y-3">
        {MEAL_ORDER.map((type) => {
          const Icon = MEAL_ICONS[type];
          const foods = meals[type];
          const mealTotals = sumValues(foods);
          const fromYesterday = yesterdayMeals[type];
          const yesterdayKcal = sumValues(fromYesterday).calories;

          return (
            <div key={type} className="ios-glass-card rounded-2xl p-4 shadow-lg">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 shrink-0 rounded-xl bg-slate-800 flex items-center justify-center text-emerald-400">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-extrabold text-[15px] text-white leading-tight">
                      {MEAL_LABELS[type]}
                      {foods.length > 0 && (
                        <span className="ml-2 text-emerald-400 font-mono text-[13px]">{mealTotals.calories} kcal</span>
                      )}
                    </h4>
                    {foods.length > 0 && (
                      <MacroInline values={mealTotals} className="block text-[11px] text-slate-400 truncate" />
                    )}
                  </div>
                </div>

                <button
                  onClick={() => { haptic(8); setModalMealType(type); }}
                  className="h-10 shrink-0 flex items-center gap-1 text-[13px] font-bold text-emerald-400 pl-2.5 pr-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 active:scale-95 transition"
                >
                  <Plus className="w-4 h-4 stroke-[3]" />
                  Aggiungi
                </button>
              </div>

              {foods.length > 0 && (
                <div className="mt-3 pt-2.5 border-t border-slate-800/80 space-y-1.5">
                  {foods.map((food) => (
                    <div
                      key={food.id}
                      className="flex items-stretch bg-slate-950/70 border border-slate-800/60 rounded-xl overflow-hidden"
                    >
                      <button
                        onClick={() => { haptic(6); setEditing({ mealType: type, foodId: food.id }); }}
                        className="flex-1 min-w-0 pl-3 pr-2 py-2.5 text-left active:bg-slate-800/60 transition"
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-bold text-[13px] text-white truncate">{food.name}</span>
                          <span className="shrink-0 font-mono font-bold text-[13px] text-emerald-400">
                            {fmt(Number(food.calories) || 0, 0)}
                            <span className="text-[10px] text-emerald-400/70"> kcal</span>
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between gap-2 mt-0.5 text-[11px] text-slate-400">
                          <span className="truncate">{food.portion}</span>
                          <MacroInline values={food} className="shrink-0" />
                        </div>
                      </button>
                      <button
                        onClick={() => handleRemoveFood(type, food.id)}
                        aria-label={`Togli ${food.name}`}
                        className="w-11 shrink-0 flex items-center justify-center text-slate-500 active:text-rose-400 active:bg-rose-500/10 transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {foods.length === 0 && fromYesterday.length > 0 && (
                <button
                  onClick={() => handleCopyFromYesterday(type)}
                  className="mt-3 w-full h-11 rounded-xl border border-dashed border-slate-700 text-[13px] font-bold text-slate-300 flex items-center justify-center gap-2 active:scale-[0.98] transition"
                >
                  <Copy className="w-4 h-4 text-emerald-400" />
                  Copia da ieri
                  <span className="text-slate-500 font-semibold">
                    ({fromYesterday.length} · {yesterdayKcal} kcal)
                  </span>
                </button>
              )}
            </div>
          );
        })}
      </div>

      {undo && undo.date === currentDate && (
        <div className="fixed left-0 right-0 bottom-[calc(env(safe-area-inset-bottom,0px)+5.75rem)] z-40 flex justify-center px-4 pointer-events-none">
          <div className="pointer-events-auto max-w-md w-full flex items-center gap-3 pl-4 pr-1.5 py-1.5 rounded-2xl bg-slate-800 border border-slate-700 shadow-2xl">
            <span className="flex-1 min-w-0 text-sm text-white font-semibold truncate">{undo.message}</span>
            <button
              onClick={handleUndo}
              className="h-10 px-4 shrink-0 rounded-xl text-sm font-black text-emerald-400 active:bg-slate-700 transition"
            >
              Annulla
            </button>
          </div>
        </div>
      )}

      {modalMealType && (
        <AddFoodModal
          mealType={modalMealType}
          currentDate={currentDate}
          savedFoods={savedFoods}
          onAddFood={handleAddFood}
          onDeleteSavedFood={onDeleteSavedFood}
          onClose={() => setModalMealType(null)}
        />
      )}

      {editing && editingFood && (
        <FoodEditSheet
          key={editingFood.id}
          food={editingFood}
          mealType={editing.mealType}
          onSave={(food) => handleUpdateFood(editing.mealType, food)}
          onRemove={() => handleRemoveFood(editing.mealType, editingFood.id)}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
};
