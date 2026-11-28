import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Google Maps Platform Demo Key Quota Listener (runs before render)
const emitGmpQuotaExceeded = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};

(window as unknown as { gm_authFailure?: () => void }).gm_authFailure = emitGmpQuotaExceeded;

const origConsoleError = console.error;
console.error = (...args: unknown[]) => {
  const joined = args.map((a) => (typeof a === 'string' ? a : '')).join(' ');
  if (/OverQuotaMapError|QuotaExceededError|OVER_QUERY_LIMIT/i.test(joined)) {
    emitGmpQuotaExceeded();
  }
  origConsoleError.apply(console, args);
};

registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
