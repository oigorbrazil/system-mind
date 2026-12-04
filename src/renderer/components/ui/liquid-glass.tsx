import type { CSSProperties, ReactNode } from 'react';
import { cn } from '@/lib/utils';

/*
 * Vidro líquido do System Mind, no estilo do LiquidGlassCard (liquid-weather-glass): desfoque do
 * fundo com distorção por ruído (SVG feTurbulence + feDisplacementMap), borda chanfrada com brilho
 * assimétrico (claro no alto à esquerda, reflexo suave embaixo à direita) e um halo leve.
 *
 * O visual mora no CSS (`.glass` e as superfícies listadas em styles.css). O desfoque fica num
 * pseudo-elemento, não no próprio elemento: assim menus com `position: fixed` dentro de uma barra
 * de vidro continuam cobrindo a tela inteira.
 */

/** Filtros SVG usados pelo vidro; renderizar uma vez no app. */
export function LiquidGlassFilter() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden focusable="false">
      <defs>
        {/* superfícies grandes (painel, cartões) */}
        <filter id="liquid-glass" x="0" y="0" width="100%" height="100%" filterUnits="objectBoundingBox">
          <feTurbulence type="fractalNoise" baseFrequency="0.003 0.007" numOctaves="1" result="turbulence" />
          <feDisplacementMap in="SourceGraphic" in2="turbulence" scale="120" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        {/* superfícies pequenas (botões, grupos da barra): distorção menor para não borrar demais */}
        <filter id="liquid-glass-sm" x="0" y="0" width="100%" height="100%" filterUnits="objectBoundingBox">
          <feTurbulence type="fractalNoise" baseFrequency="0.006 0.012" numOctaves="1" result="turbulence" />
          <feDisplacementMap in="SourceGraphic" in2="turbulence" scale="40" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
    </svg>
  );
}

type Intensity = 'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface LiquidGlassCardProps {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  borderRadius?: string;
  /** Força do chanfro (brilho interno da borda). */
  shadowIntensity?: Intensity;
  /** Força do halo externo. */
  glowIntensity?: Intensity;
  /** Desfoque do fundo. */
  blurIntensity?: 'sm' | 'md' | 'lg' | 'xl';
}

const BLUR = { sm: '4px', md: '12px', lg: '16px', xl: '24px' };
const BEVEL = { none: 0, xs: 0.6, sm: 0.8, md: 1, lg: 1.25, xl: 1.6 };
const GLOW = { none: 0, xs: 0.6, sm: 0.8, md: 1, lg: 1.2, xl: 1.4 };

/** Cartão de vidro líquido para conteúdo próprio (mesma API visual do LiquidGlassCard). */
export function LiquidGlassCard({
  children,
  className,
  style,
  borderRadius = '28px',
  shadowIntensity = 'md',
  glowIntensity = 'sm',
  blurIntensity = 'xl',
}: LiquidGlassCardProps) {
  return (
    <div
      className={cn('glass', className)}
      style={{
        borderRadius,
        ['--glass-blur' as string]: BLUR[blurIntensity],
        ['--glass-bevel' as string]: BEVEL[shadowIntensity],
        ['--glass-glow' as string]: GLOW[glowIntensity],
        ...style,
      }}
    >
      {children}
    </div>
  );
}
