import type { LayoutKind, MindDoc } from './types';
import { branchColors, resolveAppearance, type Appearance } from './appearance';
import type { Theme } from './themes';

export type MeasureFn = (text: string, font: string) => number;

export interface LabelChip {
  text: string;
  x: number;
  y: number;
  w: number;
}

export interface NodeBox {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  depth: number;
  /** 1 = ramo cresce para a direita/baixo, -1 = para a esquerda. */
  side: 1 | -1;
  lines: string[];
  lineHeight: number;
  markerSize: number;
  look: Appearance;
  /** Onde desenhar o contador de filhos ocultos quando o tópico está recolhido. */
  collapseAt: { x: number; y: number } | null;
  hiddenCount: number;
  /** Pertence a um tópico flutuante (sempre disposto como lógico à direita). */
  float: boolean;
  /** Posições internas, relativas ao canto do tópico. */
  image: { x: number; y: number; w: number; h: number } | null;
  /** Faixa central (marcadores, texto, nota e link). */
  row: { y: number; h: number };
  labels: LabelChip[];
  hasLink: boolean;
  /** Largura do conteúdo da faixa central e alinhamento (o tema central com imagem centraliza). */
  rowW: number;
  align: 'left' | 'center';
}

export interface Edge {
  /** Chave estável para a tela (o tópico de destino, ou `stub:<pai>` no tronco das chaves). */
  key: string;
  from: string;
  to: string;
  path: string;
  color: string;
  width: number;
  /** Nível usado para escalonar a animação de entrada. */
  depth: number;
  /** Degradê vertical do traço (y1 → y2, de `from` para `to`), usado na espinha das chaves. */
  grad?: { y1: number; y2: number; from: string; to: string };
}

export interface RelationGeom {
  id: string;
  path: string;
  color: string;
  label: string;
  labelAt: { x: number; y: number };
  /** Pontos de controle, para estimar os limites do desenho. */
  points: { x: number; y: number }[];
}

export interface BoundaryGeom {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  label: string;
  tag: { x: number; y: number; w: number; h: number } | null;
}

export interface SummaryGeom {
  id: string;
  path: string;
  color: string;
  label: string;
  box: { x: number; y: number; w: number; h: number };
}

export interface LayoutResult {
  nodes: Record<string, NodeBox>;
  order: string[];
  edges: Edge[];
  relations: RelationGeom[];
  boundaries: BoundaryGeom[];
  summaries: SummaryGeom[];
  bounds: { x: number; y: number; w: number; h: number };
}

const H_GAP = 44;
const ROOT_GAP = 64;
const V_GAP = [26, 18, 10];
const ORG_H_GAP = 22;
const ORG_V_GAP = 48;
const TREE_INDENT = 34;
const TREE_V_GAP = 12;
const BRACKET_GAP = 58;
const BRACKET_V_GAP = [30, 22, 14];
const ELBOW = 10;
const INNER_GAP = 6;

export const LABEL_FONT_SIZE = 11;
export const LABEL_H = 18;
export const LABEL_PAD = 6;
const LABEL_GAP = 4;
export const IMAGE_MAX_W = 220;
export const IMAGE_MAX_H = 180;
export const SUMMARY_FONT_SIZE = 13;
export const BOUNDARY_FONT_SIZE = 12;

/** Quebra o texto em linhas que caibam em maxWidth. Palavras longas demais são cortadas. */
export function wrapText(text: string, font: string, maxWidth: number, measure: MeasureFn): string[] {
  const out: string[] = [];
  for (const paragraph of (text || ' ').split('\n')) {
    let line = '';
    for (const token of paragraph.split(/(\s+)/).filter(Boolean)) {
      const candidate = line + token;
      if (measure(candidate, font) <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line.trim()) {
        out.push(line.trimEnd());
        line = token.trimStart();
      } else line = candidate;
      // palavra maior que a largura: corta por caractere
      while (line.length > 1 && measure(line, font) > maxWidth) {
        let cut = line.length - 1;
        while (cut > 1 && measure(line.slice(0, cut), font) > maxWidth) cut--;
        out.push(line.slice(0, cut));
        line = line.slice(cut);
      }
    }
    out.push(line.trimEnd() || ' ');
  }
  return out;
}

