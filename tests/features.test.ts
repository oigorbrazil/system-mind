import { describe, expect, it } from 'vitest';
import * as ops from '../src/renderer/model/doc';
import { computeLayout } from '../src/renderer/model/layout';
import { getTheme } from '../src/renderer/model/themes';
import { toMarkdown } from '../src/renderer/export/markdown';
import type { MindDoc } from '../src/renderer/model/types';

const measure = (text: string) => text.length * 8;
const PNG = 'data:image/png;base64,iVBORw0KGgo=';

function base() {
  const doc = ops.createDoc('Raiz');
  const [a, b, c, d] = doc.topics[doc.rootId].children;
  return { doc, a, b, c, d };
}

function checkTree(doc: MindDoc) {
  for (const t of Object.values(doc.topics)) {
    for (const c of t.children) expect(doc.topics[c].parent).toBe(t.id);
    if (t.parent) expect(doc.topics[t.parent].children).toContain(t.id);
    else expect(t.id === doc.rootId || !!doc.floating?.[t.id]).toBe(true);
  }
}

describe('relações, limites e resumos', () => {
  it('cria, edita e remove junto com os tópicos', () => {
    const { doc, a, b, c } = base();
    let d = ops.addRelation(doc, a, b)!.doc;
    d = ops.addBoundary(d, c)!.doc;
    d = ops.addSummary(d, [b, a])!.doc;
    expect(d.relations).toHaveLength(1);
    expect(d.summaries![0]).toMatchObject({ from: a, to: b });
    expect(ops.addRelation(d, a, a)).toBeNull();
    expect(ops.addBoundary(d, d.rootId)).toBeNull();

    const rel = d.relations![0];
    d = ops.updateItem(d, 'relation', rel.id, { label: 'depende' });
    expect(ops.getItem(d, 'relation', rel.id)!.label).toBe('depende');

    // apagar um tópico leva junto o que aponta para ele
    const removed = ops.removeTopic(d, a);
    expect(removed.relations).toHaveLength(0);
    expect(removed.summaries).toHaveLength(0);
    expect(removed.boundaries).toHaveLength(1);
  });

  it('resumo só aceita irmãos', () => {
    const { doc, a } = base();
    const r = ops.addChild(doc, a, 'filho');
    expect(ops.addSummary(r.doc, [a, r.id])).toBeNull();
  });

  it('o layout desenha os três e os inclui nos limites', () => {
    const { doc, a, b, c } = base();
    let d = ops.addRelation(doc, a, c)!.doc;
    d = ops.updateItem(d, 'relation', d.relations![0].id, { label: 'liga' });
    d = ops.addBoundary(d, b)!.doc;
    d = ops.updateItem(d, 'boundary', d.boundaries![0].id, { label: 'grupo' });
    d = ops.addSummary(d, [a])!.doc;
    for (const kind of ['map', 'org', 'tree'] as const) {
      const L = computeLayout({ ...d, layout: kind }, getTheme('aurora'), measure);
      expect(L.relations).toHaveLength(1);
      expect(L.boundaries[0].tag).not.toBeNull();
      expect(L.summaries).toHaveLength(1);
      const box = L.summaries[0].box;
      expect(box.x).toBeGreaterThanOrEqual(L.bounds.x);
      expect(box.x + box.w).toBeLessThanOrEqual(L.bounds.x + L.bounds.w);
    }
  });
});

