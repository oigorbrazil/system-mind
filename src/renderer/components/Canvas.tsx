import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type Ref } from 'react';
import { api } from '../platform/web';
import { useStore } from '../store';
import * as ops from '../model/doc';
import { computeLayout, LABEL_FONT_SIZE, LABEL_H, LABEL_PAD, type LayoutResult, type NodeBox } from '../model/layout';
import { docTheme } from '../model/themes';
import type { MindDoc, Topic } from '../model/types';
import { LinkIcon, MarkerIcon, NoteIcon } from './Markers';
import { Icon } from './icons';
import { isGlobalShortcut } from '../shortcuts';
import { clearMeasureCache, fontOf, measure } from '../measure';

export interface CanvasApi {
  zoomBy(factor: number): void;
  fit(): void;
  centerOn(id: string): void;
  /** Ponto do documento no centro da área visível (para inserir tópicos flutuantes). */
  centerPoint(): { x: number; y: number };
}

interface View {
  x: number;
  y: number;
  scale: number;
}

type DropMode = 'child' | 'before' | 'after';
interface DragState {
  id: string;
  startX: number;
  startY: number;
  active: boolean;
  px: number;
  py: number;
  /** Deslocamento do ponteiro em relação ao canto do tópico, para soltar no lugar certo. */
  ox: number;
  oy: number;
  target: { id: string; mode: DropMode } | null;
}

/** Distância (no mapa) para encaixar num tópico ao soltar no vão entre eles. */
const SNAP_DIST = 48;
/** Margem em volta do mapa dentro da qual soltar não cria tópico flutuante. */
const FLOAT_DIST = 90;

const MIN_SCALE = 0.2;
/** Altura da barra flutuante e largura do painel (com margens), em px; ver styles.css. */
const TOOLBAR_H = 62;
const PANEL_W = 336;
const MAX_SCALE = 3;

export function openLink(url: string) {
  const link = ops.normalizeLink(url);
  if (!link) return;
  void api.openLink(link);
}

