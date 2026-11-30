import { useEffect } from 'react';

// Tiene lo schermo acceso durante l'allenamento (Chrome Android e Safari iOS 16.4+).
type WakeLockSentinelLike = { release: () => Promise<void> };

export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const wl = (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<WakeLockSentinelLike> } }).wakeLock;
    if (!wl) return;

    let sentinel: WakeLockSentinelLike | null = null;
    let cancelled = false;

    const acquire = async () => {
      try {
        const s = await wl.request('screen');
        if (cancelled) {
          s.release().catch(() => {});
        } else {
          sentinel = s;
        }
      } catch {
        // Batteria scarica o permesso negato: si va avanti senza
      }
    };

    // Il blocco cade quando si esce dall'app: lo riprendiamo al rientro
    const onVisible = () => {
      if (document.visibilityState === 'visible') acquire();
    };

    acquire();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      sentinel?.release().catch(() => {});
    };
  }, [active]);
}
