import { useEffect, useRef, useState } from 'react';
import { useStore, type InspectorTab } from '../store';
import * as ops from '../model/doc';
import { THEMES, getTheme } from '../model/themes';
import type { ItemKind, LayoutKind, ShapeKind } from '../model/types';
import { MARKER_GROUPS, MarkerIcon } from './Markers';
import { LayoutIcon } from './icons';

type Tab = InspectorTab;

/** Fundos prontos: preto, grafites, azul-noite, branco, cinza-claro e papel. */
const BACKGROUNDS = ['#000000', '#111216', '#1c1d23', '#0f1a2e', '#ffffff', '#f3f4f7', '#f5efe3'];
const SWATCHES = ['#5b6cff', '#2aa7d8', '#18b38b', '#f5b400', '#ff7a59', '#e5484d', '#c158dc', '#262a3d', '#8a8f9e', '#ffffff'];

export const LAYOUTS: { id: LayoutKind; label: string }[] = [
  { id: 'map', label: 'Mapa mental' },
  { id: 'logic-right', label: 'Lógico (direita)' },
  { id: 'logic-left', label: 'Lógico (esquerda)' },
  { id: 'org', label: 'Organograma' },
  { id: 'tree', label: 'Árvore' },
  { id: 'bracket', label: 'Chaves' },
];

const SHAPES: { id: ShapeKind; label: string }[] = [
  { id: 'rounded', label: 'Arredondado' },
  { id: 'rect', label: 'Retângulo' },
  { id: 'pill', label: 'Cápsula' },
  { id: 'underline', label: 'Sublinhado' },
  { id: 'none', label: 'Sem forma' },
];

const TABS: [Tab, string][] = [
  ['style', 'Estilo'],
  ['content', 'Conteúdo'],
  ['map', 'Mapa'],
  ['markers', 'Marcas'],
  ['note', 'Nota'],
];

export function Inspector({ closing = false, opening = false, onInsertImage }: { closing?: boolean; opening?: boolean; onInsertImage(): void }) {
  const tab = useStore((s) => s.inspectorTab);
  const item = useStore((s) => s.item);
  const setTab = useStore((s) => s.setInspectorTab);
  const [switched, setSwitched] = useState(false);
  const index = TABS.findIndex(([id]) => id === tab);
  if (item)
    return (
      <aside className={`inspector${closing ? ' closing' : opening ? ' opening' : ''}`} aria-label="Painel de formatação">
        <div className="inspector-body switched" key={`${item.kind}${item.id}`}>
          <ItemPanel kind={item.kind} id={item.id} />
        </div>
      </aside>
    );
  return (
    <aside className={`inspector${closing ? ' closing' : opening ? ' opening' : ''}`} aria-label="Painel de formatação">
      <div className="tabs" role="tablist" style={{ ['--tab' as string]: index, ['--tabs' as string]: TABS.length }}>
        {TABS.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'active' : ''} onClick={() => {
              setSwitched(true);
              setTab(id);
            }}>
            {label}
          </button>
        ))}
        <span className="tab-ink" aria-hidden />
      </div>
      <div className={`inspector-body${switched ? ' switched' : ''}`} key={tab}>
        {tab === 'style' && <StylePanel />}
        {tab === 'content' && <ContentPanel onInsertImage={onInsertImage} />}
        {tab === 'map' && <MapPanel />}
        {tab === 'markers' && <MarkersPanel />}
        {tab === 'note' && <NotePanel />}
      </div>
    </aside>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="section">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

function ColorRow({
  value,
  onChange,
  swatches = SWATCHES,
  autoLabel = 'Automático (tema)',
}: {
  value?: string;
  onChange(v: string | undefined): void;
  swatches?: string[];
  autoLabel?: string;
}) {
  return (
    <div className="swatches">
      <button className={`swatch auto${!value ? ' active' : ''}`} title={autoLabel} aria-label={autoLabel} onClick={() => onChange(undefined)}>
        A
      </button>
      {swatches.map((c) => (
        <button
          key={c}
          className={`swatch${value === c ? ' active' : ''}`}
          style={{ background: c }}
          title={c}
          aria-label={`Cor ${c}`}
          onClick={() => onChange(c)}
        />
      ))}
      <label className="swatch custom" title="Outra cor">
        <input type="color" value={value ?? '#5b6cff'} onChange={(e) => onChange(e.target.value)} />+
      </label>
    </div>
  );
}

