import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { FirebaseErrorBoundary } from './components/FirebaseErrorBoundary';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((regs) => {
      regs.forEach((reg) => {
        reg.unregister().catch(() => undefined);
      });
    })
    .catch(() => undefined);
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <FirebaseErrorBoundary>
      <App />
    </FirebaseErrorBoundary>
  </React.StrictMode>
);
