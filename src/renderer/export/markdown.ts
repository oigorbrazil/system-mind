import type { MindDoc, Topic } from '../model/types';

const MARKER_TEXT: Record<string, (v: string) => string> = {
  priority: (v) => `P${v}`,
  progress: (v) => (v === '100' ? 'concluído' : `${v}%`),
  flag: (v) => `bandeira ${({ red: 'vermelha', orange: 'laranja', yellow: 'amarela', green: 'verde', blue: 'azul', purple: 'roxa' } as Record<string, string>)[v] ?? v}`,
  symbol: (v) => ({ check: 'feito', cross: 'cancelado', question: 'dúvida', alert: 'atenção', star: 'destaque', idea: 'ideia' } as Record<string, string>)[v] ?? v,
};

const oneLine = (s: string) => s.replace(/\s*\n\s*/g, ' ').trim();
const mdEscape = (s: string) => s.replace(/([\[\]])/g, '\\$1');

function markerSuffix(markers?: string[]): string {
  if (!markers?.length) return '';
  const labels = markers.map((m) => {
    const [g, v] = m.split(':');
    return MARKER_TEXT[g]?.(v) ?? m;
  });
  return ` _(${labels.join(', ')})_`;
}

/** Título do tópico com link, marcadores e rótulos. */
function line(t: Topic): string {
  const title = oneLine(t.title);
  const text = t.link ? `[${mdEscape(title)}](${t.link})` : title;
  const labels = t.labels?.length ? ' ' + t.labels.map((l) => `\`${l.replace(/`/g, "'")}\``).join(' ') : '';
  return `${text}${markerSuffix(t.markers)}${labels}`;
}

/**
 * Tema central vira título, tópicos principais viram seções e o resto vira lista aninhada.
 * Notas entram como citação logo abaixo do tópico. Tópicos recolhidos também são exportados.
 * Tópicos flutuantes viram seções próprias; resumos e relações vão em listas no final.
 */
export function toMarkdown(doc: MindDoc): string {
  const out: string[] = [];
  const root = doc.topics[doc.rootId];
  const note = (text: string | undefined, indent: string) => {
    if (!text?.trim()) return;
    for (const l of text.trim().split('\n')) out.push(`${indent}> ${l}`.trimEnd());
  };
  out.push(`# ${line(root)}`, '');
  if (root.note) {
    note(root.note, '');
    out.push('');
  }
  const list = (id: string, level: number) => {
    const t = doc.topics[id];
    const indent = '  '.repeat(level);
    out.push(`${indent}- ${line(t)}`);
    note(t.note, `${indent}  `);
    t.children.forEach((c) => list(c, level + 1));
  };
  const section = (id: string) => {
    const t = doc.topics[id];
    out.push(`## ${line(t)}`, '');
    if (t.note) {
      note(t.note, '');
      out.push('');
    }
    if (t.children.length) {
      t.children.forEach((c) => list(c, 0));
      out.push('');
    }
  };
  root.children.forEach(section);
  for (const id of Object.keys(doc.floating ?? {})) if (doc.topics[id]) section(id);

  const name = (id: string) => oneLine(doc.topics[id]?.title ?? '');
  if (doc.summaries?.length) {
    out.push('## Resumos', '');
    for (const s of doc.summaries) {
      const parent = doc.topics[doc.topics[s.from].parent!];
      const i = parent.children.indexOf(s.from);
      const j = parent.children.indexOf(s.to);
      const range = parent.children.slice(Math.min(i, j), Math.max(i, j) + 1).map(name);
      out.push(`- **${oneLine(s.label) || 'Resumo'}**: ${range.join(', ')}`);
    }
    out.push('');
  }
  if (doc.relations?.length) {
    out.push('## Relações', '');
    for (const r of doc.relations) out.push(`- ${name(r.from)} → ${name(r.to)}${r.label ? `: ${oneLine(r.label)}` : ''}`);
    out.push('');
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}
