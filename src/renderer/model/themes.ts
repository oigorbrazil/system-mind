import type { MindDoc, ShapeKind } from './types';

export interface LevelStyle {
  fontSize: number;
  fontWeight: number;
  shape: ShapeKind;
  padX: number;
  padY: number;
}

export interface Theme {
  id: string;
  name: string;
  dark: boolean;
  canvas: string;
  grid: string;
  font: string;
  root: { fill: string; text: string; border: string };
  /** Cores dos ramos principais; cada tópico principal pega uma, e seus descendentes herdam. */
  branches: string[];
  /** Como pintar tópicos principais: preenchidos com a cor do ramo ou só contornados. */
  mainFill: 'solid' | 'tint' | 'outline';
  subText: string;
  lineWidth: number;
  levels: [LevelStyle, LevelStyle, LevelStyle];
  /** Largura máxima do texto por nível (padrão 320, 260, 240). */
  maxWidths?: [number, number, number];
  /** Tamanho máximo das imagens nos tópicos (padrão 220 x 180). */
  imageMax?: { w: number; h: number };
}

const levels = (rootShape: ShapeKind, mainShape: ShapeKind, subShape: ShapeKind): Theme['levels'] => [
  { fontSize: 22, fontWeight: 700, shape: rootShape, padX: 26, padY: 14 },
  { fontSize: 16, fontWeight: 600, shape: mainShape, padX: 16, padY: 9 },
  { fontSize: 14, fontWeight: 400, shape: subShape, padX: 10, padY: 6 },
];

const SANS = '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif';

export const THEMES: Theme[] = [
  {
    id: 'aurora',
    name: 'Aurora',
    dark: false,
    canvas: '#f6f7fb',
    grid: '#e4e7f0',
    font: SANS,
    root: { fill: '#262a3d', text: '#ffffff', border: '#262a3d' },
    branches: ['#5b6cff', '#ff7a59', '#18b38b', '#f5b400', '#c158dc', '#2aa7d8'],
    mainFill: 'tint',
    subText: '#30344a',
    lineWidth: 2,
    levels: levels('rounded', 'rounded', 'underline'),
  },
  {
    id: 'grafite',
    name: 'Grafite',
    dark: true,
    canvas: '#17181d',
    grid: '#23252d',
    font: SANS,
    root: { fill: '#f1f2f6', text: '#17181d', border: '#f1f2f6' },
    branches: ['#7d8bff', '#ff8f73', '#3ed1a5', '#ffd04d', '#d683f0', '#5cc6f0'],
    mainFill: 'outline',
    subText: '#d6d8e2',
    lineWidth: 2,
    levels: levels('pill', 'rounded', 'underline'),
  },
  {
    id: 'oceano',
    name: 'Oceano',
    dark: false,
    canvas: '#eef6f9',
    grid: '#d8e9ef',
    font: SANS,
    root: { fill: '#0b4f6c', text: '#ffffff', border: '#0b4f6c' },
    branches: ['#01baef', '#20bf55', '#0b4f6c', '#5e7ce2', '#00a5a5', '#3a86ff'],
    mainFill: 'solid',
    subText: '#173848',
    lineWidth: 2.5,
    levels: levels('pill', 'pill', 'none'),
  },
  {
    id: 'floresta',
    name: 'Floresta',
    dark: false,
    canvas: '#f4f1e8',
    grid: '#e5e0d0',
    font: '"Georgia", "Cambria", serif',
    root: { fill: '#2f4a2a', text: '#f4f1e8', border: '#2f4a2a' },
    branches: ['#5c7f3a', '#a5682a', '#3f6e6a', '#8a8f2a', '#7a4f6d', '#b2862c'],
    mainFill: 'outline',
    subText: '#3a3528',
    lineWidth: 2,
    levels: levels('rect', 'rect', 'underline'),
  },
  {
    id: 'por-do-sol',
    name: 'Pôr do sol',
    dark: false,
    canvas: '#fff6ef',
    grid: '#fbe3d2',
    font: SANS,
    root: { fill: '#e8505b', text: '#ffffff', border: '#e8505b' },
    branches: ['#f9a825', '#ef6c57', '#d14081', '#8e5cc9', '#f57f17', '#c2185b'],
    mainFill: 'solid',
    subText: '#4a2b2b',
    lineWidth: 2.5,
    levels: levels('rounded', 'rounded', 'none'),
  },
  {
    // Fundo escuro, texto claro sem caixas e ramos coloridos e grossos: feito para o layout Chaves.
    id: 'noite',
    name: 'Noite',
    dark: true,
    canvas: '#0f0f11',
    grid: '#18181b',
    font: SANS,
    root: { fill: 'transparent', text: '#ffffff', border: '#8a8d99' },
    branches: ['#e5484d', '#f5a524', '#7c74ff', '#f2643a', '#f0892c', '#2fb5a5', '#d9784a'],
    mainFill: 'outline',
    subText: '#ececf1',
    lineWidth: 2.5,
    levels: [
      { fontSize: 20, fontWeight: 700, shape: 'none', padX: 8, padY: 6 },
      { fontSize: 17, fontWeight: 500, shape: 'none', padX: 6, padY: 5 },
      { fontSize: 15, fontWeight: 400, shape: 'none', padX: 6, padY: 4 },
    ],
    maxWidths: [380, 360, 320],
    imageMax: { w: 380, h: 240 },
  },
  {
    id: 'mono',
    name: 'Mono',
    dark: false,
    canvas: '#ffffff',
    grid: '#efefef',
    font: '"Cascadia Mono", "Consolas", monospace',
    root: { fill: '#ffffff', text: '#111111', border: '#111111' },
    branches: ['#111111'],
    mainFill: 'outline',
    subText: '#222222',
    lineWidth: 1.5,
    levels: levels('rect', 'rect', 'underline'),
  },
];