describe('tópicos flutuantes', () => {
  it('um flutuante solto em cima do mapa desliza para o vão livre, sem sobrepor nada', () => {
    for (const kind of ['bracket', 'map', 'logic-right', 'org'] as const) {
      let { doc, a } = base();
      doc = ops.addChild(doc, a, 'Filho de A').doc;
      // o tema central fica em (0, 0): o flutuante e os filhos dele caem bem em cima do mapa
      const f = ops.addFloating(doc, -20, -10);
      doc = ops.addChild(f.doc, f.id, 'Filho do flutuante').doc;
      doc = ops.addChild(doc, f.id, 'Outro filho do flutuante').doc;
      const L = computeLayout(doc, getTheme('noite'), measure, kind);
      const boxes = Object.values(L.nodes);
      for (let i = 0; i < boxes.length; i++)
        for (let j = i + 1; j < boxes.length; j++) {
          const p = boxes[i], q = boxes[j];
          const overlap = p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;
          expect(overlap, `${kind}: ${p.lines[0]} x ${q.lines[0]}`).toBe(false);
        }
    }
  });

  it('cria, move, encaixa na árvore e solta de novo', () => {
    const { doc, a } = base();
    let r = ops.addFloating(doc, 300, 200, 'Solto');
    let d = r.doc;
    const f = r.id;
    expect(d.floating![f]).toEqual({ x: 300, y: 200 });
    d = ops.addChild(d, f, 'filho do solto').doc;
    checkTree(d);

    const L = computeLayout(d, getTheme('aurora'), measure);
    expect(L.nodes[f]).toMatchObject({ x: 300, y: 200, float: true });
    expect(L.edges.some((e) => e.from === f)).toBe(true);

    d = ops.moveTopic(d, f, a);
    expect(d.floating![f]).toBeUndefined();
    expect(d.topics[f].parent).toBe(a);
    checkTree(d);

    d = ops.detachToFloating(d, f, 10, 20);
    expect(d.floating![f]).toEqual({ x: 10, y: 20 });
    expect(d.topics[a].children).not.toContain(f);
    checkTree(d);

    r = { doc: ops.removeTopic(d, f), id: f };
    expect(r.doc.floating![f]).toBeUndefined();
    expect(ops.parse(ops.serialize(d))).toEqual(d);
  });
});

describe('edição rápida', () => {
  it('copia e cola subárvores com ids novos', () => {
    const { doc, a, b } = base();
    let d = ops.addChild(doc, a, 'A1').doc;
    const clip = ops.copySubtrees(d, [a, d.topics[a].children[0]]);
    expect(clip.roots).toEqual([a]);
    const r = ops.pasteClip(d, b, clip);
    d = r.doc;
    expect(r.ids).toHaveLength(1);
    expect(r.ids[0]).not.toBe(a);
    expect(d.topics[r.ids[0]].children).toHaveLength(1);
    checkTree(d);
  });

  it('texto recuado vira árvore e volta a texto', () => {
    const clip = ops.clipFromText('Plano\n  - Etapa 1\n    Detalhe\n  - Etapa 2\nOutro')!;
    expect(clip.roots).toHaveLength(2);
    expect(ops.clipToText(clip)).toBe('Plano\n  Etapa 1\n    Detalhe\n  Etapa 2\nOutro');
  });

  it('duplica, reordena, recua e avança', () => {
    const { doc, a, b } = base();
    let d = ops.duplicateTopics(doc, [a]).doc;
    const kids = d.topics[d.rootId].children;
    expect(kids).toHaveLength(5);
    expect(d.topics[kids[1]].title).toBe(d.topics[a].title);
    d = ops.shiftTopic(d, b, -1);
    expect(d.topics[d.rootId].children.indexOf(b)).toBe(1);
    d = ops.indentTopic(d, b);
    expect(d.topics[b].parent).toBe(d.topics[d.rootId].children[0]);
    d = ops.outdentTopic(d, b);
    expect(d.topics[b].parent).toBe(d.rootId);
    checkTree(d);
  });

  it('exclui vários de uma vez, ignorando o tema central', () => {
    const { doc, a, b } = base();
    const d = ops.removeTopics(doc, [a, b, doc.rootId]);
    expect(d.topics[d.rootId].children).toHaveLength(2);
  });
});

