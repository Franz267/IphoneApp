import React, { useEffect, useState } from 'react';
import {
  Download,
  Upload,
  Settings,
  Target,
  Volume2,
  VolumeX,
  Smartphone,
  ShieldCheck,
  CheckCircle,
  AlertTriangle,
  Bell
} from 'lucide-react';
import { FullAppDataBackup, UserProfile } from '../../types';
import { Storage } from '../../utils/storage';
import { disableRestPush, enableRestPush, restPushAvailable, restPushEnabled } from '../../utils/restPush';
import { NumberField } from '../NumberField';
import {
  canPromptInstall,
  haptic,
  isAndroid,
  isIOS,
  isStandalone,
  onInstallPromptChange,
  promptInstall
} from '../../utils/platform';

const Step: React.FC<{ n: number; children: React.ReactNode }> = ({ n, children }) => (
  <li className="flex items-start gap-2">
    <span className="w-5 h-5 rounded-full bg-slate-800 text-emerald-400 font-bold flex items-center justify-center shrink-0 text-[10px] mt-px">
      {n}
    </span>
    <span>{children}</span>
  </li>
);

interface SettingsTabProps {
  profile: UserProfile;
  onUpdateProfile: (profile: UserProfile) => void;
  onDataRestored: () => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  profile,
  onUpdateProfile,
  onDataRestored
}) => {
  const [formData, setFormData] = useState<UserProfile>(profile);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [installable, setInstallable] = useState<boolean>(canPromptInstall());
  const installed = isStandalone();

  useEffect(() => onInstallPromptChange(() => setInstallable(canPromptInstall())), []);

  const triggerHaptic = (ms = 10) => haptic(ms);

  const handleInstall = async () => {
    triggerHaptic(15);
    await promptInstall();
  };

  const handleForceUpdateApp = async () => {
    triggerHaptic(25);
    setIsUpdating(true);
    try {
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        for (const reg of registrations) {
          await reg.unregister();
        }
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        for (const key of keys) {
          await caches.delete(key);
        }
      }
    } catch (e) {
      console.warn('Cache clear error:', e);
    }
    window.location.reload();
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    triggerHaptic(15);
    // Un campo vuoto o fuori misura torna a un valore sensato (prima bloccava la digitazione)
    const fit = (v: number, min: number, max: number, empty: number) => (v ? Math.min(max, Math.max(min, v)) : empty);
    const clean: UserProfile = {
      ...formData,
      targetCalories: fit(formData.targetCalories, 500, 8000, profile.targetCalories),
      targetProtein: fit(formData.targetProtein, 20, 500, profile.targetProtein),
      targetCarbs: fit(formData.targetCarbs, 20, 800, profile.targetCarbs),
      targetFat: fit(formData.targetFat, 10, 300, profile.targetFat),
      targetWaterMl: fit(formData.targetWaterMl, 250, 10000, profile.targetWaterMl),
      defaultRestSeconds: fit(formData.defaultRestSeconds, 15, 600, 90)
    };
    setFormData(clean);
    onUpdateProfile(clean);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2500);
  };

  // I suoni valgono subito, senza passare da "Salva Obiettivi"
  const handleToggleSound = (on: boolean) => {
    triggerHaptic(8);
    setFormData({ ...formData, soundEnabled: on });
    onUpdateProfile({ ...profile, soundEnabled: on });
  };

  const [restPush, setRestPush] = useState(restPushEnabled);
  const [restPushBusy, setRestPushBusy] = useState(false);
  const [restPushNote, setRestPushNote] = useState<string | null>(null);
  const handleToggleRestPush = async (on: boolean) => {
    triggerHaptic(8);
    setRestPushNote(null);
    if (!on) {
      disableRestPush();
      setRestPush(false);
      return;
    }
    setRestPushBusy(true);
    const res = await enableRestPush();
    setRestPushBusy(false);
    setRestPush(res === 'ok');
    if (res === 'denied') setRestPushNote('Permesso negato: riattivalo dalle Impostazioni del telefono, alla voce Notifiche.');
    if (res === 'failed') setRestPushNote('Non riuscito: controlla internet e riprova.');
  };

  const handleExportBackup = async () => {
    triggerHaptic(12);
    try {
      await Storage.exportBackupToFile();
    } catch {
      setImportStatus('Esportazione non riuscita, riprova.');
    }
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Svuota la scelta, così si può ricaricare lo stesso file
    e.target.value = '';
    if (!file) return;
    if (!confirm('Il backup sostituirà i dati attuali di questo telefono. Continuare?')) return;

    triggerHaptic(15);
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const json = JSON.parse(event.target?.result as string) as FullAppDataBackup;
        const ok = Storage.restoreBackup(json);
        if (ok) {
          setImportStatus('Backup ripristinato con successo! 🚀');
          setFormData(Storage.getProfile());
          onDataRestored();
        } else {
          setImportStatus('Errore: formato file non valido.');
        }
      } catch (err) {
        setImportStatus('Errore durante la lettura del file JSON.');
      }
    };
    reader.readAsText(file);
  };

  const handleResetData = () => {
    if (
      confirm(
        'ATTENZIONE: Stai per cancellare tutti i dati locali. Assicurati di aver esportato un backup se desideri conservarli. Vuoi continuare?'
      )
    ) {
      triggerHaptic(30);
      Storage.resetAllData();
      window.location.reload();
    }
  };

  return (
    <div className="space-y-4 pb-32">
      {/* Installazione: istruzioni per il telefono che sta aprendo la pagina */}
      <div className="ios-glass-card rounded-3xl p-5 shadow-xl relative overflow-hidden">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            {installed ? (
              <>
                <h3 className="font-extrabold text-[16px] text-white tracking-tight">App installata ✓</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  La apri dall'icona FitPulse e funziona anche senza internet.
                </p>
              </>
            ) : isIOS ? (
              <>
                <h3 className="font-extrabold text-[16px] text-white tracking-tight">Installa su iPhone</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Si apre come un'app vera, senza App Store, e funziona offline.
                </p>
                <ol className="mt-3 space-y-2 text-xs text-slate-300">
                  <Step n={1}>Apri questa pagina con <strong>Safari</strong></Step>
                  <Step n={2}>Tocca il tasto di condivisione (quadrato con freccia in su)</Step>
                  <Step n={3}>Scorri e tocca <strong>"Aggiungi alla schermata Home"</strong></Step>
                  <Step n={4}>Tocca <strong>"Aggiungi"</strong> in alto a destra. Fatto! 🎉</Step>
                </ol>
              </>
            ) : (
              <>
                <h3 className="font-extrabold text-[16px] text-white tracking-tight">
                  {isAndroid ? 'Installa su Android' : 'Installa sul telefono'}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Si apre come un'app vera, senza Play Store, e funziona offline.
                </p>
                {installable && (
                  <button
                    onClick={handleInstall}
                    className="mt-3 w-full py-3 rounded-2xl bg-emerald-500 text-slate-950 font-black text-sm shadow-lg shadow-emerald-500/20 active:scale-95 transition"
                  >
                    Installa app
                  </button>
                )}
                <ol className="mt-3 space-y-2 text-xs text-slate-300">
                  <Step n={1}>Apri questa pagina con <strong>Chrome</strong></Step>
                  <Step n={2}>Tocca i <strong>tre puntini ⋮</strong> in alto a destra</Step>
                  <Step n={3}>Tocca <strong>"Installa app"</strong> (o "Aggiungi a schermata Home")</Step>
                  <Step n={4}>Conferma con <strong>"Installa"</strong>. Fatto! 🎉</Step>
                </ol>
              </>
            )}

            <button
              onClick={handleForceUpdateApp}
              disabled={isUpdating}
              className="mt-4 w-full py-2.5 px-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition"
            >
              <span>{isUpdating ? 'Ricaricamento in corso...' : 'Aggiorna App / Ricarica Cache 🔄'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Target Macros Form */}
      <div className="ios-glass-card rounded-3xl p-5 shadow-xl">
        <div className="flex items-center gap-2 mb-3">
          <Target className="w-5 h-5 text-emerald-400" />
          <h3 className="font-extrabold text-[16px] text-white tracking-tight">Obiettivi Nutrizionali</h3>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-xs font-bold text-emerald-400 block mb-1">
                Calorie (kcal)
              </label>
              <NumberField
                decimals={false}
                aria-label="Calorie"
                value={formData.targetCalories}
                onValueChange={(v) => setFormData({ ...formData, targetCalories: v })}
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-[16px] font-bold text-white font-mono outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-sky-400 block mb-1">
                Proteine (g)
              </label>
              <NumberField
                decimals={false}
                aria-label="Proteine"
                value={formData.targetProtein}
                onValueChange={(v) => setFormData({ ...formData, targetProtein: v })}
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-[16px] font-bold text-white font-mono outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-amber-400 block mb-1">
                Carboidrati (g)
              </label>
              <NumberField
                decimals={false}
                aria-label="Carboidrati"
                value={formData.targetCarbs}
                onValueChange={(v) => setFormData({ ...formData, targetCarbs: v })}
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-[16px] font-bold text-white font-mono outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-rose-400 block mb-1">
                Grassi (g)
              </label>
              <NumberField
                decimals={false}
                aria-label="Grassi"
                value={formData.targetFat}
                onValueChange={(v) => setFormData({ ...formData, targetFat: v })}
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-[16px] font-bold text-white font-mono outline-none focus:border-rose-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <div>
              <label className="text-xs font-bold text-blue-400 block mb-1">
                Acqua (ml)
              </label>
              <NumberField
                decimals={false}
                aria-label="Acqua"
                value={formData.targetWaterMl}
                onValueChange={(v) => setFormData({ ...formData, targetWaterMl: v })}
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-[16px] font-bold text-white font-mono outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-300 block mb-1">
                Timer Recupero (sec)
              </label>
              <NumberField
                decimals={false}
                aria-label="Timer di recupero"
                value={formData.defaultRestSeconds}
                onValueChange={(v) => setFormData({ ...formData, defaultRestSeconds: v })}
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-[16px] font-bold text-white font-mono outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Sound toggle */}
          <div className="flex items-center justify-between p-3 bg-slate-950/70 border border-slate-800 rounded-2xl">
            <div className="flex items-center gap-2">
              {formData.soundEnabled ? (
                <Volume2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-500" />
              )}
              <span className="text-xs font-bold text-slate-300">
                Suoni Beep Timer Recupero
              </span>
            </div>
            <input
              type="checkbox"
              checked={formData.soundEnabled}
              aria-label="Suoni del timer"
              onChange={(e) => handleToggleSound(e.target.checked)}
              className="w-5 h-5 rounded-md text-emerald-500 bg-slate-900 border-slate-700"
            />
          </div>

          {restPushAvailable() && (!isIOS || installed) && (
            <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-2xl">
              <label className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-xs font-bold text-slate-300">
                  <Bell className="w-4 h-4 text-emerald-400" />
                  Notifica a fine recupero
                </span>
                <input
                  type="checkbox"
                  checked={restPush || restPushBusy}
                  disabled={restPushBusy}
                  onChange={(e) => handleToggleRestPush(e.target.checked)}
                  className="w-5 h-5 accent-emerald-500 disabled:opacity-40"
                />
              </label>
              <p className="text-[11px] text-slate-400 mt-1.5">
                {restPushBusy ? 'Attivazione in corso: la prima volta può volerci mezzo minuto…' : restPushNote ?? 'Ti avvisa anche a schermo bloccato. Serve internet; pesi ed esercizi restano sul telefono.'}
              </p>
            </div>
          )}

          <button
            type="submit"
            className="w-full py-3.5 rounded-2xl bg-emerald-500 text-slate-950 font-black text-sm shadow-lg shadow-emerald-500/20 active:scale-95 transition flex items-center justify-center gap-2"
          >
            {saveSuccess ? (
              <>
                <CheckCircle className="w-4 h-4 stroke-[3]" />
                <span>Obiettivi Salvati!</span>
              </>
            ) : (
              <span>Salva Obiettivi</span>
            )}
          </button>
        </form>
      </div>

      {/* Backup & Local Data Security */}
      <div className="ios-glass-card rounded-3xl p-5 shadow-xl space-y-3.5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-emerald-400" />
          <h3 className="font-extrabold text-[16px] text-white tracking-tight">Dati & Backup</h3>
        </div>
        <p className="text-xs text-slate-400">
          I tuoi dati restano solo su questo telefono. Esporta ogni tanto un backup
          (salvalo su Drive o mandatelo su WhatsApp): serve per cambiare telefono o
          se cancelli i dati del browser.
        </p>

        {importStatus && (
          <div className="p-3 bg-slate-800/80 border border-slate-700 rounded-xl text-xs text-emerald-400 font-semibold">
            {importStatus}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <button
            onClick={handleExportBackup}
            className="p-3.5 bg-slate-950/70 border border-slate-700 rounded-2xl flex flex-col items-center justify-center gap-2 active:scale-95 transition"
          >
            <Download className="w-5 h-5 text-emerald-400" />
            <span className="text-xs font-bold text-white">Esporta Backup</span>
          </button>

          <label className="p-3.5 bg-slate-950/70 border border-slate-700 rounded-2xl flex flex-col items-center justify-center gap-2 active:scale-95 transition cursor-pointer">
            <Upload className="w-5 h-5 text-sky-400" />
            <span className="text-xs font-bold text-white">Ripristina Backup</span>
            <input
              type="file"
              accept=".json,application/json,text/plain,application/octet-stream"
              onChange={handleImportFile}
              className="hidden"
            />
          </label>
        </div>

        <div className="pt-2 border-t border-slate-800/80">
          <button
            onClick={handleResetData}
            className="w-full py-2.5 px-3 rounded-xl bg-red-950/30 border border-red-500/20 text-red-400 font-semibold text-xs active:scale-95 transition flex items-center justify-center gap-2"
          >
            <AlertTriangle className="w-4 h-4" />
            <span>Cancella Tutti i Dati Locali (Reset)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
