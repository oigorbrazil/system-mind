import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { MindDoc, Topic } from '../model/types';
import { BOUNDARY_FONT_SIZE, computeLayout, LABEL_FONT_SIZE, LABEL_H, SUMMARY_FONT_SIZE, type MeasureFn, type NodeBox } from '../model/layout';
import { docTheme } from '../model/themes';
import { LinkIcon, MarkerIcon, NoteIcon } from '../components/Markers';

export interface SvgExport {
  svg: string;
  width: number;
  height: number;
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** Desloca um <svg> gerado pelo React para (x, y) dentro do documento SVG. */
const placeIcon = (markup: string, x: number, y: number) => markup.replace('<svg ', `<svg x="${x.toFixed(1)}" y="${y.toFixed(1)}" `);

function topicSvg(n: NodeBox, t: Topic): string {
  const title = t.title;
  const markers = t.markers ?? [];
  const hasNote = !!t.note;
  const { look } = n;
  const boxed = look.shape === 'rounded' || look.shape === 'rect' || look.shape === 'pill';
  const radius = look.shape === 'pill' ? n.h / 2 : look.shape === 'rounded' ? (n.depth === 0 ? 14 : 9) : look.shape === 'rect' ? 2 : 0;
  const out: string[] = [];
  if (boxed) {
    const bw = n.depth === 0 ? 0 : 2;
    out.push(
      `<rect x="${n.x + bw / 2}" y="${n.y + bw / 2}" width="${n.w - bw}" height="${n.h - bw}" rx="${Math.max(0, radius - bw / 2)}" fill="${look.fill}"${
        bw ? ` stroke="${look.border}" stroke-width="${bw}"` : ''
      }/>`,
    );
  } else if (look.fill !== 'transparent') {
    out.push(`<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" fill="${look.fill}"/>`);
  }
  if (look.shape === 'underline') {
    out.push(`<line x1="${n.x}" y1="${n.y + n.h - 1}" x2="${n.x + n.w}" y2="${n.y + n.h - 1}" stroke="${look.border}" stroke-width="2"/>`);
  }

  if (n.image && t.image) {
    const clip = `clip-${t.id}`;
    out.push(
      `<clipPath id="${clip}"><rect x="${n.x + n.image.x}" y="${n.y + n.image.y}" width="${n.image.w}" height="${n.image.h}" rx="6"/></clipPath>` +
        `<image href="${t.image.src}" x="${n.x + n.image.x}" y="${n.y + n.image.y}" width="${n.image.w}" height="${n.image.h}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clip})"/>`,
    );
  }

  // Mesmo arranjo da tela: marcadores, texto e ícones alinhados ao centro da faixa central.
  let x = n.x + look.padX;
  const cy = n.y + n.row.y + n.row.h / 2;
  for (const m of markers) {
    out.push(placeIcon(renderToStaticMarkup(createElement(MarkerIcon, { marker: m, size: n.markerSize })), x, cy - n.markerSize / 2));
    x += n.markerSize + 4;
  }
  if (markers.length) x += 2;
  const textTop = cy - (n.lines.length * n.lineHeight) / 2;
  const style = `font-family:${esc(look.font)};font-size:${look.fontSize}px;font-weight:${look.fontWeight}${look.italic ? ';font-style:italic' : ''}`;
  const center = n.align === 'center';
  const tx = center ? n.x + n.w / 2 : x;
  const tspans = n.lines
    .map((line, i) => `<tspan x="${tx.toFixed(1)}" y="${(textTop + i * n.lineHeight + n.lineHeight / 2).toFixed(1)}">${esc(line)}</tspan>`)
    .join('');
  out.push(
    `<text fill="${look.text}" style="${style}" dominant-baseline="central"${center ? ' text-anchor="middle"' : ''} xml:space="preserve">${tspans}</text>`,
  );
  let rx = n.x + n.w - look.padX - n.markerSize;
  if (t.link) {
    out.push(
      `<a href="${esc(t.link)}">${placeIcon(renderToStaticMarkup(createElement(LinkIcon, { size: n.markerSize, color: look.text })), rx, cy - n.markerSize / 2)}</a>`,
    );
    rx -= n.markerSize + 6;
  }
  if (hasNote) {
    out.push(placeIcon(renderToStaticMarkup(createElement(NoteIcon, { size: n.markerSize, color: look.text })), rx, cy - n.markerSize / 2));
  }
  for (const l of n.labels) {
    out.push(
      `<rect x="${n.x + l.x}" y="${n.y + l.y}" width="${l.w}" height="${LABEL_H}" rx="9" fill="${look.branch}" fill-opacity="0.18"/>` +
        `<text x="${(n.x + l.x + l.w / 2).toFixed(1)}" y="${(n.y + l.y + LABEL_H / 2).toFixed(1)}" fill="${look.text}" text-anchor="middle" dominant-baseline="central" style="font-family:${esc(look.font)};font-size:${LABEL_FONT_SIZE}px;font-weight:600">${esc(l.text)}</text>`,
    );
  }
  return `<g data-title="${esc(title.slice(0, 80))}">${out.join('')}</g>`;
}

/** Prefixo único por exportação: várias prévias na mesma página não podem repetir ids. */
let svgSeq = 0;

export function buildSvg(doc: MindDoc, measure: MeasureFn, opts: { background?: boolean; padding?: number } = {}): SvgExport {
  const theme = docTheme(doc);
  const L = computeLayout(doc, theme, measure);
  const pad = opts.padding ?? 32;
  const x0 = L.bounds.x - pad;
  const y0 = L.bounds.y - pad;
  const width = Math.ceil(L.bounds.w + pad * 2);
  const height = Math.ceil(L.bounds.h + pad * 2);

  const parts: string[] = [];
  if (opts.background !== false) parts.push(`<rect x="${x0}" y="${y0}" width="${width}" height="${height}" fill="${theme.canvas}"/>`);
  const font = esc(theme.font);
  for (const b of L.boundaries) {
    parts.push(
      `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="14" fill="${b.color}" fill-opacity="0.08" stroke="${b.color}" stroke-width="1.5" stroke-dasharray="6 5"/>`,
    );
    if (b.tag)
      parts.push(
        `<rect x="${b.tag.x}" y="${b.tag.y}" width="${b.tag.w}" height="${b.tag.h}" rx="6" fill="${b.color}"/>` +
          `<text x="${b.tag.x + 8}" y="${b.tag.y + b.tag.h / 2}" fill="#fff" dominant-baseline="central" style="font-family:${font};font-size:${BOUNDARY_FONT_SIZE}px;font-weight:600">${esc(b.label)}</text>`,
      );
  }
  const gid = `sm${++svgSeq}`;
  L.edges.forEach((e, i) => {
    let stroke = e.color;
    if (e.grad) {
      stroke = `url(#${gid}-g${i})`;
      parts.push(
        `<linearGradient id="${gid}-g${i}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${e.grad.y1}" y2="${e.grad.y2}">` +
          `<stop offset="0" stop-color="${e.grad.from}"/><stop offset="1" stop-color="${e.grad.to}"/></linearGradient>`,
      );
    }
    parts.push(`<path d="${e.path}" stroke="${stroke}" stroke-width="${e.width}" fill="none" stroke-linecap="round"/>`);
  });
  for (const sm of L.summaries) {
    parts.push(`<path d="${sm.path}" stroke="${sm.color}" stroke-width="2" fill="none" stroke-linecap="round"/>`);
  }
  for (const id of L.order) parts.push(topicSvg(L.nodes[id], doc.topics[id]));
  for (const sm of L.summaries) {
    const b = sm.box;
    parts.push(
      `<rect x="${b.x + 1}" y="${b.y + 1}" width="${b.w - 2}" height="${b.h - 2}" rx="13" fill="${sm.color}" fill-opacity="0.14" stroke="${sm.color}" stroke-width="2"/>` +
        `<text x="${b.x + b.w / 2}" y="${b.y + b.h / 2}" fill="${theme.subText}" text-anchor="middle" dominant-baseline="central" style="font-family:${font};font-size:${SUMMARY_FONT_SIZE}px;font-weight:600">${esc(sm.label)}</text>`,
    );
  }
  if (L.relations.length) {
    const c = L.relations[0].color;
    parts.push(
      `<defs><marker id="rel-arrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1,1 L9,5 L1,9" fill="none" stroke="${c}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>`,
    );
  }
  for (const r of L.relations) {
    parts.push(`<path d="${r.path}" stroke="${r.color}" stroke-width="2" stroke-dasharray="7 5" fill="none" marker-end="url(#rel-arrow)"/>`);
    if (r.label) {
      const w = Math.ceil(measure(r.label, `600 12px ${theme.font}`)) + 16;
      parts.push(
        `<rect x="${r.labelAt.x - w / 2}" y="${r.labelAt.y - 11}" width="${w}" height="22" rx="10" fill="${theme.canvas}"/>` +
          `<text x="${r.labelAt.x}" y="${r.labelAt.y}" fill="${theme.subText}" text-anchor="middle" dominant-baseline="central" style="font-family:${font};font-size:12px;font-weight:600">${esc(r.label)}</text>`,
      );
    }
  }
  for (const id of L.order) {
    const n = L.nodes[id];
    if (!n.collapseAt) continue;
    const { x, y } = n.collapseAt;
    parts.push(
      `<circle cx="${x}" cy="${y}" r="10" fill="${theme.canvas}" stroke="${n.look.branch}" stroke-width="1.5"/>` +
        `<text x="${x}" y="${y}" fill="${n.look.branch}" text-anchor="middle" dominant-baseline="central" style="font-family:${esc(
          theme.font,
        )};font-size:11px;font-weight:700">${n.hiddenCount}</text>`,
    );
  }

  const title = esc(doc.topics[doc.rootId].title.split('\n')[0]);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="${x0} ${y0} ${width} ${height}">` +
    `<title>${title}</title>${parts.join('')}</svg>`;
  return { svg, width, height };
}

/** Rasteriza o SVG num PNG. A escala é reduzida se a imagem passar do limite do canvas. */
export async function svgToPng(exp: SvgExport, scale = 2): Promise<Blob> {
  const MAX = 16000;
  const s = Math.min(scale, MAX / exp.width, MAX / exp.height);
  const img = new Image();
  img.decoding = 'async';
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(exp.svg)}`;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(exp.width * s));
  canvas.height = Math.max(1, Math.round(exp.height * s));
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Falha ao gerar PNG.'))), 'image/png'));
}

/** Miniatura pequena para a tela inicial (data URL PNG). */
export async function thumbnail(doc: MindDoc, measure: MeasureFn, maxW = 360, maxH = 220): Promise<string> {
  const exp = buildSvg(doc, measure, { padding: 40 });
  const blob = await svgToPng(exp, Math.min(maxW / exp.width, maxH / exp.height, 1));
  return new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.readAsDataURL(blob);
  });
}
