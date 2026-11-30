import React from 'react';
import { shareOrDownloadFile } from '../utils/share';

// Se l'app va in errore, invece dello schermo vuoto: cosa è successo,
// "Riprova", e un modo per salvare i dati prima di tutto.
interface State {
  error: Error | null;
}

function rawBackup(): string {
  // Copia grezza delle chiavi FitPulse: non passa dal codice che potrebbe essersi rotto
  const data: Record<string, string | null> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith('fitpulse_')) data[key] = localStorage.getItem(key);
  }
  return JSON.stringify({ rawLocalStorage: data, savedAt: new Date().toISOString() }, null, 2);
}

export class ErrorScreen extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('FitPulse:', error);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    const details = `${error.message}\n${(error.stack || '').split('\n').slice(0, 6).join('\n')}`;
    return (
      <div className="min-h-screen flex flex-col justify-center px-5 py-10 max-w-md mx-auto gap-4">
        <h1 className="text-xl font-extrabold text-white">Qualcosa si è inceppato</h1>
        <p className="text-sm text-slate-300 leading-relaxed">
          I tuoi dati sono ancora sul telefono. Prova a riaprire l'app; se succede di nuovo, manda a Franz uno
          screenshot di questa pagina.
        </p>
        <pre className="text-[11px] text-rose-300 bg-slate-900 border border-slate-800 rounded-2xl p-3 whitespace-pre-wrap break-words select-text">
          {details}
        </pre>
        <button
          onClick={() => window.location.reload()}
          className="w-full py-3.5 rounded-2xl bg-emerald-500 text-slate-950 font-black text-sm active:scale-[0.98] transition"
        >
          Riprova
        </button>
        <button
          onClick={() => shareOrDownloadFile(`fitpulse-salvataggio-${Date.now()}.json`, rawBackup())}
          className="w-full py-3.5 rounded-2xl bg-slate-800 border border-slate-700 text-slate-200 font-bold text-sm active:scale-[0.98] transition"
        >
          Salva una copia dei miei dati
        </button>
      </div>
    );
  }
}
