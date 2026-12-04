import { useEffect } from 'react';
import { useStore } from '../store';

const IDLE_MS = 1800;

/**
 * Modo apresentação sem nenhuma interface na tela: entra em tela cheia, esconde o cursor
 * com o mouse parado e sai com Esc (ou quando a tela cheia é encerrada pelo navegador).
 */
export function usePresentMode(presenting: boolean) {
  useEffect(() => {
    if (!presenting) return;
    const stop = () => useStore.getState().setPresenting(false);

    let entered = false;
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement
        .requestFullscreen({ navigationUI: 'hide' })
        .then(() => (entered = true))
        .catch(() => {});
    }
    const onFullscreen = () => {
      if (document.fullscreenElement) entered = true;
      else if (entered) stop();
    };
    // Sem tela cheia (bloqueada pelo navegador), o Esc chega aqui.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        stop();
      }
    };

    let idle: number | undefined;
    const wake = () => {
      document.body.classList.remove('present-idle');
      window.clearTimeout(idle);
      idle = window.setTimeout(() => document.body.classList.add('present-idle'), IDLE_MS);
    };
    wake();

    document.addEventListener('fullscreenchange', onFullscreen);
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointermove', wake);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreen);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointermove', wake);
      window.clearTimeout(idle);
      document.body.classList.remove('present-idle');
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, [presenting]);
}
