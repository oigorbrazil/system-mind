import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import * as ops from '../model/doc';
import { branchColors } from '../model/appearance';
import { docTheme } from '../model/themes';
import type { MindDoc } from '../model/types';

interface Row {
  id: string;
  level: number;
  group: 'main' | 'floating';
}

function rowsOf(doc: MindDoc, rootId: string, floating: boolean): Row[] {
  const out: Row[] = [];
  const walk = (id: string, level: number, group: Row['group']) => {
    out.push({ id, level, group });
    const t = doc.topics[id];
    if (!t.collapsed) t.children.forEach((c) => walk(c, level + 1, group));
  };
  walk(rootId, 0, 'main');
  if (floating) for (const id of Object.keys(doc.floating ?? {})) if (doc.topics[id]) walk(id, 0, 'floating');
  return out;
}

/** Estrutura em lista: o mesmo mapa editado como tópicos recuados, só com o teclado. */
export function Outline() {
  const doc = useStore((s) => s.doc);
  const selected = useStore((s) => s.selected);
  const focusId = useStore((s) => s.focusId);
  const matches = useStore((s) => s.searchQuery);
  const rootId = focusId && doc.topics[focusId] ? focusId : doc.rootId;
  const rows = useMemo(() => rowsOf(doc, rootId, !focusId), [doc, rootId, focusId]);
  const hits = useMemo(() => new Set(ops.searchTopics(doc, matches)), [doc, matches]);
  const colors = useMemo(() => branchColors(doc, docTheme(doc)), [doc]);
  const [focusTarget, setFocusTarget] = useState<{ id: string; caret: 'end' | 'all' } | null>({ id: selected, caret: 'end' });
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!focusTarget) return;
    const el = host.current?.querySelector<HTMLInputElement>(`[data-row="${CSS.escape(focusTarget.id)}"] input`);
    if (!el) return;
    el.focus();
    if (focusTarget.caret === 'all') el.select();
    else el.setSelectionRange(el.value.length, el.value.length);
    el.scrollIntoView({ block: 'nearest' });
    setFocusTarget(null);
  }, [focusTarget, rows]);

  const commit = (id: string, value: string) => {
    const st = useStore.getState();
    const t = st.doc.topics[id];
    if (!t) return st.doc;
    const flat = t.title.replace(/\n/g, ' ');
    if (value === flat || !value.trim()) return st.doc;
    const next = ops.setTitle(st.doc, id, value);
    st.apply(next, id);
    return next;
  };

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>, row: Row, i: number) => {
    const st = useStore.getState();
    const value = e.currentTarget.value;
    const move = (j: number) => {
      const r = rows[j];
      if (r) setFocusTarget({ id: r.id, caret: 'end' });
    };
    if (e.key === 'Enter') {
      e.preventDefault();
      const d = commit(row.id, value);
      const isTreeRoot = !d.topics[row.id].parent;
      const r = isTreeRoot ? ops.addChild(d, row.id, undefined, 0) : ops.addSibling(d, row.id);
      st.apply(r.doc, r.id);
      setFocusTarget({ id: r.id, caret: 'all' });
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const d = commit(row.id, value);
      const next = e.shiftKey ? ops.outdentTopic(d, row.id) : ops.indentTopic(d, row.id);
      if (next !== d) st.apply(next, row.id);
      setFocusTarget({ id: row.id, caret: 'end' });
    } else if (e.key === 'Backspace' && value === '' && row.level > 0) {
      e.preventDefault();
      if (doc.topics[row.id].children.length) return;
      st.apply(ops.removeTopic(st.doc, row.id), rows[i - 1]?.id);
      move(i - 1);
    } else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      const d = commit(row.id, value);
      st.apply(ops.shiftTopic(d, row.id, e.key === 'ArrowUp' ? -1 : 1), row.id);
      setFocusTarget({ id: row.id, caret: 'end' });
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      commit(row.id, value);
      move(e.key === 'ArrowUp' ? i - 1 : i + 1);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.currentTarget.blur();
    }
  };

  return (
    <div className="outline" ref={host}>
      <div className="outline-sheet">
        {rows.map((row, i) => {
          const t = doc.topics[row.id];
          const firstFloating = row.group === 'floating' && row.level === 0 && rows[i - 1]?.group !== 'floating';
          return (
            <div key={row.id}>
              {firstFloating && <h3 className="outline-group">Tópicos flutuantes</h3>}
              <div
                className={`outline-row level-${Math.min(row.level + (row.group === 'floating' ? 1 : 0), 3)}${row.id === selected ? ' is-current' : ''}${hits.has(row.id) ? ' is-match' : ''}`}
                data-row={row.id}
                style={{ paddingLeft: 12 + row.level * 22, ['--c' as string]: row.id === doc.rootId ? 'var(--accent)' : (colors[row.id] ?? 'var(--accent)') }}
              >
                {t.children.length > 0 && row.level + (row.group === 'floating' ? 1 : 0) > 0 ? (
                  <button
                    className={`outline-toggle${t.collapsed ? ' collapsed' : ''}`}
                    aria-label={t.collapsed ? 'Expandir' : 'Recolher'}
                    title={t.collapsed ? `Expandir (${ops.countDescendants(doc, row.id)} ocultos)` : 'Recolher'}
                    onClick={() => useStore.getState().apply(ops.toggleCollapse(doc, row.id), row.id)}
                  >
                    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
                      <path d="M3 2l4 3-4 3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                ) : (
                  <span className="outline-bullet" aria-hidden />
                )}
                <input
                  key={t.title}
                  defaultValue={t.title.replace(/\n/g, ' ')}
                  aria-label={`Tópico de nível ${row.level + 1}`}
                  spellCheck={false}
                  onFocus={() => useStore.getState().select(row.id)}
                  onBlur={(e) => commit(row.id, e.currentTarget.value)}
                  onKeyDown={(e) => onKey(e, row, i)}
                />
                {t.collapsed && <span className="outline-hidden">+{ops.countDescendants(doc, row.id)}</span>}
                {(t.labels ?? []).map((l) => (
                  <span key={l} className="outline-label">
                    {l}
                  </span>
                ))}
                {t.note && <span className="outline-meta" title={t.note}>nota</span>}
                {t.link && <span className="outline-meta" title={t.link}>link</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