export function getTheme(id: string): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

const themeCache = new Map<string, Theme>();

/** Tema do documento: o tema escolhido com a personalização do mapa aplicada por cima. */
export function docTheme(doc: Pick<MindDoc, 'themeId' | 'custom'>): Theme {
  const base = getTheme(doc.themeId);
  const c = doc.custom;
  if (!c || (!c.background && !c.color && c.grid !== false)) return base;
  const key = `${base.id}|${c.background ?? ''}|${c.color ?? ''}|${c.grid === false ? 0 : 1}`;
  const hit = themeCache.get(key);
  if (hit) return hit;

  const t: Theme = { ...base, root: { ...base.root }, branches: [...base.branches] };
  if (c.background) {
    t.canvas = c.background;
    t.dark = luminance(c.background) < 0.3;
    t.grid = tint(t.dark ? '#ffffff' : '#000000', t.dark ? 0.1 : 0.08, false, c.background);
    // O texto dos subtópicos precisa ler bem no fundo novo.
    if (contrast(t.subText, t.canvas) < 4.5) t.subText = t.dark ? '#e8e9ef' : '#30344a';
  }
  if (c.color) {
    t.branches = [c.color];
    t.root = { fill: c.color, text: readableOn(c.color), border: c.color };
  } else if (contrast(t.root.fill, t.canvas) < 1.6 && t.root.fill !== 'transparent') {
    // Centro quase da cor do fundo: inverte para continuar visível.
    t.root = t.dark ? { fill: '#f2f3f7', text: '#14151a', border: '#f2f3f7' } : { fill: '#262a3d', text: '#ffffff', border: '#262a3d' };
  }
  if (c.grid === false) t.grid = t.canvas;
  if (themeCache.size > 64) themeCache.clear();
  themeCache.set(key, t);
  return t;
}

const rgb = (hex: string): [number, number, number] | null => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** Luminância relativa (0 = preto, 1 = branco). */
export function luminance(hex: string): number {
  const c = rgb(hex);
  if (!c) return 1;
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
}

/** Razão de contraste WCAG entre duas cores. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** Mistura a cor com o fundo (branco, escuro padrão ou `base`) para gerar um tom suave. */
export function tint(hex: string, amount: number, dark = false, baseHex?: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const base = (baseHex && rgb(baseHex)) || (dark ? [23, 24, 29] : [255, 255, 255]);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v, i) => Math.round(v * amount + base[i] * (1 - amount)));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** Texto preto ou branco, o que tiver mais contraste com o fundo. */
export function readableOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return '#111111';
  const n = parseInt(m[1], 16);
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return L > 0.4 ? '#14151a' : '#ffffff';
}
