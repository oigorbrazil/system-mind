import { describe, expect, it } from 'vitest';
import * as ops from '../src/renderer/model/doc';
import { computeLayout } from '../src/renderer/model/layout';
import { contrast, docTheme } from '../src/renderer/model/themes';

const measure = (text: string) => text.length * 8;

describe('personalização do mapa', () => {
  it('cor única e fundo preto valem para o centro, os ramos e o fundo', () => {
    let doc = ops.createDoc('Raiz');
    doc = ops.setCustom(doc, { background: '#000000', color: '#18b38b' });
    const theme = docTheme(doc);
    expect(theme.canvas).toBe('#000000');
    expect(theme.dark).toBe(true);
    const layout = computeLayout(doc, theme, measure);
    const branches = new Set(Object.values(layout.nodes).map((n) => n.look.branch));
    expect([...branches]).toEqual(['#18b38b']);
    expect(layout.nodes[doc.rootId].look.fill).toBe('#18b38b');
    // texto dos subtópicos continua legível no preto
    expect(contrast(theme.subText, theme.canvas)).toBeGreaterThanOrEqual(4.5);
  });

  it('sobrevive a salvar e abrir; trocar de tema e restaurar limpam a personalização', () => {
    let doc = ops.setCustom(ops.createDoc('Raiz'), { background: '#000000', grid: false });
    const back = ops.parse(ops.serialize(doc));
    expect(back.custom).toEqual({ background: '#000000', grid: false });
    expect(docTheme(back).grid).toBe('#000000');
    expect(ops.setTheme(doc, 'noite').custom).toBeUndefined();
    doc = ops.setCustom(doc, { background: undefined, grid: undefined });
    expect(doc.custom).toBeUndefined();
  });

  it('ignora cores inválidas no arquivo', () => {
    const raw = JSON.parse(ops.serialize(ops.createDoc('Raiz')));
    raw.custom = { background: 'url(javascript:x)', color: '#12345', grid: 'não' };
    expect(ops.parse(JSON.stringify(raw)).custom).toBeUndefined();
  });
});
