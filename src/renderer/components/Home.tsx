import { useEffect, useMemo, useState } from 'react';
import type { RecentEntry } from '../platform/api';
import { BLANK_TEMPLATES, STARTER_TEMPLATES, type Template } from '../model/templates';
import { THEMES } from '../model/themes';
import type { MindDoc } from '../model/types';
import { buildSvg } from '../export/svg';
import { measure } from '../measure';
import { Icon, LayoutIcon, Logo } from './icons';

import { api } from '../platform/web';
const rtf = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' });

function when(ts: number): string {
  const diff = (ts - Date.now()) / 1000;
  const steps: [number, Intl.RelativeTimeFormatUnit][] = [
    [60, 'second'],
    [60, 'minute'],
    [24, 'hour'],
    [7, 'day'],
    [4.35, 'week'],
    [12, 'month'],
  ];
  let v = diff;
  for (const [size, unit] of steps) {
    if (Math.abs(v) < size) return rtf.format(Math.round(v), unit);
    v /= size;
  }
  return rtf.format(Math.round(v), 'year');
}

interface Props {
  onCreate(doc: MindDoc): void;
  onOpen(): void;
  onOpenRecent(path: string): void;
}

export function Home({ onCreate, onOpen, onOpenRecent }: Props) {
  const [themeId, setThemeId] = useState('aurora');
  const [recents, setRecents] = useState<RecentEntry[] | null>(null);
  const [filter, setFilter] = useState('');

  const refresh = () => void api.listRecents().then(setRecents);
  useEffect(refresh, []);

  const create = (t: Template) => onCreate({ ...t.build(), themeId: t.themeId ?? themeId });

  const hasRecents = (recents?.length ?? 0) > 0;
  const shown = (recents ?? []).filter((r) => r.name.toLowerCase().includes(filter.trim().toLowerCase()));

  return (
    <div className="home">
      <header className="home-header">
        <div className="brand big">
          <Logo size={26} animated />
          <h1>System Mind</h1>
        </div>
        <button className="btn" onClick={onOpen}>
          <Icon name="open" /> Abrir arquivo…
        </button>
      </header>

      <div className="home-body">
        <section className="home-section" style={{ order: hasRecents ? 0 : 1 }}>
          <div className="home-section-head">
            <h2>Recentes</h2>
            {(recents?.length ?? 0) > 4 && (
              <input className="search" placeholder="Buscar nos recentes…" value={filter} onChange={(e) => setFilter(e.target.value)} />
            )}
          </div>
          {recents === null && <p className="empty">Carregando…</p>}
          {recents?.length === 0 && <p className="empty">Nenhum mapa ainda. Crie um acima ou abra um arquivo .smind.</p>}
          {(recents?.length ?? 0) > 0 && (
            <p className="home-note">Os mapas ficam salvos neste navegador. Para levar um mapa para outro lugar, use Exportar › Arquivo .smind.</p>
          )}
          {shown.length > 0 && (
            <div className="recent-grid">
              {shown.map((r, i) => (
                <div key={r.path} className="recent-card" style={{ ['--i' as string]: Math.min(i, 8) }}>
                  <button className="recent-open" onClick={() => onOpenRecent(r.path)} title={r.name}>
                    <span className="thumb">
                      {r.thumbnail ? <img src={r.thumbnail} alt="" /> : <LayoutIcon kind="map" />}
                    </span>
                    <span className="name">{r.name}</span>
                    <span className="desc">{when(r.openedAt)}</span>
                  </button>
                  <button
                    className="recent-remove"
                    title="Excluir do navegador"
                    aria-label={`Excluir ${r.name}`}
                    onClick={async () => {
                      await api.removeRecent(r.path);
                      refresh();
                    }}
                  >
                    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
                      <path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
          )}
          {filter && shown.length === 0 && recents && recents.length > 0 && <p className="empty">Nada encontrado para “{filter}”.</p>}
        </section>
        <section className="home-section" style={{ order: hasRecents ? 1 : 0 }}>
          <div className="home-section-head">
            <h2>Novo mapa</h2>
            <div className="theme-picker" role="radiogroup" aria-label="Tema do novo mapa">
              <span className="theme-picker-label">Tema</span>
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  role="radio"
                  aria-checked={themeId === t.id}
                  className={`theme-dot${themeId === t.id ? ' active' : ''}`}
                  title={t.name}
                  onClick={() => setThemeId(t.id)}
                  style={{ background: `linear-gradient(135deg, ${t.root.fill} 0 50%, ${t.branches[0]} 50% 100%)` }}
                />
              ))}
            </div>
          </div>
          <div className="blank-row">
            {BLANK_TEMPLATES.map((t, i) => (
              <button key={t.id} className="blank-card" style={{ ['--i' as string]: i }} title={t.description} onClick={() => create(t)}>
                <span className="blank-art">
                  <LayoutIcon kind={t.layout} />
                </span>
                <span className="name">{t.name}</span>
              </button>
            ))}
          </div>
          <h2 className="home-sub">Modelos</h2>
          <div className="template-row">
            {STARTER_TEMPLATES.map((t, i) => (
              <TemplateCard key={t.id} template={t} themeId={themeId} index={i + BLANK_TEMPLATES.length} onClick={() => create(t)} />
            ))}
          </div>
        </section>

      </div>
    </div>
  );
}

function TemplateCard({ template, themeId, index, onClick }: { template: Template; themeId: string; index: number; onClick(): void }) {
  const preview = useMemo(() => {
    const { svg } = buildSvg({ ...template.build(), themeId: template.themeId ?? themeId }, measure, { padding: 24 });
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }, [template, themeId]);
  return (
    <button className="template-card" style={{ ['--i' as string]: index }} onClick={onClick}>
      <span className="thumb">
        <img key={preview} src={preview} alt="" />
      </span>
      <span className="name">{template.name}</span>
      <span className="desc">{template.description}</span>
    </button>
  );
}
