// Armazenamento e arquivos do System Mind no navegador.
// Os mapas ficam numa biblioteca local (IndexedDB); arquivos .smind entram por "Abrir"
// ou arrastando para a janela e saem por download.
import type { ExportKind, OpenResult, RecentEntry, SystemMindApi } from './api';

interface StoredMap {
  path: string;
  name: string;
  contents: string;
  openedAt: number;
  updatedAt: number;
  thumbnail: string | null;
}

const DB_NAME = 'system-mind';
const STORE = 'maps';
const PREFIX = 'web:';

let dbPromise: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'path' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Armazenamento do navegador indisponível.'));
  });
  return dbPromise;
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const req = fn(d.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Falha no armazenamento do navegador.'));
  });
}

const getMap = (path: string) => tx<StoredMap | undefined>('readonly', (s) => s.get(path) as IDBRequest<StoredMap | undefined>);
const putMap = (m: StoredMap) => tx('readwrite', (s) => s.put(m));
const deleteMap = (path: string) => tx('readwrite', (s) => s.delete(path));
const allMaps = () => tx<StoredMap[]>('readonly', (s) => s.getAll() as IDBRequest<StoredMap[]>);

/** Nome de arquivo seguro, com extensão .smind. */
function fileNameFor(raw: string): string {
  const base = raw
    .replace(/\.smind$/i, '')
    .split('\n')[0]
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
    .trim()
    .slice(0, 80);
  return `${base || 'Sem título'}.smind`;
}

function titleOf(contents: string): string {
  try {
    const d = JSON.parse(contents) as { rootId?: string; topics?: Record<string, { title?: string }> };
    return d.topics?.[d.rootId ?? '']?.title ?? '';
  } catch {
    return '';
  }
}

/** O caminho guarda o nome no fim, para o título da janela e os avisos mostrarem algo legível. */
const newPath = (name: string) => `${PREFIX}${crypto.randomUUID()}/${name}`;

let persistAsked = false;
function askPersistence() {
  if (persistAsked) return;
  persistAsked = true;
  // Pede ao navegador para não apagar a biblioteca quando faltar espaço.
  void navigator.storage?.persist?.().catch(() => false);
}

async function storeNew(name: string, contents: string): Promise<string> {
  const now = Date.now();
  const path = newPath(fileNameFor(name));
  await putMap({ path, name: fileNameFor(name), contents, openedAt: now, updatedAt: now, thumbnail: null });
  askPersistence();
  return path;
}

export function downloadBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Escolhe um arquivo .smind no computador; resolve null se a escolha for cancelada. */
function pickFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.smind,application/json' });
    let done = false;
    const finish = (f: File | null) => {
      if (done) return;
      done = true;
      resolve(f);
    };
    input.addEventListener('change', () => finish(input.files?.[0] ?? null));
    input.addEventListener('cancel', () => finish(null));
    input.click();
  });
}

async function importFile(file: File): Promise<OpenResult> {
  const contents = await file.text();
  return { path: await storeNew(file.name, contents), contents };
}

// ---------- PDF ----------

