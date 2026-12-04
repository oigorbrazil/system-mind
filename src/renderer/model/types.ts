export type LayoutKind = 'map' | 'logic-right' | 'logic-left' | 'org' | 'tree' | 'bracket';
export type ShapeKind = 'rounded' | 'rect' | 'pill' | 'underline' | 'none';

export interface TopicStyle {
  fill?: string;
  text?: string;
  border?: string;
  shape?: ShapeKind;
  bold?: boolean;
  italic?: boolean;
  fontSize?: number;
}

/** Imagem embutida no tópico (data URL) com o tamanho de exibição em pixels. */
export interface TopicImage {
  src: string;
  w: number;
  h: number;
}

export interface Topic {
  id: string;
  title: string;
  /** null no tema central e nos tópicos flutuantes. */
  parent: string | null;
  children: string[];
  collapsed?: boolean;
  style?: TopicStyle;
  markers?: string[];
  note?: string;
  /** Endereço http(s) ou mailto. */
  link?: string;
  labels?: string[];
  image?: TopicImage;
}

/** Seta curva entre dois tópicos quaisquer. */
export interface Relation {
  id: string;
  from: string;
  to: string;
  label?: string;
  /** Lado e intensidade da curva (-1 a 1; padrão 0,5). */
  bend?: number;
}

/** Contorno em volta de um tópico e de todos os seus subtópicos. */
export interface Boundary {
  id: string;
  topicId: string;
  label?: string;
}

/** Chave que resume uma sequência de tópicos irmãos (de `from` até `to`). */
export interface Summary {
  id: string;
  from: string;
  to: string;
  label: string;
}

/** Personalização do mapa inteiro; o que não estiver definido vem do tema. */
export interface MapCustom {
  /** Cor do fundo (#rrggbb). */
  background?: string;
  /** Uma cor só para o tema central e todos os ramos (#rrggbb). */
  color?: string;
  /** false esconde a grade de pontos do fundo. */
  grid?: boolean;
}

export interface MindDoc {
  format: 'system-mind';
  version: 1;
  rootId: string;
  topics: Record<string, Topic>;
  layout: LayoutKind;
  themeId: string;
  /** Ajustes do mapa por cima do tema (fundo, cor única, grade). */
  custom?: MapCustom;
  relations?: Relation[];
  boundaries?: Boundary[];
  summaries?: Summary[];
  /** Tópicos soltos no canvas: id → canto superior esquerdo. */
  floating?: Record<string, { x: number; y: number }>;
}

export type ItemKind = 'relation' | 'boundary' | 'summary';
