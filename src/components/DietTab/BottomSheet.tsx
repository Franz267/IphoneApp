import React from 'react';
import { X } from 'lucide-react';

// Foglio a comparsa dal basso, come gli altri della app.
// Tocco fuori dal foglio = chiudi.
interface BottomSheetProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  onClose: () => void;
  // Al posto della X (es. "Fatto" dopo aver aggiunto qualcosa)
  headerAction?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  tall?: boolean;
  zIndex?: string;
}

const SHEET_KEYFRAMES =
  '@keyframes fp-diet-sheet-up{from{transform:translateY(100%)}to{transform:translateY(0)}}' +
  '@keyframes fp-diet-fade{from{opacity:0}to{opacity:1}}';

export const BottomSheet: React.FC<BottomSheetProps> = ({
  title,
  subtitle,
  onClose,
  headerAction,
  children,
  footer,
  tall,
  zIndex = 'z-50'
}) => (
  <div
    className={`fixed inset-0 bg-black/80 backdrop-blur-md ${zIndex} flex flex-col justify-end animate-[fp-diet-fade_180ms_ease-out]`}
    onClick={onClose}
  >
    <style>{SHEET_KEYFRAMES}</style>
    <div
      className={`w-full max-w-md mx-auto bg-slate-900 border-t border-slate-800 rounded-t-[28px] ${
        tall ? 'h-[88dvh]' : 'max-h-[90dvh]'
      } flex flex-col shadow-2xl animate-[fp-diet-sheet-up_240ms_cubic-bezier(0.2,0.8,0.2,1)]`}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="w-10 h-1 bg-slate-700/80 rounded-full mx-auto my-2.5 shrink-0" />

      <div className="px-4 pb-3 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <h3 className="font-extrabold text-[17px] text-white tracking-tight truncate">{title}</h3>
          {subtitle && <p className="text-xs text-slate-400 truncate">{subtitle}</p>}
        </div>
        {headerAction ?? (
          <button
            onClick={onClose}
            aria-label="Chiudi"
            className="w-10 h-10 shrink-0 rounded-full bg-slate-800 text-slate-400 flex items-center justify-center active:scale-90 transition"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto ios-scroll">{children}</div>

      {footer && (
        <div className="shrink-0 px-4 pt-3 border-t border-slate-800 pb-[max(calc(env(safe-area-inset-bottom,0px)+0.75rem),1rem)]">
          {footer}
        </div>
      )}
      {!footer && <div className="shrink-0 h-[max(env(safe-area-inset-bottom,0px),0.75rem)]" />}
    </div>
  </div>
);