function StylePanel() {
  const doc = useStore((s) => s.doc);
  const selected = useStore((s) => s.selected);
  const selection = useStore((s) => s.selection);
  const apply = useStore((s) => s.apply);
  const t = doc.topics[selected];
  if (!t) return null;
  const s = t.style ?? {};
  // Estilos valem para todos os tópicos selecionados.
  const ids = selection.length ? selection : [selected];
  const set = (patch: Parameters<typeof ops.setStyle>[2]) => apply(ops.setStyle(doc, ids, patch));
  return (
    <>
      <p className="hint">
        {ids.length > 1 ? (
          <>
            <strong>{ids.length} tópicos</strong> selecionados
          </>
        ) : (
          <>
            Tópico: <strong>{t.title || 'sem título'}</strong>
          </>
        )}
      </p>
      <Section title="Forma">
        <div className="chips">
          {SHAPES.map((sh) => (
            <button key={sh.id} className={`chip${s.shape === sh.id ? ' active' : ''}`} onClick={() => set({ shape: s.shape === sh.id ? undefined : sh.id })}>
              {sh.label}
            </button>
          ))}
        </div>
      </Section>
      <Section title="Preenchimento">
        <ColorRow value={s.fill} onChange={(fill) => set({ fill })} />
      </Section>
      <Section title="Cor do texto">
        <ColorRow value={s.text} onChange={(text) => set({ text })} />
      </Section>
      <Section title="Borda">
        <ColorRow value={s.border} onChange={(border) => set({ border })} />
      </Section>
      <Section title="Texto">
        <div className="row">
          <button className={`chip icon${s.bold ? ' active' : ''}`} title="Negrito" onClick={() => set({ bold: !s.bold })}>
            <b>N</b>
          </button>
          <button className={`chip icon${s.italic ? ' active' : ''}`} title="Itálico" onClick={() => set({ italic: !s.italic })}>
            <i>I</i>
          </button>
          <select
            value={s.fontSize ?? ''}
            onChange={(e) => set({ fontSize: e.target.value ? Number(e.target.value) : undefined })}
            aria-label="Tamanho da fonte"
          >
            <option value="">Tamanho automático</option>
            {[11, 12, 13, 14, 16, 18, 20, 24, 28, 32, 40].map((n) => (
              <option key={n} value={n}>
                {n}px
              </option>
            ))}
          </select>
        </div>
      </Section>
      <button className="link" onClick={() => apply(ops.clearStyle(doc, ids))}>
        Restaurar estilo do tema
      </button>
    </>
  );
}

function MapPanel() {
  const doc = useStore((s) => s.doc);
  const apply = useStore((s) => s.apply);
  return (
    <>
      <Section title="Estrutura">
        <div className="layout-grid">
          {LAYOUTS.map((l) => (
            <button key={l.id} className={`layout-card${doc.layout === l.id ? ' active' : ''}`} onClick={() => apply(ops.setLayout(doc, l.id))}>
              <LayoutIcon kind={l.id} />
              <span>{l.label}</span>
            </button>
          ))}
        </div>
      </Section>
      <Section title="Tema">
        <div className="theme-grid">
          {THEMES.map((th) => (
            <button
              key={th.id}
              className={`theme-card${doc.themeId === th.id ? ' active' : ''}`}
              onClick={() => apply(ops.setTheme(doc, th.id))}
              style={{ background: th.canvas, color: th.subText }}
            >
              <span className="theme-root" style={{ background: th.root.fill, color: th.root.text, borderColor: th.root.border }}>
                Aa
              </span>
              <span className="theme-branches">
                {th.branches.slice(0, 4).map((c, i) => (
                  <i key={i} style={{ background: c }} />
                ))}
              </span>
              <span className="theme-name">{th.name}</span>
            </button>
          ))}
        </div>
        <p className="hint">Tema atual: {getTheme(doc.themeId).name}</p>
      </Section>
      <Section title="Cor do fundo">
        <ColorRow
          value={doc.custom?.background}
          swatches={BACKGROUNDS}
          autoLabel="Fundo do tema"
          onChange={(v) => apply(ops.setCustom(doc, { background: v }))}
        />
      </Section>
      <Section title="Cor do mapa">
        <ColorRow
          value={doc.custom?.color}
          autoLabel="Colorido: uma cor por ramo (tema)"
          onChange={(v) => apply(ops.setCustom(doc, { color: v }))}
        />
        <p className="hint small">{doc.custom?.color ? 'Tema central e todos os ramos na mesma cor.' : 'A = cada ramo com uma cor do tema. Escolha uma cor para deixar tudo numa cor só.'}</p>
      </Section>
      <Section title="Grade de pontos">
        <div className="chips">
          <button className={`chip${doc.custom?.grid !== false ? ' active' : ''}`} onClick={() => apply(ops.setCustom(doc, { grid: undefined }))}>
            Mostrar
          </button>
          <button className={`chip${doc.custom?.grid === false ? ' active' : ''}`} onClick={() => apply(ops.setCustom(doc, { grid: false }))}>
            Ocultar
          </button>
        </div>
      </Section>
      {doc.custom && (
        <button className="link" onClick={() => apply(ops.setCustom(doc, { background: undefined, color: undefined, grid: undefined }))}>
          Restaurar cores do tema
        </button>
      )}
    </>
  );
}

