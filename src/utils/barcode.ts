// Codici a barre dei prodotti: controllo delle cifre e lettura della risposta
// di Open Food Facts. Solo logica, senza rete né fotocamera.

// --- Codice ---

// Ultima cifra di EAN-13, EAN-8 e UPC-A: pesi 3 e 1 alternati partendo da destra
export function hasValidCheckDigit(code: string): boolean {
  if (!/^\d+$/.test(code)) return false;
  let sum = 0;
  for (let i = code.length - 2, weight = 3; i >= 0; i--, weight = 4 - weight) {
    sum += Number(code[i]) * weight;
  }
  return (10 - (sum % 10)) % 10 === Number(code[code.length - 1]);
}

// Tiene solo le cifre e porta UPC-A (12 cifre) a EAN-13 con lo zero davanti.
// null se la lunghezza è sbagliata o la cifra di controllo non torna.
export function normalizeBarcode(raw: string): string | null {
  const code = raw.replace(/[\s-]/g, '');
  if (!/^(\d{8}|\d{12}|\d{13})$/.test(code)) return null;
  if (/^0+$/.test(code) || !hasValidCheckDigit(code)) return null;
  return code.length === 12 ? '0' + code : code;
}

// Codici che ogni supermercato si inventa (banco, peso variabile): fuori dal negozio non valgono
export const isStoreCode = (code: string) => code.length === 13 && code.startsWith('2');

// --- Prodotto ---

export type NutrientKey = 'calories' | 'protein' | 'carbs' | 'fat';

export const NUTRIENT_LABELS: Record<NutrientKey, string> = {
  calories: 'calorie',
  protein: 'proteine',
  carbs: 'carboidrati',
  fat: 'grassi'
};

export interface BarcodeProduct {
  code: string;
  name: string; // vuoto se manca
  unit: 'g' | 'ml';
  // Valori per 100 g (o 100 ml). null = non c'è, che è diverso da zero
  per100: Record<NutrientKey, number | null>;
  missing: NutrientKey[];
  servingAmount?: number; // porzione indicata sulla confezione, in g o ml
  warning?: string;
}

const MAX_NAME = 60;
const KJ_PER_KCAL = 4.184;
const MAX_KCAL_100 = 930; // olio e burro chiarificato stanno a 900

function toNumber(v: unknown): number | null {
  if (typeof v === 'string' && !v.trim()) return null;
  if (typeof v !== 'number' && typeof v !== 'string') return null;
  const n = Number(typeof v === 'string' ? v.replace(',', '.') : v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function cleanText(v: unknown): string {
  if (typeof v !== 'string') return '';
  return v
    .slice(0, 500)
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/<[^>]*>/g, ' ')
    // caratteri di controllo e invisibili, e i trattini bassi con cui OFF segna gli allergeni
    .replace(/[\p{C}_]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// "SPAGHETTI N.5" -> "Spaghetti n.5"
function calmCaps(s: string): string {
  if (s.length < 5 || s !== s.toUpperCase() || s === s.toLowerCase()) return s;
  return s[0] + s.slice(1).toLowerCase();
}

function truncate(s: string, max: number): string {
  const chars = [...s];
  if (chars.length <= max) return s;
  const cut = chars.slice(0, max - 1).join('');
  const space = cut.lastIndexOf(' ');
  return (space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:.(-]+$/, '') + '…';
}

export function productName(p: Record<string, unknown>): string {
  const name = [p.product_name_it, p.product_name, p.generic_name_it, p.generic_name]
    .map(cleanText)
    .find((s) => /[\p{L}\p{N}]/u.test(s));
  if (!name) return '';
  const base = calmCaps(name);
  const brand = truncate(calmCaps(cleanText(p.brands).split(',')[0].trim()), 24);
  if (!brand || base.toLowerCase().includes(brand.toLowerCase())) return truncate(base, MAX_NAME);
  return `${truncate(base, MAX_NAME - brand.length - 1)} ${brand}`;
}

function isLiquid(p: Record<string, unknown>): boolean {
  const units = [p.product_quantity_unit, p.serving_quantity_unit].map((u) => cleanText(u).toLowerCase());
  if (units[0] || units[1]) return (units[0] || units[1]) === 'ml';
  return /\d\s*(ml|cl|dl|l|lt|litri|litro)\b/i.test(cleanText(p.quantity));
}

// kcal se ci sono e sono credibili, altrimenti dai kJ
function energyKcal(n: Record<string, unknown>): number | null {
  const ok = (v: number | null) => (v !== null && v <= MAX_KCAL_100 ? v : null);
  const kcal = ok(toNumber(n['energy-kcal_100g']));
  if (kcal !== null) return kcal;
  // "energy_100g" è sempre in kJ
  const kj = toNumber(n['energy-kj_100g']) ?? toNumber(n['energy_100g']);
  return kj === null ? null : ok(kj / KJ_PER_KCAL);
}

// Dalla risposta dell'API v2 al prodotto; null se il prodotto non c'è
export function parseOffResponse(code: string, data: unknown): BarcodeProduct | null {
  const root = data as { status?: unknown; product?: unknown } | null;
  const p = root?.product;
  if (!root || Number(root.status) === 0 || !p || typeof p !== 'object') return null;
  const product = p as Record<string, unknown>;
  const n = (product.nutriments && typeof product.nutriments === 'object' ? product.nutriments : {}) as Record<
    string,
    unknown
  >;
  // In 100 g non ce ne possono stare più di 100: se succede il dato è sbagliato
  const macro = (key: string) => {
    const v = toNumber(n[`${key}_100g`]);
    return v !== null && v <= 100 ? v : null;
  };

  const per100: BarcodeProduct['per100'] = {
    calories: energyKcal(n),
    protein: macro('proteins'),
    carbs: macro('carbohydrates'),
    fat: macro('fat')
  };
  const missing = (Object.keys(per100) as NutrientKey[]).filter((k) => per100[k] === null);

  const serving = toNumber(product.serving_quantity);
  const result: BarcodeProduct = {
    code,
    name: productName(product),
    unit: isLiquid(product) ? 'ml' : 'g',
    per100,
    missing,
    servingAmount: serving !== null && serving >= 1 && serving <= 1000 ? Math.round(serving) : undefined
  };

  // I dati li scrivono gli utenti: se calorie e macro sono molto lontani (es. kJ
  // scritti al posto delle kcal) lo si dice, senza correggere di nascosto.
  if (missing.length === 0) {
    const kcal = per100.calories!;
    const fromMacros = per100.protein! * 4 + per100.carbs! * 4 + per100.fat! * 9;
    if (Math.abs(kcal - fromMacros) > 60 && (kcal > fromMacros * 2 || kcal < fromMacros / 2)) {
      result.warning = `Le calorie (${Math.round(kcal)}) non tornano con i macro (circa ${Math.round(fromMacros)}): controlla l’etichetta.`;
    }
  }
  return result;
}
