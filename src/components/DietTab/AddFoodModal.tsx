import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronLeft, Clock, Plus, ScanBarcode, Search, Star, X, Zap } from 'lucide-react';
import { FoodItem, MealType, SavedFood } from '../../types';
import { Storage } from '../../utils/storage';
import { shiftLocalDate } from '../../utils/date';
import { haptic } from '../../utils/platform';
import { BarcodeProduct, NUTRIENT_LABELS } from '../../utils/barcode';
import { BarcodeScanner } from './BarcodeScanner';
import { BottomSheet } from './BottomSheet';
import { MacroInline, NutritionPreview, PortionEditor } from './PortionEditor';
import {
  MEAL_ORDER,
  MEAL_TO,
  PortionSource,
  applyPortion,
  fmt,
  kcalFromMacros,
  matchesQuery,
  normalizeText,
  parseDecimal,
  roundKcal,
  roundMacro,
  sanitizeDecimalInput,
  splitPortion,
  toFoodItem
} from './dietUtils';

interface AddFoodModalProps {
  mealType: MealType;
  currentDate: string; // YYYY-MM-DD
  savedFoods: SavedFood[];
  onAddFood: (mealType: MealType, food: FoodItem, saveToFavorites?: boolean) => void;
  onDeleteSavedFood?: (id: string) => void;
  onClose: () => void;
}

// Un alimento da proporre: dai preferiti e/o dai giorni passati
interface Candidate {
  key: string;
  source: PortionSource;
  saved?: SavedFood;
  uses: number; // volte negli ultimi 30 giorni
  usesInMeal: number; // di cui in questo pasto
  lastDate?: string;
  // Solo per i prodotti letti dal codice a barre
  note?: string;
  warning?: string;
  fromCustom?: boolean;
}

const HISTORY_DAYS = 30;
const TOP_RECENT = 6;

const score = (c: Candidate) => c.usesInMeal * 2 + c.uses;

function buildCandidates(savedFoods: SavedFood[], currentDate: string, mealType: MealType) {
  const map = new Map<string, Candidate>();

  // Giorni passati, dal più recente: l'ultima volta decide porzione e valori
  for (let i = 0; i < HISTORY_DAYS; i++) {
    const date = shiftLocalDate(currentDate, -i);
    const log = Storage.getDietLog(date);
    for (const meal of MEAL_ORDER) {
      for (const f of log.meals?.[meal] || []) {
        if (!f?.name) continue;
        const key = normalizeText(f.name);
        let c = map.get(key);
        if (!c) {
          c = {
            key,
            source: {
              name: f.name,
              portion: f.portion || '1 porzione',
              calories: Number(f.calories) || 0,
              protein: Number(f.protein) || 0,
              carbs: Number(f.carbs) || 0,
              fat: Number(f.fat) || 0
            },
            uses: 0,
            usesInMeal: 0,
            lastDate: date
          };
          map.set(key, c);
        }
        c.uses++;
        if (meal === mealType) c.usesInMeal++;
      }
    }
  }

  for (const s of savedFoods) {
    const key = normalizeText(s.name);
    const existing = map.get(key);
    if (existing) {
      existing.saved = existing.saved ?? s;
    } else {
      map.set(key, {
        key,
        source: {
          name: s.name,
          portion: s.defaultPortion || '1 porzione',
          calories: Number(s.calories) || 0,
          protein: Number(s.protein) || 0,
          carbs: Number(s.carbs) || 0,
          fat: Number(s.fat) || 0
        },
        saved: s,
        uses: 0,
        usesInMeal: 0
      });
    }
  }

  const all = [...map.values()];
  const recent = all
    .filter((c) => c.uses > 0)
    .sort((a, b) => score(b) - score(a) || (b.lastDate || '').localeCompare(a.lastDate || ''))
    .slice(0, TOP_RECENT);
  const recentKeys = new Set(recent.map((c) => c.key));
  // Preferiti nell'ordine in cui sono salvati, senza ripetere quelli già in cima
  const seen = new Set<string>();
  const favorites: Candidate[] = [];
  for (const s of savedFoods) {
    const c = map.get(normalizeText(s.name));
    if (!c || recentKeys.has(c.key) || seen.has(c.key)) continue;
    seen.add(c.key);
    favorites.push(c);
  }

  return { all, recent, favorites };
}