function MarkersPanel() {
  const doc = useStore((s) => s.doc);
  const selected = useStore((s) => s.selected);
  const apply = useStore((s) => s.apply);
  const t = doc.topics[selected];
  if (!t) return null;
  return (
    <>
      {MARKER_GROUPS.map((g) => (
        <Section key={g.id} title={g.label}>
          <div className="marker-row">
            {g.values.map((v) => (
              <button
                key={v.id}
                className={`marker-btn${t.markers?.includes(v.id) ? ' active' : ''}`}
                title={v.label}
                aria-label={v.label}
                aria-pressed={t.markers?.includes(v.id) ?? false}
                onClick={() => apply(ops.toggleMarker(doc, selected, v.id))}
              >
                <MarkerIcon marker={v.id} size={22} />
              </button>
            ))}
          </div>
        </Section>
      ))}
      {(t.markers?.length ?? 0) > 0 && (
        <button className="link" onClick={() => apply(ops.updateTopic(doc, selected, { markers: [] }))}>
          Remover todos os marcadores
        </button>
      )}
    </>
  );
}

function NotePanel() {
  const doc = useStore((s) => s.doc);
  const selected = useStore((s) => s.selected);
  const apply = useStore((s) => s.apply);
  const saved = doc.topics[selected]?.note ?? '';
  const [text, setText] = useState(saved);
  useEffect(() => setText(saved), [selected, saved]);
  const commit = () => {
    const st = useStore.getState();
    const cur = st.doc.topics[selected];
    if (cur && (cur.note ?? '') !== text) apply(ops.updateTopic(st.doc, selected, { note: text.trim() ? text : undefined }));
  };
  return (
    <Section title={`Nota de “${doc.topics[selected]?.title ?? ''}”`}>
      <textarea
        className="note-input"
        value={text}
        placeholder="Escreva detalhes, links ou lembretes deste tópico…"
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.stopPropagation()}
      />
      <p className="hint">A nota é salva ao sair do campo. Tópicos com nota mostram um ícone.</p>
    </Section>
  );
}

