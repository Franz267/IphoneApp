// Funzioni di supporto della sezione Dieta: numeri con la virgola,
// arrotondamenti, porzioni (×1,5 o grammi) e ricerca degli alimenti.
import { FoodItem, MealType } from '../../types';

export const MEAL_LABELS: Record<MealType, string> = {
  breakfast: 'Colazione',
  lunch: 'Pranzo',
  dinner: 'Cena',
  snack: 'Spuntini'
};

// "a Colazione", "a Pranzo", "a Cena", "agli Spuntini"
export const MEAL_TO: Record<MealType, string> = {
  breakfast: 'a Colazione',
  lunch: 'a Pranzo',
  dinner: 'a Cena',
  snack: 'agli Spuntini'
};

export const MEAL_ORDER: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export interface NutritionValues {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface PortionSource extends NutritionValues {
  name: string;
  portion: string;
}

// --- Numeri ---

// Accetta "12,5", "12.5", " 12 ": restituisce null se non è un numero.
export function parseDecimal(raw: string): number | null {
  const clean = raw.trim().replace(/\s/g, '').replace(',', '.');
  if (!clean) return null;
  const n = Number(clean);
  return Number.isFinite(n) ? n : null;
}

// Per gli input: tiene solo cifre e un separatore decimale (virgola o punto).
export function sanitizeDecimalInput(raw: string): string {
  let out = '';
  let sep = false;
  for (const ch of raw) {
    if (ch >= '0' && ch <= '9') out += ch;
    else if ((ch === ',' || ch === '.') && !sep) {
      out += ch;
      sep = true;
    }
  }
  return out;
}

export const roundKcal = (n: number) => Math.max(0, Math.round(n || 0));
export const roundMacro = (n: number) => Math.max(0, Math.round((n || 0) * 10) / 10);

// 12.300000001 -> "12,3"; 1240 -> "1240" (senza punto delle migliaia: sono numeri piccoli)
export function fmt(n: number, maxDecimals = 1): string {
  if (!Number.isFinite(n)) return '0';
  return n.toLocaleString('it-IT', {
    maximumFractionDigits: maxDecimals,
    useGrouping: false
  });
}

export function sumValues(items: NutritionValues[]): NutritionValues {
  const t = items.reduce(
    (acc, f) => ({
      calories: acc.calories + (Number(f.calories) || 0),
      protein: acc.protein + (Number(f.protein) || 0),
      carbs: acc.carbs + (Number(f.carbs) || 0),
      fat: acc.fat + (Number(f.fat) || 0)
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );
  return {
    calories: roundKcal(t.calories),
    protein: roundMacro(t.protein),
    carbs: roundMacro(t.carbs),
    fat: roundMacro(t.fat)
  };
}

// 4 kcal per grammo di proteine e carboidrati, 9 per i grassi
export function kcalFromMacros(p: number, c: number, f: number): number {
  return roundKcal(p * 4 + c * 4 + f * 9);
}

// --- Porzioni ---

// "1,5 × 2 uova (110g)" -> { mult: 1.5, base: "2 uova (110g)" }
// "150g"                -> { mult: 1,   base: "150g" }
export function splitPortion(portion: string): { mult: number; base: string } {
  const text = (portion || '').trim();
  const m = text.match(/^(\d+(?:[.,]\d+)?)\s*[x×]\s+(.+)$/i);
  if (m) {
    const mult = parseDecimal(m[1]);
    if (mult && mult > 0) return { mult, base: m[2].trim() };
  }
  return { mult: 1, base: text || '1 porzione' };
}

export interface GramsInfo {
  amount: number;
  unit: 'g' | 'ml';
  // true se la porzione è solo una quantità ("150g"), false se è tra parentesi ("2 uova (110g)")
  pure: boolean;
}

export function gramsInfo(base: string): GramsInfo | null {
  const pure = base.match(/^\s*(\d+(?:[.,]\d+)?)\s*(g|gr|grammi|ml)\.?\s*$/i);
  if (pure) {
    const amount = parseDecimal(pure[1]);
    if (amount && amount > 0) {
      return { amount, unit: pure[2].toLowerCase() === 'ml' ? 'ml' : 'g', pure: true };
    }
  }
  const inner = base.match(/\((\d+(?:[.,]\d+)?)\s*(g|gr|ml)\)/i);
  if (inner) {
    const amount = parseDecimal(inner[1]);
    if (amount && amount > 0) {
      return { amount, unit: inner[2].toLowerCase() === 'ml' ? 'ml' : 'g', pure: false };
    }
  }
  return null;
}

export function buildPortion(base: string, mult: number): string {
  const g = gramsInfo(base);
  if (g?.pure) return `${Math.round(g.amount * mult)}${g.unit}`;
  if (Math.abs(mult - 1) < 0.001) return base;
  return `${fmt(mult, 2)} × ${base}`;
}

// Ricalcola calorie, macro e testo della porzione per un nuovo moltiplicatore
// (relativo alla porzione "base", cioè senza il "1,5 ×" davanti).
export function applyPortion(source: PortionSource, newMult: number): PortionSource {
  const { mult: oldMult, base } = splitPortion(source.portion);
  const factor = newMult / oldMult;
  return {
    name: source.name,
    portion: buildPortion(base, newMult),
    calories: roundKcal(source.calories * factor),
    protein: roundMacro(source.protein * factor),
    carbs: roundMacro(source.carbs * factor),
    fat: roundMacro(source.fat * factor)
  };
}

export function newFoodId(): string {
  return 'food_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
}

export function toFoodItem(src: PortionSource, id = newFoodId()): FoodItem {
  return {
    id,
    name: src.name,
    portion: src.portion,
    calories: roundKcal(src.calories),
    protein: roundMacro(src.protein),
    carbs: roundMacro(src.carbs),
    fat: roundMacro(src.fat)
  };
}

// --- Ricerca ---

// minuscole, senza accenti e con gli apostrofi tutti uguali
export function normalizeText(s: string): string {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’‘`´]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

// Tutte le parole cercate devono comparire nel nome ("pollo ferri" trova "Petto di Pollo ai ferri")
export function matchesQuery(name: string, query: string): boolean {
  const q = normalizeText(query);
  if (!q) return true;
  const target = normalizeText(name);
  return q.split(' ').every((word) => target.includes(word));
}
