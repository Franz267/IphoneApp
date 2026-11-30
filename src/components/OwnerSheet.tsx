import React from 'react';
import { BottomSheet } from './DietTab/BottomSheet';
import { PhoneOwner } from '../utils/storage';

// Alla prima apertura: le 3 schede "Tutela Crociato" sono di Franz.
// Chi non è Franz le toglie, e il suo telefono resta solo suo.
interface OwnerSheetProps {
  onChoose: (owner: PhoneOwner) => void;
  onLater: () => void;
}

export const OwnerSheet: React.FC<OwnerSheetProps> = ({ onChoose, onLater }) => (
  <BottomSheet
    title="Di chi è questo telefono?"
    onClose={onLater}
    zIndex="z-[60]"
    footer={
      <div className="space-y-2">
        <button
          onClick={() => onChoose('altro')}
          className="w-full py-3.5 rounded-2xl bg-emerald-500 text-slate-950 font-black text-sm active:scale-[0.98] transition"
        >
          Sono Giovanni: parto da zero
        </button>
        <button
          onClick={() => onChoose('franz')}
          className="w-full py-3.5 rounded-2xl bg-slate-800 border border-slate-700 text-slate-200 font-bold text-sm active:scale-[0.98] transition"
        >
          Sono Franz: lascia le mie schede
        </button>
      </div>
    }
  >
    <div className="px-4 py-4 space-y-3 text-sm text-slate-300 leading-relaxed">
      <p>
        FitPulse parte con le 3 schede di Franz (<strong className="text-white">Tutela Crociato</strong>), fatte
        per il suo ginocchio.
      </p>
      <p>
        Se il telefono è tuo, le togliamo insieme ai loro esercizi e crei le tue schede. Quello che hai già fatto resta: i tuoi esercizi, le
        tue schede e il tuo storico.
      </p>
      <p className="text-xs text-slate-500">
        I dati stanno solo su questo telefono: nessuno vede i tuoi allenamenti, e tu non vedi quelli degli altri.
      </p>
    </div>
  </BottomSheet>
);