export function Canvas({ apiRef, present = false }: { apiRef: Ref<CanvasApi>; present?: boolean }) {
  const doc = useStore((s) => s.doc);
  const selected = useStore((s) => s.selected);
  const selection = useStore((s) => s.selection);
  const item = useStore((s) => s.item);
  const editing = useStore((s) => s.editing);
  const focusId = useStore((s) => s.focusId);
  const pending = useStore((s) => s.pendingRelation);
  const searchQuery = useStore((s) => s.searchQuery);
  const theme = docTheme(doc);
  const [fontsReady, setFontsReady] = useState(0);
  useEffect(() => {
    void document.fonts?.ready.then(() => {
      clearMeasureCache();
      setFontsReady((n) => n + 1);
    });
  }, []);
  // Na apresentação, recolher e expandir valem só ali: o documento salvo não muda.
  const [fold, setFold] = useState<Record<string, boolean>>({});
  useEffect(() => setFold({}), [present]);
  // No modo foco, o ramo escolhido vira o centro e o resto do mapa some.
  const layoutDoc: MindDoc = useMemo(() => {
    let d = focusId && doc.topics[focusId] ? { ...doc, rootId: focusId, floating: undefined } : doc;
    const ids = present ? Object.keys(fold).filter((id) => d.topics[id]) : [];
    if (ids.length) {
      const topics = { ...d.topics };
      for (const id of ids) topics[id] = { ...topics[id], collapsed: fold[id] };
      d = { ...d, topics };
    }
    return d;
  }, [doc, focusId, present, fold]);
  const layout: LayoutResult = useMemo(() => computeLayout(layoutDoc, theme, measure), [layoutDoc, theme, fontsReady]);
  const matches = useMemo(() => new Set(ops.searchTopics(doc, searchQuery)), [doc, searchQuery]);
  const selectedSet = useMemo(() => new Set(selection), [selection]);

  const hostRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 1 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const panRef = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null);
  /** Tópico sob o ponteiro ao começar um toque na apresentação (clique sem arrastar = recolher/expandir). */
  const tapRef = useRef<string | null>(null);
  /** Tópico que deve ficar parado na tela quando o layout muda depois de recolher/expandir. */
  const anchorRef = useRef<{ id: string; sx: number; sy: number } | null>(null);
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);

  // Mudanças de enquadramento feitas pelo app (ajustar, zoom por botão, seguir a seleção)
  // deslizam; arrastar o fundo e a roda do mouse continuam diretos.
  const [glide, setGlide] = useState(false);
  const glideTimer = useRef<number | undefined>(undefined);
  const glideMs = 420;
  const smoothView = useCallback(
    (next: View | ((v: View) => View)) => {
      window.clearTimeout(glideTimer.current);
      setGlide(true);
      setView(next);
      glideTimer.current = window.setTimeout(() => setGlide(false), glideMs);
    },
    [glideMs],
  );
  const stopGlide = () => {
    window.clearTimeout(glideTimer.current);
    setGlide(false);
  };
  useEffect(() => () => window.clearTimeout(glideTimer.current), []);

  // Nascimento dos tópicos: ao abrir um mapa ele cresce a partir do centro, nível por nível;
  // depois, só os tópicos que acabaram de aparecer (novos ou reexpandidos) ganham entrada.
  const birth = useRef<{ root: string; at: number; seen: Map<string, number> }>({ root: '', at: 0, seen: new Map() });
  const now = performance.now();
  const birthKey = `${doc.rootId}|${focusId ?? ''}`;
  if (birth.current.root !== birthKey) birth.current = { root: birthKey, at: now, seen: new Map() };
  {
    const { seen } = birth.current;
    const visible = new Set(layout.order);
    for (const id of seen.keys()) if (!visible.has(id)) seen.delete(id);
    for (const id of layout.order) if (!seen.has(id)) seen.set(id, now);
  }
  // Ao trocar o layout, as curvas mudam de forma (não dá para interpolar): elas reaparecem
  // em fade enquanto os tópicos deslizam.
  const layoutSeen = useRef({ root: doc.rootId, layout: doc.layout, swapped: false });
  if (layoutSeen.current.root !== doc.rootId) layoutSeen.current = { root: doc.rootId, layout: doc.layout, swapped: false };
  else if (layoutSeen.current.layout !== doc.layout) layoutSeen.current = { root: doc.rootId, layout: doc.layout, swapped: true };
  // O realce de hover só vale depois que o mouse se mexe: um mapa que surge sob o cursor
  // parado não deve acender um tópico sozinho.
  const [pointerSeen, setPointerSeen] = useState(false);
  const hoverRoot = useRef(doc.rootId);
  if (hoverRoot.current !== doc.rootId) {
    hoverRoot.current = doc.rootId;
    if (pointerSeen) setPointerSeen(false);
  }
  const entrance = (id: string): 'grow' | 'pop' | null => {
    const born = birth.current.seen.get(id) ?? 0;
    if (born === birth.current.at) return now - born < 1600 ? 'grow' : null;
    return now - born < 500 ? 'pop' : null;
  };

  const hostSize = () => {
    const r = hostRef.current?.getBoundingClientRect();
    return { w: r?.width ?? 800, h: r?.height ?? 600, left: r?.left ?? 0, top: r?.top ?? 0 };
  };

  // A barra e o painel flutuam sobre o mapa: o ajuste usa só a área livre entre eles.
  const inspectorOpen = useStore((s) => s.inspectorOpen);
  const freeArea = useCallback(() => {
    const { w, h } = hostSize();
    const top = present ? 0 : TOOLBAR_H;
    const right = !present && inspectorOpen && w > 720 ? PANEL_W : 0;
    return { x: 0, y: top, w: w - right, h: h - top };
  }, [present, inspectorOpen]);
  const fit = useCallback(() => {
    const a = freeArea();
    const b = layout.bounds;
    const scale = Math.max(MIN_SCALE, Math.min(1.25, (a.w - 80) / b.w, (a.h - 80) / b.h));
    return { scale, x: a.x + a.w / 2 - (b.x + b.w / 2) * scale, y: a.y + a.h / 2 - (b.y + b.h / 2) * scale };
  }, [layout, freeArea]);

  const zoomAt = useCallback((factor: number, cx?: number, cy?: number, smooth = false) => {
    const { w, h } = hostSize();
    const px = cx ?? w / 2;
    const py = cy ?? h / 2;
    (smooth ? smoothView : setView)((v) => {
      const scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, v.scale * factor));
      const k = scale / v.scale;
      return { scale, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
    });
  }, [smoothView]);

  const centerOn = useCallback(
    (id: string) => {
      const n = layout.nodes[id];
      if (!n) return;
      const { w, h } = hostSize();
      smoothView((v) => ({ ...v, x: w / 2 - (n.x + n.w / 2) * v.scale, y: h / 2 - (n.y + n.h / 2) * v.scale }));
    },
    [layout, smoothView],
  );

  useImperativeHandle(
    apiRef,
    () => ({
      zoomBy: (f) => zoomAt(f, undefined, undefined, true),
      fit: () => smoothView(fit()),
      centerOn,
      centerPoint: () => {
        const { w, h } = hostSize();
        const v = viewRef.current;
        return { x: (w / 2 - v.x) / v.scale, y: (h / 2 - v.y) / v.scale };
      },
    }),
    [zoomAt, fit, centerOn, smoothView],
  );

  // Ao abrir ou criar um mapa, enquadra o conteúdo.
  const rootId = doc.rootId;
  useLayoutEffect(() => {
    stopGlide();
    setView(fit());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rootId]);

  // Ao trocar a estrutura do mapa ou entrar/sair do foco, reenquadra deslizando junto com os tópicos.
  const lastFrame = useRef(`${doc.layout}|${focusId}`);
  useEffect(() => {
    const key = `${doc.layout}|${focusId}`;
    if (lastFrame.current === key) return;
    lastFrame.current = key;
    smoothView(fit());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.layout, focusId]);

  // Mantém o tópico selecionado visível ao navegar pelo teclado ou enquanto ele é editado.
  // Uma mudança de layout por si só (recolher/expandir outro ramo) não move a tela.
  const followRoot = useRef('');
  const followSel = useRef(selected);
  useEffect(() => {
    const changed = followSel.current !== selected;
    followSel.current = selected;
    // Logo após abrir um mapa o enquadramento já vem do ajuste à tela.
    if (followRoot.current !== rootId) {
      followRoot.current = rootId;
      return;
    }
    if (present || (!changed && editing !== selected)) return;
    const n = layout.nodes[selected];
    if (!n) return;
    const { w, h } = hostSize();
    const v0 = viewRef.current;
    const sx0 = n.x * v0.scale + v0.x;
    const sy0 = n.y * v0.scale + v0.y;
    const fa = freeArea();
    if (sx0 >= 40 && sy0 >= fa.y + 16 && sx0 + n.w * v0.scale <= fa.w - 40 && sy0 + n.h * v0.scale <= h - 40) return;
    smoothView((v) => {
      const sx = n.x * v.scale + v.x;
      const sy = n.y * v.scale + v.y;
      const sw = n.w * v.scale;
      const sh = n.h * v.scale;
      const m = 40;
      let dx = 0;
      let dy = 0;
      if (sx < m) dx = m - sx;
      else if (sx + sw > fa.w - m) dx = fa.w - m - (sx + sw);
      if (sy < fa.y + 16) dy = fa.y + 16 - sy;
      else if (sy + sh > h - m) dy = h - m - (sy + sh);
      return dx || dy ? { ...v, x: v.x + dx, y: v.y + dy } : v;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, layout]);

  // ---------- apresentação: o mapa inteiro, com zoom, arrastar e recolher ----------
  const presentFrame = useCallback((): View => {
    const { w, h } = hostSize();
    const b = layout.bounds;
    const pad = Math.min(72, w * 0.06);
    const scale = Math.max(MIN_SCALE, Math.min(1.6, (w - pad * 2) / b.w, (h - pad * 2) / b.h));
    return { scale, x: w / 2 - (b.x + b.w / 2) * scale, y: h / 2 - (b.y + b.h / 2) * scale };
  }, [layout]);
  const presentFrameRef = useRef(presentFrame);
  presentFrameRef.current = presentFrame;
  // Ao entrar, enquadra o mapa inteiro; recolher/expandir depois não reenquadra.
  useEffect(() => {
    if (!present) return;
    smoothView(presentFrameRef.current());
    // Tela cheia e redimensionamento mudam a área: reenquadra.
    const host = hostRef.current;
    if (!host) return;
    let first = true;
    const ro = new ResizeObserver(() => {
      if (first) return void (first = false);
      stopGlide();
      setView(presentFrameRef.current());
    });
    ro.observe(host);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [present]);
  /** Recolhe ou expande um ramo na apresentação; o centro alterna todos os ramos principais. */
  const foldInPresent = useCallback(
    (id: string) => {
      const t = layoutDoc.topics[id];
      if (!t || t.children.length === 0) return;
      const n = layout.nodes[id];
      const v = viewRef.current;
      if (n) anchorRef.current = { id, sx: n.x * v.scale + v.x, sy: n.y * v.scale + v.y };
      if (id === layoutDoc.rootId) {
        const branches = t.children.filter((c) => layoutDoc.topics[c].children.length > 0);
        const close = branches.some((c) => !layoutDoc.topics[c].collapsed);
        setFold((f) => ({ ...f, ...Object.fromEntries(branches.map((c) => [c, close])) }));
      } else setFold((f) => ({ ...f, [id]: !t.collapsed }));
    },
    [layoutDoc, layout],
  );
  /** Recolhe/expande no editor (fica salvo) mantendo o tópico parado na tela. */
  const foldInEditor = (id: string, value: boolean) => {
    const st = useStore.getState();
    const next = ops.toggleCollapse(st.doc, id, value);
    if (next === st.doc) return;
    const n = layout.nodes[id];
    const v = viewRef.current;
    if (n) anchorRef.current = { id, sx: n.x * v.scale + v.x, sy: n.y * v.scale + v.y };
    st.apply(next);
  };
  // Depois de recolher/expandir, o tópico clicado continua onde estava na tela.
  useLayoutEffect(() => {
    const a = anchorRef.current;
    anchorRef.current = null;
    const n = a && layout.nodes[a.id];
    if (!a || !n) return;
    smoothView((v) => ({ ...v, x: a.sx - n.x * v.scale, y: a.sy - n.y * v.scale }));
  }, [layout, smoothView]);
  // Teclado na apresentação: + e - aproximam/afastam, 0 volta ao mapa inteiro.
  useEffect(() => {
    if (!present) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '+' || e.key === '=') zoomAt(1.25, undefined, undefined, true);
      else if (e.key === '-' || e.key === '_') zoomAt(1 / 1.25, undefined, undefined, true);
      else if (e.key === '0') smoothView(presentFrame());
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [present, zoomAt, smoothView, presentFrame]);

  // Ao sair da apresentação, volta ao enquadramento normal.
  const wasPresenting = useRef(false);
  useEffect(() => {
    if (wasPresenting.current && !present) smoothView(fit());
    wasPresenting.current = present;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [present]);

  const toDoc = (clientX: number, clientY: number) => {
    const { left, top } = hostSize();
    const v = viewRef.current;
    return { x: (clientX - left - v.x) / v.scale, y: (clientY - top - v.y) / v.scale };
  };

  // A roda é ouvida direto no DOM (não passiva): assim o preventDefault impede que o navegador
  // role ou dê zoom na página, e só o zoom do mapa acontece.
  const wheelRef = useRef<(e: WheelEvent) => void>(() => {});
  wheelRef.current = (e: WheelEvent) => {
    e.preventDefault();
    stopGlide();
    // Linhas (Firefox) e páginas viram pixels, para o zoom ter o mesmo passo em todo navegador.
    const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? hostSize().h : 1;
    const dx = e.deltaX * unit;
    const dy = e.deltaY * unit;
    if (e.ctrlKey || e.metaKey || (present && Math.abs(dy) >= Math.abs(dx))) {
      const { left, top } = hostSize();
      // Pinça do trackpad manda passos pequenos e muitos; a roda manda ~100 por clique.
      const step = Math.max(-0.35, Math.min(0.35, -dy * (e.ctrlKey && Math.abs(dy) < 40 ? 0.01 : 0.0018)));
      zoomAt(Math.exp(step), e.clientX - left, e.clientY - top);
    } else {
      setView((v) => ({ ...v, x: v.x - (e.shiftKey ? dy : dx), y: v.y - (e.shiftKey ? 0 : dy) }));
    }
  };
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const onWheel = (e: WheelEvent) => wheelRef.current(e);
    host.addEventListener('wheel', onWheel, { passive: false });
    return () => host.removeEventListener('wheel', onWheel);
  }, []);

  // ---------- fundo: arrastar (pan), clique e duplo clique ----------
  const onBackgroundPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.button !== 1) return;
    if (editing) useStore.getState().stopEdit();
    stopGlide();
    const v = viewRef.current;
    panRef.current = { x: e.clientX, y: e.clientY, vx: v.x, vy: v.y, moved: false };
    capture(e.target as Element, e.pointerId);
  };
  const onBackgroundPointerMove = (e: React.PointerEvent) => {
    if (!pointerSeen) setPointerSeen(true);
    if (pending) setPointer(toDoc(e.clientX, e.clientY));
    const p = panRef.current;
    if (!p) return;
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > 3) p.moved = true;
    setView((v) => ({ ...v, x: p.vx + e.clientX - p.x, y: p.vy + e.clientY - p.y }));
  };
  const onBackgroundPointerUp = () => {
    const p = panRef.current;
    panRef.current = null;
    const tap = tapRef.current;
    tapRef.current = null;
    if (present) {
      if (p && !p.moved && tap) foldInPresent(tap);
      return;
    }
    if (p && !p.moved) {
      // clique no vazio: cancela a relação pendente e solta o item selecionado
      const st = useStore.getState();
      if (st.pendingRelation) st.setPendingRelation(null);
      if (st.item) useStore.setState({ item: null });
    }
  };
  const onBackgroundDoubleClick = (e: React.MouseEvent) => {
    // Na apresentação, duplo clique no vazio volta ao mapa inteiro.
    if (present) {
      if (!(e.target as HTMLElement).closest('.topic, button')) smoothView(presentFrame());
      return;
    }
    if ((e.target as HTMLElement).closest('.topic, .summary-label, .relation-label, .boundary-tag, button')) return;
    if (focusId) return;
    const p = toDoc(e.clientX, e.clientY);
    const st = useStore.getState();
    const r = ops.addFloating(st.doc, p.x - 50, p.y - 16);
    st.apply(r.doc, r.id);
    st.startEdit(r.id);
  };

  // ---------- arrastar tópicos ----------
  const findDropTarget = (dragId: string, x: number, y: number): DragState['target'] => {
    const horizontalStack = (n: NodeBox) => layoutDoc.layout === 'org' && !n.float;
    for (let i = layout.order.length - 1; i >= 0; i--) {
      const n = layout.nodes[layout.order[i]];
      if (x < n.x || x > n.x + n.w || y < n.y || y > n.y + n.h) continue;
      if (ops.isDescendant(doc, n.id, dragId)) return null;
      if (n.depth === 0 || !doc.topics[n.id].parent) return { id: n.id, mode: 'child' };
      const t = horizontalStack(n) ? (x - n.x) / n.w : (y - n.y) / n.h;
      const mode: DropMode = t < 0.28 ? 'before' : t > 0.72 ? 'after' : 'child';
      return { id: n.id, mode };
    }
    // Nos vãos entre tópicos, encaixa no mais próximo: acima/abaixo vira irmão, à frente vira filho.
    let best: NodeBox | null = null;
    let bestD = SNAP_DIST;
    for (const id of layout.order) {
      const n = layout.nodes[id];
      if (ops.isDescendant(doc, id, dragId)) continue;
      const d = Math.hypot(Math.max(n.x - x, 0, x - n.x - n.w), Math.max(n.y - y, 0, y - n.y - n.h));
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    if (!best) return null;
    if (best.depth === 0 || !doc.topics[best.id].parent) return { id: best.id, mode: 'child' };
    const along = horizontalStack(best) ? x - (best.x + best.w / 2) : y - (best.y + best.h / 2);
    const ahead = horizontalStack(best) ? y > best.y + best.h : best.side >= 0 ? x > best.x + best.w : x < best.x;
    const inLine = horizontalStack(best) ? x >= best.x && x <= best.x + best.w : y >= best.y && y <= best.y + best.h;
    if (ahead && inLine) return { id: best.id, mode: 'child' };
    return { id: best.id, mode: along < 0 ? 'before' : 'after' };
  };
  /** Solto perto do mapa sem alvo, o arrasto é cancelado em vez de criar um tópico flutuante. */
  const nearMap = (x: number, y: number) => {
    const b = layout.bounds;
    return x > b.x - FLOAT_DIST && x < b.x + b.w + FLOAT_DIST && y > b.y - FLOAT_DIST && y < b.y + b.h + FLOAT_DIST;
  };

  const onTopicPointerDown = (e: React.PointerEvent, id: string) => {
    if (present) {
      tapRef.current = e.button === 0 ? id : null;
      return;
    }
    if (e.button !== 0) return;
    e.stopPropagation();
    const st = useStore.getState();
    if (st.editing === id) return;
    if (st.editing) st.stopEdit();
    if (st.pendingRelation) {
      const r = ops.addRelation(st.doc, st.pendingRelation, id);
      st.setPendingRelation(null);
      setPointer(null);
      if (r) {
        st.apply(r.doc);
        st.selectItem('relation', r.id);
      }
      return;
    }
    if (e.ctrlKey || e.metaKey) return st.select(id, 'toggle');
    if (e.shiftKey) return st.select(id, 'add');
    if (!(st.selection.length > 1 && st.selection.includes(id))) st.select(id);
    else useStore.setState({ selected: id, item: null });
    if (id === layoutDoc.rootId) return;
    const n = layout.nodes[id];
    const p = toDoc(e.clientX, e.clientY);
    const d: DragState = { id, startX: e.clientX, startY: e.clientY, active: false, px: 0, py: 0, ox: p.x - n.x, oy: p.y - n.y, target: null };
    dragRef.current = d;
    capture(e.currentTarget as Element, e.pointerId);
  };
  const onTopicPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    if (!d.active && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 5) return;
    const p = toDoc(e.clientX, e.clientY);
    const next = { ...d, active: true, px: p.x, py: p.y, target: findDropTarget(d.id, p.x, p.y) };
    dragRef.current = next;
    setDrag(next);
  };
  const onTopicPointerUp = () => {
    const d = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    if (!d?.active || d.target?.id === d.id) return;
    let next = doc;
    if (!d.target) {
      // Solto longe do mapa: vira (ou continua) tópico flutuante naquele ponto. No foco, não.
      // Um flutuante pode ser reposicionado à vontade; um tópico do mapa só sai se for bem para fora.
      if (focusId) return;
      if (!layout.nodes[d.id].float && nearMap(d.px, d.py)) return;
      next = ops.detachToFloating(doc, d.id, d.px - d.ox, d.py - d.oy);
    } else {
      const target = doc.topics[d.target.id];
      if (d.target.mode === 'child' || !target.parent) next = ops.moveTopic(doc, d.id, target.id);
      else {
        const idx = doc.topics[target.parent].children.indexOf(target.id) + (d.target.mode === 'after' ? 1 : 0);
        next = ops.moveTopic(doc, d.id, target.parent, idx);
      }
    }
    useStore.getState().apply(next, d.id);
  };

  const dragged = drag?.active ? layout.nodes[drag.id] : null;
  const selectItem = (e: React.PointerEvent, kind: 'relation' | 'boundary' | 'summary', id: string) => {
    if (present || e.button !== 0) return;
    e.stopPropagation();
    const st = useStore.getState();
    if (st.editing) st.stopEdit();
    st.selectItem(kind, id);
  };
  const isItem = (kind: string, id: string) => item?.kind === kind && item.id === id;
  const pendingNode = pending ? layout.nodes[pending] : null;
  const B = layout.bounds;
  const markerId = `rel-arrow-${theme.dark ? 'd' : 'l'}`;
  const relColor = theme.dark ? '#b9bcd6' : '#6b7085';

  return (
    <div
      ref={hostRef}
      className={`canvas${glide ? ' gliding' : ''}${pointerSeen && !present ? ' hover-ready' : ''}${pending ? ' linking' : ''}${present ? ' presenting' : ''}`}
      style={{ background: theme.canvas, ['--grid' as string]: theme.grid }}
      onPointerDown={onBackgroundPointerDown}
      onPointerMove={onBackgroundPointerMove}
      onPointerUp={onBackgroundPointerUp}
      onDoubleClick={onBackgroundDoubleClick}
      data-dark={theme.dark || undefined}
    >
      <div
        className="canvas-grid"
        style={{
          backgroundSize: `${24 * view.scale}px ${24 * view.scale}px`,
          backgroundPosition: `${view.x}px ${view.y}px`,
        }}
      />
      <div className="world" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}>
        {/* limites ficam por baixo de tudo */}
        <svg className="layer" style={{ left: B.x, top: B.y }} width={B.w} height={B.h}>
          <g transform={`translate(${-B.x}, ${-B.y})`}>
            {layout.boundaries.map((b) => (
              <g key={b.id} className={`boundary${isItem('boundary', b.id) ? ' is-picked' : ''}`} style={{ ['--c' as string]: b.color }}>
                <rect className="boundary-fill" x={b.x} y={b.y} width={b.w} height={b.h} rx={14} />
                <rect className="boundary-hit" x={b.x} y={b.y} width={b.w} height={b.h} rx={14} onPointerDown={(e) => selectItem(e, 'boundary', b.id)} />
              </g>
            ))}
          </g>
        </svg>
        {layout.boundaries.map(
          (b) =>
            b.tag && (
              <div
                key={`t${b.id}`}
                className={`boundary-tag${isItem('boundary', b.id) ? ' is-picked' : ''}`}
                style={{ translate: `${b.tag.x}px ${b.tag.y}px`, width: b.tag.w, height: b.tag.h, ['--c' as string]: b.color }}
                onPointerDown={(e) => selectItem(e, 'boundary', b.id)}
              >
                {b.label}
              </div>
            ),
        )}

        <svg
          key={doc.layout}
          className={`edges${layoutSeen.current.swapped ? ' edges-swap' : ''}`}
          style={{ left: B.x, top: B.y }}
          width={B.w}
          height={B.h}
        >
          <defs>
            {layout.edges.map((e) =>
              e.grad ? (
                <linearGradient key={e.key} id={`eg-${e.key}`} gradientUnits="userSpaceOnUse" x1={0} x2={0} y1={e.grad.y1} y2={e.grad.y2}>
                  <stop offset="0" stopColor={e.grad.from} />
                  <stop offset="1" stopColor={e.grad.to} />
                </linearGradient>
              ) : null,
            )}
          </defs>
          <g transform={`translate(${-B.x}, ${-B.y})`}>
            {layout.edges.map((e) => {
              const enter = entrance(e.key.startsWith('stub:') ? e.from : e.to);
              return (
                <path
                  key={e.key}
                  className={enter ? `edge-${enter}` : undefined}
                  d={e.path}
                  pathLength={1}
                  stroke={e.grad ? `url(#eg-${e.key})` : e.color}
                  strokeWidth={e.width}
                  fill="none"
                  strokeLinecap="round"
                  opacity={drag?.active && ops.isDescendant(doc, e.to, drag.id) ? 0.3 : 1}
                  style={{ d: `path('${e.path}')`, ['--i' as string]: e.depth } as React.CSSProperties}
                />
              );
            })}
            {layout.summaries.map((s) => (
              <path key={s.id} className="summary-brace" d={s.path} stroke={s.color} strokeWidth={2} fill="none" strokeLinecap="round" />
            ))}
          </g>
        </svg>

        {layout.order.map((id) => (
          <TopicView
            key={id}
            node={layout.nodes[id]}
            topic={doc.topics[id]}
            selected={!present && id === selected}
            multi={!present && id !== selected && selectedSet.has(id)}
            match={!present && matches.has(id)}
            editing={id === editing}
            ghosted={!!drag?.active && ops.isDescendant(doc, id, drag.id)}
            readOnly={present}
            foldable={present && doc.topics[id].children.length > 0}
            entrance={entrance(id)}
            drop={drag?.target?.id === id ? drag.target.mode : null}
            onPointerDown={(e) => onTopicPointerDown(e, id)}
            onPointerMove={onTopicPointerMove}
            onPointerUp={onTopicPointerUp}
          />
        ))}

        {layout.summaries.map((s) => (
          <div
            key={s.id}
            className={`summary-label${isItem('summary', s.id) ? ' is-picked' : ''}`}
            style={{ translate: `${s.box.x}px ${s.box.y}px`, width: s.box.w, height: s.box.h, ['--c' as string]: s.color, font: `600 13px ${theme.font}`, color: theme.subText }}
            onPointerDown={(e) => selectItem(e, 'summary', s.id)}
          >
            {s.label}
          </div>
        ))}

        {/* relações ficam por cima dos tópicos */}
        <svg className="layer relations" style={{ left: B.x, top: B.y }} width={B.w} height={B.h}>
          <defs>
            {(['n', 'p'] as const).map((k) => (
              <marker key={k} id={`${markerId}-${k}`} viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path
                  d="M1,1 L9,5 L1,9"
                  fill="none"
                  stroke={k === 'p' ? 'var(--accent)' : relColor}
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </marker>
            ))}
          </defs>
          <g transform={`translate(${-B.x}, ${-B.y})`}>
            {layout.relations.map((r) => (
              <g key={r.id} className={`relation${isItem('relation', r.id) ? ' is-picked' : ''}`}>
                <path className="relation-line" d={r.path} stroke={r.color} fill="none" markerEnd={`url(#${markerId}-${isItem('relation', r.id) ? 'p' : 'n'})`} />
                <path className="relation-hit" d={r.path} onPointerDown={(e) => selectItem(e, 'relation', r.id)} />
              </g>
            ))}
            {pendingNode && pointer && (
              <path
                className="relation-ghost"
                d={`M${pendingNode.x + pendingNode.w / 2},${pendingNode.y + pendingNode.h / 2} L${pointer.x},${pointer.y}`}
                markerEnd={`url(#${markerId}-n)`}
                stroke={relColor}
              />
            )}
          </g>
        </svg>
        {layout.relations.map(
          (r) =>
            r.label && (
              <div
                key={`l${r.id}`}
                className={`relation-label${isItem('relation', r.id) ? ' is-picked' : ''}`}
                style={{ translate: `${r.labelAt.x}px ${r.labelAt.y}px`, background: theme.canvas, color: theme.subText }}
                onPointerDown={(e) => selectItem(e, 'relation', r.id)}
              >
                {r.label}
              </div>
            ),
        )}

        {layout.order.map((id) => {
          const n = layout.nodes[id];
          const t = doc.topics[id];
          if (n.collapseAt)
            return (
              <button
                key={`c${id}`}
                className="collapse-badge"
                style={{ translate: `${n.collapseAt.x}px ${n.collapseAt.y}px`, borderColor: n.look.branch, color: n.look.branch, background: theme.canvas }}
                title={`Expandir (${n.hiddenCount} ${n.hiddenCount === 1 ? 'tópico oculto' : 'tópicos ocultos'})`}
                data-chevron={layoutDoc.layout === 'bracket' || undefined}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => (present ? foldInPresent(id) : foldInEditor(id, false))}
              >
                {layoutDoc.layout === 'bracket' ? (
                  <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
                    <path d="M4 2.5L6.5 5 4 7.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : (
                  n.hiddenCount
                )}
              </button>
            );
          if (!present && id === selected && id !== layoutDoc.rootId && t.children.length > 0 && (layoutDoc.layout !== 'tree' || n.float)) {
            const at = collapseToggleAt(n, layoutDoc.layout);
            return (
              <button
                key={`c${id}`}
                className="collapse-toggle"
                style={{ translate: `${at.x}px ${at.y}px`, borderColor: n.look.branch, color: n.look.branch, background: theme.canvas }}
                title="Recolher (Ctrl+/)"
                aria-label="Recolher ramo"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => foldInEditor(id, true)}
              >
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
                  <path d="M2 5h6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </button>
            );
          }
          return null;
        })}

        {dragged && drag && (
          <div
            className="drag-ghost"
            style={{ left: drag.px + 8, top: drag.py + 8, font: fontOf(dragged), borderColor: dragged.look.branch }}
          >
            {doc.topics[drag.id].title || ' '}
          </div>
        )}
      </div>
      {pending && !present && (
        <div className="canvas-hint" role="status">
          Clique no tópico de destino da relação <kbd>Esc</kbd> cancela
        </div>
      )}
      {focusId && doc.topics[focusId] && !present && (
        <div className="canvas-hint focus-hint" role="status">
          Foco em <strong>{doc.topics[focusId].title.split('\n')[0].slice(0, 40)}</strong>
          <button className="link" onClick={() => useStore.getState().setFocus(null)}>
            Sair do foco
          </button>
        </div>
      )}
      {!present && (
        <div className="dock dock-end zoom-dock" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
          <button className="dock-btn" title="Afastar (Ctrl+-)" aria-label="Afastar" onClick={() => zoomAt(1 / 1.2, undefined, undefined, true)}>
            <Icon name="minus" size={16} />
          </button>
          <button className="dock-zoom" title="Ajustar à tela (Ctrl+0)" aria-label={`Zoom ${Math.round(view.scale * 100)}%. Ajustar à tela`} onClick={() => smoothView(fit())}>
            {Math.round(view.scale * 100)}%
          </button>
          <button className="dock-btn" title="Aproximar (Ctrl+=)" aria-label="Aproximar" onClick={() => zoomAt(1.2, undefined, undefined, true)}>
            <Icon name="insert" size={16} />
          </button>
        </div>
      )}
    </div>
  );
}