type View = 'list' | 'custom' | 'detail' | 'scan';

export const AddFoodModal: React.FC<AddFoodModalProps> = ({
  mealType,
  currentDate,
  savedFoods,
  onAddFood,
  onDeleteSavedFood,
  onClose
}) => {
  const [view, setView] = useState<View>('list');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Candidate | null>(null);
  const [mult, setMult] = useState(1);
  const [saveSelected, setSaveSelected] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Cosa è stato aggiunto finché il foglio è aperto
  const [added, setAdded] = useState<{ count: number; kcal: number }>({ count: 0, kcal: 0 });
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  // "Al volo"
  const [name, setName] = useState('');
  const [portion, setPortion] = useState('');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [saveToFavorites, setSaveToFavorites] = useState(true);
  // Si arriva dal codice a barre: cosa manca. In questo caso prima si completano
  // i valori dell'etichetta (per 100 g) e poi si sceglie la quantità.
  const [scanNotice, setScanNotice] = useState<string | null>(null);

  // I giorni passati si rileggono solo all'apertura, quando cambiano i preferiti
  // e dopo ogni aggiunta (così "I più usati" resta aggiornato)
  const { all, recent, favorites } = useMemo(
    () => buildCandidates(savedFoods, currentDate, mealType),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [savedFoods, currentDate, mealType, added.count]
  );

  const query = normalizeText(search);
  const results = useMemo(() => {
    if (!query) return [];
    return all
      .filter((c) => matchesQuery(c.source.name, query))
      .sort((a, b) => {
        const aStart = normalizeText(a.source.name).startsWith(query) ? 1 : 0;
        const bStart = normalizeText(b.source.name).startsWith(query) ? 1 : 0;
        return (
          bStart - aStart ||
          score(b) - score(a) ||
          (b.saved ? 1 : 0) - (a.saved ? 1 : 0) ||
          a.source.name.localeCompare(b.source.name, 'it')
        );
      });
  }, [all, query]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2200);
  };

  const addFood = (food: FoodItem, save: boolean) => {
    haptic(15);
    onAddFood(mealType, food, save);
    setAdded((a) => ({ count: a.count + 1, kcal: a.kcal + food.calories }));
    setSearch('');
    showToast(`Aggiunto: ${food.name} (${food.portion})`);
  };

  const quickAdd = (c: Candidate) => addFood(toFoodItem(c.source), false);

  const openDetail = (c: Candidate) => {
    haptic(8);
    setSelected(c);
    setMult(splitPortion(c.source.portion).mult);
    setSaveSelected(false);
    setConfirmDelete(false);
    setView('detail');
  };

  const backToList = () => {
    setView('list');
    setSelected(null);
  };

  const goBack = () => {
    if (view === 'detail' && selected?.fromCustom) {
      setSelected(null);
      setView('custom');
    } else {
      backToList();
    }
  };

  const resetCustom = () => {
    setName('');
    setPortion('');
    setCalories('');
    setProtein('');
    setCarbs('');
    setFat('');
    setScanNotice(null);
  };

  const detailResult = selected ? applyPortion(selected.source, mult > 0 ? mult : 1) : null;

  const addSelected = () => {
    if (!selected || !detailResult || !(mult > 0)) return;
    addFood(toFoodItem(detailResult), saveSelected && !selected.saved);
    if (selected.fromCustom) resetCustom();
    backToList();
  };

  const deleteSelectedFavorite = () => {
    if (!selected?.saved || !onDeleteSavedFood) return;
    if (!confirmDelete) {
      haptic(8);
      setConfirmDelete(true);
      return;
    }
    haptic(12);
    onDeleteSavedFood(selected.saved.id);
    showToast(`${selected.source.name} tolto dai preferiti`);
    backToList();
  };

  // --- "Al volo" ---
  const p = parseDecimal(protein) ?? 0;
  const c = parseDecimal(carbs) ?? 0;
  const f = parseDecimal(fat) ?? 0;
  const kcalTyped = parseDecimal(calories);
  const kcalEstimate = kcalFromMacros(p, c, f);
  const customKcal = kcalTyped ?? kcalEstimate;
  const customValid = customKcal > 0 || p > 0 || c > 0 || f > 0;

  const openCustom = (prefillName: string) => {
    haptic(8);
    if (scanNotice) resetCustom();
    setName(prefillName);
    setView('custom');
  };

  // --- Codice a barre ---
  const openScan = () => {
    haptic(8);
    setView('scan');
  };

  const handleScannedProduct = (product: BarcodeProduct) => {
    const { per100, missing, unit, servingAmount } = product;
    if (missing.length > 0 || !product.name) {
      const show = (v: number | null, decimals = 1) => (v === null ? '' : fmt(v, decimals));
      setName(product.name);
      setPortion(`100${unit}`);
      setCalories(show(per100.calories, 0));
      setProtein(show(per100.protein));
      setCarbs(show(per100.carbs));
      setFat(show(per100.fat));
      const lacks = [...(product.name ? [] : ['nome']), ...missing.map((k) => NUTRIENT_LABELS[k])].join(', ');
      setScanNotice(
        `Su Open Food Facts manca: ${lacks}. Completa con l’etichetta, valori per 100 ${unit}.` +
          (missing.length > 0 ? ' Quello che lasci vuoto conta zero.' : '')
      );
      setView('custom');
      return;
    }
    haptic(8);
    setSelected({
      key: `barcode_${product.code}`,
      source: {
        name: product.name,
        portion: `100${unit}`,
        calories: per100.calories!,
        protein: per100.protein!,
        carbs: per100.carbs!,
        fat: per100.fat!
      },
      uses: 0,
      usesInMeal: 0,
      note:
        'Valori di Open Food Facts.' +
        (servingAmount ? ` Porzione indicata dal produttore: ${servingAmount} ${unit}.` : ''),
      warning: product.warning
    });
    setMult(servingAmount ? servingAmount / 100 : 1);
    setSaveSelected(false);
    setConfirmDelete(false);
    setView('detail');
  };

  const handleScanManual = (code: string) => {
    haptic(8);
    resetCustom();
    setPortion('100g');
    setScanNotice(`Codice ${code}: copia i valori dall’etichetta, per 100 g. Quello che lasci vuoto conta zero.`);
    setView('custom');
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customValid) return;
    const trimmed = name.trim();
    const source: PortionSource = {
      name: trimmed || 'Alimento veloce',
      portion: portion.trim() || '1 porzione',
      calories: roundKcal(customKcal),
      protein: roundMacro(p),
      carbs: roundMacro(c),
      fat: roundMacro(f)
    };
    if (scanNotice) {
      openDetail({ key: 'barcode_custom', source, uses: 0, usesInMeal: 0, fromCustom: true });
      setSaveSelected(!!trimmed);
      return;
    }
    addFood(toFoodItem(source), saveToFavorites && !!trimmed);
    resetCustom();
    setSearch('');
    setView('list');
  };

  const numberField = (
    label: string,
    value: string,
    set: (v: string) => void,
    color: string,
    focus: string,
    placeholder = '0'
  ) => (
    <div>
      <label className={`text-xs font-bold block mb-1 ${color}`}>{label}</label>
      <input
        type="text"
        inputMode="decimal"
        enterKeyHint="next"
        placeholder={placeholder}
        value={value}
        onChange={(e) => set(sanitizeDecimalInput(e.target.value))}
        className={`w-full h-12 px-3.5 bg-slate-950 border border-slate-800 rounded-xl text-[16px] font-bold text-white font-mono placeholder-slate-600 outline-none ${focus}`}
      />
    </div>
  );

  // --- Intestazione ---
  const doneButton =
    added.count > 0 ? (
      <button
        onClick={onClose}
        className="h-10 px-4 shrink-0 rounded-full bg-emerald-500 text-slate-950 font-black text-sm flex items-center gap-1.5 active:scale-95 transition"
      >
        <Check className="w-4 h-4 stroke-[3]" />
        Fatto
      </button>
    ) : undefined;

  const backButton = (
    <button
      onClick={() => { haptic(6); goBack(); }}
      className="h-10 pl-2 pr-3.5 shrink-0 rounded-full bg-slate-800 text-slate-300 font-bold text-sm flex items-center gap-1 active:scale-95 transition"
    >
      <ChevronLeft className="w-4 h-4" />
      Indietro
    </button>
  );

  const listSubtitle =
    added.count > 0
      ? `${added.count} ${added.count === 1 ? 'aggiunto' : 'aggiunti'} · ${fmt(added.kcal, 0)} kcal`
      : view === 'custom'
        ? 'Scrivi calorie e macro a mano'
        : 'Tocca per scegliere la quantità, + per aggiungere subito';

  const row = (cand: Candidate) => (
    <div
      key={cand.key}
      className="flex items-stretch bg-slate-950/70 border border-slate-800/80 rounded-2xl overflow-hidden"
    >
      <button
        onClick={() => openDetail(cand)}
        className="flex-1 min-w-0 p-3 text-left active:bg-slate-800/60 transition"
      >
        <div className="flex items-center gap-1.5">
          <span className="font-bold text-sm text-white truncate">{cand.source.name}</span>
          {cand.saved && <Star className="w-3 h-3 text-amber-400 fill-amber-400 shrink-0" />}
        </div>
        <div className="mt-0.5 text-xs text-slate-400 truncate">
          <span className="text-slate-300 font-semibold">{cand.source.portion}</span>
          {' · '}
          <span className="text-emerald-400 font-bold">{fmt(cand.source.calories, 0)} kcal</span>
        </div>
        <MacroInline values={cand.source} className="block mt-0.5 text-[11px] text-slate-400" />
      </button>
      <button
        onClick={() => quickAdd(cand)}
        aria-label={`Aggiungi ${cand.source.name}`}
        className="w-14 shrink-0 flex items-center justify-center border-l border-slate-800/80 text-emerald-400 active:bg-emerald-500/20 transition"
      >
        <span className="w-9 h-9 rounded-xl bg-emerald-500/15 flex items-center justify-center">
          <Plus className="w-5 h-5 stroke-[3]" />
        </span>
      </button>
    </div>
  );

  const sectionTitle = (Icon: typeof Clock, text: string) => (
    <h4 className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">
      <Icon className="w-3.5 h-3.5" />
      {text}
    </h4>
  );

  let body: React.ReactNode;
  let footer: React.ReactNode = undefined;

  if (view === 'scan') {
    body = <BarcodeScanner onProduct={handleScannedProduct} onManualEntry={handleScanManual} />;
  } else if (view === 'detail' && selected && detailResult) {
    const valid = mult > 0;
    body = (
      <div className="p-4 space-y-4">
        {selected.warning && (
          <p role="alert" className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
            {selected.warning}
          </p>
        )}
        <PortionEditor key={selected.key} portion={selected.source.portion} mult={mult} onChange={setMult} />
        <div className="space-y-1.5">
          <div className="text-xs font-bold text-slate-400">
            Porzione: <span className="text-white">{valid ? detailResult.portion : '—'}</span>
          </div>
          <NutritionPreview values={detailResult} dim={!valid} />
          {selected.note && <p className="text-[11px] text-slate-500">{selected.note}</p>}
        </div>

        {!selected.saved && (
          <label className="flex items-center gap-3 min-h-11 cursor-pointer">
            <input
              type="checkbox"
              checked={saveSelected}
              onChange={(e) => setSaveSelected(e.target.checked)}
              className="w-5 h-5 accent-emerald-500"
            />
            <span className="text-sm text-slate-300">Salva anche nei preferiti</span>
          </label>
        )}

        {selected.saved && onDeleteSavedFood && (
          <button
            onClick={deleteSelectedFavorite}
            className={`w-full h-11 rounded-xl text-xs font-bold border transition active:scale-95 ${
              confirmDelete
                ? 'bg-rose-500/15 border-rose-500/50 text-rose-300'
                : 'border-slate-800 text-slate-400'
            }`}
          >
            {confirmDelete ? 'Tocca ancora per togliere dai preferiti' : 'Togli dai preferiti'}
          </button>
        )}
      </div>
    );
    footer = (
      <button
        disabled={!valid}
        onClick={addSelected}
        className="w-full h-12 rounded-2xl bg-emerald-500 disabled:opacity-40 text-slate-950 font-black text-sm shadow-lg shadow-emerald-500/20 active:scale-95 transition"
      >
        Aggiungi {MEAL_TO[mealType]}
        {valid ? ` · ${fmt(detailResult.calories, 0)} kcal` : ''}
      </button>
    );
  } else {
    body = (
      <div className="px-4 pb-4">
        <div className="sticky top-0 z-10 bg-slate-900 pt-3 pb-3 space-y-3">
          {/* Controllo a segmenti */}
          <div className="grid grid-cols-2 p-1 bg-slate-950 border border-slate-800 rounded-xl">
            {(
              [
                ['list', 'Cerca', Search],
                ['custom', 'Al volo', Zap]
              ] as const
            ).map(([v, label, Icon]) => (
              <button
                key={v}
                onClick={() => { haptic(6); setView(v); }}
                className={`h-10 text-sm font-bold rounded-lg flex items-center justify-center gap-1.5 transition active:scale-95 ${
                  view === v ? 'bg-slate-800 text-white shadow-sm' : 'text-slate-400'
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </button>
            ))}
          </div>

          {view === 'list' && (
            <div className="flex gap-2">
            <div className="flex-1 min-w-0 flex items-center gap-2 px-3 bg-slate-950 border border-slate-800 rounded-xl focus-within:border-emerald-500">
              <Search className="w-4 h-4 text-slate-500 shrink-0" />
              <input
                type="text"
                enterKeyHint="search"
                autoCorrect="off"
                autoCapitalize="off"
                placeholder="Cerca (pollo, riso, uova)..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-11 bg-transparent text-[16px] text-white placeholder-slate-500 outline-none"
              />
              {search && (
                <button
                  onClick={() => setSearch('')}
                  aria-label="Cancella ricerca"
                  className="w-9 h-9 -mr-1.5 shrink-0 rounded-full text-slate-400 flex items-center justify-center active:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <button
              onClick={openScan}
              aria-label="Scansiona codice a barre"
              className="w-12 shrink-0 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center active:scale-95 transition"
            >
              <ScanBarcode className="w-5 h-5" />
            </button>
            </div>
          )}
        </div>

        {view === 'list' ? (
          query ? (
            <div className="space-y-2">
              {results.map(row)}
              <button
                onClick={() => openCustom(search.trim())}
                className="w-full min-h-12 p-3 rounded-2xl border border-dashed border-slate-700 text-sm font-bold text-emerald-400 flex items-center justify-center gap-1.5 active:scale-[0.98] transition"
              >
                <Zap className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {results.length === 0 ? 'Non c’è: inserisci' : 'Inserisci'} «{search.trim()}» al volo
                </span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {recent.length > 0 && (
                <section className="space-y-2">
                  {sectionTitle(Clock, 'I più usati')}
                  {recent.map(row)}
                </section>
              )}
              <section className="space-y-2">
                {sectionTitle(Star, 'Preferiti')}
                {favorites.map(row)}
                {favorites.length === 0 && (
                  <p className="py-3 text-center text-xs text-slate-500">
                    {savedFoods.length === 0
                      ? 'Nessun preferito: usa «Al volo» con «Salva nei preferiti».'
                      : 'I preferiti sono già tutti tra i più usati.'}
                  </p>
                )}
              </section>
            </div>
          )
        ) : (
          <form id="fp-diet-custom" onSubmit={handleAddCustom} className="space-y-3.5">
            {scanNotice && (
              <p role="status" className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
                {scanNotice}
              </p>
            )}
            <div>
              <label className="text-xs font-bold text-slate-400 block mb-1">Nome</label>
              <input
                type="text"
                enterKeyHint="next"
                placeholder="Es. Pizza margherita"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-12 px-3.5 bg-slate-950 border border-slate-800 rounded-xl text-[16px] text-white placeholder-slate-600 outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-400 block mb-1">Porzione (facoltativa)</label>
              <input
                type="text"
                enterKeyHint="next"
                placeholder="Es. 150g oppure 1 piatto"
                value={portion}
                onChange={(e) => setPortion(e.target.value)}
                className="w-full h-12 px-3.5 bg-slate-950 border border-slate-800 rounded-xl text-[16px] text-white placeholder-slate-600 outline-none focus:border-emerald-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              {numberField(
                'Calorie (kcal)',
                calories,
                setCalories,
                'text-emerald-400',
                'focus:border-emerald-500',
                kcalEstimate > 0 ? `≈ ${kcalEstimate}` : '0'
              )}
              {numberField('Proteine (g)', protein, setProtein, 'text-sky-400', 'focus:border-sky-500')}
              {numberField('Carboidrati (g)', carbs, setCarbs, 'text-amber-400', 'focus:border-amber-500')}
              {numberField('Grassi (g)', fat, setFat, 'text-rose-400', 'focus:border-rose-500')}
            </div>

            <p className="text-[11px] text-slate-500">
              {kcalTyped === null && kcalEstimate > 0
                ? `Calorie vuote: uso quelle dei macro, circa ${kcalEstimate} kcal.`
                : 'Va bene anche la virgola (12,5). Se lasci vuote le calorie, le calcolo dai macro.'}
            </p>

            {!scanNotice && <label className={`flex items-center gap-3 min-h-11 cursor-pointer ${name.trim() ? '' : 'opacity-50'}`}>
              <input
                type="checkbox"
                checked={saveToFavorites && !!name.trim()}
                disabled={!name.trim()}
                onChange={(e) => setSaveToFavorites(e.target.checked)}
                className="w-5 h-5 accent-emerald-500"
              />
              <span className="text-sm text-slate-300">
                Salva nei preferiti{name.trim() ? '' : ' (serve il nome)'}
              </span>
            </label>}
          </form>
        )}
      </div>
    );
    if (view === 'custom') {
      footer = (
        <button
          type="submit"
          form="fp-diet-custom"
          disabled={!customValid}
          className="w-full h-12 rounded-2xl bg-emerald-500 disabled:opacity-40 text-slate-950 font-black text-sm shadow-lg shadow-emerald-500/20 active:scale-95 transition"
        >
          {scanNotice
            ? 'Continua: scegli la quantità'
            : `Aggiungi ${MEAL_TO[mealType]}${customValid ? ` · ${fmt(customKcal, 0)} kcal` : ''}`}
        </button>
      );
    }
  }

  const inDetail = view === 'detail' && !!selected;

  return (
    <BottomSheet
      tall
      title={view === 'scan' ? 'Codice a barre' : inDetail ? selected!.source.name : `Aggiungi ${MEAL_TO[mealType]}`}
      subtitle={view === 'scan' ? 'Inquadra il prodotto o scrivi il codice' : inDetail ? 'Scegli la quantità' : listSubtitle}
      onClose={onClose}
      headerAction={inDetail || view === 'scan' ? backButton : doneButton}
      footer={footer}
    >
      {body}
      {toast && (
        <div className="pointer-events-none fixed left-0 right-0 bottom-[calc(env(safe-area-inset-bottom,0px)+5.5rem)] z-[70] flex justify-center px-4">
          <div className="max-w-sm px-4 py-2.5 rounded-2xl bg-emerald-500 text-slate-950 text-sm font-bold shadow-xl flex items-center gap-2 animate-[fp-diet-fade_150ms_ease-out]">
            <Check className="w-4 h-4 stroke-[3] shrink-0" />
            <span className="truncate">{toast}</span>
          </div>
        </div>
      )}
    </BottomSheet>
  );
};
