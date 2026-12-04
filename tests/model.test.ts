import { describe, expect, it } from 'vitest';
import {
  addChild, addSibling, createDoc, isDescendant, moveTopic, parse, removeTopic, serialize, toggleCollapse, toggleMarker,
} from '../src/renderer/model/doc';
import { computeLayout, wrapText } from '../src/renderer/model/layout';
import { getTheme } from '../src/renderer/model/themes';
import type { LayoutKind, MindDoc } from '../src/renderer/model/types';

const measure = (text: string) => text.length * 8;

function sample(): { doc: MindDoc; ids: Record<string, string> } {
  let doc = createDoc('Raiz');
  const [a, b] = doc.topics[doc.rootId].children;
  let r = addChild(doc, a, 'A1');
  doc = r.doc;
  const a1 = r.id;
  r = addChild(doc, a1, 'A1x');
  doc = r.doc;
  return { doc, ids: { a, b, a1, a1x: r.id } };
}

function checkTree(doc: MindDoc) {
  for (const t of Object.values(doc.topics)) {
    for (const c of t.children) expect(doc.topics[c].parent).toBe(t.id);
    if (t.parent) expect(doc.topics[t.parent].children).toContain(t.id);
  }
}

describe('operações do documento', () => {
  it('cria um mapa com tema central e 4 tópicos principais', () => {
    const doc = createDoc();
    expect(doc.topics[doc.rootId].children).toHaveLength(4);
    checkTree(doc);
  });

  it('adiciona irmão logo depois e remove a subárvore inteira', () => {
    const { doc, ids } = sample();
    const r = addSibling(doc, ids.a);
    expect(r.doc.topics[r.doc.rootId].children.indexOf(r.id)).toBe(1);
    const removed = removeTopic(r.doc, ids.a);
    expect(removed.topics[ids.a]).toBeUndefined();
    expect(removed.topics[ids.a1x]).toBeUndefined();
    checkTree(removed);
    expect(removeTopic(doc, doc.rootId)).toBe(doc);
  });

  it('não altera o documento original (imutável)', () => {
    const { doc, ids } = sample();
    const before = serialize(doc);
    removeTopic(doc, ids.a);
    addChild(doc, ids.b);
    expect(serialize(doc)).toBe(before);
  });

  it('move tópicos e recusa ciclos', () => {
    const { doc, ids } = sample();
    const moved = moveTopic(doc, ids.a1, ids.b);
    expect(moved.topics[ids.a1].parent).toBe(ids.b);
    expect(moved.topics[ids.a].children).not.toContain(ids.a1);
    checkTree(moved);
    expect(moveTopic(doc, ids.a, ids.a1x)).toBe(doc);
    expect(isDescendant(doc, ids.a1x, ids.a)).toBe(true);
  });

  it('reordena irmãos dentro do mesmo pai', () => {
    const doc = createDoc();
    const [c0, c1, c2, c3] = doc.topics[doc.rootId].children;
    const moved = moveTopic(doc, c0, doc.rootId, 3);
    expect(moved.topics[doc.rootId].children).toEqual([c1, c2, c0, c3]);
    const toEnd = moveTopic(doc, c0, doc.rootId, 4);
    expect(toEnd.topics[doc.rootId].children).toEqual([c1, c2, c3, c0]);
  });

  it('marcadores do mesmo grupo se substituem', () => {
    const { doc, ids } = sample();
    let d = toggleMarker(doc, ids.a, 'priority:1');
    d = toggleMarker(d, ids.a, 'priority:3');
    d = toggleMarker(d, ids.a, 'flag:red');
    expect(d.topics[ids.a].markers).toEqual(['priority:3', 'flag:red']);
    d = toggleMarker(d, ids.a, 'flag:red');
    expect(d.topics[ids.a].markers).toEqual(['priority:3']);
  });

  it('serializa e lê de volta; rejeita arquivos inválidos', () => {
    const { doc } = sample();
    expect(parse(serialize(doc))).toEqual(doc);
    expect(parse('﻿' + serialize(doc))).toEqual(doc); // UTF-8 com BOM
    expect(() => parse('{"format":"outro"}')).toThrow();
    const broken = JSON.parse(serialize(doc));
    broken.topics[broken.rootId].children.push(broken.rootId);
    expect(() => parse(JSON.stringify(broken))).toThrow();
  });
});

