import { describe, expect, it } from 'vitest';
import { addChild, createDoc, setTitle, toggleCollapse, toggleMarker, updateTopic } from '../src/renderer/model/doc';
import { toMarkdown } from '../src/renderer/export/markdown';
import { BLANK_TEMPLATES, STARTER_TEMPLATES } from '../src/renderer/model/templates';

describe('Markdown', () => {
  it('vira título, seções e listas aninhadas, com marcadores e notas', () => {
    let doc = createDoc('Plano\nde ação');
    const [a] = doc.topics[doc.rootId].children;
    doc = setTitle(doc, a, 'Metas');
    doc = toggleMarker(doc, a, 'priority:1');
    let r = addChild(doc, a, 'Vender mais');
    doc = updateTopic(r.doc, r.id, { note: 'linha 1\nlinha 2' });
    const sub = r.id;
    r = addChild(doc, sub, 'Canal online');
    doc = toggleCollapse(r.doc, sub); // recolhidos também são exportados
    const md = toMarkdown(doc);
    expect(md).toContain('# Plano de ação\n');
    expect(md).toContain('## Metas _(P1)_');
    expect(md).toContain('- Vender mais\n  > linha 1\n  > linha 2\n  - Canal online');
    expect(md).toContain('## Tópico principal 2');
    expect(md.endsWith('\n')).toBe(true);
    expect(md).not.toMatch(/\n{3,}/);
  });
});

describe('modelos', () => {
  for (const t of [...BLANK_TEMPLATES, ...STARTER_TEMPLATES]) {
    it(`${t.name}: árvore válida e layout ${t.layout}`, () => {
      const doc = t.build();
      expect(doc.layout).toBe(t.layout);
      const root = doc.topics[doc.rootId];
      expect(root.children.length).toBeGreaterThan(0);
      for (const topic of Object.values(doc.topics)) {
        for (const c of topic.children) expect(doc.topics[c].parent).toBe(topic.id);
      }
    });
  }
});
