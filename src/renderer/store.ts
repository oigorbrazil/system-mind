import { create } from 'zustand';
import * as ops from './model/doc';
import type { ItemKind, MindDoc } from './model/types';

const HISTORY_LIMIT = 200;

export type SelectMode = 'replace' | 'toggle' | 'add';
export type InspectorTab = 'style' | 'content' | 'map' | 'markers' | 'note';

interface State {
  doc: MindDoc;
  past: MindDoc[];
  future: MindDoc[];
  /** Tópico principal da seleção (alvo de teclado, edição e painel). */
  selected: string;
  /** Todos os tópicos selecionados, incluindo `selected`. */
  selection: string[];
  /** Relação, limite ou resumo selecionado (exclusivo com a seleção de tópicos no painel). */
  item: { kind: ItemKind; id: string } | null;
  editing: string | null;
  /** Ao entrar em edição digitando, o texto começa com esta tecla em vez do título. */
  editSeed: string | null;
  filePath: string | null;
  savedDoc: MindDoc;
  inspectorOpen: boolean;
  screen: 'home' | 'editor';
  view: 'map' | 'outline';
  /** Ramo em foco: só ele aparece no mapa. */
  focusId: string | null;
  /** Origem de uma relação esperando o clique no tópico de destino. */
  pendingRelation: string | null;
  /** Modo apresentação: só o mapa, em tela cheia. */
  presenting: boolean;
  searchOpen: boolean;
  searchQuery: string;
  inspectorTab: InspectorTab;
  /** Muda a cada pedido para focar o campo de link no painel. */
  linkFocus: number;

  /** Aplica uma alteração registrando no histórico. */
  apply(next: MindDoc, select?: string | string[]): void;
  undo(): void;
  redo(): void;
  select(id: string, mode?: SelectMode): void;
  selectItem(kind: ItemKind, id: string): void;
  startEdit(id: string, seed?: string | null): void;
  stopEdit(): void;
  load(doc: MindDoc, path: string | null): void;
  markSaved(path: string): void;
  toggleInspector(): void;
  goHome(): void;
  setView(view: 'map' | 'outline'): void;
  setFocus(id: string | null): void;
  setPendingRelation(id: string | null): void;
  setPresenting(on: boolean): void;
  setSearch(open: boolean, query?: string): void;
  setInspectorTab(tab: InspectorTab): void;
  focusLinkField(): void;
}

function fresh(doc: MindDoc) {
  return {
    doc,
    past: [],
    future: [],
    selected: doc.rootId,
    selection: [doc.rootId],
    item: null,
    editing: null,
    editSeed: null,
    savedDoc: doc,
    focusId: null,
    pendingRelation: null,
    presenting: false,
    searchOpen: false,
    searchQuery: '',
  };
}

/** Mantém a seleção só com tópicos que existem no documento. */
function keepSelection(doc: MindDoc, selected: string, selection: string[], before?: MindDoc) {
  let sel = doc.topics[selected] ? selected : doc.rootId;
  if (!doc.topics[selected] && before?.topics[selected]) {
    // O tópico deixou de existir: vai para o irmão anterior, o seguinte ou o pai.
    const parent = before.topics[selected].parent;
    const sibs = parent ? before.topics[parent].children : [];
    const i = sibs.indexOf(selected);
    const near = [sibs[i - 1], sibs[i + 1], parent].find((id) => id && doc.topics[id]);
    if (near) sel = near;
  }
  const list = selection.filter((id) => doc.topics[id]);
  return { selected: sel, selection: list.includes(sel) ? list : [sel] };
}