describe('layout', () => {
  const kinds: LayoutKind[] = ['map', 'logic-right', 'logic-left', 'org', 'tree', 'bracket'];

  for (const kind of kinds) {
    it(`posiciona sem sobreposição: ${kind}`, () => {
      let { doc, ids } = sample();
      for (let i = 0; i < 5; i++) doc = addChild(doc, ids.b, `Item ${i} com um texto um pouco maior`).doc;
      const L = computeLayout(doc, getTheme('aurora'), measure, kind);
      const boxes = Object.values(L.nodes);
      expect(boxes).toHaveLength(Object.keys(doc.topics).length);
      for (let i = 0; i < boxes.length; i++)
        for (let j = i + 1; j < boxes.length; j++) {
          const p = boxes[i], q = boxes[j];
          const overlap = p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;
          expect(overlap, `${p.lines[0]} x ${q.lines[0]}`).toBe(false);
        }
      // cada tópico (menos o central) tem um conector; o layout Chaves soma um tronco por pai
      expect(L.edges.filter((e) => !e.key.startsWith('stub:'))).toHaveLength(boxes.length - 1);
    });
  }

  it('no mapa, distribui ramos nos dois lados', () => {
    const doc = createDoc();
    const L = computeLayout(doc, getTheme('aurora'), measure, 'map');
    const sides = doc.topics[doc.rootId].children.map((c) => L.nodes[c].side);
    expect(sides).toContain(1);
    expect(sides).toContain(-1);
  });

  it('chaves: a espinha de cada pai é contínua e cada filho entra pelo próprio cotovelo', () => {
    let { doc, ids } = sample();
    for (let i = 0; i < 4; i++) doc = addChild(doc, ids.b, `Item ${i}`).doc;
    const L = computeLayout(doc, getTheme('noite'), measure, 'bracket');
    const kids = doc.topics[ids.b].children;
    const stub = L.edges.find((e) => e.key === `stub:${ids.b}`)!;
    expect(stub).toBeDefined();
    // todos os filhos ficam à direita do pai, alinhados na mesma coluna
    const xs = kids.map((k) => L.nodes[k].x);
    expect(new Set(xs).size).toBe(1);
    expect(xs[0]).toBeGreaterThan(L.nodes[ids.b].x + L.nodes[ids.b].w);
    for (const k of kids) expect(L.edges.find((e) => e.key === k)!.path).toMatch(/H-?[\d.]+$/);
  });

  it('tópicos recolhidos escondem filhos e mostram contador', () => {
    const { doc, ids } = sample();
    const d = toggleCollapse(doc, ids.a);
    const L = computeLayout(d, getTheme('aurora'), measure, 'map');
    expect(L.nodes[ids.a1]).toBeUndefined();
    expect(L.nodes[ids.a].hiddenCount).toBe(2);
    expect(L.nodes[ids.a].collapseAt).not.toBeNull();
  });

  it('quebra texto longo em linhas dentro da largura', () => {
    const lines = wrapText('um texto bem comprido que precisa quebrar', 'x', 80, measure);
    expect(lines.length).toBeGreaterThan(1);
    for (const l of lines) expect(measure(l)).toBeLessThanOrEqual(80);
    const long = wrapText('supercalifragilisticexpialidoso', 'x', 80, measure);
    for (const l of long) expect(measure(l)).toBeLessThanOrEqual(80);
    expect(long.join('')).toBe('supercalifragilisticexpialidoso');
  });
});
