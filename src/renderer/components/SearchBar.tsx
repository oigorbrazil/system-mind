import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import * as ops from '../model/doc';

/** Busca (Ctrl+F) com substituição opcional; Enter vai ao próximo, Shift+Enter ao anterior. */
export function SearchBar({ onReveal }: { onReveal(id: string): void }) {
  const doc = useStore((s) => s.doc);
  const query = useStore((s) => s.searchQuery);
  const [index, setIndex] = useState(-1);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [replacement, setReplacement] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const matches = useMemo(() => ops.searchTopics(doc, query), [doc, query]);

  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  useEffect(() => setIndex(-1), [query]);

  const go = (delta: 1 | -1) => {
    if (!matches.length) return;
    const i = (index + delta + matches.length) % matches.length;
    setIndex(i);
    const id = matches[i];
    const st = useStore.getState();
    if (st.focusId && !ops.isDescendant(st.doc, id, st.focusId)) st.setFocus(null);
    const revealed = ops.reveal(st.doc, id);
    if (revealed !== st.doc) st.apply(revealed, id);
    else st.select(id);
    onReveal(id);
  };

  const replace = (all: boolean) => {
    const st = useStore.getState();
    const ids = all ? matches : index >= 0 ? [matches[index]] : matches.slice(0, 1);
    const r = ops.replaceInTitles(st.doc, ids, query, replacement);
    if (r.count) st.apply(r.doc);
  };

  const close = () => useStore.getState().setSearch(false);
  const status = !query.trim() ? '' : matches.length ? `${index >= 0 ? index + 1 : 0} de ${matches.length}` : 'Nenhum resultado';

  return (
    <div className="searchbar" role="search" onPointerDown={(e) => e.stopPropagation()}>
      <div className="search-row">
        <button
          className={`tool${replaceOpen ? ' active' : ''}`}
          title="Mostrar substituir"
          aria-label="Mostrar substituir"
          aria-expanded={replaceOpen}
          onClick={() => setReplaceOpen((v) => !v)}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden style={{ rotate: replaceOpen ? '90deg' : '0deg' }}>
            <path d="M5 3l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <input
          ref={input}
          className="search-input"
          placeholder="Buscar em tópicos, notas e rótulos"
          aria-label="Buscar"
          value={query}
          onChange={(e) => useStore.getState().setSearch(true, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              go(e.shiftKey ? -1 : 1);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              close();
            }
          }}
        />
        <span className={`search-count${query.trim() && !matches.length ? ' none' : ''}`} aria-live="polite">
          {status}
        </span>
        <button className="tool" title="Anterior (Shift+Enter)" aria-label="Resultado anterior" disabled={!matches.length} onClick={() => go(-1)}>
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
            <path d="M3 9l4-4 4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <button className="tool" title="Próximo (Enter)" aria-label="Próximo resultado" disabled={!matches.length} onClick={() => go(1)}>
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
            <path d="M3 5l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <button className="tool" title="Fechar (Esc)" aria-label="Fechar busca" onClick={close}>
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
            <path d="M3.5 3.5l7 7M10.5 3.5l-7 7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      {replaceOpen && (
        <div className="search-row replace-row">
          <input
            className="search-input"
            placeholder="Substituir por"
            aria-label="Substituir por"
            value={replacement}
            onChange={(e) => setReplacement(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                replace(e.ctrlKey || e.metaKey);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                close();
              }
            }}
          />
          <button className="chip" disabled={!matches.length} onClick={() => replace(false)}>
            Substituir
          </button>
          <button className="chip" disabled={!matches.length} onClick={() => replace(true)}>
            Todos
          </button>
        </div>
      )}
    </div>
  );
}
