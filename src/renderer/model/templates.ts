import * as ops from './doc';
import type { LayoutKind, MindDoc } from './types';

export interface Template {
  id: string;
  name: string;
  description: string;
  layout: LayoutKind;
  /** Tema próprio do modelo; quando definido, ignora o tema escolhido na tela inicial. */
  themeId?: string;
  build(): MindDoc;
}

type Outline = [string, Outline[]?];

/** Monta um mapa a partir de um esboço [título, filhos]. */
function fromOutline(root: Outline, layout: LayoutKind): MindDoc {
  const base = ops.createDoc(root[0]);
  let doc: MindDoc = { ...base, layout };
  // createDoc já cria 4 tópicos de exemplo; o modelo começa do zero.
  for (const c of [...doc.topics[doc.rootId].children]) doc = ops.removeTopic(doc, c);
  const add = (parent: string, items: Outline[] = []) => {
    for (const [title, kids] of items) {
      const r = ops.addChild(doc, parent, title);
      doc = r.doc;
      add(r.id, kids);
    }
  };
  add(doc.rootId, root[1]);
  return doc;
}

const blank = (layout: LayoutKind) => () => ({ ...ops.createDoc(), layout });

export const BLANK_TEMPLATES: Template[] = [
  { id: 'blank-map', name: 'Mapa mental', description: 'Ramos dos dois lados do tema', layout: 'map', build: blank('map') },
  { id: 'blank-logic', name: 'Lógico', description: 'Ideias fluindo para a direita', layout: 'logic-right', build: blank('logic-right') },
  { id: 'blank-org', name: 'Organograma', description: 'Hierarquia de cima para baixo', layout: 'org', build: blank('org') },
  { id: 'blank-tree', name: 'Árvore', description: 'Lista recuada, boa para leitura', layout: 'tree', build: blank('tree') },
  { id: 'blank-bracket', name: 'Chaves', description: 'Tópicos em sequência numa chave', layout: 'bracket', build: blank('bracket') },
];

export const STARTER_TEMPLATES: Template[] = [
  {
    id: 'video',
    name: 'Roteiro de vídeo',
    description: 'Tema com imagem e perguntas em chave, no tema Noite',
    layout: 'bracket',
    themeId: 'noite',
    build: () =>
      fromOutline(
        ['Assunto do vídeo (adicione uma imagem pela aba Conteúdo)', [
          ['Gancho: o que aconteceu?'],
          ['Contexto: por que isso importa agora?'],
          ['Ponto 1: o argumento principal', [['Dado ou exemplo'], ['Imagem de apoio']]],
          ['Ponto 2: o outro lado da história', [['Quem discorda e por quê']]],
          ['Pergunta para o público'],
          ['Fechamento e chamada para ação'],
        ]],
        'bracket',
      ),
  },
  {
    id: 'brainstorm',
    name: 'Brainstorm',
    description: 'Problema, ideias, critérios e próximos passos',
    layout: 'map',
    build: () =>
      fromOutline(
        ['Desafio', [
          ['Problema', [['Quem é afetado?'], ['Qual o impacto?']]],
          ['Ideias', [['Ideia 1'], ['Ideia 2'], ['Ideia 3']]],
          ['Critérios', [['Custo'], ['Prazo'], ['Impacto']]],
          ['Próximos passos', [['Validar com usuários'], ['Escolher uma ideia']]],
        ]],
        'map',
      ),
  },
  {
    id: 'project',
    name: 'Planejamento de projeto',
    description: 'Objetivos, entregas, equipe, riscos e cronograma',
    layout: 'logic-right',
    build: () =>
      fromOutline(
        ['Projeto', [
          ['Objetivos', [['Objetivo principal'], ['Métricas de sucesso']]],
          ['Entregas', [['Fase 1'], ['Fase 2'], ['Lançamento']]],
          ['Equipe', [['Responsável'], ['Participantes']]],
          ['Riscos', [['Risco técnico'], ['Risco de prazo']]],
          ['Cronograma', [['Início'], ['Marcos'], ['Fim']]],
        ]],
        'logic-right',
      ),
  },
  {
    id: 'study',
    name: 'Resumo de estudo',
    description: 'Conceitos, exemplos, dúvidas e revisão',
    layout: 'map',
    build: () =>
      fromOutline(
        ['Assunto', [
          ['Conceitos-chave', [['Definição'], ['Termos importantes']]],
          ['Exemplos', [['Exemplo 1'], ['Exemplo 2']]],
          ['Dúvidas', [['Pergunta para a aula']]],
          ['Revisão', [['Resumo em uma frase'], ['Exercícios']]],
        ]],
        'map',
      ),
  },
  {
    id: 'meeting',
    name: 'Reunião',
    description: 'Pauta, decisões e tarefas com responsáveis',
    layout: 'tree',
    build: () =>
      fromOutline(
        ['Reunião', [
          ['Pauta', [['Assunto 1'], ['Assunto 2']]],
          ['Decisões'],
          ['Tarefas', [['Tarefa — responsável — prazo']]],
          ['Próxima reunião'],
        ]],
        'tree',
      ),
  },
];
