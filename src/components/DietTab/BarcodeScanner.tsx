import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CameraOff, Loader2, RotateCcw, ScanBarcode, Zap } from 'lucide-react';
import { BarcodeProduct, isStoreCode, normalizeBarcode } from '../../utils/barcode';
import { DecodeFrame, createDecoder } from '../../utils/barcodeDecoder';
import { lookupBarcode } from '../../utils/barcodeLookup';
import { haptic } from '../../utils/platform';

interface BarcodeScannerProps {
  onProduct: (product: BarcodeProduct) => void;
  // Prodotto non trovato (o niente rete): si scrive a mano
  onManualEntry: (code: string) => void;
}

type LookupFailure = 'not-found' | 'offline' | 'timeout' | 'server';
type Phase =
  | { kind: 'camera' }
  | { kind: 'loading'; code: string }
  | { kind: 'failed'; code: string; reason: LookupFailure };

const FAILURE_TEXT: Record<LookupFailure, { title: string; text: string }> = {
  'not-found': {
    title: 'Prodotto non trovato',
    text: 'Su Open Food Facts non c’è ancora. Puoi copiare i valori dall’etichetta.'
  },
  offline: {
    title: 'Non riesco a collegarmi',
    text: 'Per cercare il prodotto serve internet. Controlla la connessione e riprova.'
  },
  timeout: {
    title: 'Ci sta mettendo troppo',
    text: 'Open Food Facts non risponde. Riprova tra poco o inserisci i valori a mano.'
  },
  server: {
    title: 'Open Food Facts ha un problema',
    text: 'Riprova tra poco o inserisci i valori a mano.'
  }
};

const SCAN_EVERY_MS = 160;
const MAX_FRAME_WIDTH = 1280;
const VIEW_RATIO = 4 / 3; // come il riquadro della fotocamera (aspect-[4/3])

function cameraErrorText(e: unknown): string {
  const name = (e as { name?: string } | null)?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Fotocamera non autorizzata. Dai il permesso dalle impostazioni del telefono, oppure scrivi il codice qui sotto.';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return 'Nessuna fotocamera trovata: scrivi il codice qui sotto.';
  }
  if (name === 'NotReadableError') {
    return 'La fotocamera è occupata da un’altra app. Chiudila e riprova, oppure scrivi il codice.';
  }
  return 'La fotocamera non parte: scrivi il codice qui sotto.';
}

// Copia nel canvas la parte di immagine che si vede nel riquadro
function grabFrame(video: HTMLVideoElement, canvas: HTMLCanvasElement): boolean {
  const { videoWidth: vw, videoHeight: vh } = video;
  if (!vw || !vh) return false;
  const sw = Math.min(vw, vh * VIEW_RATIO);
  const sh = sw / VIEW_RATIO;
  const w = Math.round(Math.min(sw, MAX_FRAME_WIDTH));
  const h = Math.round(w / VIEW_RATIO);
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return false;
  ctx.drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, w, h);
  return true;
}

