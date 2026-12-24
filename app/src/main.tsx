import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';
import { LOGO_URL } from './lib/browser';
import { loadPersisted } from './state/persist';
import { startSync } from './sync';

// Set from the logo already in the bundle, so the picture is not stored twice more in the page.
for (const rel of ['icon', 'apple-touch-icon']) {
  const link = document.createElement('link');
  link.rel = rel;
  link.href = LOGO_URL;
  document.head.append(link);
}

loadPersisted();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
startSync();
