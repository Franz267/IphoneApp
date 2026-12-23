import { Storage } from './storage';

// Notifica a fine recupero, anche a schermo bloccato.
// Un'app web non può programmare una notifica da sola: all'ora giusta la manda
// un piccolo server (cartella push-server). Al server arrivano solo l'indirizzo
// per le notifiche e l'orario: niente esercizi, pesi o nomi.

// Indirizzo e chiave pubblica del server. Finché mancano, l'opzione non compare.
const SERVER = import.meta.env.VITE_PUSH_SERVER ?? '';
const PUBLIC_KEY = import.meta.env.VITE_PUSH_KEY ?? '';

export const restPushAvailable = () =>
  !!SERVER && !!PUBLIC_KEY && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export const restPushEnabled = () =>
  restPushAvailable() && Storage.getRestPush() && Notification.permission === 'granted';

const keyBytes = (b64: string) =>
  Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

// La prima iscrizione può metterci mezzo minuto: chi la chiede intanto aspetta la stessa,
// perché due in parallelo si annullano a vicenda
let inFlight: Promise<PushSubscription> | null = null;
function subscription(): Promise<PushSubscription> {
  inFlight ??= subscribe().finally(() => { inFlight = null; });
  return inFlight;
}

async function subscribe(): Promise<PushSubscription> {
  const reg = await navigator.serviceWorker.ready;
  return (
    (await reg.pushManager.getSubscription()) ??
    reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(PUBLIC_KEY) })
  );
}

// Va chiamata da un tocco: altrimenti l'iPhone non mostra la richiesta di permesso
export async function enableRestPush(): Promise<'ok' | 'denied' | 'failed'> {
  try {
    if ((await Notification.requestPermission()) !== 'granted') return 'denied';
    await subscription();
    Storage.setRestPush(true);
    return 'ok';
  } catch {
    return 'failed';
  }
}

export function disableRestPush(): void {
  cancelRestPush();
  Storage.setRestPush(false);
}

let timer: number | undefined;
let pending = false; // c'è una notifica programmata sul server

function send(at: number | null) {
  const seq = Date.now(); // se le richieste arrivano in disordine vale l'ultima
  window.clearTimeout(timer);
  timer = window.setTimeout(async () => {
    try {
      const { endpoint } = await subscription();
      await fetch(`${SERVER}/rest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint, at, seq }),
        keepalive: true
      });
    } catch {
      // Senza internet resta il timer dell'app
    }
  }, 150);
}

export function scheduleRestPush(at: number): void {
  if (!restPushEnabled() || at < Date.now() + 1000) return;
  pending = true;
  send(at);
}

export function cancelRestPush(): void {
  if (!pending) return;
  pending = false;
  if (restPushEnabled()) send(null);
}
