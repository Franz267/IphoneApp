// Lettore dei codici a barre: quello del telefono se c'è (Chrome su Android),
// altrimenti zxing in WebAssembly (iPhone). Il WASM sta tra i file dell'app:
// di suo la libreria lo scaricherebbe da un CDN.
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

export type DecodeFrame = (canvas: HTMLCanvasElement) => Promise<string[]>;

interface NativeDetector {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
}
interface NativeDetectorClass {
  new (options: { formats: string[] }): NativeDetector;
  getSupportedFormats(): Promise<string[]>;
}

async function nativeDecoder(): Promise<DecodeFrame | null> {
  const Detector = (window as unknown as { BarcodeDetector?: NativeDetectorClass }).BarcodeDetector;
  if (!Detector) return null;
  try {
    const supported = await Detector.getSupportedFormats();
    if (!supported.includes('ean_13')) return null;
    const detector = new Detector({
      formats: ['ean_13', 'ean_8', 'upc_a'].filter((f) => supported.includes(f))
    });
    return async (canvas) => (await detector.detect(canvas)).map((b) => b.rawValue);
  } catch {
    return null;
  }
}

async function wasmDecoder(): Promise<DecodeFrame> {
  const { prepareZXingModule, readBarcodes } = await import('zxing-wasm/reader');
  await prepareZXingModule({
    overrides: {
      locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path)
    },
    fireImmediately: true
  });
  return async (canvas) => {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return [];
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const found = await readBarcodes(image, {
      formats: ['EAN13', 'EAN8', 'UPCA'],
      tryHarder: true,
      maxNumberOfSymbols: 1
    });
    return found.filter((b) => b.isValid).map((b) => b.text);
  };
}

export async function createDecoder(): Promise<DecodeFrame> {
  const native = await nativeDecoder();
  if (!native) return wasmDecoder();
  // Su qualche Android il lettore c'è ma non funziona: al primo errore si passa a zxing
  let current = native;
  let fellBack = false;
  return async (canvas) => {
    try {
      return await current(canvas);
    } catch (e) {
      if (fellBack) throw e;
      current = await wasmDecoder();
      fellBack = true;
      return current(canvas);
    }
  };
}
