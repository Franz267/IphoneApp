import React, { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { FoodItem, MealType } from '../../types';
import { BottomSheet } from './BottomSheet';
import { NutritionPreview, PortionEditor } from './PortionEditor';
import { MEAL_LABELS, applyPortion, splitPortion, toFoodItem } from './dietUtils';

interface FoodEditSheetProps {
  food: FoodItem;
  mealType: MealType;
  onSave: (food: FoodItem) => void;
  onRemove: () => void;
  onClose: () => void;
}

// Cambia la quantità di un alimento già registrato, o toglilo.
export const FoodEditSheet: React.FC<FoodEditSheetProps> = ({
  food,
  mealType,
  onSave,
  onRemove,
  onClose
}) => {
  const [mult, setMult] = useState<number>(() => splitPortion(food.portion).mult);
  const result = useMemo(() => applyPortion(food, mult > 0 ? mult : 1), [food, mult]);
  const valid = mult > 0;

  return (
    <BottomSheet
      title={food.name}
      subtitle={`${MEAL_LABELS[mealType]} · ora: ${food.portion}`}
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          <button
            onClick={onRemove}
            className="h-12 px-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 font-bold text-sm flex items-center gap-1.5 active:scale-95 transition"
          >
            <Trash2 className="w-4 h-4" />
            Togli
          </button>
          <button
            disabled={!valid}
            onClick={() => onSave(toFoodItem(result, food.id))}
            className="flex-1 h-12 rounded-2xl bg-emerald-500 disabled:opacity-40 text-slate-950 font-black text-sm shadow-lg shadow-emerald-500/20 active:scale-95 transition"
          >
            Salva
          </button>
        </div>
      }
    >
      <div className="p-4 space-y-4">
        <PortionEditor portion={food.portion} mult={mult} onChange={setMult} />
        <div className="space-y-1.5">
          <div className="text-xs font-bold text-slate-400">
            Nuova porzione: <span className="text-white">{valid ? result.portion : '—'}</span>
          </div>
          <NutritionPreview values={result} dim={!valid} />
        </div>
      </div>
    </BottomSheet>
  );
};
