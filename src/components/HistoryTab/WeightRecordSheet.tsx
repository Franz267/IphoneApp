import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { WeightRecord } from '../../types';
import { parseLocalDate } from '../../utils/date';
import { formatKg } from '../../utils/workoutHelpers';
import { haptic } from '../../utils/platform';
import { BottomSheet } from '../DietTab/BottomSheet';
import { NumberField } from '../NumberField';

interface WeightRecordSheetProps {
  record: WeightRecord;
  onSave: (weightKg: number) => void;
  onDelete: () => void;
  onClose: () => void;
}

// Corregge o elimina una pesata: un 745 al posto di 74,5 rovinava il grafico per 90 giorni
export const WeightRecordSheet: React.FC<WeightRecordSheetProps> = ({ record, onSave, onDelete, onClose }) => {
  const [kg, setKg] = useState(record.weightKg);
  const valid = kg > 20 && kg < 300;
  const day = parseLocalDate(record.date).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <BottomSheet
      title="Correggi pesata"
      subtitle={day}
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          <button
            onClick={() => {
              if (!confirm(`Eliminare la pesata di ${formatKg(record.weightKg)} kg?`)) return;
              haptic(12);
              onDelete();
              onClose();
            }}
            aria-label="Elimina pesata"
            className="w-14 rounded-2xl bg-red-950/40 border border-red-500/30 text-red-400 flex items-center justify-center active:scale-95 transition"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            disabled={!valid}
            onClick={() => { haptic(15); onSave(kg); onClose(); }}
            className="flex-1 py-3.5 rounded-2xl bg-emerald-500 disabled:opacity-40 text-slate-950 font-black text-sm active:scale-95 transition"
          >
            Salva pesata
          </button>
        </div>
      }
    >
      <div className="p-4">
        <NumberField
          value={kg}
          onValueChange={setKg}
          aria-label="Peso corretto in kg"
          className="w-full text-center py-3 bg-slate-950 border border-slate-700 rounded-xl text-2xl font-black text-white font-mono outline-none focus:border-emerald-500"
        />
      </div>
    </BottomSheet>
  );
};