export const useStore = create<State>((set, get) => ({
  ...fresh(ops.createDoc()),
  filePath: null,
  inspectorOpen: true,
  screen: 'home',
  view: 'map',
  inspectorTab: 'style',
  linkFocus: 0,

  apply(next, select) {
    const { doc, past } = get();
    if (next === doc) return;
    let selection = get().selection;
    let selected = get().selected;
    if (Array.isArray(select) && select.length) {
      selection = select;
      selected = select[select.length - 1];
    } else if (typeof select === 'string') {
      selection = [select];
      selected = select;
    }
    const item = get().item && ops.getItem(next, get().item!.kind, get().item!.id) ? get().item : null;
    const focusId = get().focusId && next.topics[get().focusId!] ? get().focusId : null;
    set({ doc: next, past: [...past, doc].slice(-HISTORY_LIMIT), future: [], item, focusId, ...keepSelection(next, selected, selection) });
  },
  undo() {
    const { past, doc, future, selected, selection } = get();
    if (!past.length) return;
    const prev = past[past.length - 1];
    set({ doc: prev, past: past.slice(0, -1), future: [doc, ...future], editing: null, item: null, ...keepSelection(prev, selected, selection, doc) });
  },
  redo() {
    const { past, doc, future, selected, selection } = get();
    if (!future.length) return;
    const next = future[0];
    set({ doc: next, past: [...past, doc], future: future.slice(1), editing: null, item: null, ...keepSelection(next, selected, selection, doc) });
  },
  select(id, mode = 'replace') {
    if (!get().doc.topics[id]) return;
    const { selection } = get();
    if (mode === 'replace') return set({ selected: id, selection: [id], item: null });
    if (mode === 'add') return set({ selected: id, selection: selection.includes(id) ? selection : [...selection, id], item: null });
    // toggle
    if (selection.includes(id) && selection.length > 1) {
      const rest = selection.filter((s) => s !== id);
      return set({ selection: rest, selected: rest[rest.length - 1], item: null });
    }
    set({ selected: id, selection: selection.includes(id) ? selection : [...selection, id], item: null });
  },
  selectItem(kind, id) {
    if (ops.getItem(get().doc, kind, id)) set({ item: { kind, id } });
  },
  startEdit(id, seed = null) {
    if (get().doc.topics[id]) set({ selected: id, selection: [id], item: null, editing: id, editSeed: seed });
  },
  stopEdit() {
    set({ editing: null, editSeed: null });
  },
  load(doc, path) {
    set({ ...fresh(doc), filePath: path, screen: 'editor' });
  },
  markSaved(path) {
    set({ filePath: path, savedDoc: get().doc });
  },
  toggleInspector() {
    set({ inspectorOpen: !get().inspectorOpen });
  },
  goHome() {
    // Descarta o mapa aberto: quem chama confirma antes se houver alterações.
    set({ ...fresh(ops.createDoc()), filePath: null, screen: 'home', view: 'map' });
  },
  setView(view) {
    set({ view, editing: null, pendingRelation: null });
  },
  setFocus(id) {
    const { doc } = get();
    if (id && (!doc.topics[id] || id === doc.rootId)) id = null;
    set({ focusId: id, pendingRelation: null, ...(id ? { selected: id, selection: [id] } : {}) });
  },
  setPendingRelation(id) {
    set({ pendingRelation: id });
  },
  setPresenting(on) {
    if (!on) return set({ presenting: false });
    // Ao entrar: o mapa inteiro, sem edição, foco, busca ou relação pendente.
    set({ presenting: true, editing: null, editSeed: null, focusId: null, pendingRelation: null, searchOpen: false, view: 'map', item: null });
  },
  setInspectorTab(tab) {
    set({ inspectorTab: tab });
  },
  focusLinkField() {
    set({ inspectorOpen: true, inspectorTab: 'content', item: null, linkFocus: get().linkFocus + 1 });
  },
  setSearch(open, query) {
    set({ searchOpen: open, ...(query !== undefined ? { searchQuery: query } : {}), ...(open ? {} : { searchQuery: '' }) });
  },
}));

export const isDirty = (s: Pick<State, 'doc' | 'savedDoc'>) => s.doc !== s.savedDoc;
