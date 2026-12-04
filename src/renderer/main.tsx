import { createRoot } from 'react-dom/client';
import { App } from './App';
import { Splash } from './components/Splash';
import { LiquidGlassFilter } from './components/ui/liquid-glass';
import './styles.css';

// O zoom é só o do mapa: o zoom da página do navegador (Ctrl+roda, pinça, Ctrl+=/-/0) fica desligado.
// O preventDefault não interrompe o evento, então os atalhos do app continuam recebendo as teclas.
window.addEventListener(
  'wheel',
  (e) => {
    if (e.ctrlKey || e.metaKey) e.preventDefault();
  },
  { passive: false },
);
window.addEventListener(
  'keydown',
  (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && ['=', '+', '-', '_', '0'].includes(e.key)) e.preventDefault();
  },
  true,
);
// Safari: gestos de pinça.
for (const type of ['gesturestart', 'gesturechange']) document.addEventListener(type, (e) => e.preventDefault(), { passive: false } as AddEventListenerOptions);

createRoot(document.getElementById('root')!).render(
  <>
    <LiquidGlassFilter />
    <App />
    <Splash />
  </>,
);