function dataUrlBytes(url: string): Uint8Array {
  const bin = atob(url.slice(url.indexOf(',') + 1));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** PDF de uma página com o mapa rasterizado (JPEG em 2x) no tamanho exato do desenho. */
async function svgToPdf(svg: string, width: number, height: number): Promise<Blob> {
  const MAX = 14000;
  const s = Math.min(2, MAX / width, MAX / height);
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * s));
  canvas.height = Math.max(1, Math.round(height * s));
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const jpeg = dataUrlBytes(canvas.toDataURL('image/jpeg', 0.92));

  const pw = (width * 0.75).toFixed(2);
  const ph = (height * 0.75).toFixed(2);
  const content = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let size = 0;
  const push = (part: string | Uint8Array) => {
    const b = typeof part === 'string' ? enc.encode(part) : part;
    chunks.push(b);
    size += b.length;
  };
  const obj = (n: number, body: string) => {
    offsets[n] = size;
    push(`${n} 0 obj\n${body}\nendobj\n`);
  };
  push('%PDF-1.4\n%âãÏÓ\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  offsets[4] = size;
  push(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
  );
  push(jpeg);
  push('\nendstream\nendobj\n');
  obj(5, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  const xref = size;
  let table = `xref\n0 6\n0000000000 65535 f \n`;
  for (let n = 1; n <= 5; n++) table += `${String(offsets[n]).padStart(10, '0')} 00000 n \n`;
  push(`${table}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}

// ---------- API ----------

const MIME: Record<ExportKind, string> = { png: 'image/png', svg: 'image/svg+xml', md: 'text/markdown' };

let dirty = false;
window.addEventListener('beforeunload', (e) => {
  if (!dirty) return;
  e.preventDefault();
  e.returnValue = '';
});

function createWebApi(): SystemMindApi {
  return {
    async openFile() {
      const file = await pickFile();
      return file ? importFile(file) : null;
    },

    async saveFile(path, contents) {
      const existing = path?.startsWith(PREFIX) ? await getMap(path) : undefined;
      if (existing) {
        await putMap({ ...existing, contents, updatedAt: Date.now(), openedAt: Date.now() });
        return existing.path;
      }
      return storeNew(path ? path.split('/').pop()! : titleOf(contents), contents);
    },

    async listRecents(): Promise<RecentEntry[]> {
      const maps = await allMaps();
      return maps
        .sort((a, b) => b.openedAt - a.openedAt)
        .map((m) => ({ path: m.path, name: m.name.replace(/\.smind$/i, ''), openedAt: m.openedAt, thumbnail: m.thumbnail }));
    },

    async openRecent(path) {
      const m = await getMap(path);
      if (!m) return null;
      await putMap({ ...m, openedAt: Date.now() });
      return { path: m.path, contents: m.contents };
    },

    async removeRecent(path) {
      const m = await getMap(path);
      if (!m) return;
      const name = m.name.replace(/\.smind$/i, '');
      if (window.confirm(`Excluir "${name}" deste navegador? Para guardar uma cópia, abra o mapa e use Exportar › Arquivo .smind antes.`))
        await deleteMap(path);
    },

    async setThumbnail(path, png) {
      const m = await getMap(path);
      if (m) await putMap({ ...m, thumbnail: png });
    },

    async exportFile({ defaultName, kind, data, encoding }) {
      const name = `${defaultName}.${kind}`;
      const blob =
        encoding === 'base64' ? new Blob([dataUrlBytes(`,${data}`) as BlobPart], { type: MIME[kind] }) : new Blob([data], { type: MIME[kind] });
      downloadBlob(name, blob);
      return name;
    },

    async exportPdf({ defaultName, svg, width, height }) {
      const name = `${defaultName}.pdf`;
      downloadBlob(name, await svgToPdf(svg, width, height));
      return name;
    },

    onExternalOpen(listener) {
      // Arrastar um .smind para a janela abre o mapa (imagens seguem para o canvas).
      const isMapDrag = (e: DragEvent) => Array.from(e.dataTransfer?.items ?? []).some((i) => i.kind === 'file' && !i.type.startsWith('image/'));
      const over = (e: DragEvent) => {
        if (isMapDrag(e)) e.preventDefault();
      };
      const drop = (e: DragEvent) => {
        const file = Array.from(e.dataTransfer?.files ?? []).find((f) => /\.smind$/i.test(f.name) || f.type === 'application/json');
        if (!file) return;
        e.preventDefault();
        void importFile(file).then(listener);
      };
      window.addEventListener('dragover', over);
      window.addEventListener('drop', drop);
      return () => {
        window.removeEventListener('dragover', over);
        window.removeEventListener('drop', drop);
      };
    },

    setDocumentState(state) {
      dirty = state.dirty;
    },

    async openLink(url) {
      if (!/^(https?:|mailto:)/i.test(url)) return false;
      window.open(url, '_blank', 'noopener,noreferrer');
      return true;
    },
  };
}

/** Baixa o mapa atual como arquivo .smind (cópia de segurança fora do navegador). */
export function downloadMap(name: string, contents: string) {
  downloadBlob(fileNameFor(name), new Blob([contents], { type: 'application/json' }));
}

export const api = createWebApi();

// Funciona offline e pode ser instalado como app (só em http/https, fora do servidor de desenvolvimento).
if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
