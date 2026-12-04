import { useCallback, useEffect, useRef, useState } from 'react';
import { isDirty, useStore } from './store';
import * as ops from './model/doc';
import type { MindDoc } from './model/types';
import { Canvas, type CanvasApi } from './components/Canvas';
import { usePresentMode } from './components/presentMode';
import { Inspector } from './components/Inspector';
import { Home } from './components/Home';
import { Outline } from './components/Outline';
import { SearchBar } from './components/SearchBar';
import { Icon, Logo } from './components/icons';
import { buildSvg, svgToPng, thumbnail } from './export/svg';
import { toMarkdown } from './export/markdown';
import { readImageFile } from './image';
import { docTheme } from './model/themes';
import { isGlobalShortcut } from './shortcuts';
import { measure } from './measure';
import type { ExportKind, MenuCommand } from './platform/api';
import { api, downloadMap } from './platform/web';

type ExportFormat = ExportKind | 'pdf';
const CLIP_MIME = 'application/x-system-mind';

function docTitle(filePath: string | null, rootTitle: string) {
  if (filePath) return filePath.split(/[\\/]/).pop()!.replace(/\.smind$/i, '');
  return rootTitle.split('\n')[0].slice(0, 60) || 'Sem título';
}

/** Escolhe o tópico mais próximo na direção pedida, olhando as posições na tela. */
function spatialNeighbor(fromId: string, dx: number, dy: number): string | null {
  const els = Array.from(document.querySelectorAll<HTMLElement>('.topic[data-id]'));
  const from = els.find((e) => e.dataset.id === fromId)?.getBoundingClientRect();
  if (!from) return null;
  const fx = from.left + from.width / 2;
  const fy = from.top + from.height / 2;
  let best: string | null = null;
  let bestScore = Infinity;
  for (const el of els) {
    if (el.dataset.id === fromId) continue;
    const r = el.getBoundingClientRect();
    const vx = r.left + r.width / 2 - fx;
    const vy = r.top + r.height / 2 - fy;
    const along = vx * dx + vy * dy;
    if (along <= 4) continue;
    const across = Math.abs(vx * dy - vy * dx);
    const score = along + across * 2.5;
    if (score < bestScore) {
      bestScore = score;
      best = el.dataset.id!;
    }
  }
  return best;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/** Atualiza a miniatura do mapa na lista de recentes (sem bloquear a interface). */
function refreshThumbnail(path: string, doc: MindDoc) {
  setTimeout(() => {
    thumbnail(doc, measure)
      .then((png) => api.setThumbnail(path, png))
      .catch(() => {});
  }, 50);
}

const fileName = (p: string) => p.split(/[\\/]/).pop() ?? p;
const isTextField = (el: EventTarget | null) => !!(el as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable="true"]');

export function App() {
  const screen = useStore((s) => s.screen);
  const doc = useStore((s) => s.doc);
  const selected = useStore((s) => s.selected);
  const selection = useStore((s) => s.selection);
  const filePath = useStore((s) => s.filePath);
  const dirty = useStore(isDirty);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  const inspectorOpen = useStore((s) => s.inspectorOpen);
  const view = useStore((s) => s.view);
  const focusId = useStore((s) => s.focusId);
  const searchOpen = useStore((s) => s.searchOpen);
  const presenting = useStore((s) => s.presenting);
  usePresentMode(presenting);
  const canvas = useRef<CanvasApi>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const [toast, setToast] = useState<{ text: string; error?: boolean; id: number } | null>(null);
  const [toastLeaving, setToastLeaving] = useState(false);
  const say = (text: string, error?: boolean) => {
    setToastLeaving(false);
    setToast({ text, error, id: Date.now() });
  };
  // O painel de formatação sai deslizando antes de ser desmontado.
  // Ele só desliza quando o usuário o abre; ao entrar no editor já está no lugar.
  const [inspectorShown, setInspectorShown] = useState(inspectorOpen);
  const [inspectorSlide, setInspectorSlide] = useState(false);
  const inspectorFirst = useRef(true);
  useEffect(() => {
    if (inspectorFirst.current) {
      inspectorFirst.current = false;
      return;
    }
    if (inspectorOpen) {
      setInspectorSlide(true);
      setInspectorShown(true);
      return;
    }
    const t = setTimeout(() => setInspectorShown(false), reducedMotion() ? 0 : 160);
    return () => clearTimeout(t);
  }, [inspectorOpen]);
  const [menu, setMenu] = useState<'file' | 'export' | 'insert' | 'keys' | null>(null);
  const [busy, setBusy] = useState(false);
  // Esc fecha o menu aberto antes de qualquer outro atalho.
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setMenu(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [menu]);

  const title = docTitle(filePath, doc.topics[doc.rootId].title);
  const inEditor = screen === 'editor';
  useEffect(() => {
    document.title = inEditor ? `${dirty ? '• ' : ''}${title} — System Mind` : 'System Mind';
    api.setDocumentState({ dirty: inEditor && dirty });
  }, [title, dirty, inEditor]);

  useEffect(() => {
    if (!toast) return;
    const leave = setTimeout(() => setToastLeaving(true), toast.error ? 6000 : 3500);
    const gone = setTimeout(() => setToast(null), (toast.error ? 6000 : 3500) + 180);
    return () => {
      clearTimeout(leave);
      clearTimeout(gone);
    };
  }, [toast]);

  // ---------- comandos ----------
  const confirmDiscard = () => {
    const st = useStore.getState();
    return st.screen !== 'editor' || !isDirty(st) || window.confirm('Descartar as alterações não salvas deste mapa?');
  };

  const loadText = (text: string, path: string | null) => {
    try {
      const doc = ops.parse(text);
      useStore.getState().load(doc, path);
      if (path) refreshThumbnail(path, doc);
    } catch (err) {
      say(`Não foi possível abrir o arquivo: ${(err as Error).message}`, true);
    }
  };

  const save = useCallback(async (as = false) => {
    const st = useStore.getState();
    const text = ops.serialize(st.doc);
    const path = await api.saveFile(as ? null : st.filePath, text);
    if (path) {
      st.markSaved(path);
      refreshThumbnail(path, st.doc);
      say(as ? 'Cópia salva neste navegador' : 'Salvo neste navegador');
    }
  }, []);

  const exportAs = useCallback(async (format: ExportFormat) => {
    setMenu(null);
    const st = useStore.getState();
    const name = docTitle(st.filePath, st.doc.topics[st.doc.rootId].title);
    setBusy(true);
    try {
      let saved: string | null = null;
      if (format === 'md') {
        const md = toMarkdown(st.doc);
        saved = await api.exportFile({ defaultName: name, kind: 'md', data: md, encoding: 'utf8' });
      } else {
        const exp = buildSvg(st.doc, measure);
        if (format === 'svg') {
          const svg = `<?xml version="1.0" encoding="UTF-8"?>\n${exp.svg}`;
          saved = await api.exportFile({ defaultName: name, kind: 'svg', data: svg, encoding: 'utf8' });
        } else if (format === 'png') {
          const png = await svgToPng(exp, 2);
          saved = await api.exportFile({ defaultName: name, kind: 'png', data: await blobToBase64(png), encoding: 'base64' });
        } else {
          saved = await api.exportPdf({ defaultName: name, svg: exp.svg, width: exp.width, height: exp.height });
        }
      }
      if (saved) say(`Baixado: ${fileName(saved)}`);
    } catch (err) {
      say(`Falha ao exportar: ${(err as Error).message}`, true);
    } finally {
      setBusy(false);
    }
  }, []);

  const createFrom = (d: MindDoc) => useStore.getState().load(d, null);

  const openDialog = async () => {
    if (!confirmDiscard()) return;
    const r = await api.openFile();
    if (r) loadText(r.contents, r.path);
  };

  const openRecent = async (path: string) => {
    const r = await api.openRecent(path);
    if (r) loadText(r.contents, r.path);
    else say('Não foi possível abrir este mapa.', true);
  };

  const run = useCallback(
    async (cmd: MenuCommand) => {
      setMenu(null);
      const st = useStore.getState();
      if (st.editing && cmd !== 'save' && cmd !== 'save-as') return;
      // Na tela inicial só valem os comandos de criar e abrir.
      if (st.screen === 'home' && cmd !== 'new' && cmd !== 'open') return;
      const { doc, selected, selection, item } = st;
      const onMap = st.view === 'map';
      switch (cmd) {
        case 'home':
          if (confirmDiscard()) st.goHome();
          break;
        case 'new':
          if (confirmDiscard()) st.load(ops.createDoc(), null);
          break;
        case 'open':
          await openDialog();
          break;
        case 'save':
          await save(false);
          break;
        case 'save-as':
          await save(true);
          break;
        case 'export-png':
          await exportAs('png');
          break;
        case 'export-svg':
          await exportAs('svg');
          break;
        case 'export-pdf':
          await exportAs('pdf');
          break;
        case 'export-md':
          await exportAs('md');
          break;
        case 'undo':
          st.undo();
          break;
        case 'redo':
          st.redo();
          break;
        case 'add-child': {
          const r = ops.addChild(doc, selected);
          st.apply(r.doc, r.id);
          if (onMap) st.startEdit(r.id);
          break;
        }
        case 'add-sibling': {
          if (selected === st.focusId) return;
          const r = ops.addSibling(doc, selected);
          st.apply(r.doc, r.id);
          if (onMap) st.startEdit(r.id);
          break;
        }
        case 'delete': {
          if (item) {
            st.apply(ops.removeItem(doc, item.kind, item.id));
            useStore.setState({ item: null });
            return;
          }
          const ids = ops.topLevel(doc, selection).filter((id) => id !== doc.rootId && id !== st.focusId);
          if (!ids.length) return;
          const t = doc.topics[selected];
          let next = doc.rootId;
          if (t?.parent) {
            const siblings = doc.topics[t.parent].children.filter((c) => !ids.includes(c));
            const i = doc.topics[t.parent].children.indexOf(selected);
            next = siblings[Math.min(i, siblings.length - 1)] ?? t.parent;
          } else if (st.focusId) next = st.focusId;
          st.apply(ops.removeTopics(doc, ids), next);
          break;
        }
        case 'duplicate': {
          const r = ops.duplicateTopics(doc, selection);
          if (r.ids.length) st.apply(r.doc, r.ids);
          break;
        }
        case 'zoom-in':
          canvas.current?.zoomBy(1.2);
          break;
        case 'zoom-out':
          canvas.current?.zoomBy(1 / 1.2);
          break;
        case 'zoom-fit':
          canvas.current?.fit();
          break;
        case 'toggle-inspector':
          st.toggleInspector();
          break;
        case 'add-relation':
          if (!onMap) st.setView('map');
          st.setPendingRelation(selected);
          break;
        case 'add-boundary': {
          let d = doc;
          let last: string | null = null;
          for (const id of ops.topLevel(doc, selection)) {
            const r = ops.addBoundary(d, id);
            if (r) {
              d = r.doc;
              last = r.id;
            }
          }
          if (!last) return say('O tema central não pode ter limite. Selecione um tópico.');
          st.apply(d);
          st.selectItem('boundary', last);
          break;
        }
        case 'add-summary': {
          const r = ops.addSummary(doc, selection);
          if (!r) return say('Selecione um ou mais tópicos irmãos (Ctrl+clique) para resumir.');
          st.apply(r.doc);
          st.selectItem('summary', r.id);
          break;
        }
        case 'add-floating': {
          if (!onMap) st.setView('map');
          if (st.focusId) st.setFocus(null);
          const p = canvas.current?.centerPoint() ?? { x: 0, y: 0 };
          const r = ops.addFloating(doc, p.x + 120, p.y + 80);
          st.apply(r.doc, r.id);
          if (onMap) st.startEdit(r.id);
          break;
        }
        case 'edit-link':
          st.focusLinkField();
          break;
        case 'insert-image':
          imageInput.current?.click();
          break;
        case 'find':
          st.setSearch(true, st.searchQuery);
          break;
        case 'toggle-outline':
          st.setView(onMap ? 'outline' : 'map');
          break;
        case 'toggle-focus':
          st.setFocus(st.focusId ? null : selected);
          break;
        case 'present':
          st.setPresenting(true);
          break;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [save, exportAs],
  );

  // Arquivos .smind arrastados para a janela.
  useEffect(() => {
    return api.onExternalOpen((f) => {
      if (confirmDiscard()) loadText(f.contents, f.path);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- copiar, recortar e colar tópicos ----------
  useEffect(() => {
    const active = (e: ClipboardEvent) => {
      const st = useStore.getState();
      return st.screen === 'editor' && st.view === 'map' && !st.presenting && !st.editing && !isTextField(e.target) && !isTextField(document.activeElement);
    };
    const onCopy = (e: ClipboardEvent, cut: boolean) => {
      if (!active(e) || !e.clipboardData) return;
      const st = useStore.getState();
      const clip = ops.copySubtrees(st.doc, st.selection);
      if (!clip.roots.length) return;
      e.preventDefault();
      e.clipboardData.setData('text/plain', ops.clipToText(clip));
      e.clipboardData.setData(CLIP_MIME, JSON.stringify(clip));
      if (cut) {
        const ids = clip.roots.filter((id) => id !== st.doc.rootId && id !== st.focusId);
        if (ids.length) st.apply(ops.removeTopics(st.doc, ids), st.doc.topics[ids[0]].parent ?? st.doc.rootId);
      }
    };
    const onPaste = (e: ClipboardEvent) => {
      if (!active(e) || !e.clipboardData) return;
      const st = useStore.getState();
      let clip: ops.Clip | null = null;
      const raw = e.clipboardData.getData(CLIP_MIME);
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (ops.isClip(parsed)) clip = parsed;
        } catch {
          /* ignora */
        }
      }
      if (!clip) {
        const file = Array.from(e.clipboardData.files).find((f) => f.type.startsWith('image/'));
        if (file) {
          e.preventDefault();
          void readImageFile(file)
            .then((image) => st.apply(ops.updateTopic(useStore.getState().doc, st.selected, { image }), st.selected))
            .catch((err) => say((err as Error).message, true));
          return;
        }
        clip = ops.clipFromText(e.clipboardData.getData('text/plain'));
      }
      if (!clip) return;
      e.preventDefault();
      const r = ops.pasteClip(st.doc, st.selected, clip);
      if (r.ids.length) st.apply(r.doc, r.ids);
    };
    const copy = (e: ClipboardEvent) => onCopy(e, false);
    const cut = (e: ClipboardEvent) => onCopy(e, true);
    document.addEventListener('copy', copy);
    document.addEventListener('cut', cut);
    document.addEventListener('paste', onPaste);
    return () => {
      document.removeEventListener('copy', copy);
      document.removeEventListener('cut', cut);
      document.removeEventListener('paste', onPaste);
    };
  }, []);

  // ---------- teclado ----------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const st = useStore.getState();
      // Na apresentação só vale o Esc (tratado em usePresentMode).
      if (st.presenting) return;
      if (st.editing || isTextField(e.target)) {
        if (!isGlobalShortcut(e)) return;
        // Conclui a edição em andamento (tópico ou lista) antes de salvar, abrir ou trocar de visão.
        (document.activeElement as HTMLElement | null)?.blur?.();
      }
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key;
      const handled = () => e.preventDefault();

      if (key === 'F5' && st.screen === 'editor' && !mod) return handled(), void run('present');

      if (mod) {
        const k = key.toLowerCase();
        {
          if (k === 's') return handled(), void run(e.shiftKey ? 'save-as' : 'save');
          if (k === 'o' && !e.shiftKey) return handled(), void run('open');
          if (k === 'n') return handled(), void run('new');
          if (k === 'h' && e.shiftKey) return handled(), void run('home');
          if (k === 'e' && e.shiftKey) return handled(), void run('export-png');
          if (key === '=' || key === '+') return handled(), void run('zoom-in');
          if (key === '-') return handled(), void run('zoom-out');
          if (key === '0') return handled(), void run('zoom-fit');
          if (k === 'i') return handled(), void run('toggle-inspector');
        }
        if (st.screen !== 'editor') return;
        if (k === 'z' && !e.shiftKey) return handled(), st.undo();
        if (k === 'y' || (k === 'z' && e.shiftKey)) return handled(), st.redo();
        if (k === 'f' && e.shiftKey) return handled(), void run('toggle-focus');
        if (k === 'f') return handled(), void run('find');
        if (k === 'o' && e.shiftKey) return handled(), void run('toggle-outline');
        if (st.view !== 'map') return;
        if (key === '/') return handled(), st.apply(ops.toggleCollapse(st.doc, st.selected));
        if (k === 'l') return handled(), void run('add-relation');
        if (k === 'b') return handled(), void run('add-boundary');
        if (key === ']') return handled(), void run('add-summary');
        if (k === 'k') return handled(), void run('edit-link');
        if (k === 'd') return handled(), void run('duplicate');
        if (k === 'a') {
          handled();
          const ids = ops.visibleTopics(st.focusId ? { ...st.doc, rootId: st.focusId, floating: undefined } : st.doc);
          useStore.setState({ selection: ids, item: null });
          return;
        }
        return;
      }
      if (st.screen !== 'editor' || st.view !== 'map') return;
      if (e.altKey && key.startsWith('Arrow')) {
        handled();
        const fn = { ArrowUp: () => ops.shiftTopic(st.doc, st.selected, -1), ArrowDown: () => ops.shiftTopic(st.doc, st.selected, 1), ArrowLeft: () => ops.outdentTopic(st.doc, st.selected), ArrowRight: () => ops.indentTopic(st.doc, st.selected) }[key];
        if (fn) st.apply(fn(), st.selected);
        return;
      }
      switch (key) {
        case 'Tab':
          return handled(), void run('add-child');
        case 'Enter':
          return handled(), void run('add-sibling');
        case 'Delete':
        case 'Backspace':
          return handled(), void run('delete');
        case 'F2':
        case ' ':
          return handled(), st.startEdit(st.selected);
        case 'Escape':
          handled();
          if (st.pendingRelation) return st.setPendingRelation(null);
          if (st.searchOpen) return st.setSearch(false);
          if (st.item) return useStore.setState({ item: null });
          if (st.selection.length > 1) return st.select(st.selected);
          if (st.focusId) return st.setFocus(null);
          return st.select(st.doc.rootId);
        case 'ArrowLeft':
        case 'ArrowRight':
        case 'ArrowUp':
        case 'ArrowDown': {
          handled();
          const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key];
          const next = spatialNeighbor(st.selected, dx, dy);
          if (next) st.select(next, e.shiftKey ? 'add' : 'replace');
          return;
        }
      }
      // Digitar uma letra começa a editar o tópico substituindo o texto.
      if (key.length === 1 && !e.altKey) {
        handled();
        st.startEdit(st.selected, key);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [run]);

  const t = doc.topics[selected];
  const total = Object.keys(doc.topics).length;

  const imageInputEl = (
    <input
      ref={imageInput}
      type="file"
      accept="image/png,image/jpeg,image/gif,image/webp"
      hidden
      onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        try {
          const image = await readImageFile(f);
          const st = useStore.getState();
          st.apply(ops.updateTopic(st.doc, st.selected, { image }), st.selected);
        } catch (err) {
          say((err as Error).message, true);
        }
      }}
    />
  );
  const toastEl = toast && (
    <div key={toast.id} className={`toast${toast.error ? ' error' : ''}${toastLeaving ? ' leaving' : ''}`} role="status">
      {toast.text}
    </div>
  );

  if (screen === 'home') {
    return (
      <>
        <Home onCreate={createFrom} onOpen={() => void openDialog()} onOpenRecent={(p) => void openRecent(p)} />
        {toastEl}
      </>
    );
  }

  const onMap = view === 'map';
  const mapTheme = docTheme(doc);
  return (
    <div
      className={`app${presenting ? ' presenting' : ''}${inspectorShown && inspectorOpen ? ' inspector-on' : ''}`}
      data-canvas={onMap ? (mapTheme.dark ? 'dark' : 'light') : undefined}
      style={{ ['--canvas' as string]: onMap ? mapTheme.canvas : 'var(--ui-bg-2)' }}
    >
      <header className="toolbar">
        <div className="tb-side">
          <button className="brand" title="Voltar ao início (Ctrl+Shift+H)" aria-label="Voltar ao início" onClick={() => void run('home')}>
            <Logo />
          </button>
          <div className="pill">
          <div className="menu-anchor">
            <button
              className={`tool with-text file-btn${menu === 'file' ? ' active' : ''}`}
              aria-haspopup="menu"
              aria-expanded={menu === 'file'}
              onClick={() => setMenu((m) => (m === 'file' ? null : 'file'))}
            >
              <span>Arquivo</span>
              <Icon name="chevron" size={14} />
            </button>
            {menu === 'file' && (
              <>
                <div className="menu-backdrop" onClick={() => setMenu(null)} />
                <div className="menu" role="menu">
                  <button role="menuitem" onClick={() => (setMenu(null), void run('new'))}>
                    <span><Icon name="new" size={16} /> Novo mapa</span> <small>Ctrl+N</small>
                  </button>
                  <button role="menuitem" onClick={() => (setMenu(null), void run('open'))}>
                    <span><Icon name="open" size={16} /> Abrir arquivo…</span> <small>Ctrl+O</small>
                  </button>
                  <hr />
                  <button role="menuitem" onClick={() => (setMenu(null), void run('save'))}>
                    <span><Icon name="save" size={16} /> Salvar</span> <small>Ctrl+S</small>
                  </button>
                  <button role="menuitem" onClick={() => (setMenu(null), void run('save-as'))}>
                    <span><Icon name="copy" size={16} /> Salvar uma cópia</span> <small>Ctrl+Shift+S</small>
                  </button>
                  <hr />
                  <button role="menuitem" onClick={() => (setMenu(null), void run('home'))}>
                    <span><Icon name="home" size={16} /> Todos os mapas</span> <small>Ctrl+Shift+H</small>
                  </button>
                </div>
              </>
            )}
          </div>
          <ToolButton icon="undo" label="Desfazer (Ctrl+Z)" onClick={() => void run('undo')} disabled={!canUndo} />
          <ToolButton icon="redo" label="Refazer (Ctrl+Y)" onClick={() => void run('redo')} disabled={!canRedo} />
          </div>
          <div className="doc-title" title={filePath ?? title}>
            <span>{title}</span>
            {dirty && <span className="dirty-dot" title="Alterações não salvas" aria-label="Alterações não salvas" />}
          </div>
        </div>

        <nav className="tb-center pill" aria-label="Inserir no mapa">
          <BigTool icon="sibling" text="Tópico" label="Tópico no mesmo nível (Enter)" onClick={() => void run('add-sibling')} disabled={!onMap || selected === focusId} />
          <BigTool icon="child" text="Subtópico" label="Subtópico (Tab)" onClick={() => void run('add-child')} disabled={!onMap} />
          <BigTool icon="relation" text="Relação" label="Relação: seta até outro tópico (Ctrl+L)" onClick={() => void run('add-relation')} disabled={!onMap} />
          <BigTool icon="summary" text="Resumo" label="Resumo dos tópicos selecionados (Ctrl+])" onClick={() => void run('add-summary')} disabled={!onMap || !t?.parent} />
          <BigTool icon="boundary" text="Limite" label="Limite em volta do ramo (Ctrl+B)" onClick={() => void run('add-boundary')} disabled={!onMap || selected === doc.rootId} />
          <div className="menu-anchor">
            <BigTool
              icon="insert"
              text="Inserir"
              label="Inserir tópico flutuante, link ou imagem"
              onClick={() => setMenu((m) => (m === 'insert' ? null : 'insert'))}
              active={menu === 'insert'}
              disabled={!onMap}
            />
            {menu === 'insert' && (
              <>
                <div className="menu-backdrop" onClick={() => setMenu(null)} />
                <div className="menu menu-center" role="menu">
                  <button role="menuitem" onClick={() => void run('add-floating')}>
                    <span><Icon name="floating" size={16} /> Tópico flutuante</span> <small>duplo clique no vazio</small>
                  </button>
                  <button role="menuitem" onClick={() => void run('edit-link')}>
                    <span><Icon name="link" size={16} /> Link</span> <small>Ctrl+K</small>
                  </button>
                  <button role="menuitem" onClick={() => void run('insert-image')}>
                    <span><Icon name="image" size={16} /> Imagem</span> <small>ou cole</small>
                  </button>
                  <hr />
                  <button
                    role="menuitem"
                    onClick={() => (setMenu(null), void run('delete'))}
                    disabled={!t?.parent && !useStore.getState().item && !ops.isFloating(doc, selected)}
                  >
                    <span><Icon name="trash" size={16} /> Excluir seleção</span> <small>Delete</small>
                  </button>
                </div>
              </>
            )}
          </div>
        </nav>

        <div className="tb-side tb-right">
          <div className="pill">
          <div className="segmented" role="tablist" aria-label="Visualização">
            <button role="tab" aria-selected={onMap} className={onMap ? 'active' : ''} onClick={() => useStore.getState().setView('map')} title="Mapa">
              <Icon name="mapview" size={16} />
            </button>
            <button role="tab" aria-selected={!onMap} className={!onMap ? 'active' : ''} onClick={() => useStore.getState().setView('outline')} title="Estrutura em lista (Ctrl+Shift+O)">
              <Icon name="outline" size={16} />
            </button>
          </div>
          <ToolButton icon="search" label="Buscar e substituir (Ctrl+F)" onClick={() => void run('find')} active={searchOpen} />
          <ToolButton icon="focus" label="Focar no ramo selecionado (Ctrl+Shift+F)" onClick={() => void run('toggle-focus')} active={!!focusId} disabled={!focusId && selected === doc.rootId} />
          </div>
          <div className="pill">
          <BigTool icon="present" text="Apresentar" label="Apresentar: só o mapa, em tela cheia (F5)" onClick={() => void run('present')} />
          <div className="menu-anchor">
            <BigTool
              icon="export"
              text="Exportar"
              label="Exportar como imagem, PDF, Markdown ou arquivo"
              onClick={() => setMenu((m) => (m === 'export' ? null : 'export'))}
              active={menu === 'export'}
              disabled={busy}
            />
            {menu === 'export' && (
              <>
                <div className="menu-backdrop" onClick={() => setMenu(null)} />
                <div className="menu menu-end" role="menu">
                  <button role="menuitem" onClick={() => void exportAs('png')}>
                    Imagem PNG <small>alta resolução</small>
                  </button>
                  <button role="menuitem" onClick={() => void exportAs('svg')}>
                    Imagem SVG <small>vetorial</small>
                  </button>
                  <button role="menuitem" onClick={() => void exportAs('pdf')}>
                    PDF <small>uma página</small>
                  </button>
                  <button role="menuitem" onClick={() => void exportAs('md')}>
                    Markdown <small>tópicos em texto</small>
                  </button>
                  <hr />
                  <button
                    role="menuitem"
                    onClick={() => {
                      setMenu(null);
                      const st = useStore.getState();
                      downloadMap(docTitle(st.filePath, st.doc.topics[st.doc.rootId].title), ops.serialize(st.doc));
                      say('Arquivo .smind baixado');
                    }}
                  >
                    Arquivo .smind <small>cópia para abrir depois</small>
                  </button>
                </div>
              </>
            )}
          </div>
          <BigTool icon="panel" text="Formato" label="Painel de formato (Ctrl+I)" onClick={() => void run('toggle-inspector')} active={inspectorOpen} />
          </div>
        </div>
      </header>
      <div className="top-blur" aria-hidden />
      <main className="workspace">
        <div className="stage">
          {onMap ? <Canvas apiRef={canvas} present={presenting} /> : <Outline />}
          {searchOpen && <SearchBar onReveal={(id) => setTimeout(() => canvas.current?.centerOn(id), 60)} />}
          {!presenting && (
            <div className="dock dock-start">
              <span className="dock-info">
                {total} tópicos{selection.length > 1 ? ` · ${selection.length} selecionados` : ''}
              </span>
              <div className="menu-anchor">
                <button
                  className={`dock-btn${menu === 'keys' ? ' active' : ''}`}
                  title="Atalhos de teclado"
                  aria-label="Atalhos de teclado"
                  aria-expanded={menu === 'keys'}
                  onClick={() => setMenu((m) => (m === 'keys' ? null : 'keys'))}
                >
                  <Icon name="keyboard" size={16} />
                </button>
                {menu === 'keys' && (
                  <>
                    <div className="menu-backdrop" onClick={() => setMenu(null)} />
                    <div className="menu menu-up keys-sheet" role="dialog" aria-label="Atalhos de teclado">
                      {(onMap ? MAP_KEYS : OUTLINE_KEYS).map(([k, v]) => (
                        <div key={k} className="keys-row">
                          <span>{v}</span>
                          <kbd>{k}</kbd>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
        {inspectorShown && <Inspector closing={!inspectorOpen} opening={inspectorSlide} onInsertImage={() => imageInput.current?.click()} />}
      </main>
      {imageInputEl}
      {toastEl}
    </div>
  );
}

function reducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

const MAP_KEYS: [string, string][] = [
  ['Tab', 'Subtópico'],
  ['Enter', 'Tópico no mesmo nível'],
  ['Espaço ou F2', 'Editar o texto'],
  ['Delete', 'Excluir'],
  ['Ctrl+/', 'Recolher ou expandir'],
  ['Alt+setas', 'Reorganizar'],
  ['Ctrl+clique', 'Selecionar vários'],
  ['Duplo clique no vazio', 'Tópico flutuante'],
  ['Ctrl+roda', 'Zoom'],
  ['Ctrl+0', 'Ajustar à tela'],
  ['F5', 'Apresentar'],
];
const OUTLINE_KEYS: [string, string][] = [
  ['Enter', 'Novo tópico'],
  ['Tab', 'Recuar'],
  ['Shift+Tab', 'Avançar'],
  ['Alt+↑ ↓', 'Reordenar'],
  ['Backspace na linha vazia', 'Excluir'],
];

/** Ação principal da barra: ícone com o nome embaixo. */
function BigTool(props: { icon: Parameters<typeof Icon>[0]['name']; label: string; text: string; onClick(): void; disabled?: boolean; active?: boolean }) {
  return (
    <button
      className={`big-tool${props.active ? ' active' : ''}`}
      title={props.label}
      aria-label={props.label}
      onClick={props.onClick}
      disabled={props.disabled}
    >
      <Icon name={props.icon} size={19} />
      <span>{props.text}</span>
    </button>
  );
}

function ToolButton(props: { icon: Parameters<typeof Icon>[0]['name']; label: string; text?: string; onClick(): void; disabled?: boolean; active?: boolean }) {
  return (
    <button
      className={`tool${props.text ? ' with-text' : ''}${props.active ? ' active' : ''}`}
      title={props.label}
      aria-label={props.label}
      onClick={props.onClick}
      disabled={props.disabled}
    >
      <Icon name={props.icon} />
      {props.text && <span>{props.text}</span>}
    </button>
  );
}
