import React, { useState } from 'react';
import { Check } from 'lucide-react';
import { WorkoutSession, WorkoutSet } from '../../types';
import { sessionVolume } from '../../utils/insights';
import { haptic } from '../../utils/platform';
import { BottomSheet } from '../DietTab/BottomSheet';
import { NumberField } from '../NumberField';

interface EditSessionSheetProps {
  session: WorkoutSession;
  onSave: (session: WorkoutSession) => void;
  onClose: () => void;
}

// Corregge un allenamento già salvato: un peso scritto male falserebbe
// record e "ultima volta" per sempre
export const EditSessionSheet: React.FC<EditSessionSheetProps> = ({ session, onSave, onClose }) => {
  const [draft, setDraft] = useState<WorkoutSession>(session);
  const dirty = draft !== session;

  const updateSet = (exId: string, setId: string, patch: Partial<WorkoutSet>) =>
    setDraft((d) => ({
      ...d,
      exercises: d.exercises.map((ex) =>
        ex.id !== exId ? ex : { ...ex, sets: ex.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)) }
      )
    }));

  const close = () => {
    if (dirty && !confirm('Uscire senza salvare le correzioni?')) return;
    onClose();
  };

  const save = () => {
    haptic(15);
    onSave({ ...draft, totalVolumeKg: sessionVolume(draft) });
    onClose();
  };

  const field = 'w-full text-center h-11 font-bold text-white bg-transparent outline-none font-mono';
  const box = 'bg-slate-950 rounded-lg border border-slate-700/80 focus-within:border-emerald-500';

  return (
    <BottomSheet
      title="Correggi allenamento"
      subtitle={session.title}
      onClose={close}
      tall
      footer={
        <button
          onClick={save}
          disabled={!dirty}
          className="w-full py-3.5 rounded-2xl bg-emerald-500 disabled:opacity-40 text-slate-950 font-black text-sm active:scale-95 transition"
        >
          Salva correzioni
        </button>
      }
    >
      <div className="p-4 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-bold text-slate-300">Durata (minuti)</span>
          <div className={`w-24 ${box}`}>
            <NumberField
              value={Math.round(draft.durationSeconds / 60)}
              decimals={false}
              onValueChange={(v) => setDraft((d) => ({ ...d, durationSeconds: v * 60 }))}
              aria-label="Durata in minuti"
              className={field}
            />
          </div>
        </div>

        {draft.exercises.map((ex) => (
          <div key={ex.id}>
            <h4 className="text-sm font-extrabold text-white mb-2">{ex.name}</h4>
            <div className="grid grid-cols-[1.5rem_1fr_1fr_2.75rem] gap-2 text-[11px] font-bold text-slate-400 text-center mb-1">
              <span />
              <span>Kg</span>
              <span>{ex.unit === 'seconds' ? 'Secondi' : ex.unit === 'minutes' ? 'Minuti' : 'Ripetizioni'}</span>
              <span>Fatta</span>
            </div>
            <div className="space-y-1.5">
              {ex.sets.map((s, i) => (
                <div key={s.id} className="grid grid-cols-[1.5rem_1fr_1fr_2.75rem] gap-2 items-center">
                  <button
                    onClick={() => { haptic(8); updateSet(ex.id, s.id, { isWarmup: !s.isWarmup }); }}
                    aria-label={`${ex.name}, serie ${i + 1}: ${s.isWarmup ? 'riscaldamento' : 'normale'}`}
                    className={`h-11 text-xs font-bold font-mono text-center ${s.isWarmup ? 'text-orange-400' : 'text-slate-400'}`}
                  >
                    {s.isWarmup ? 'R' : i + 1 - ex.sets.slice(0, i).filter((x) => x.isWarmup).length}
                  </button>
                  <div className={box}>
                    <NumberField
                      value={s.weight}
                      onValueChange={(v) => updateSet(ex.id, s.id, { weight: v })}
                      placeholder="0"
                      aria-label={`${ex.name}, kg serie ${i + 1}`}
                      className={field}
                    />
                  </div>
                  <div className={box}>
                    <NumberField
                      value={s.reps}
                      decimals={false}
                      onValueChange={(v) => updateSet(ex.id, s.id, { reps: v })}
                      placeholder="0"
                      aria-label={`${ex.name}, ripetizioni serie ${i + 1}`}
                      className={field}
                    />
                  </div>
                  <button
                    onClick={() => { haptic(8); updateSet(ex.id, s.id, { completed: !s.completed }); }}
                    aria-label={s.completed ? 'Segna come non fatta' : 'Segna come fatta'}
                    className={`h-11 rounded-xl flex items-center justify-center active:scale-90 transition ${
                      s.completed ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-500'
                    }`}
                  >
                    <Check className="w-5 h-5 stroke-[3]" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </BottomSheet>
  );
};
