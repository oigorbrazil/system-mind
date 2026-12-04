// Contrato entre a interface e o armazenamento do navegador (implementado em ./web.ts).

export type MenuCommand =
  | 'home'
  | 'new'
  | 'open'
  | 'save'
  | 'save-as'
  | 'export-png'
  | 'export-svg'
  | 'export-pdf'
  | 'export-md'
  | 'undo'
  | 'redo'
  | 'add-child'
  | 'add-sibling'
  | 'delete'
  | 'zoom-in'
  | 'zoom-out'
  | 'zoom-fit'
  | 'toggle-inspector'
  | 'add-relation'
  | 'add-boundary'
  | 'add-summary'
  | 'add-floating'
  | 'edit-link'
  | 'insert-image'
  | 'duplicate'
  | 'find'
  | 'toggle-outline'
  | 'toggle-focus'
  | 'present';

export interface OpenResult {
  path: string;
  contents: string;
}

export interface RecentEntry {
  path: string;
  name: string;
  openedAt: number;
  /** Miniatura PNG como data URL, quando existir. */
  thumbnail: string | null;
}

export type ExportKind = 'png' | 'svg' | 'md';

export interface SystemMindApi {
  /** Importa um arquivo .smind escolhido no computador para a biblioteca do navegador. */
  openFile(): Promise<OpenResult | null>;
  /** Grava na biblioteca; `path` null cria um mapa novo (ou uma cópia, em "Salvar como"). */
  saveFile(path: string | null, contents: string): Promise<string | null>;
  listRecents(): Promise<RecentEntry[]>;
  openRecent(path: string): Promise<OpenResult | null>;
  /** Exclui o mapa da biblioteca, depois de pedir confirmação. */
  removeRecent(path: string): Promise<void>;
  setThumbnail(path: string, pngDataUrl: string): Promise<void>;
  exportFile(opts: { defaultName: string; kind: ExportKind; data: string; encoding: 'utf8' | 'base64' }): Promise<string | null>;
  exportPdf(opts: { defaultName: string; svg: string; width: number; height: number }): Promise<string | null>;
  /** Arquivos .smind arrastados para a janela. */
  onExternalOpen(listener: (file: OpenResult) => void): () => void;
  /** Liga o aviso do navegador ao fechar a aba com alterações não salvas. */
  setDocumentState(state: { dirty: boolean }): void;
  /** Abre um link http(s) ou mailto numa aba nova. */
  openLink(url: string): Promise<boolean>;
}

export const FILE_EXTENSION = 'smind';
