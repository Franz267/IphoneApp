// Ricerca di un prodotto su Open Food Facts. Parte solo il codice a barre.
import { BarcodeProduct, parseOffResponse } from './barcode';

export type LookupResult =
  | { status: 'found'; product: BarcodeProduct }
  | { status: 'not-found' | 'offline' | 'timeout' | 'server' };

const FIELDS = [
  'code',
  'product_name',
  'product_name_it',
  'generic_name',
  'generic_name_it',
  'brands',
  'quantity',
  'product_quantity_unit',
  'serving_quantity',
  'serving_quantity_unit',
  'nutriments'
].join(',');

const TIMEOUT_MS = 12000;

export async function lookupBarcode(code: string, signal: AbortSignal): Promise<LookupResult> {
  if (navigator.onLine === false) return { status: 'offline' };

  const ctrl = new AbortController();
  let timedOut = false;
  const timer = window.setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, TIMEOUT_MS);
  const abort = () => ctrl.abort();
  signal.addEventListener('abort', abort);
  if (signal.aborted) abort();

  try {
    const res = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}?fields=${FIELDS}`,
      { signal: ctrl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }
    );
    // Senza rete il service worker può rispondere con la pagina dell'app
    if (res.ok && (res.headers.get('content-type') || '').includes('text/html')) return { status: 'offline' };
    if (res.status === 404) return { status: 'not-found' };
    if (!res.ok) return { status: 'server' };
    const product = parseOffResponse(code, await res.json());
    return product ? { status: 'found', product } : { status: 'not-found' };
  } catch (e) {
    if (timedOut) return { status: 'timeout' };
    return { status: e instanceof SyntaxError ? 'server' : 'offline' };
  } finally {
    window.clearTimeout(timer);
    signal.removeEventListener('abort', abort);
  }
}
