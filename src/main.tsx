import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ErrorScreen } from './components/ErrorScreen';
import './index.css';
import { initNoShakeUndo } from './utils/noShakeUndo';
import { initInstallPrompt, isIOS, isAndroid } from './utils/platform';

// Classi per i ritocchi grafici specifici del telefono
if (isIOS) document.documentElement.classList.add('ios');
if (isIOS) initNoShakeUndo();
if (isAndroid) document.documentElement.classList.add('android');
initInstallPrompt();
// Chiede al browser di non cancellare i dati da solo quando manca spazio
navigator.storage?.persist?.().catch(() => {});

// L'app è partita: il prossimo aggiornamento potrà di nuovo ricaricare da solo
try {
  sessionStorage.removeItem('fp_reload');
} catch (_) {}
if (/[?&]v=\d+/.test(window.location.search)) {
  history.replaceState(null, '', window.location.pathname + window.location.hash);
}

ReactDOM.createRoot(document.getElementById('app')!).render(
  <React.StrictMode>
    <ErrorScreen>
      <App />
    </ErrorScreen>
  </React.StrictMode>
);

// Register Service Worker with auto-update
if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js')
      .then((registration) => {
        registration.update();
      })
      .catch((error) => {
        console.warn('FitPulse SW:', error);
      });
  });
}