describe('busca e substituição', () => {
  it('encontra sem acento e substitui só no título', () => {
    let { doc, a, b } = base();
    doc = ops.setTitle(doc, a, 'Reunião de equipe');
    doc = ops.updateTopic(doc, b, { note: 'falar da reuniao' });
    expect(ops.searchTopics(doc, 'REUNIAO')).toEqual([a, b]);
    const r = ops.replaceInTitles(doc, [a, b], 'reunião', 'Encontro');
    expect(r.count).toBe(1);
    expect(r.doc.topics[a].title).toBe('Encontro de equipe');
  });

  it('revela tópicos dentro de ramos recolhidos', () => {
    const { doc, a } = base();
    const r = ops.addChild(doc, a, 'escondido');
    const d = ops.toggleCollapse(r.doc, a, true);
    expect(ops.visibleTopics(d)).not.toContain(r.id);
    expect(ops.visibleTopics(ops.reveal(d, r.id))).toContain(r.id);
  });
});

describe('link, rótulos e imagem', () => {
  it('normaliza links e recusa esquemas perigosos', () => {
    expect(ops.normalizeLink('exemplo.com/a')).toBe('https://exemplo.com/a');
    expect(ops.normalizeLink('ana@exemplo.com')).toBe('mailto:ana@exemplo.com');
    expect(ops.normalizeLink('javascript:alert(1)')).toBeNull();
    expect(ops.normalizeLink('file:///C:/x')).toBeNull();
    expect(ops.normalizeLink('nada')).toBeNull();
  });

  it('o layout reserva espaço para imagem e rótulos', () => {
    const { doc, a } = base();
    const plain = computeLayout(doc, getTheme('aurora'), measure).nodes[a];
    let d = ops.updateTopic(doc, a, { image: { src: PNG, w: 400, h: 200 }, link: 'https://exemplo.com' });
    d = ops.setLabels(d, a, ['urgente', 'urgente', ' time ']);
    expect(d.topics[a].labels).toEqual(['urgente', 'time']);
    const n = computeLayout(d, getTheme('aurora'), measure).nodes[a];
    expect(n.image).toMatchObject({ w: 220, h: 110 });
    expect(n.labels).toHaveLength(2);
    expect(n.h).toBeGreaterThan(plain.h + 110);
    expect(n.hasLink).toBe(true);
  });

  it('ao abrir, descarta link, imagem e itens inválidos', () => {
    const { doc, a, b } = base();
    const raw = JSON.parse(ops.serialize(doc));
    raw.topics[a].link = 'javascript:alert(1)';
    raw.topics[a].image = { src: 'https://evil/x.png', w: 10, h: 10 };
    raw.topics[b].labels = ['ok', 3];
    raw.relations = [{ id: 'r1', from: a, to: 'nao-existe' }];
    raw.floating = { x: { x: 1, y: 2 } };
    const d = ops.parse(JSON.stringify(raw));
    expect(d.topics[a].link).toBeUndefined();
    expect(d.topics[a].image).toBeUndefined();
    expect(d.topics[b].labels).toEqual(['ok']);
    expect(d.relations ?? []).toHaveLength(0);
    expect(d.floating).toBeUndefined();
  });
});

describe('markdown', () => {
  it('inclui link, rótulos, flutuantes, resumos e relações', () => {
    const { doc, a, b } = base();
    let d = ops.updateTopic(doc, a, { link: 'https://exemplo.com/' });
    d = ops.setLabels(d, b, ['rascunho']);
    d = ops.addFloating(d, 0, 0, 'Ideia solta').doc;
    d = ops.addSummary(d, [a, b])!.doc;
    d = ops.addRelation(d, a, b)!.doc;
    d = ops.updateItem(d, 'relation', d.relations![0].id, { label: 'leva a' });
    const md = toMarkdown(d);
    expect(md).toContain('## [Tópico principal 1](https://exemplo.com/)');
    expect(md).toContain('## Tópico principal 2 `rascunho`');
    expect(md).toContain('## Ideia solta');
    expect(md).toContain('- **Resumo**: Tópico principal 1, Tópico principal 2');
    expect(md).toContain('- Tópico principal 1 → Tópico principal 2: leva a');
  });
});
