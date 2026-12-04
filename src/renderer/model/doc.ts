import type { Boundary, ItemKind, LayoutKind, MindDoc, Relation, Summary, Topic, TopicImage, TopicStyle, MapCustom } from './types';

// Operações puras: cada uma devolve um novo documento e nunca altera o anterior,
// o que permite desfazer/refazer guardando referências.

let counter = 0;
export function newId(prefix = 't'): string {
  counter = (counter + 1) % 1_000_000;
  return `${prefix}${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function createDoc(title = 'Tema central'): MindDoc {
  const rootId = newId();
  const topics: Record<string, Topic> = {
    [rootId]: { id: rootId, title, parent: null, children: [] },
  };
  const doc: MindDoc = { format: 'system-mind', version: 1, rootId, topics, layout: 'map', themeId: 'aurora' };
  let d = doc;
  for (let i = 1; i <= 4; i++) d = addChild(d, rootId, `Tópico principal ${i}`).doc;
  return d;
}

function withTopics(doc: MindDoc, changes: Record<string, Topic | undefined>): MindDoc {
  const topics = { ...doc.topics };
  for (const [id, t] of Object.entries(changes)) {
    if (t) topics[id] = t;
    else delete topics[id];
  }
  return { ...doc, topics };
}

export const isFloating = (doc: MindDoc, id: string) => !!doc.floating && id in doc.floating;

/** Raiz da árvore a que o tópico pertence (tema central ou um tópico flutuante). */
export function treeRootOf(doc: MindDoc, id: string): string {
  let cur = doc.topics[id];
  while (cur?.parent) cur = doc.topics[cur.parent];
  return cur?.id ?? doc.rootId;
}

export function depthOf(doc: MindDoc, id: string): number {
  let d = 0;
  let cur = doc.topics[id];
  while (cur && cur.parent) {
    d++;
    cur = doc.topics[cur.parent];
  }
  // tópicos flutuantes se comportam como tópicos principais
  return cur && cur.id !== doc.rootId ? d + 1 : d;
}

export function isDescendant(doc: MindDoc, id: string, ancestorId: string): boolean {
  let cur: Topic | undefined = doc.topics[id];
  while (cur) {
    if (cur.id === ancestorId) return true;
    cur = cur.parent ? doc.topics[cur.parent] : undefined;
  }
  return false;
}

export function defaultTitle(doc: MindDoc, parentId: string): string {
  return depthOf(doc, parentId) === 0 ? 'Tópico principal' : 'Subtópico';
}

export function addChild(doc: MindDoc, parentId: string, title?: string, index?: number): { doc: MindDoc; id: string } {
  const parent = doc.topics[parentId];
  if (!parent) throw new Error(`Tópico inexistente: ${parentId}`);
  const id = newId();
  const children = [...parent.children];
  children.splice(index ?? children.length, 0, id);
  const topic: Topic = { id, title: title ?? defaultTitle(doc, parentId), parent: parentId, children: [] };
  return { doc: withTopics(doc, { [id]: topic, [parentId]: { ...parent, children, collapsed: false } }), id };
}

export function addSibling(doc: MindDoc, id: string, before = false): { doc: MindDoc; id: string } {
  const topic = doc.topics[id];
  if (!topic) throw new Error(`Tópico inexistente: ${id}`);
  if (!topic.parent) return addChild(doc, id);
  const parent = doc.topics[topic.parent];
  const index = parent.children.indexOf(id) + (before ? 0 : 1);
  return addChild(doc, parent.id, undefined, index);
}

/** Remove relações, limites e resumos que apontam para tópicos que não existem mais. */
export function prune(doc: MindDoc): MindDoc {
  const has = (id: string) => !!doc.topics[id];
  const relations = doc.relations?.filter((r) => has(r.from) && has(r.to) && r.from !== r.to);
  const boundaries = doc.boundaries?.filter((b) => has(b.topicId) && b.topicId !== doc.rootId);
  const summaries = doc.summaries?.filter((s) => {
    const a = doc.topics[s.from];
    const b = doc.topics[s.to];
    return !!a && !!b && !!a.parent && a.parent === b.parent;
  });
  const floating = doc.floating && Object.fromEntries(Object.entries(doc.floating).filter(([id]) => has(id) && !doc.topics[id].parent));
  const same =
    relations?.length === doc.relations?.length &&
    boundaries?.length === doc.boundaries?.length &&
    summaries?.length === doc.summaries?.length &&
    Object.keys(floating ?? {}).length === Object.keys(doc.floating ?? {}).length;
  return same ? doc : { ...doc, relations, boundaries, summaries, floating };
}

export function removeTopic(doc: MindDoc, id: string): MindDoc {
  const topic = doc.topics[id];
  if (!topic || id === doc.rootId) return doc; // o tema central não pode ser removido
  const changes: Record<string, Topic | undefined> = {};
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop()!;
    changes[cur] = undefined;
    stack.push(...doc.topics[cur].children);
  }
  if (topic.parent) {
    const parent = doc.topics[topic.parent];
    changes[parent.id] = { ...parent, children: parent.children.filter((c) => c !== id) };
  }
  return prune(withTopics(doc, changes));
}

export function removeTopics(doc: MindDoc, ids: string[]): MindDoc {
  let d = doc;
  for (const id of ids) if (d.topics[id]) d = removeTopic(d, id);
  return d;
}

export function updateTopic(doc: MindDoc, id: string, patch: Partial<Omit<Topic, 'id' | 'parent' | 'children'>>): MindDoc {
  const topic = doc.topics[id];
  if (!topic) return doc;
  const next = { ...topic, ...patch };
  for (const k of Object.keys(patch) as (keyof Topic)[]) if (next[k] === undefined) delete next[k];
  return withTopics(doc, { [id]: next });
}

export function setTitle(doc: MindDoc, id: string, title: string): MindDoc {
  return updateTopic(doc, id, { title });
}

export function setStyle(doc: MindDoc, ids: string[], patch: Partial<TopicStyle>): MindDoc {
  const changes: Record<string, Topic> = {};
  for (const id of ids) {
    const t = doc.topics[id];
    if (!t) continue;
    const style: TopicStyle = { ...t.style, ...patch };
    for (const k of Object.keys(style) as (keyof TopicStyle)[]) if (style[k] === undefined) delete style[k];
    changes[id] = { ...t, style };
  }
  return withTopics(doc, changes);
}

export function clearStyle(doc: MindDoc, ids: string[]): MindDoc {
  const changes: Record<string, Topic> = {};
  for (const id of ids) if (doc.topics[id]) changes[id] = { ...doc.topics[id], style: undefined };
  return withTopics(doc, changes);
}

/** Marcadores do mesmo grupo (ex.: prioridade) são exclusivos entre si. */
export function toggleMarker(doc: MindDoc, id: string, marker: string): MindDoc {
  const t = doc.topics[id];
  if (!t) return doc;
  const group = marker.split(':')[0];
  const current = t.markers ?? [];
  const has = current.includes(marker);
  const others = current.filter((m) => m.split(':')[0] !== group);
  return updateTopic(doc, id, { markers: has ? others : [...others, marker] });
}

export function toggleCollapse(doc: MindDoc, id: string, value?: boolean): MindDoc {
  const t = doc.topics[id];
  if (!t || t.children.length === 0 || id === doc.rootId) return doc;
  return updateTopic(doc, id, { collapsed: value ?? !t.collapsed });
}

/** Expande os ancestrais recolhidos para que o tópico fique visível. */
export function reveal(doc: MindDoc, id: string): MindDoc {
  let d = doc;
  let cur = doc.topics[id]?.parent;
  while (cur) {
    if (d.topics[cur].collapsed) d = updateTopic(d, cur, { collapsed: false });
    cur = d.topics[cur].parent;
  }
  return d;
}

/** Move `id` para ser filho de `newParentId` na posição `index` (ao final se omitida). */
export function moveTopic(doc: MindDoc, id: string, newParentId: string, index?: number): MindDoc {
  const topic = doc.topics[id];
  const newParent = doc.topics[newParentId];
  if (!topic || id === doc.rootId || !newParent) return doc;
  if (isDescendant(doc, newParentId, id)) return doc; // não pode virar filho de si mesmo
  const changes: Record<string, Topic> = {};
  let d = doc;
  if (!topic.parent) {
    // tópico flutuante sendo encaixado na árvore
    const floating = { ...doc.floating };
    delete floating[id];
    d = { ...doc, floating };
    const newChildren = [...newParent.children];
    newChildren.splice(Math.max(0, Math.min(index ?? newChildren.length, newChildren.length)), 0, id);
    changes[newParentId] = { ...newParent, children: newChildren, collapsed: false };
    changes[id] = { ...topic, parent: newParentId };
    return prune(withTopics(d, changes));
  }
  const oldParent = doc.topics[topic.parent];
  const oldIndex = oldParent.children.indexOf(id);
  const oldChildren = oldParent.children.filter((c) => c !== id);
  let target = index ?? (oldParent.id === newParentId ? oldChildren.length : newParent.children.length);
  if (oldParent.id === newParentId) {
    if (index !== undefined && index > oldIndex) target = index - 1;
    target = Math.max(0, Math.min(target, oldChildren.length));
    oldChildren.splice(target, 0, id);
    changes[oldParent.id] = { ...oldParent, children: oldChildren };
  } else {
    const newChildren = [...newParent.children];
    newChildren.splice(Math.max(0, Math.min(target, newChildren.length)), 0, id);
    changes[oldParent.id] = { ...oldParent, children: oldChildren };
    changes[newParentId] = { ...newParent, children: newChildren, collapsed: false };
  }
  changes[id] = { ...topic, parent: newParentId };
  return prune(withTopics(d, changes));
}

/** Sobe (-1) ou desce (+1) o tópico entre os irmãos. */
export function shiftTopic(doc: MindDoc, id: string, delta: -1 | 1): MindDoc {
  const t = doc.topics[id];
  if (!t?.parent) return doc;
  const siblings = doc.topics[t.parent].children;
  const i = siblings.indexOf(id);
  const j = i + delta;
  if (j < 0 || j >= siblings.length) return doc;
  return moveTopic(doc, id, t.parent, delta > 0 ? j + 1 : j);
}

/** Transforma o tópico em filho do irmão anterior. */
export function indentTopic(doc: MindDoc, id: string): MindDoc {
  const t = doc.topics[id];
  if (!t?.parent) return doc;
  const siblings = doc.topics[t.parent].children;
  const i = siblings.indexOf(id);
  if (i <= 0) return doc;
  return moveTopic(doc, id, siblings[i - 1]);
}

/** Leva o tópico para o nível do pai, logo depois dele. */
export function outdentTopic(doc: MindDoc, id: string): MindDoc {
  const t = doc.topics[id];
  if (!t?.parent) return doc;
  const parent = doc.topics[t.parent];
  if (!parent.parent) return doc;
  const grand = doc.topics[parent.parent];
  return moveTopic(doc, id, grand.id, grand.children.indexOf(parent.id) + 1);
}

export function setLayout(doc: MindDoc, layout: LayoutKind): MindDoc {
  return { ...doc, layout };
}

export function setTheme(doc: MindDoc, themeId: string): MindDoc {
  // Um tema é um visual completo: escolher outro descarta a personalização de cores.
  const { custom: _custom, ...rest } = doc;
  return { ...rest, themeId };
}

/** Altera a personalização do mapa; valores undefined voltam ao tema. */
export function setCustom(doc: MindDoc, patch: Partial<MapCustom>): MindDoc {
  const next: MapCustom = { ...doc.custom, ...patch };
  for (const k of Object.keys(next) as (keyof MapCustom)[]) if (next[k] === undefined || (k === 'grid' && next.grid === true)) delete next[k];
  const { custom: _custom, ...rest } = doc;
  return Object.keys(next).length ? { ...rest, custom: next } : rest;
}

// ---------- tópicos flutuantes ----------

export function addFloating(doc: MindDoc, x: number, y: number, title = 'Tópico flutuante'): { doc: MindDoc; id: string } {
  const id = newId();
  const topic: Topic = { id, title, parent: null, children: [] };
  return { doc: { ...withTopics(doc, { [id]: topic }), floating: { ...doc.floating, [id]: { x: Math.round(x), y: Math.round(y) } } }, id };
}

export function moveFloating(doc: MindDoc, id: string, x: number, y: number): MindDoc {
  if (!isFloating(doc, id)) return doc;
  return { ...doc, floating: { ...doc.floating, [id]: { x: Math.round(x), y: Math.round(y) } } };
}

/** Solta um tópico da árvore e o deixa flutuando na posição dada. */
export function detachToFloating(doc: MindDoc, id: string, x: number, y: number): MindDoc {
  const t = doc.topics[id];
  if (!t?.parent) return isFloating(doc, id) ? moveFloating(doc, id, x, y) : doc;
  const parent = doc.topics[t.parent];
  const d = withTopics(doc, {
    [parent.id]: { ...parent, children: parent.children.filter((c) => c !== id) },
    [id]: { ...t, parent: null },
  });
  return prune({ ...d, floating: { ...doc.floating, [id]: { x: Math.round(x), y: Math.round(y) } } });
}

// ---------- relações, limites e resumos ----------

export function addRelation(doc: MindDoc, from: string, to: string): { doc: MindDoc; id: string } | null {
  if (from === to || !doc.topics[from] || !doc.topics[to]) return null;
  const id = newId('r');
  const rel: Relation = { id, from, to, label: '' };
  return { doc: { ...doc, relations: [...(doc.relations ?? []), rel] }, id };
}

export function addBoundary(doc: MindDoc, topicId: string): { doc: MindDoc; id: string } | null {
  if (!doc.topics[topicId] || topicId === doc.rootId) return null;
  const existing = doc.boundaries?.find((b) => b.topicId === topicId);
  if (existing) return { doc, id: existing.id };
  const id = newId('b');
  return { doc: { ...doc, boundaries: [...(doc.boundaries ?? []), { id, topicId, label: '' }] }, id };
}

/** Resume os tópicos irmãos selecionados (do primeiro ao último na ordem do pai). */
export function addSummary(doc: MindDoc, ids: string[]): { doc: MindDoc; id: string } | null {
  const topics = ids.map((i) => doc.topics[i]).filter(Boolean);
  if (!topics.length || !topics[0].parent) return null;
  const parentId = topics[0].parent;
  if (topics.some((t) => t.parent !== parentId)) return null;
  const order = doc.topics[parentId].children;
  const sorted = [...topics].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  const id = newId('s');
  const s: Summary = { id, from: sorted[0].id, to: sorted[sorted.length - 1].id, label: 'Resumo' };
  return { doc: { ...doc, summaries: [...(doc.summaries ?? []), s] }, id };
}

type ItemOf<K extends ItemKind> = K extends 'relation' ? Relation : K extends 'boundary' ? Boundary : Summary;
const listKey = { relation: 'relations', boundary: 'boundaries', summary: 'summaries' } as const;

export function getItem<K extends ItemKind>(doc: MindDoc, kind: K, id: string): ItemOf<K> | undefined {
  return (doc[listKey[kind]] as ItemOf<K>[] | undefined)?.find((i) => i.id === id);
}

export function updateItem<K extends ItemKind>(doc: MindDoc, kind: K, id: string, patch: Partial<ItemOf<K>>): MindDoc {
  const list = doc[listKey[kind]] as ItemOf<K>[] | undefined;
  if (!list?.some((i) => i.id === id)) return doc;
  return { ...doc, [listKey[kind]]: list.map((i) => (i.id === id ? { ...i, ...patch } : i)) };
}

export function removeItem(doc: MindDoc, kind: ItemKind, id: string): MindDoc {
  const list = doc[listKey[kind]] as { id: string }[] | undefined;
  if (!list?.some((i) => i.id === id)) return doc;
  return { ...doc, [listKey[kind]]: list.filter((i) => i.id !== id) };
}

// ---------- link, rótulos e imagem ----------

/** Aceita http(s), mailto e endereços sem esquema (vira https). Devolve null se inválido. */
export function normalizeLink(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? `mailto:${s}` : `https://${s}`;
  try {
    const u = new URL(withScheme);
    if (u.protocol === 'mailto:') return u.href;
    if ((u.protocol === 'http:' || u.protocol === 'https:') && u.hostname.includes('.')) return u.href;
  } catch {
    /* inválido */
  }
  return null;
}

