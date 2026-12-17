// Punkt wejścia w przeglądarce.
import { createStore } from './core/store.js';
import { connectCloud } from './core/cloud.js';
import { createApp } from './app.js';
import { firebaseConfig } from './firebase-config.js';

const store = createStore({ storage: window.localStorage });
createApp(window, store);
window.addEventListener('load', () => { connectCloud(store, firebaseConfig); });

// Tryb offline (PWA). Na localhost bez service workera, żeby nie przeszkadzał w pracy nad kodem.
if ('serviceWorker' in navigator && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Service worker:', e)); });
}