export const BarcodeScanner: React.FC<BarcodeScannerProps> = ({ onProduct, onManualEntry }) => {
  const [phase, setPhase] = useState<Phase>({ kind: 'camera' });
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible');
  const [typed, setTyped] = useState('');
  const [typedError, setTypedError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const lookupCtrl = useRef<AbortController | null>(null);
  const onProductRef = useRef(onProduct);
  onProductRef.current = onProduct;

  const search = useCallback(async (code: string) => {
    lookupCtrl.current?.abort();
    const ctrl = new AbortController();
    lookupCtrl.current = ctrl;
    setPhase({ kind: 'loading', code });
    const result = await lookupBarcode(code, ctrl.signal);
    if (ctrl.signal.aborted) return;
    if (result.status === 'found') onProductRef.current(result.product);
    else setPhase({ kind: 'failed', code, reason: result.status });
  }, []);

  useEffect(() => () => lookupCtrl.current?.abort(), []);

  // App in secondo piano: la fotocamera si spegne e riparte al rientro
  useEffect(() => {
    const onChange = () => setVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  const cameraOn = phase.kind === 'camera' && visible;

  useEffect(() => {
    if (!cameraOn) return;
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer: number | undefined;
    const video = videoRef.current;

    const stop = () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
      stream = null;
      if (video) video.srcObject = null;
    };
    const fail = (message: string) => {
      stop();
      setCameraError(message);
    };

    const start = async () => {
      setCameraReady(false);
      setCameraError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        fail('Qui la fotocamera non è disponibile: scrivi il codice qui sotto.');
        return;
      }
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }
        });
        // Chiuso mentre il telefono chiedeva il permesso
        if (stopped || !video) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        s.getVideoTracks()[0]?.addEventListener('ended', () => {
          if (!stopped) fail('La fotocamera si è fermata: riprova, oppure scrivi il codice.');
        });
        video.srcObject = s;
        await video.play();
      } catch (e) {
        if (!stopped) fail(cameraErrorText(e));
        return;
      }
      if (stopped) return;
      setCameraReady(true);

      let decode: DecodeFrame;
      try {
        decode = await createDecoder();
      } catch {
        if (!stopped) fail('Il lettore non si è caricato: riprova con internet, oppure scrivi il codice.');
        return;
      }

      const canvas = document.createElement('canvas');
      let previous: string | null = null;
      let errors = 0;
      const tick = async () => {
        if (stopped) return;
        try {
          if (video.readyState >= 2 && grabFrame(video, canvas)) {
            const code = (await decode(canvas)).map(normalizeBarcode).find((c) => c !== null) ?? null;
            errors = 0;
            if (stopped) return;
            // Due letture uguali di fila: una sola può essere sbagliata
            if (code && code === previous) {
              stop();
              haptic(20);
              void search(code);
              return;
            }
            if (code) previous = code;
          }
        } catch {
          if (stopped) return;
          if (++errors >= 5) {
            fail('Non riesco a leggere le immagini: scrivi il codice qui sotto.');
            return;
          }
        }
        timer = window.setTimeout(tick, SCAN_EVERY_MS);
      };
      void tick();
    };

    void start();
    return stop;
  }, [cameraOn, attempt, search]);

  const retryCamera = () => {
    haptic(8);
    setPhase({ kind: 'camera' });
    setAttempt((a) => a + 1);
  };

  const submitTyped = (e: React.FormEvent) => {
    e.preventDefault();
    const code = normalizeBarcode(typed);
    if (!code) {
      setTypedError(
        [8, 12, 13].includes(typed.length)
          ? 'Il codice non torna: ricontrolla le cifre.'
          : 'Servono tutte le cifre sotto le barre: 13, 12 oppure 8.'
      );
      return;
    }
    haptic(10);
    setTypedError(null);
    (document.activeElement as HTMLElement | null)?.blur();
    void search(code);
  };

  const failure = phase.kind === 'failed' ? FAILURE_TEXT[phase.reason] : null;

  return (
    <div className="p-4 space-y-4">
      <div
        className={`relative w-full overflow-hidden rounded-3xl bg-slate-950 border border-slate-800 ${
          phase.kind === 'failed' ? '' : 'aspect-[4/3]'
        }`}
      >
        {phase.kind === 'camera' && (
          <>
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              aria-label="Immagine della fotocamera"
              className={`absolute inset-0 w-full h-full object-cover ${cameraReady && !cameraError ? '' : 'opacity-0'}`}
            />
            {cameraError ? (
              <div role="alert" className="absolute inset-0 p-5 flex flex-col items-center justify-center gap-3 text-center">
                <CameraOff className="w-7 h-7 text-slate-500" />
                <p className="text-sm text-slate-300">{cameraError}</p>
                <button
                  type="button"
                  onClick={retryCamera}
                  className="h-11 px-4 rounded-xl bg-slate-800 text-sm font-bold text-white flex items-center gap-2 active:scale-95 transition"
                >
                  <RotateCcw className="w-4 h-4" />
                  Riprova la fotocamera
                </button>
              </div>
            ) : cameraReady ? (
              <>
                <div className="absolute inset-x-[10%] inset-y-[24%] rounded-2xl border-2 border-emerald-400/90 pointer-events-none" />
                <p className="absolute inset-x-0 bottom-3 px-4 text-center text-xs font-bold text-white [text-shadow:0_1px_4px_#000] pointer-events-none">
                  Inquadra il codice a barre, a un palmo di distanza
                </p>
              </>
            ) : (
              <div className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-slate-400">
                <Loader2 className="w-5 h-5 animate-spin" />
                Accendo la fotocamera…
              </div>
            )}
          </>
        )}

        {phase.kind === 'loading' && (
          <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-2">
            <Loader2 className="w-7 h-7 animate-spin text-emerald-400" />
            <p className="text-sm font-bold text-white">Cerco il prodotto…</p>
            <p className="text-xs font-mono text-slate-500">{phase.code}</p>
          </div>
        )}

        {phase.kind === 'failed' && failure && (
          <div role="alert" className="p-4 space-y-3 text-center">
            <div>
              <p className="text-[15px] font-extrabold text-white">{failure.title}</p>
              <p className="mt-1 text-sm text-slate-400">
                {phase.reason === 'not-found' && isStoreCode(phase.code)
                  ? 'È un codice interno del supermercato, vale solo in quel negozio. Puoi copiare i valori dall’etichetta.'
                  : failure.text}
              </p>
              <p className="mt-1 text-xs font-mono text-slate-500">{phase.code}</p>
            </div>
            <button
              type="button"
              onClick={() => onManualEntry(phase.code)}
              className="w-full h-12 rounded-2xl bg-emerald-500 text-slate-950 font-black text-sm flex items-center justify-center gap-1.5 active:scale-95 transition"
            >
              <Zap className="w-4 h-4" />
              Inserisci al volo
            </button>
            <div className={`grid gap-2 ${phase.reason === 'not-found' ? '' : 'grid-cols-2'}`}>
              {phase.reason !== 'not-found' && (
                <button
                  type="button"
                  onClick={() => { haptic(8); void search(phase.code); }}
                  className="h-11 rounded-xl bg-slate-800 text-sm font-bold text-white active:scale-95 transition"
                >
                  Riprova
                </button>
              )}
              <button
                type="button"
                onClick={retryCamera}
                className="h-11 rounded-xl bg-slate-800 text-sm font-bold text-white active:scale-95 transition"
              >
                Inquadra un altro
              </button>
            </div>
          </div>
        )}
      </div>

      <form onSubmit={submitTyped} className="space-y-1.5">
        <label htmlFor="fp-diet-barcode" className="text-xs font-bold text-slate-400 block">
          Oppure scrivi il codice
        </label>
        <div className="flex gap-2">
          <input
            id="fp-diet-barcode"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            enterKeyHint="search"
            placeholder="Es. 8076800195057"
            value={typed}
            onChange={(e) => {
              setTyped(e.target.value.replace(/\D/g, '').slice(0, 13));
              setTypedError(null);
            }}
            aria-invalid={!!typedError}
            className={`flex-1 min-w-0 h-12 px-3.5 bg-slate-950 border rounded-xl text-[16px] font-mono text-white placeholder-slate-600 outline-none ${
              typedError ? 'border-rose-500/70' : 'border-slate-800 focus:border-emerald-500'
            }`}
          />
          <button
            type="submit"
            disabled={!typed || phase.kind === 'loading'}
            className="h-12 px-4 shrink-0 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 font-bold text-sm flex items-center gap-1.5 disabled:opacity-40 active:scale-95 transition"
          >
            <ScanBarcode className="w-4 h-4" />
            Cerca codice
          </button>
        </div>
        {typedError && <p role="alert" className="text-xs text-rose-400">{typedError}</p>}
      </form>

      <p className="text-[11px] text-slate-500">
        I valori arrivano da Open Food Facts, dove li scrivono gli utenti: dai un’occhiata all’etichetta.
        Viene inviato solo il codice a barre.
      </p>
    </div>
  );
};