export function setLabels(doc: MindDoc, id: string, labels: string[]): MindDoc {
  const clean = [...new Set(labels.map((l) => l.trim().slice(0, 40)).filter(Boolean))].slice(0, 12);
  return updateTopic(doc, id, { labels: clean.length ? clean : undefined });
}

const IMAGE_RE = /^data:image\/(png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i;
export const isValidImage = (img: unknown): img is TopicImage =>
  !!img &&
  typeof img === 'object' &&
  typeof (img as TopicImage).src === 'string' &&
  IMAGE_RE.test((img as TopicImage).src) &&
  Number.isFinite((img as TopicImage).w) &&
  Number.isFinite((img as TopicImage).h) &&
  (img as TopicImage).w > 0 &&
  (img as TopicImage).h > 0;

// ---------- consultas ----------

/** Tópicos visíveis (respeitando os recolhidos), em pré-ordem: árvore principal e depois os flutuantes. */
export function visibleTopics(doc: MindDoc): string[] {
  const out: string[] = [];
  const walk = (id: string) => {
    out.push(id);
    const t = doc.topics[id];
    if (!t.collapsed) t.children.forEach(walk);
  };
  walk(doc.rootId);
  for (const id of Object.keys(doc.floating ?? {})) if (doc.topics[id]) walk(id);
  return out;
}

/** Todos os tópicos em pré-ordem, inclusive os recolhidos. */
export function allTopics(doc: MindDoc): string[] {
  const out: string[] = [];
  const walk = (id: string) => {
    out.push(id);
    doc.topics[id].children.forEach(walk);
  };
  walk(doc.rootId);
  for (const id of Object.keys(doc.floating ?? {})) if (doc.topics[id]) walk(id);
  return out;
}

export function countDescendants(doc: MindDoc, id: string): number {
  let n = 0;
  const stack = [...doc.topics[id].children];
  while (stack.length) {
    const c = stack.pop()!;
    n++;
    stack.push(...doc.topics[c].children);
  }
  return n;
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Busca sem diferenciar maiúsculas nem acentos, em títulos, notas, rótulos e links. */
export function searchTopics(doc: MindDoc, query: string): string[] {
  const q = fold(query.trim());
  if (!q) return [];
  return allTopics(doc).filter((id) => {
    const t = doc.topics[id];
    return [t.title, t.note ?? '', ...(t.labels ?? []), t.link ?? ''].some((s) => fold(s).includes(q));
  });
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Substitui o termo nos títulos dos tópicos dados (sem diferenciar maiúsculas). */
export function replaceInTitles(doc: MindDoc, ids: string[], query: string, replacement: string): { doc: MindDoc; count: number } {
  const q = query.trim();
  if (!q) return { doc, count: 0 };
  const re = new RegExp(escapeRe(q), 'gi');
  let d = doc;
  let count = 0;
  for (const id of ids) {
    const t = d.topics[id];
    if (!t) continue;
    const matches = t.title.match(re)?.length ?? 0;
    if (!matches) continue;
    count += matches;
    d = setTitle(d, id, t.title.replace(re, () => replacement));
  }
  return { doc: d, count };
}

// ---------- área de transferência ----------

export interface Clip {
  format: 'system-mind-clip';
  roots: string[];
  topics: Record<string, Topic>;
}

/** Mantém só os tópicos mais altos da seleção (um subtópico já vem junto com o pai). */
export function topLevel(doc: MindDoc, ids: string[]): string[] {
  const set = new Set(ids.filter((id) => doc.topics[id]));
  return [...set].filter((id) => {
    let cur = doc.topics[id].parent;
    while (cur) {
      if (set.has(cur)) return false;
      cur = doc.topics[cur].parent;
    }
    return true;
  });
}

export function copySubtrees(doc: MindDoc, ids: string[]): Clip {
  const roots = topLevel(doc, ids).filter((id) => id !== doc.rootId || ids.length === 1);
  const topics: Record<string, Topic> = {};
  const stack = [...roots];
  while (stack.length) {
    const id = stack.pop()!;
    topics[id] = doc.topics[id];
    stack.push(...doc.topics[id].children);
  }
  return { format: 'system-mind-clip', roots, topics };
}

/** Cola os tópicos (com ids novos) como filhos de `parentId`, a partir de `index`. */
export function pasteClip(doc: MindDoc, parentId: string, clip: Clip, index?: number): { doc: MindDoc; ids: string[] } {
  const parent = doc.topics[parentId];
  if (!parent || !clip.roots.length) return { doc, ids: [] };
  const changes: Record<string, Topic> = {};
  const map = new Map<string, string>();
  const clone = (oldId: string, newParent: string): string => {
    const src = clip.topics[oldId];
    const id = newId();
    map.set(oldId, id);
    const children = (src?.children ?? []).filter((c) => clip.topics[c]).map((c) => clone(c, id));
    changes[id] = { ...src, id, parent: newParent, children, collapsed: src?.collapsed && children.length > 0 ? true : undefined };
    if (!changes[id].collapsed) delete changes[id].collapsed;
    return id;
  };
  const ids = clip.roots.filter((r) => clip.topics[r]).map((r) => clone(r, parentId));
  const children = [...parent.children];
  children.splice(index ?? children.length, 0, ...ids);
  changes[parentId] = { ...parent, children, collapsed: false };
  return { doc: withTopics(doc, changes), ids };
}

export function duplicateTopics(doc: MindDoc, ids: string[]): { doc: MindDoc; ids: string[] } {
  let d = doc;
  const out: string[] = [];
  for (const id of topLevel(doc, ids)) {
    const t = d.topics[id];
    if (!t?.parent) continue;
    const r = pasteClip(d, t.parent, copySubtrees(d, [id]), d.topics[t.parent].children.indexOf(id) + 1);
    d = r.doc;
    out.push(...r.ids);
  }
  return { doc: d, ids: out };
}

/** Texto com recuo (tabs, espaços, "-" ou "*") vira uma lista de árvores. */
export function clipFromText(text: string): Clip | null {
  const lines = text
    .replace(/\r/g, '')
    .split('\n')
    .filter((l) => l.trim());
  if (!lines.length || lines.length > 2000) return null;
  const topics: Record<string, Topic> = {};
  const roots: string[] = [];
  const stack: { indent: number; id: string }[] = [];
  for (const line of lines) {
    const m = /^([ \t]*)(?:[-*+•]\s+|\d+[.)]\s+|#{1,6}\s+)?(.*)$/.exec(line)!;
    const indent = m[1].replace(/\t/g, '    ').length + (/^#{1,6}\s/.test(line.trim()) ? 0 : 0);
    const title = m[2].trim().slice(0, 500);
    while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
    const id = newId();
    const parent = stack[stack.length - 1]?.id ?? null;
    topics[id] = { id, title, parent, children: [] };
    if (parent) topics[parent].children.push(id);
    else roots.push(id);
    stack.push({ indent, id });
  }
  return { format: 'system-mind-clip', roots, topics };
}

/** Texto com recuo de dois espaços por nível, para colar em outros programas. */
export function clipToText(clip: Clip): string {
  const out: string[] = [];
  const walk = (id: string, level: number) => {
    const t = clip.topics[id];
    out.push(`${'  '.repeat(level)}${t.title.replace(/\s*\n\s*/g, ' ')}`);
    t.children.forEach((c) => clip.topics[c] && walk(c, level + 1));
  };
  clip.roots.forEach((r) => walk(r, 0));
  return out.join('\n');
}

export function isClip(v: unknown): v is Clip {
  const c = v as Clip;
  return !!c && c.format === 'system-mind-clip' && Array.isArray(c.roots) && !!c.topics && typeof c.topics === 'object';
}

// ---------- serialização ----------

export function serialize(doc: MindDoc): string {
  return JSON.stringify(doc, null, 2);
}

const LAYOUTS: LayoutKind[] = ['map', 'logic-right', 'logic-left', 'org', 'tree', 'bracket'];
const str = (v: unknown, max = 2000) => (typeof v === 'string' ? v.slice(0, max) : undefined);

export function parse(text: string): MindDoc {
  // Editores do Windows costumam gravar UTF-8 com BOM; JSON.parse não aceita esse prefixo.
  const raw = JSON.parse(text.replace(/^﻿/, '')) as Partial<MindDoc>;
  if (raw.format !== 'system-mind' || raw.version !== 1) throw new Error('Arquivo não é um mapa do System Mind (versão 1).');
  if (!raw.topics || typeof raw.rootId !== 'string' || !raw.topics[raw.rootId]) throw new Error('Mapa sem tema central.');
  // Valida a árvore: todo filho existe, aponta para o pai certo e não há ciclos.
  const seen = new Set<string>();
  const walk = (id: string, parent: string | null) => {
    const t = raw.topics![id];
    if (!t || seen.has(id)) throw new Error('Estrutura de tópicos inválida.');
    seen.add(id);
    if (t.id !== id || t.parent !== parent || !Array.isArray(t.children) || typeof t.title !== 'string') {
      throw new Error('Estrutura de tópicos inválida.');
    }
    t.children.forEach((c) => walk(c, id));
  };
  walk(raw.rootId, null);
  const floating: Record<string, { x: number; y: number }> = {};
  if (raw.floating && typeof raw.floating === 'object') {
    for (const [id, pos] of Object.entries(raw.floating)) {
      if (seen.has(id) || !raw.topics[id] || !pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) continue;
      walk(id, null);
      floating[id] = { x: pos.x, y: pos.y };
    }
  }
  const topics: Record<string, Topic> = {};
  for (const id of seen) {
    const t = { ...raw.topics[id] };
    const link = t.link !== undefined ? normalizeLink(String(t.link)) : null;
    if (link) t.link = link;
    else delete t.link;
    if (Array.isArray(t.labels)) t.labels = t.labels.filter((l) => typeof l === 'string').map((l) => l.slice(0, 40)).slice(0, 12);
    else delete t.labels;
    if (!isValidImage(t.image)) delete t.image;
    topics[id] = t;
  }
  const relations = Array.isArray(raw.relations)
    ? raw.relations
        .filter((r) => r && typeof r.id === 'string' && typeof r.from === 'string' && typeof r.to === 'string')
        .map((r) => ({ id: r.id, from: r.from, to: r.to, label: str(r.label, 200) ?? '', ...(Number.isFinite(r.bend) ? { bend: Math.max(-1, Math.min(1, r.bend!)) } : {}) }))
    : undefined;
  const boundaries = Array.isArray(raw.boundaries)
    ? raw.boundaries.filter((b) => b && typeof b.id === 'string' && typeof b.topicId === 'string').map((b) => ({ id: b.id, topicId: b.topicId, label: str(b.label, 200) ?? '' }))
    : undefined;
  const summaries = Array.isArray(raw.summaries)
    ? raw.summaries
        .filter((s) => s && typeof s.id === 'string' && typeof s.from === 'string' && typeof s.to === 'string')
        .map((s) => ({ id: s.id, from: s.from, to: s.to, label: str(s.label, 200) ?? 'Resumo' }))
    : undefined;
  const doc: MindDoc = {
    format: 'system-mind',
    version: 1,
    rootId: raw.rootId,
    topics,
    layout: LAYOUTS.includes(raw.layout as LayoutKind) ? (raw.layout as LayoutKind) : 'map',
    themeId: typeof raw.themeId === 'string' ? raw.themeId : 'aurora',
  };
  const rc = (raw as { custom?: Record<string, unknown> }).custom;
  if (rc && typeof rc === 'object') {
    const hex = (v: unknown) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : undefined);
    const custom: MapCustom = {};
    if (hex(rc.background)) custom.background = hex(rc.background);
    if (hex(rc.color)) custom.color = hex(rc.color);
    if (rc.grid === false) custom.grid = false;
    if (Object.keys(custom).length) doc.custom = custom;
  }
  if (relations?.length) doc.relations = relations;
  if (boundaries?.length) doc.boundaries = boundaries;
  if (summaries?.length) doc.summaries = summaries;
  if (Object.keys(floating).length) doc.floating = floating;
  return prune(doc);
}
