import { useCallback, useEffect, useState } from 'react';
import { GlassRevealSystemMind } from '@/components/ui/liquid-glass-logo-reveal';

const LEAVE_MS = 420;

/**
 * Tela de carregamento: o logo do System Mind se revela em vidro e a tela se dissolve na tela
 * inicial. Clique ou qualquer tecla pula; com "reduzir movimento" ela passa rápido.
 */
export function Splash() {
  const [phase, setPhase] = useState<'show' | 'leaving' | 'gone'>('show');
  const leave = useCallback(() => setPhase((p) => (p === 'show' ? 'leaving' : p)), []);
  const dark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  // Mesmo fundo da tela inicial, para a passagem não piscar.
  const background = dark ? '#24262e' : '#f3f4f8';

  useEffect(() => {
    if (phase === 'leaving') {
      const t = window.setTimeout(() => setPhase('gone'), LEAVE_MS);
      return () => window.clearTimeout(t);
    }
    if (phase !== 'show') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    // Segurança: mesmo que a animação não avise o fim, a tela sai.
    const t = window.setTimeout(leave, reduced ? 700 : 6500);
    const skip = () => leave();
    window.addEventListener('keydown', skip, true);
    window.addEventListener('pointerdown', skip, true);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', skip, true);
      window.removeEventListener('pointerdown', skip, true);
    };
  }, [phase, leave]);

  if (phase === 'gone') return null;
  return (
    <div className={`splash${phase === 'leaving' ? ' leaving' : ''}`} style={{ background }} role="status" aria-label="Carregando o System Mind">
      <GlassRevealSystemMind
        className="splash-reveal"
        loop={false}
        look={dark ? 'dark' : 'light'}
        background={background}
        plateColor={dark ? '#15161b' : '#ffffff'}
        onComplete={() => window.setTimeout(leave, 300)}
      />
      <div className="splash-name" style={{ color: dark ? '#e8e9ef' : '#1d2030' }}>
        System Mind
      </div>
    </div>
  );
}