/** Captura o ponteiro; alguns dispositivos (caneta, toque já encerrado) recusam e não deve quebrar. */
function capture(el: Element, pointerId: number) {
  try {
    el.setPointerCapture(pointerId);
  } catch {
    /* sem captura o arrasto continua funcionando dentro do mapa */
  }
}

function collapseToggleAt(n: NodeBox, layout: string) {
  if (layout === 'org' && !n.float) return { x: n.x + n.w / 2, y: n.y + n.h + 12 };
  const y = n.look.shape === 'underline' ? n.y + n.h : n.y + n.h / 2;
  return { x: n.side > 0 ? n.x + n.w + 14 : n.x - 14, y };
}

interface TopicViewProps {
  node: NodeBox;
  topic: Topic;
  selected: boolean;
  multi: boolean;
  match: boolean;
  editing: boolean;
  ghosted: boolean;
  readOnly: boolean;
  /** Na apresentação: clicar recolhe/expande o ramo. */
  foldable?: boolean;
  entrance: 'grow' | 'pop' | null;
  drop: DropMode | null;
  onPointerDown(e: React.PointerEvent): void;
  onPointerMove(e: React.PointerEvent): void;
  onPointerUp(e: React.PointerEvent): void;
}

function TopicView({ node: n, topic, selected, multi, match, editing, ghosted, readOnly, foldable, entrance, drop, ...handlers }: TopicViewProps) {
  const { look } = n;
  const radius =
    look.shape === 'pill' ? Math.min(n.h / 2, 999) : look.shape === 'rounded' ? (n.depth === 0 ? 14 : 9) : look.shape === 'rect' ? 2 : 0;
  const boxed = look.shape === 'rounded' || look.shape === 'rect' || look.shape === 'pill';
  const style: React.CSSProperties = {
    translate: `${n.x}px ${n.y}px`,
    width: n.w,
    height: n.h,
    background: boxed ? look.fill : look.fill === 'transparent' ? undefined : look.fill,
    color: look.text,
    borderStyle: 'solid',
    borderColor: look.border,
    borderWidth: boxed ? (n.depth === 0 ? 0 : 2) : look.shape === 'underline' ? '0 0 2px 0' : 0,
    borderRadius: radius,
    font: fontOf(n),
    lineHeight: `${n.lineHeight}px`,
    opacity: ghosted ? 0.35 : 1,
    ['--branch' as string]: look.branch,
    ['--i' as string]: n.depth,
  };
  // A borda ocupa espaço dentro da caixa (box-sizing); o conteúdo é posicionado a partir dela.
  const bw = boxed ? (n.depth === 0 ? 0 : 2) : 0;
  const cls = [
    'topic',
    selected && 'is-selected',
    multi && 'is-multi',
    match && 'is-match',
    editing && 'is-editing',
    foldable && 'is-foldable',
    drop && `drop-${drop}`,
    entrance && `topic-${entrance}`,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div className={cls} style={style} data-id={topic.id} onDoubleClick={readOnly ? undefined : () => useStore.getState().startEdit(topic.id)} {...handlers}>
      {n.image && topic.image && (
        <img
          className="topic-image"
          src={topic.image.src}
          alt=""
          draggable={false}
          style={{ left: n.image.x - bw, top: n.image.y - bw, width: n.image.w, height: n.image.h }}
        />
      )}
      <div
        className="topic-row"
        style={{ left: look.padX - bw, top: n.row.y - bw, right: look.padX - bw, height: n.row.h, justifyContent: n.align === 'center' ? 'center' : undefined }}
      >
        {(topic.markers?.length ?? 0) > 0 && (
          <span className="topic-markers">
            {topic.markers!.map((m) => (
              <MarkerIcon key={m} marker={m} size={n.markerSize} />
            ))}
          </span>
        )}
        {editing ? (
          <TitleEditor node={n} title={topic.title} id={topic.id} />
        ) : (
          <span className="topic-text" style={n.align === 'center' ? { textAlign: 'center', flex: 'none' } : undefined}>
            {n.lines.join('\n')}
          </span>
        )}
        {topic.note && (
          <span className="topic-note" title={topic.note}>
            <NoteIcon size={n.markerSize} color={look.text} />
          </span>
        )}
        {topic.link && (
          <button
            className="topic-link"
            title={`Abrir ${topic.link}`}
            aria-label={`Abrir link ${topic.link}`}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              openLink(topic.link!);
            }}
          >
            <LinkIcon size={n.markerSize} color={look.text} />
          </button>
        )}
      </div>
      {n.labels.map((l) => (
        <span
          key={l.text}
          className="topic-label"
          style={{ left: l.x - bw, top: l.y - bw, width: l.w, height: LABEL_H, fontSize: LABEL_FONT_SIZE, padding: `0 ${LABEL_PAD}px`, fontFamily: look.font }}
        >
          {l.text}
        </span>
      ))}
    </div>
  );
}

