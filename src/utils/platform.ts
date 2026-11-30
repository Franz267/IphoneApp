// Riconoscimento del telefono: le istruzioni di installazione e qualche
// dettaglio grafico cambiano tra iPhone (Safari) e Android (Chrome).

const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';

export const isIOS =
  /iPad|iPhone|iPod/.test(ua) ||
  // iPadOS si presenta come Mac ma ha il touch
  (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export const isAndroid = /Android/i.test(ua);

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function haptic(ms: number | number[] = 10): void {
  try {
    if ('vibrate' in navigator) navigator.vibrate(ms);
  } catch {
    // iPhone non vibra dal browser: nessun problema
  }
}

// --- Installazione su Android/Chrome ---
// Chrome manda l'evento "beforeinstallprompt" una volta sola e presto:
// lo teniamo da parte per il pulsante "Installa app".
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

export function initInstallPrompt(): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    listeners.forEach((l) => l());
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    listeners.forEach((l) => l());
  });
}

export function canPromptInstall(): boolean {
  return deferredPrompt !== null;
}

export function onInstallPromptChange(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export async function promptInstall(): Promise<boolean> {
  if (!deferredPrompt) return false;
  const p = deferredPrompt;
  deferredPrompt = null;
  await p.prompt();
  const choice = await p.userChoice;
  listeners.forEach((l) => l());
  return choice.outcome === 'accepted';
}
