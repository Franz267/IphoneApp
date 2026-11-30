import React, { useEffect, useRef, useState } from 'react';
import { haptic } from '../../utils/platform';
import { Play, Pause, X, Plus, Minus } from 'lucide-react';
import { soundManager } from '../../utils/audio';

interface RestTimerOverlayProps {
  durationSeconds: number;
  soundEnabled: boolean;
  onClose: () => void;
}

export const RestTimerOverlay: React.FC<RestTimerOverlayProps> = ({
  durationSeconds,
  soundEnabled,
  onClose,
}) => {
  // Si conta sull'ora di fine, non sui secondi passati: con lo schermo
  // bloccato o l'app in secondo piano il telefono rallenta i timer e prima
  // il recupero restava indietro.
  const [endAt, setEndAt] = useState<number>(() => Date.now() + durationSeconds * 1000);
  const [pausedLeft, setPausedLeft] = useState<number | null>(null);
  const [total, setTotal] = useState<number>(durationSeconds);
  const [now, setNow] = useState<number>(() => Date.now());
  const lastBeep = useRef<number | null>(null);
  const finished = useRef(false);

  const isRunning = pausedLeft === null;
  const timeLeft = isRunning ? Math.max(0, Math.ceil((endAt - now) / 1000)) : pausedLeft;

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
    if (isRunning) {
      const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      const next = Math.max(0, left + secs);
      setEndAt(Date.now() + next * 1000);
      if (next > total) setTotal(next);
    } else {
      setPausedLeft(Math.max(0, (pausedLeft ?? 0) + secs));
    }
    setNow(Date.now());
  };

  const togglePause = () => {
    haptic(10);
    if (isRunning) {
      setPausedLeft(timeLeft);
    } else {
      setEndAt(Date.now() + (pausedLeft ?? 0) * 1000);
      setPausedLeft(null);
      setNow(Date.now());
    }
  };

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const progressPercent = total > 0 ? ((total - timeLeft) / total) * 100 : 100;

  return (
    <div className="fixed bottom-[calc(env(safe-area-inset-bottom,0px)+5.25rem)] left-3 right-3 max-w-md mx-auto ios-glass border border-emerald-500/40 rounded-3xl shadow-2xl p-4 z-40 animate-in fade-in slide-in-from-bottom-4">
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