function TitleEditor({ node, title, id }: { node: NodeBox; title: string; id: string }) {
  const seed = useStore((s) => s.editSeed);
  const [value, setValue] = useState(seed ?? title);
  const ref = useRef<HTMLTextAreaElement>(null);
  const done = useRef(false);

  useLayoutEffect(() => {
    const el = ref.current!;
    el.focus();
    if (seed === null) el.select();
    else el.setSelectionRange(el.value.length, el.value.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLayoutEffect(() => {
    const el = ref.current!;
    el.style.height = '0px';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  const commit = (after?: 'child' | 'sibling') => {
    if (done.current) return;
    done.current = true;
    const st = useStore.getState();
    const text = value.replace(/\s+$/, '');
    let doc = st.doc;
    if (text && text !== title) doc = ops.setTitle(doc, id, text);
    st.stopEdit();
    if (after) {
      const r = after === 'child' ? ops.addChild(doc, id) : ops.addSibling(doc, id);
      st.apply(r.doc, r.id);
      st.startEdit(r.id);
    } else st.apply(doc, id);
  };

  const longest = Math.max(...value.split('\n').map((l) => measure(l, fontOf(node))), node.look.fontSize * 2);
  return (
    <textarea
      ref={ref}
      className="topic-editor"
      value={value}
      spellCheck={false}
      style={{ width: Math.min(Math.max(longest + 6, node.w - node.look.padX * 2), node.look.maxWidth + 6), font: fontOf(node), color: 'inherit' }}
      onChange={(e) => setValue(e.target.value)}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        // Atalhos de arquivo (Ctrl+S, Ctrl+N…) seguem para o app, que primeiro conclui a edição.
        if (!isGlobalShortcut(e.nativeEvent)) e.stopPropagation();
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          commit();
        } else if (e.key === 'Tab') {
          e.preventDefault();
          commit('child');
        } else if (e.key === 'Escape') {
          // Esc encerra a edição mantendo o que foi digitado.
          e.preventDefault();
          commit();
        }
      }}
      onBlur={() => commit()}
    />
  );
}
