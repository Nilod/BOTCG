import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { isLocalOfflineServerMode } from './services/localServerBridge';
import './index.css';

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    if (isLocalOfflineServerMode()) {
      // Servie directement par le serveur local de l'APK Android : désactiver tout cache SW
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => regs.forEach((r) => r.unregister()))
        .catch(() => {});
    } else {
      navigator.serviceWorker
        .register('./sw.js')
        .then((reg) => {
          reg.update().catch(() => {});
        })
        .catch(() => {});
    }
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
