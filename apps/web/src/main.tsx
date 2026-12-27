import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/reset.css';
import './styles/tokens.css';
import './styles/globals.css';
import { App } from './app/App';

// Auto-reload once if a tab stays open across a Vercel deployment and requests an old hashed chunk
window.addEventListener('vite:preloadError', () => {
  const key = 'ipovista_chunk_reload';
  try {
    if (window.sessionStorage.getItem(key) === '1') return;
    window.sessionStorage.setItem(key, '1');
  } catch {
    // ignore storage errors
  }
  window.location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