function ContentPanel({ onInsertImage }: { onInsertImage(): void }) {
  const doc = useStore((s) => s.doc);
  const selected = useStore((s) => s.selected);
  const linkFocus = useStore((s) => s.linkFocus);
  const apply = useStore((s) => s.apply);
  const t = doc.topics[selected];
  const [link, setLink] = useState(t?.link ?? '');
  const [linkError, setLinkError] = useState(false);
  const [label, setLabel] = useState('');
  const linkRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setLink(t?.link ?? '');
    setLinkError(false);
  }, [selected, t?.link]);
  useEffect(() => {
    if (linkFocus) linkRef.current?.focus();
  }, [linkFocus]);
  if (!t) return null;

  // Lê o valor do próprio campo: o blur pode chegar antes do estado atualizar.
  const commitLink = (link: string) => {
    const st = useStore.getState();
    const cur = st.doc.topics[selected];
    if (!link.trim()) {
      setLinkError(false);
      if (cur?.link) apply(ops.updateTopic(st.doc, selected, { link: undefined }));
      return;
    }
    const norm = ops.normalizeLink(link);
    if (!norm) return setLinkError(true);
    setLinkError(false);
    setLink(norm);
    if (cur && cur.link !== norm) apply(ops.updateTopic(st.doc, selected, { link: norm }));
  };
  const addLabel = () => {
    const v = label.trim();
    if (!v) return;
    apply(ops.setLabels(doc, selected, [...(t.labels ?? []), ...v.split(',')]));
    setLabel('');
  };

  return (
    <>
      <p className="hint">
        Tópico: <strong>{t.title || 'sem título'}</strong>
      </p>
      <Section title="Link">
        <input
          ref={linkRef}
          className={`field${linkError ? ' invalid' : ''}`}
          value={link}
          placeholder="https://exemplo.com ou e-mail"
          aria-label="Link do tópico"
          aria-invalid={linkError}
          onChange={(e) => setLink(e.target.value)}
          onBlur={(e) => commitLink(e.currentTarget.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') commitLink(e.currentTarget.value);
          }}
        />
        {linkError && <p className="field-error">Use um endereço web (https://…) ou um e-mail.</p>}
        {t.link && !linkError && <p className="hint small">Clique no ícone de corrente no tópico para abrir.</p>}
      </Section>
      <Section title="Rótulos">
        {(t.labels?.length ?? 0) > 0 && (
          <div className="label-chips">
            {t.labels!.map((l) => (
              <span key={l} className="label-chip">
                {l}
                <button aria-label={`Remover rótulo ${l}`} title="Remover" onClick={() => apply(ops.setLabels(doc, selected, t.labels!.filter((x) => x !== l)))}>
                  <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
                    <path d="M2.5 2.5l5 5M7.5 2.5l-5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                </button>
              </span>
            ))}
          </div>
        )}
        <div className="field-row">
          <input
            className="field"
            value={label}
            placeholder="Novo rótulo (vírgula separa vários)"
            aria-label="Novo rótulo"
            onChange={(e) => setLabel(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') addLabel();
            }}
          />
          <button className="chip" onClick={addLabel} disabled={!label.trim()}>
            Adicionar
          </button>
        </div>
      </Section>
      <Section title="Imagem">
        {t.image ? (
          <>
            <img className="image-preview" src={t.image.src} alt="" />
            <div className="row">
              <button className="chip" onClick={onInsertImage}>
                Trocar imagem
              </button>
              <button className="chip" onClick={() => apply(ops.updateTopic(doc, selected, { image: undefined }))}>
                Remover
              </button>
            </div>
          </>
        ) : (
          <>
            <button className="chip" onClick={onInsertImage}>
              Escolher imagem…
            </button>
            <p className="hint small">Ou copie uma imagem e cole com Ctrl+V com o tópico selecionado.</p>
          </>
        )}
      </Section>
    </>
  );
}

const ITEM_TITLES: Record<ItemKind, string> = { relation: 'Relação', boundary: 'Limite', summary: 'Resumo' };

function ItemPanel({ kind, id }: { kind: ItemKind; id: string }) {
  const doc = useStore((s) => s.doc);
  const apply = useStore((s) => s.apply);
  const found = ops.getItem(doc, kind, id);
  const [label, setLabel] = useState(found?.label ?? '');
  useEffect(() => setLabel(found?.label ?? ''), [id, found?.label]);
  if (!found) return null;
  const commit = (label: string) => {
    const st = useStore.getState();
    const cur = ops.getItem(st.doc, kind, id);
    if (cur && (cur.label ?? '') !== label) apply(ops.updateItem(st.doc, kind, id, { label }));
  };
  const name = (tid: string) => doc.topics[tid]?.title.split('\n')[0] ?? '';
  const rel = kind === 'relation' ? ops.getItem(doc, 'relation', id) : undefined;
  const sum = kind === 'summary' ? ops.getItem(doc, 'summary', id) : undefined;
  const bnd = kind === 'boundary' ? ops.getItem(doc, 'boundary', id) : undefined;
  return (
    <>
      <h2 className="item-title">{ITEM_TITLES[kind]}</h2>
      <p className="hint">
        {rel && (
          <>
            De <strong>{name(rel.from)}</strong> para <strong>{name(rel.to)}</strong>
          </>
        )}
        {sum && (
          <>
            Resume de <strong>{name(sum.from)}</strong> até <strong>{name(sum.to)}</strong>
          </>
        )}
        {bnd && (
          <>
            Em volta de <strong>{name(bnd.topicId)}</strong> e subtópicos
          </>
        )}
      </p>
      <Section title={kind === 'summary' ? 'Texto do resumo' : 'Rótulo'}>
        <input
          className="field"
          value={label}
          autoFocus
          placeholder={kind === 'summary' ? 'Resumo' : 'Sem rótulo'}
          aria-label="Rótulo"
          onChange={(e) => setLabel(e.target.value)}
          onBlur={(e) => commit(e.currentTarget.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') commit(e.currentTarget.value);
          }}
        />
      </Section>
      {rel && (
        <Section title="Curva">
          <div className="row">
            <button className="chip" onClick={() => apply(ops.updateItem(doc, 'relation', id, { bend: -(rel.bend ?? 0.5) }))}>
              Inverter lado
            </button>
            <button className="chip" onClick={() => apply(ops.updateItem(doc, 'relation', id, { bend: (rel.bend ?? 0.5) === 0 ? 0.5 : 0 }))}>
              {(rel.bend ?? 0.5) === 0 ? 'Curvar' : 'Reta'}
            </button>
            <button className="chip" onClick={() => apply(ops.updateItem(doc, 'relation', id, { from: rel.to, to: rel.from }))}>
              Trocar sentido
            </button>
          </div>
        </Section>
      )}
      <div className="row">
        <button
          className="chip danger"
          onClick={() => {
            apply(ops.removeItem(doc, kind, id));
            useStore.setState({ item: null });
          }}
        >
          Excluir {ITEM_TITLES[kind].toLowerCase()}
        </button>
        <button className="link" onClick={() => useStore.setState({ item: null })}>
          Voltar ao tópico
        </button>
      </div>
    </>
  );
}
