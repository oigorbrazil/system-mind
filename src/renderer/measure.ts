import type { NodeBox } from './model/layout';

// Medição de texto com cache: o layout precisa das larguras reais para quebrar linhas.
const ctx = document.createElement('canvas').getContext('2d')!;
const cache = new Map<string, number>();

export function measure(text: string, font: string): number {
  const key = `${font}|${text}`;
  let w = cache.get(key);
  if (w === undefined) {
    ctx.font = font;
    w = ctx.measureText(text).width;
    if (cache.size > 20000) cache.clear();
    cache.set(key, w);
  }
  return w;
}

export function clearMeasureCache() {
  cache.clear();
}

export const fontOf = (n: NodeBox) => `${n.look.italic ? 'italic ' : ''}${n.look.fontWeight} ${n.look.fontSize}px ${n.look.font}`;
