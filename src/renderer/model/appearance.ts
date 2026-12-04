import type { MindDoc, ShapeKind } from './types';
import { readableOn, tint, type Theme } from './themes';

export interface Appearance {
  level: 0 | 1 | 2;
  branch: string;
  fill: string;
  text: string;
  border: string;
  shape: ShapeKind;
  fontSize: number;
  fontWeight: number;
  italic: boolean;
  padX: number;
  padY: number;
  font: string;
  maxWidth: number;
}

/** Cor de ramo de cada tópico: o tópico principal escolhe pela posição; os demais herdam. */
export function branchColors(doc: MindDoc, theme: Theme): Record<string, string> {
  const out: Record<string, string> = {};
  const root = doc.topics[doc.rootId];
  out[root.id] = theme.root.border;
  // Tópicos flutuantes continuam a sequência de cores depois dos ramos principais.
  [...root.children, ...Object.keys(doc.floating ?? {}).filter((id) => doc.topics[id])].forEach((childId, i) => {
    const color = theme.branches[i % theme.branches.length];
    const stack = [childId];
    while (stack.length) {
      const id = stack.pop()!;
      out[id] = color;
      stack.push(...doc.topics[id].children);
    }
  });
  return out;
}

export function resolveAppearance(doc: MindDoc, theme: Theme, id: string, depth: number, branch: string): Appearance {
  const level = (depth === 0 ? 0 : depth === 1 ? 1 : 2) as 0 | 1 | 2;
  const base = theme.levels[level];
  let fill: string;
  let text: string;
  let border: string;
  if (level === 0) {
    ({ fill, text, border } = theme.root);
  } else if (level === 1) {
    if (theme.mainFill === 'solid') {
      fill = branch;
      text = readableOn(branch);
      border = branch;
    } else if (theme.mainFill === 'tint') {
      fill = tint(branch, theme.dark ? 0.28 : 0.14, theme.dark, theme.canvas);
      text = theme.subText;
      border = branch;
    } else {
      fill = theme.canvas;
      text = theme.subText;
      border = branch;
    }
  } else {
    fill = 'transparent';
    text = theme.subText;
    border = branch;
  }

  const s = doc.topics[id].style ?? {};
  if (s.fill) {
    fill = s.fill;
    if (!s.text) text = readableOn(s.fill);
  }
  if (s.text) text = s.text;
  if (s.border) border = s.border;
  const shape = s.shape ?? base.shape;
  // Formas preenchidas sem cor definida usam um tom do ramo, para não sumir no fundo.
  if (fill === 'transparent' && (shape === 'rounded' || shape === 'rect' || shape === 'pill') && !s.fill) {
    fill = tint(branch, theme.dark ? 0.2 : 0.1, theme.dark, theme.canvas);
  }

  return {
    level,
    branch,
    fill,
    text,
    border,
    shape,
    fontSize: s.fontSize ?? base.fontSize,
    fontWeight: s.bold === undefined ? base.fontWeight : s.bold ? 700 : 400,
    italic: s.italic ?? false,
    padX: base.padX,
    padY: base.padY,
    font: theme.font,
    maxWidth: theme.maxWidths?.[level] ?? (level === 0 ? 320 : level === 1 ? 260 : 240),
  };
}
