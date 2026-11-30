import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { initInstallPrompt, isIOS, isAndroid } from './utils/platform';

// Classi per i ritocchi grafici specifici del telefono
if (isIOS) document.documentElement.classList.add('ios');
if (isAndroid) document.documentElement.classList.add('android');
initInstallPrompt();

ReactDOM.createRoot(document.getElementById('app')!).render(
  <React.StrictMode>
    <App />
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