function countHidden(doc: MindDoc, id: string): number {
  let n = 0;
  const stack = [...doc.topics[id].children];
  while (stack.length) {
    const c = stack.pop()!;
    n++;
    stack.push(...doc.topics[c].children);
  }
  return n;
}

export const fitImage = (w: number, h: number, max = { w: IMAGE_MAX_W, h: IMAGE_MAX_H }) => {
  const k = Math.min(1, max.w / w, max.h / h);
  return { w: Math.max(16, Math.round(w * k)), h: Math.max(16, Math.round(h * k)) };
};

/** Ponto onde a reta do centro do retângulo até (tx, ty) cruza a borda. */
function borderPoint(n: NodeBox, tx: number, ty: number) {
  const cx = n.x + n.w / 2;
  const cy = n.y + n.h / 2;
  const dx = tx - cx;
  const dy = ty - cy;
  if (!dx && !dy) return { x: cx, y: cy };
  const k = Math.min(Math.abs(n.w / 2 / (dx || 1e-9)), Math.abs(n.h / 2 / (dy || 1e-9)));
  return { x: cx + dx * k, y: cy + dy * k };
}

const r1 = (v: number) => Math.round(v * 10) / 10;

export function computeLayout(doc: MindDoc, theme: Theme, measure: MeasureFn, kind: LayoutKind = doc.layout): LayoutResult {
  const branches = branchColors(doc, theme);
  const nodes: Record<string, NodeBox> = {};
  const order: string[] = [];
  const labelFont = `600 ${LABEL_FONT_SIZE}px ${theme.font}`;

  // 1) Medidas de cada tópico visível.
  const sizeWalk = (id: string, depth: number, float: boolean) => {
    const topic = doc.topics[id];
    const look = resolveAppearance(doc, theme, id, depth, branches[id] ?? theme.branches[0]);
    const font = `${look.italic ? 'italic ' : ''}${look.fontWeight} ${look.fontSize}px ${look.font}`;
    const markerSize = Math.round(look.fontSize * 1.15);
    const markerCount = topic.markers?.length ?? 0;
    const markerW = markerCount ? markerCount * (markerSize + 4) + 2 : 0;
    const noteW = topic.note ? markerSize + 6 : 0;
    const linkW = topic.link ? markerSize + 6 : 0;
    const lines = wrapText(topic.title, font, look.maxWidth, measure);
    const lineHeight = Math.round(look.fontSize * 1.35);
    const textW = Math.max(...lines.map((l) => measure(l, font)), look.fontSize * 2);
    const rowW = textW + markerW + noteW + linkW;
    const rowH = Math.max(lines.length * lineHeight, markerCount || noteW || linkW ? markerSize : 0);
    const img = topic.image ? fitImage(topic.image.w, topic.image.h, theme.imageMax) : null;

    // rótulos em linhas que cabem na largura do conteúdo
    const wrapW = Math.max(rowW, img?.w ?? 0, 120);
    const chips: { text: string; w: number; row: number; x: number }[] = [];
    let row = 0;
    let cx = 0;
    let labelsW = 0;
    for (const text of topic.labels ?? []) {
      const w = Math.ceil(measure(text, labelFont) + LABEL_PAD * 2);
      if (cx > 0 && cx + w > wrapW) {
        row++;
        cx = 0;
      }
      chips.push({ text, w, row, x: cx });
      cx += w + LABEL_GAP;
      labelsW = Math.max(labelsW, cx - LABEL_GAP);
    }
    const labelRows = chips.length ? row + 1 : 0;
    const labelsH = labelRows ? labelRows * LABEL_H + (labelRows - 1) * LABEL_GAP : 0;

    const innerW = Math.max(rowW, img?.w ?? 0, labelsW);
    const w = Math.ceil(innerW + look.padX * 2);
    const imgTop = look.padY;
    const rowTop = look.padY + (img ? img.h + INNER_GAP : 0);
    const labelsTop = rowTop + rowH + INNER_GAP;
    const h = Math.ceil(rowTop + rowH + (labelsH ? labelsH + INNER_GAP : 0) + look.padY);
    const collapsed = !!topic.collapsed && topic.children.length > 0;
    nodes[id] = {
      id, x: 0, y: 0, w, h, depth, side: 1, lines, lineHeight, markerSize, look,
      collapseAt: null, hiddenCount: collapsed ? countHidden(doc, id) : 0, float,
      image: img ? { x: (w - img.w) / 2, y: imgTop, w: img.w, h: img.h } : null,
      row: { y: rowTop, h: rowH },
      labels: chips.map((c) => ({ text: c.text, w: c.w, x: look.padX + c.x, y: labelsTop + c.row * (LABEL_H + LABEL_GAP) })),
      hasLink: !!topic.link,
      rowW,
      // O tema central fica centralizado (várias linhas não ficam tortas sobre as linhas dos ramos).
      align: depth === 0 ? 'center' : 'left',
    };
    order.push(id);
    if (!collapsed) topic.children.forEach((c) => sizeWalk(c, depth + 1, float));
  };
  sizeWalk(doc.rootId, 0, false);
  const floatingIds = Object.keys(doc.floating ?? {}).filter((id) => doc.topics[id] && !doc.topics[id].parent && id !== doc.rootId);
  for (const id of floatingIds) sizeWalk(id, 1, true);

  const kids = (id: string) => (doc.topics[id].collapsed ? [] : doc.topics[id].children);
  const vGap = (depth: number) => (kind === 'bracket' ? BRACKET_V_GAP : V_GAP)[Math.min(depth, 2)];
  const hGap = kind === 'bracket' ? BRACKET_GAP : H_GAP;

  // ---------- layouts horizontais (mapa e lógico) ----------
  const blockH = new Map<string, number>();
  const measureBlock = (id: string): number => {
    const n = nodes[id];
    const cs = kids(id);
    let sum = 0;
    cs.forEach((c, i) => (sum += measureBlock(c) + (i ? vGap(n.depth + 1) : 0)));
    const h = Math.max(n.h, sum);
    blockH.set(id, h);
    return h;
  };

  /** anchorX é a borda interna do tópico: esquerda (side 1) ou direita (side -1). */
  const placeHorizontal = (id: string, anchorX: number, top: number, side: 1 | -1) => {
    const n = nodes[id];
    const bh = blockH.get(id)!;
    n.side = side;
    n.x = side > 0 ? anchorX : anchorX - n.w;
    n.y = top + (bh - n.h) / 2;
    const cs = kids(id);
    let total = 0;
    cs.forEach((c, i) => (total += blockH.get(c)! + (i ? vGap(n.depth + 1) : 0)));
    let cy = top + (bh - total) / 2;
    const childAnchor = side > 0 ? n.x + n.w + hGap : n.x - hGap;
    for (const c of cs) {
      placeHorizontal(c, childAnchor, cy, side);
      cy += blockH.get(c)! + vGap(n.depth + 1);
    }
  };

  const root = nodes[doc.rootId];
  const horizontalKind = kind === 'map' || kind === 'logic-right' || kind === 'logic-left' || kind === 'bracket';
  if (horizontalKind) {
    const cs = kids(doc.rootId);
    cs.forEach(measureBlock);
    blockH.set(doc.rootId, root.h);
    root.x = -root.w / 2;
    root.y = -root.h / 2;
    let right: string[] = [];
    let left: string[] = [];
    if (kind === 'logic-right' || kind === 'bracket') right = cs;
    else if (kind === 'logic-left') left = cs;
    else {
      // Divide os ramos em dois lados com alturas parecidas, mantendo a ordem.
      const total = cs.reduce((s, c) => s + blockH.get(c)!, 0);
      let acc = 0;
      let split = cs.length;
      for (let i = 0; i < cs.length; i++) {
        if (acc >= total / 2 && i > 0) {
          split = i;
          break;
        }
        acc += blockH.get(cs[i])!;
      }
      if (cs.length > 1 && split === cs.length) split = Math.ceil(cs.length / 2);
      right = cs.slice(0, split);
      left = cs.slice(split);
    }
    const stack = (list: string[], side: 1 | -1) => {
      let total = 0;
      list.forEach((c, i) => (total += blockH.get(c)! + (i ? vGap(1) : 0)));
      let cy = -total / 2;
      const gap = kind === 'bracket' ? BRACKET_GAP : ROOT_GAP;
      const anchor = side > 0 ? root.x + root.w + gap : root.x - gap;
      for (const c of list) {
        placeHorizontal(c, anchor, cy, side);
        cy += blockH.get(c)! + vGap(1);
      }
    };
    stack(right, 1);
    stack(left, -1);
    if (kind === 'logic-left') root.side = -1;
  } else if (kind === 'org') {
    const blockW = new Map<string, number>();
    const measureW = (id: string): number => {
      const cs = kids(id);
      let sum = 0;
      cs.forEach((c, i) => (sum += measureW(c) + (i ? ORG_H_GAP : 0)));
      const w = Math.max(nodes[id].w, sum);
      blockW.set(id, w);
      return w;
    };
    measureW(doc.rootId);
    const place = (id: string, left: number, top: number) => {
      const n = nodes[id];
      const bw = blockW.get(id)!;
      n.x = left + (bw - n.w) / 2;
      n.y = top;
      const cs = kids(id);
      let total = 0;
      cs.forEach((c, i) => (total += blockW.get(c)! + (i ? ORG_H_GAP : 0)));
      let cx = left + (bw - total) / 2;
      for (const c of cs) {
        place(c, cx, top + n.h + ORG_V_GAP);
        cx += blockW.get(c)! + ORG_H_GAP;
      }
    };
    place(doc.rootId, -blockW.get(doc.rootId)! / 2, -root.h / 2);
  } else {
    // árvore: filhos abaixo e recuados à direita
    const place = (id: string, x: number, y: number): number => {
      const n = nodes[id];
      n.x = x;
      n.y = y;
      let bottom = y + n.h;
      const indent = Math.min(TREE_INDENT, n.w * 0.6 + 12);
      for (const c of kids(id)) bottom = place(c, x + indent, bottom + TREE_V_GAP + (n.depth === 0 ? 8 : 0));
      return bottom;
    };
    place(doc.rootId, -root.w / 2, -root.h / 2);
  }

  // Tópicos flutuantes: o próprio tópico fica na posição salva e os filhos crescem à direita.
  // Se o bloco cair em cima do mapa (ou de outro flutuante), desliza na vertical até o vão
  // livre mais próximo; o arquivo continua com a posição escolhida.
  const subtreeIds = (id: string): string[] => [id, ...kids(id).flatMap(subtreeIds)];
  const FLOAT_GAP = 24;
  const occupied: Box[] = Object.values(nodes)
    .filter((n) => !n.float)
    .map((n) => ({ x: n.x, y: n.y, w: n.w, h: n.h }));
  for (const id of floatingIds) {
    const pos = doc.floating![id];
    const bh = measureBlock(id);
    placeHorizontal(id, pos.x, pos.y - (bh - nodes[id].h) / 2, 1);
    const ids = subtreeIds(id);
    const box = boxOf(ids.map((i) => nodes[i]));
    const dy = freeOffset(box, occupied, FLOAT_GAP);
    if (dy) for (const i of ids) nodes[i].y += dy;
    for (const i of ids) occupied.push({ x: nodes[i].x, y: nodes[i].y, w: nodes[i].w, h: nodes[i].h });
  }

  // 2) Conectores.
  const edges: Edge[] = [];
  // Altura de ligação: base do sublinhado; em tópicos com imagem, o meio da imagem
  // (nas chaves, o conector chega ao cartão) ou o meio da faixa de texto (nos demais layouts).
  const anchorY = (n: NodeBox) => {
    if (n.look.shape === 'underline' && n.depth > 0 && !n.image) return n.y + n.h;
    if (n.image && n.depth > 0) return kind === 'bracket' && !n.float ? n.y + n.image.y + n.image.h / 2 : n.y + n.row.y + n.row.h / 2;
    return n.y + n.h / 2;
  };
  const boxed = (n: NodeBox) => (n.look.shape === 'rounded' || n.look.shape === 'rect' || n.look.shape === 'pill') && n.look.fill !== 'transparent';
  /** Folga entre a linha e um tópico só de texto (sem caixa nem sublinhado). */
  const textGap = (n: NodeBox) => (n.look.shape === 'none' || (n.depth === 0 && !boxed(n)) ? 6 : 0);
  for (const id of order) {
    const p = nodes[id];
    if (kind === 'bracket' && !p.float && kids(id).length) {
      // Chave: um tronco curto sai do pai até a espinha vertical; cada filho pinta o trecho da
      // espinha entre ele e o vizinho mais próximo do centro, e entra por um cotovelo arredondado.
      const cs = kids(id).map((c) => nodes[c]);
      const py = p.depth === 0 ? p.y + p.h / 2 : anchorY(p);
      const sx = p.x + p.w + BRACKET_GAP * 0.42;
      const px = p.x + p.w + 4;
      const stubColor = p.depth === 0 ? (cs.length === 1 ? cs[0].look.branch : theme.root.border) : p.look.branch;
      edges.push({
        key: `stub:${id}`,
        from: id,
        to: id,
        path: `M${r1(px)},${r1(py)} H${r1(sx)}`,
        color: stubColor,
        width: p.depth === 0 ? theme.lineWidth + 1 : theme.lineWidth,
        depth: p.depth,
      });
      cs.forEach((c, i) => {
        const cy = anchorY(c);
        const above = cy < py;
        // ponto onde termina o trecho deste filho na espinha
        const nb = above ? cs[i + 1] : cs[i - 1];
        const nbY = nb ? anchorY(nb) : py;
        const endY = above ? Math.min(nbY, py) : Math.max(nbY, py);
        const dir = above ? 1 : -1;
        const r = Math.min(ELBOW, Math.abs(endY - cy));
        const path =
          Math.abs(endY - cy) < 1
            ? `M${r1(sx)},${r1(cy)} H${r1(c.x)}`
            : `M${r1(sx)},${r1(endY)} V${r1(cy + dir * r)} Q${r1(sx)},${r1(cy)} ${r1(sx + r)},${r1(cy)} H${r1(c.x)}`;
        edges.push({
          key: c.id,
          from: id,
          to: c.id,
          path,
          color: c.look.branch,
          width: c.depth === 1 ? theme.lineWidth + 1 : theme.lineWidth,
          depth: c.depth - 1,
          // a espinha muda de cor aos poucos: parte da cor do vizinho (ou do tronco) e chega à do filho
          grad:
            Math.abs(endY - cy) < 1
              ? undefined
              : { y1: r1(endY), y2: r1(cy), from: nb && Math.abs(nbY - endY) < 1 ? nb.look.branch : stubColor, to: c.look.branch },
        });
      });
      continue;
    }
    for (const cId of kids(id)) {
      const c = nodes[cId];
      const color = c.look.branch;
      const width = c.depth === 1 ? theme.lineWidth + 1 : theme.lineWidth;
      let path: string;
      if (kind === 'org' && !p.float) {
        const x1 = p.x + p.w / 2;
        const y1 = p.y + p.h;
        const x2 = c.x + c.w / 2;
        const y2 = c.y;
        const my = y1 + ORG_V_GAP / 2;
        const r = Math.min(8, Math.abs(x2 - x1) / 2);
        if (Math.abs(x2 - x1) < 1) path = `M${x1},${y1} V${y2}`;
        else {
          const dir = x2 > x1 ? 1 : -1;
          path = `M${x1},${y1} V${my - r} Q${x1},${my} ${x1 + dir * r},${my} H${x2 - dir * r} Q${x2},${my} ${x2},${my + r} V${y2}`;
        }
      } else if (kind === 'tree' && !p.float) {
        const x1 = p.x + Math.min(16, p.w / 2);
        const y1 = p.y + p.h;
        const y2 = c.y + c.h / 2;
        const r = 8;
        path = `M${x1},${y1} V${y2 - r} Q${x1},${y2} ${x1 + r},${y2} H${c.x}`;
      } else {
        const side = c.side;
        const fromRoot = p.depth === 0;
        // Centro com caixa: a linha nasce por baixo dela. Sem caixa (só texto), nasce fora do
        // texto, com folga, para não riscar as letras.
        const x1 = fromRoot && boxed(p) ? p.x + p.w / 2 + (side * p.w) / 2 * 0.86 : side > 0 ? p.x + p.w + textGap(p) : p.x - textGap(p);
        const y1 = fromRoot ? p.y + p.h / 2 : anchorY(p);
        const x2 = side > 0 ? c.x - textGap(c) : c.x + c.w + textGap(c);
        const y2 = anchorY(c);
        const dx = x2 - x1;
        // O sublinhado em si é desenhado pelo próprio tópico (borda inferior).
        path = `M${x1},${y1} C${x1 + dx * 0.55},${y1} ${x1 + dx * 0.45},${y2} ${x2},${y2}`;
      }
      edges.push({ key: cId, from: id, to: cId, path, color, width, depth: c.depth - 1 });
    }
  }

  // 3) Indicador de recolhido.
  for (const id of order) {
    const n = nodes[id];
    if (!n.hiddenCount) continue;
    if (kind === 'org' && !n.float) n.collapseAt = { x: n.x + n.w / 2, y: n.y + n.h + 12 };
    else if (kind === 'tree' && !n.float) n.collapseAt = { x: n.x + Math.min(16, n.w / 2), y: n.y + n.h + 12 };
    else n.collapseAt = { x: n.side > 0 ? n.x + n.w + 14 : n.x - 14, y: anchorY(n) };
  }

  // Caixa de um tópico com todos os descendentes visíveis.
  const subtreeBox = (ids: string[]) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const stack = [...ids];
    while (stack.length) {
      const id = stack.pop()!;
      const n = nodes[id];
      if (!n) continue;
      x0 = Math.min(x0, n.x);
      y0 = Math.min(y0, n.y);
      x1 = Math.max(x1, n.x + n.w);
      y1 = Math.max(y1, n.y + n.h);
      stack.push(...kids(id));
    }
    return { x0, y0, x1, y1 };
  };

  // 4) Limites: do maior para o menor, para os internos ficarem por cima.
  const boundaries: BoundaryGeom[] = [];
  const bFont = `600 ${BOUNDARY_FONT_SIZE}px ${theme.font}`;
  for (const b of doc.boundaries ?? []) {
    if (!nodes[b.topicId]) continue;
    const box = subtreeBox([b.topicId]);
    const pad = 10;
    const g: BoundaryGeom = {
      id: b.id,
      x: box.x0 - pad,
      y: box.y0 - pad,
      w: box.x1 - box.x0 + pad * 2,
      h: box.y1 - box.y0 + pad * 2,
      color: nodes[b.topicId].look.branch,
      label: b.label ?? '',
      tag: null,
    };
    if (g.label) {
      const tw = Math.ceil(measure(g.label, bFont)) + 16;
      g.tag = { x: g.x + 10, y: g.y - 11, w: Math.min(tw, Math.max(60, g.w - 20)), h: 22 };
    }
    boundaries.push(g);
  }
  boundaries.sort((a, b) => b.w * b.h - a.w * a.h);

  // 5) Resumos: chave ao lado dos irmãos e um rótulo além dela.
  const summaries: SummaryGeom[] = [];
  const sFont = `600 ${SUMMARY_FONT_SIZE}px ${theme.font}`;
  for (const s of doc.summaries ?? []) {
    const a = doc.topics[s.from];
    if (!a?.parent || !nodes[s.from] || !nodes[s.to] || !nodes[a.parent]) continue;
    const siblings = kids(a.parent);
    const i = siblings.indexOf(s.from);
    const j = siblings.indexOf(s.to);
    if (i < 0 || j < 0) continue;
    const range = siblings.slice(Math.min(i, j), Math.max(i, j) + 1);
    const box = subtreeBox(range);
    const color = nodes[s.from].look.branch;
    const tw = Math.ceil(measure(s.label || ' ', sFont)) + 20;
    const th = 28;
    const d = 12;
    const vertical = !(kind === 'org' && !nodes[s.from].float);
    let path: string;
    let lbox: SummaryGeom['box'];
    if (vertical) {
      const side = kind === 'tree' && !nodes[s.from].float ? 1 : nodes[s.from].side;
      const x = side > 0 ? box.x1 + 10 : box.x0 - 10;
      const y1 = box.y0;
      const y2 = box.y1;
      const ym = (y1 + y2) / 2;
      path = `M${r1(x)},${r1(y1)} C${r1(x + side * d)},${r1(y1)} ${r1(x)},${r1(ym)} ${r1(x + side * d)},${r1(ym)} C${r1(x)},${r1(ym)} ${r1(x + side * d)},${r1(y2)} ${r1(x)},${r1(y2)}`;
      const lx = side > 0 ? x + d + 12 : x - d - 12 - tw;
      lbox = { x: lx, y: ym - th / 2, w: tw, h: th };
    } else {
      const y = box.y1 + 10;
      const x1 = box.x0;
      const x2 = box.x1;
      const xm = (x1 + x2) / 2;
      path = `M${r1(x1)},${r1(y)} C${r1(x1)},${r1(y + d)} ${r1(xm)},${r1(y)} ${r1(xm)},${r1(y + d)} C${r1(xm)},${r1(y)} ${r1(x2)},${r1(y + d)} ${r1(x2)},${r1(y)}`;
      lbox = { x: xm - tw / 2, y: y + d + 10, w: tw, h: th };
    }
    summaries.push({ id: s.id, path, color, label: s.label, box: lbox });
  }

  // 6) Relações: curva entre as bordas dos dois tópicos.
  const relations: RelationGeom[] = [];
  const relColor = theme.dark ? '#b9bcd6' : '#6b7085';
  for (const r of doc.relations ?? []) {
    const a = nodes[r.from];
    const b = nodes[r.to];
    if (!a || !b) continue;
    const ax = a.x + a.w / 2, ay = a.y + a.h / 2;
    const bx = b.x + b.w / 2, by = b.y + b.h / 2;
    const dx = bx - ax, dy = by - ay;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = -dy / dist, ny = dx / dist;
    const off = (r.bend ?? 0.5) * Math.min(dist * 0.6, 260);
    const c1 = { x: ax + dx * 0.25 + nx * off, y: ay + dy * 0.25 + ny * off };
    const c2 = { x: ax + dx * 0.75 + nx * off, y: ay + dy * 0.75 + ny * off };
    const p1 = borderPoint(a, c1.x, c1.y);
    const p2 = borderPoint(b, c2.x, c2.y);
    // ponto da curva em t = 0,5
    const mx = 0.125 * p1.x + 0.375 * c1.x + 0.375 * c2.x + 0.125 * p2.x;
    const my = 0.125 * p1.y + 0.375 * c1.y + 0.375 * c2.y + 0.125 * p2.y;
    relations.push({
      id: r.id,
      path: `M${r1(p1.x)},${r1(p1.y)} C${r1(c1.x)},${r1(c1.y)} ${r1(c2.x)},${r1(c2.y)} ${r1(p2.x)},${r1(p2.y)}`,
      color: relColor,
      label: r.label ?? '',
      labelAt: { x: mx, y: my },
      points: [p1, c1, c2, p2],
    });
  }

  // 7) Limites do desenho.
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const grow = (x0: number, y0: number, x1: number, y1: number) => {
    minX = Math.min(minX, x0);
    minY = Math.min(minY, y0);
    maxX = Math.max(maxX, x1);
    maxY = Math.max(maxY, y1);
  };
  for (const id of order) {
    const n = nodes[id];
    grow(n.x - 24, n.y - 24, n.x + n.w + 24, n.y + n.h + 24);
  }
  for (const b of boundaries) grow(b.x - 8, (b.tag?.y ?? b.y) - 8, b.x + b.w + 8, b.y + b.h + 8);
  for (const s of summaries) grow(s.box.x - 16, s.box.y - 16, s.box.x + s.box.w + 16, s.box.y + s.box.h + 16);
  for (const r of relations) {
    // a curva fica dentro do polígono de controle; usa o ponto médio dos controles com folga
    const xs = [r.points[0].x, (r.points[1].x + r.points[2].x) / 2, r.points[3].x];
    const ys = [r.points[0].y, (r.points[1].y + r.points[2].y) / 2, r.points[3].y];
    grow(Math.min(...xs) - 24, Math.min(...ys) - 24, Math.max(...xs) + 24, Math.max(...ys) + 24);
  }
  return { nodes, order, edges, relations, boundaries, summaries, bounds: { x: minX, y: minY, w: maxX - minX, h: maxY - minY } };
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

function boxOf(list: Box[]): Box {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const b of list) {
    x0 = Math.min(x0, b.x);
    y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + b.w);
    y1 = Math.max(y1, b.y + b.h);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Menor deslocamento vertical (para cima ou para baixo) que tira `box` de cima de `taken`. */
export function freeOffset(box: Box, taken: Box[], gap: number): number {
  const hits = (dy: number) =>
    taken.filter((t) => box.x < t.x + t.w + gap && t.x < box.x + box.w + gap && box.y + dy < t.y + t.h + gap && t.y < box.y + dy + box.h + gap);
  if (!hits(0).length) return 0;
  const search = (dir: 1 | -1) => {
    let dy = 0;
    for (let i = 0; i < 200; i++) {
      const h = hits(dy);
      if (!h.length) return dy;
      dy = dir > 0 ? Math.max(...h.map((t) => t.y + t.h + gap)) - box.y : Math.min(...h.map((t) => t.y - gap)) - (box.y + box.h);
    }
    return dy;
  };
  const down = search(1);
  const up = search(-1);
  return Math.abs(up) < Math.abs(down) ? up : down;
}
