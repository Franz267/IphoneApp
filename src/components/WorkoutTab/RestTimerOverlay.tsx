import React, { useEffect, useRef, useState } from 'react';
import { haptic } from '../../utils/platform';
import { Play, Pause, X, Minus, Timer } from 'lucide-react';
import { soundManager } from '../../utils/audio';

// Lo stato del recupero sta in App: così il timer continua anche quando
// l'allenamento è ridotto (prima spariva toccando "Chiudi").
// Si conta sull'ora di fine, non sui secondi passati: con lo schermo
// bloccato o l'app in secondo piano il telefono rallenta i timer.
export interface RestTimerState {
  runId: number;
  endAt: number;
  pausedLeft: number | null;
  total: number;
}

export function startRest(seconds: number): RestTimerState {
  const now = Date.now();
  return { runId: now, endAt: now + seconds * 1000, pausedLeft: null, total: seconds };
}

// Al riavvio dell'app si riprende il recupero lasciato a metà; se è finito da più di 5 minuti no
export function restorableRest(rest: RestTimerState | null): RestTimerState | null {
  if (!rest || typeof rest.endAt !== 'number') return null;
  return rest.pausedLeft === null && Date.now() - rest.endAt > 5 * 60 * 1000 ? null : rest;
}

const secondsLeft = (rest: RestTimerState, now: number) =>
  rest.pausedLeft ?? Math.max(0, Math.ceil((rest.endAt - now) / 1000));

interface RestTimerOverlayProps {
  rest: RestTimerState;
  soundEnabled: boolean;
  onChange: (rest: RestTimerState) => void;
  onClose: () => void;
  // Versione piccola per l'intestazione, quando l'allenamento è ridotto
  compact?: boolean;
  onOpen?: () => void;
}

export const RestTimerOverlay: React.FC<RestTimerOverlayProps> = ({
  rest,
  soundEnabled,
  onChange,
  onClose,
  compact,
  onOpen
}) => {
  const [now, setNow] = useState<number>(() => Date.now());
  const lastBeep = useRef<number | null>(null);
  // Già finito quando compare (es. riaprendo l'allenamento): niente secondo suono
  const finished = useRef(secondsLeft(rest, Date.now()) === 0);

  const isRunning = rest.pausedLeft === null;
  const timeLeft = secondsLeft(rest, now);

  useEffect(() => {
    if (!isRunning) return;
    const tick = () => setNow(Date.now());
    const interval = setInterval(tick, 250);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [isRunning]);

  useEffect(() => {
    if (!isRunning) return;
    if (timeLeft > 0) {
      finished.current = false;
      if (soundEnabled && timeLeft <= 3 && lastBeep.current !== timeLeft) {
        lastBeep.current = timeLeft;
        soundManager.playTick();
      }
      return;
    }
    if (finished.current) return;
    finished.current = true;
    if (soundEnabled) soundManager.playRestComplete();
    haptic([200, 100, 200]); // Android vibra, iPhone no (limite di Safari)
  }, [timeLeft, isRunning, soundEnabled]);

  const addTime = (secs: number) => {
    haptic(8);
    lastBeep.current = null;
    const t = Date.now();
    const next = Math.max(0, secondsLeft(rest, t) + secs);
    onChange({
      ...rest,
      total: Math.max(rest.total, next),
      ...(isRunning ? { endAt: t + next * 1000 } : { pausedLeft: next })
    });
    setNow(t);
  };

  const togglePause = () => {
    haptic(10);
    const t = Date.now();
    onChange(
      isRunning
        ? { ...rest, pausedLeft: secondsLeft(rest, t) }
        : { ...rest, endAt: t + (rest.pausedLeft ?? 0) * 1000, pausedLeft: null }
    );
    setNow(t);
  };

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const progressPercent = rest.total > 0 ? ((rest.total - timeLeft) / rest.total) * 100 : 100;

  if (compact) {
    return (
      <button
        onClick={() => { haptic(8); onOpen?.(); }}
        aria-label="Recupero in corso: torna all'allenamento"
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[13px] font-black font-mono active:scale-95 transition ${
          timeLeft === 0
            ? 'bg-emerald-500 text-slate-950'
            : 'bg-emerald-950/70 border border-emerald-500/40 text-emerald-300'
        }`}
      >
        <Timer className="w-3.5 h-3.5" />
        <span>{timeLeft === 0 ? 'Vai!' : `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`}</span>
      </button>
    );
  }

  return (
    <div className="fixed bottom-[calc(env(safe-area-inset-bottom,0px)+1rem)] left-3 right-3 max-w-md mx-auto bg-slate-900 border border-emerald-500/40 rounded-3xl shadow-2xl p-4 z-40 animate-in fade-in slide-in-from-bottom-4">
      {/* Top progress indicator */}
      <div className="w-full bg-slate-800/80 h-1.5 rounded-full overflow-hidden mb-3">
        <div
          className={`h-full transition-all duration-1000 ${
            timeLeft === 0 ? 'bg-emerald-400' : 'bg-emerald-500'
          }`}
          style={{ width: `${Math.min(100, progressPercent)}%` }}
        />
      </div>

      <div className="flex items-center justify-between">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
            Recupero Serie
          </span>
          <div className="text-3xl font-black tracking-tight font-mono text-white">
            {String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
            {timeLeft === 0 && (
              <span className="ml-2 text-xs text-emerald-400 font-sans font-bold animate-pulse">
                Vai! 💪
              </span>
            )}
          </div>
        </div>

        {/* Quick controls */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => addTime(-15)}
            className="w-10 h-10 rounded-2xl bg-slate-800/90 text-slate-300 flex items-center justify-center text-xs font-bold active:scale-90 transition"
            title="-15s"
          >
            <Minus className="w-4 h-4" />
          </button>
          
          <button
            onClick={() => addTime(30)}
            className="px-2.5 h-10 rounded-2xl bg-slate-800/90 text-slate-300 flex items-center justify-center text-xs font-bold active:scale-90 transition"
            title="+30s"
          >
            +30s
          </button>

          <button
            onClick={togglePause}
            className="w-11 h-11 rounded-2xl bg-emerald-500 text-slate-950 flex items-center justify-center font-bold active:scale-90 transition shadow-lg shadow-emerald-500/25"
          >
            {isRunning ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
          </button>

          <button
            onClick={onClose}
            className="w-10 h-10 rounded-2xl bg-slate-800/80 text-slate-400 hover:text-white flex items-center justify-center active:scale-90 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
