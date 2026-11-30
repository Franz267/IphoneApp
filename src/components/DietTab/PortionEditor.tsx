import React, { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { haptic } from '../../utils/platform';
import {
  NutritionValues,
  fmt,
  gramsInfo,
  parseDecimal,
  sanitizeDecimalInput,
  splitPortion
} from './dietUtils';

const QUICK_MULTS: { label: string; value: number }[] = [
  { label: '×½', value: 0.5 },
  { label: '×1', value: 1 },
  { label: '×1½', value: 1.5 },
  { label: '×2', value: 2 }
];

const MAX_MULT = 50;

interface PortionEditorProps {
  // porzione così com'è registrata (es. "150g", "1,5 × 2 uova (110g)")
  portion: string;
  // moltiplicatore rispetto alla porzione base
  mult: number;
  onChange: (mult: number) => void;
}

// Scegli la quantità: in grammi se la porzione è "150g",
// altrimenti in porzioni (0,5 - 1 - 1,5 ...). Più le scorciatoie ×½ ×1 ×1½ ×2.
export const PortionEditor: React.FC<PortionEditorProps> = ({ portion, mult, onChange }) => {
  const { base } = splitPortion(portion);
  const grams = gramsInfo(base);
  const byGrams = !!grams?.pure;
  const unitAmount = byGrams ? grams!.amount : 1;
  const step = byGrams ? (grams!.amount >= 50 ? 10 : 5) : 0.5;

  const display = (m: number) => fmt(byGrams ? Math.round(m * unitAmount) : m, 2);
  const [text, setText] = useState<string>(() => display(mult));

  const set = (m: number) => {
    const clamped = Math.min(MAX_MULT, Math.max(0, m));
    onChange(clamped);
    setText(display(clamped));
  };

  const bump = (dir: 1 | -1) => {
    haptic(6);
    const current = mult * unitAmount;
    // arrotonda al passo: 147g +10 -> 150g, non 157g
    const next = dir > 0
      ? Math.floor(current / step + 1e-9) * step + step
      : Math.ceil(current / step - 1e-9) * step - step;
    if (next <= 0) return;
    set(next / unitAmount);
  };

  const handleText = (raw: string) => {
    const clean = sanitizeDecimalInput(raw);
    setText(clean);
    const n = parseDecimal(clean);
    if (n !== null && n > 0) onChange(Math.min(MAX_MULT, n / unitAmount));
    else onChange(0);
  };

  const invalid = !(mult > 0);

  return (
    <div className="space-y-2.5">
      <div className="flex items-end gap-2">
        <div className="flex-1 min-w-0">
          <label className="text-xs font-bold text-slate-400 block mb-1">
            {byGrams ? `Quantità (${grams!.unit})` : 'Porzioni'}
          </label>
          <div
            className={`flex items-center bg-slate-950 border rounded-2xl overflow-hidden ${
              invalid ? 'border-rose-500/70' : 'border-slate-800 focus-within:border-emerald-500'
            }`}
          >
            <button
              type="button"
              onClick={() => bump(-1)}
              aria-label="Meno"
              className="w-12 h-12 shrink-0 flex items-center justify-center text-slate-300 active:bg-slate-800 transition"
            >
              <Minus className="w-4 h-4" />
            </button>
            <input
              type="text"
              inputMode="decimal"
              enterKeyHint="done"
              value={text}
              onChange={(e) => handleText(e.target.value)}
              onFocus={(e) => e.target.select()}
              className="flex-1 min-w-0 h-12 bg-transparent text-center text-[16px] font-black font-mono text-white outline-none"
            />
            <button
              type="button"
              onClick={() => bump(1)}
              aria-label="Più"
              className="w-12 h-12 shrink-0 flex items-center justify-center text-slate-300 active:bg-slate-800 transition"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        {QUICK_MULTS.map((q) => {
          const active = Math.abs(mult - q.value) < 0.001;
          return (
            <button
              key={q.label}
              type="button"
              onClick={() => { haptic(6); set(q.value); }}
              className={`h-10 rounded-xl text-sm font-bold border transition active:scale-95 ${
                active
                  ? 'bg-emerald-500 text-slate-950 border-emerald-500'
                  : 'bg-slate-950 text-slate-300 border-slate-800'
              }`}
            >
              {q.label}
            </button>
          );
        })}
      </div>

      <p className="text-[11px] text-slate-500">
        {byGrams
          ? `Valori calcolati da ${fmt(grams!.amount)}${grams!.unit}.`
          : grams && mult > 0
            ? `Porzione base: ${base} · in tutto circa ${Math.round(grams.amount * mult)}${grams.unit}.`
            : `Porzione base: ${base}.`}
      </p>
    </div>
  );
};

// Riquadro con calorie e macro (anteprima prima di aggiungere o salvare)
export const NutritionPreview: React.FC<{ values: NutritionValues; dim?: boolean }> = ({
  values,
  dim
}) => (
  <div className={`grid grid-cols-4 gap-1.5 ${dim ? 'opacity-40' : ''}`}>
    <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl py-2 text-center">
      <div className="text-[17px] font-black font-mono text-emerald-400 leading-tight">
        {fmt(values.calories, 0)}
      </div>
      <div className="text-[10px] font-bold text-emerald-400/80 uppercase">kcal</div>
    </div>
    <MacroBox label="Proteine" value={values.protein} cls="text-sky-400" />
    <MacroBox label="Carbo" value={values.carbs} cls="text-amber-400" />
    <MacroBox label="Grassi" value={values.fat} cls="text-rose-400" />
  </div>
);

const MacroBox: React.FC<{ label: string; value: number; cls: string }> = ({ label, value, cls }) => (
  <div className="bg-slate-950/70 border border-slate-800/60 rounded-2xl py-2 text-center">
    <div className="text-[15px] font-black font-mono text-white leading-tight">
      {fmt(value)}
      <span className="text-[11px] text-slate-400 font-bold">g</span>
    </div>
    <div className={`text-[10px] font-bold uppercase ${cls}`}>{label}</div>
  </div>
);

// "P 30 · C 45 · G 12" con i colori dei macro
export const MacroInline: React.FC<{ values: NutritionValues; className?: string }> = ({
  values,
  className = ''
}) => (
  <span className={`tabular-nums whitespace-nowrap ${className}`}>
    <span className="text-sky-400 font-bold">P</span> {fmt(values.protein)}
    <span className="text-slate-600"> · </span>
    <span className="text-amber-400 font-bold">C</span> {fmt(values.carbs)}
    <span className="text-slate-600"> · </span>
    <span className="text-rose-400 font-bold">G</span> {fmt(values.fat)}
  </span>
);
