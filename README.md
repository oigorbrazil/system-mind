# System Mind

Editor de mapas mentais que roda no navegador (React + TypeScript), com código, visual e marca próprios.
A análise do Xmind 26.5 (pasta `../analysis/xmind-26.5`) serviu só como referência do tipo de produto:
nenhum código, imagem, texto, formato de arquivo ou lógica de licença do Xmind foi copiado.

## Rodar

```powershell
npm install
npm run preview    # compila e serve o site como em produção (http://localhost:4173)
npm run dev        # desenvolvimento com recarga automática (http://localhost:5199)
npm run build      # gera o site estático em dist/
npm test           # testes do modelo e do layout
npm run typecheck
```

## Onde ficam os mapas

- Os mapas ficam salvos no navegador (IndexedDB), e cada endereço tem a sua própria biblioteca:
  o que você salva em `localhost:4173` não aparece em `localhost:5199` nem em outro navegador.
- `Ctrl+S` salva ali; `Ctrl+Shift+S` salva uma cópia. A tela inicial lista os mapas salvos, e o X
  exclui um deles do navegador (com confirmação).
- Para fazer backup ou levar um mapa para outro lugar: **Exportar › Arquivo .smind**. Para trazê-lo
  de volta, use **Abrir** (`Ctrl+O`) ou arraste o arquivo para a janela.
- Ao fechar a aba com alterações não salvas, o navegador avisa.

## Publicar

O site é estático: publique a pasta `dist/` (gerada por `npm run build`) em qualquer hospedagem
(GitHub Pages, Netlify, Vercel, Cloudflare Pages ou um servidor próprio). Os caminhos são relativos,
então funciona também numa subpasta. Depois da primeira visita ele abre sem internet (service worker
em `src/renderer/public/sw.js`) e pode ser instalado como app pelo navegador (manifesto em
`src/renderer/public/manifest.webmanifest`).

## O que tem na v0.1

**Editor**
- O mapa ocupa a janela inteira; a barra é feita de grupos flutuantes (ícones com dica ao passar o
  mouse): à esquerda início, Arquivo, desfazer/refazer e o nome do mapa; no centro as ações de
  inserir (Tópico, Subtópico, Relação, Resumo, Limite, Inserir); à direita visualização, busca,
  foco, Apresentar, Exportar e Formato. No topo, um desfoque progressivo faz o mapa sumir por trás
  da barra. O painel Formato também flutua, e o "ajustar à tela" usa só a área livre. Zoom e a
  lista de atalhos ficam nos cantos de baixo. Tudo segue o claro/escuro do tema do mapa.
- Tópicos e subtópicos; edição no próprio tópico (duplo clique, Espaço, F2 ou começar a digitar).
- Atalhos: `Tab` subtópico, `Enter` tópico irmão, `Delete` excluir, setas para navegar,
  `Ctrl+/` recolher/expandir, `Ctrl+Z`/`Ctrl+Y` desfazer/refazer (200 passos).
- Arrastar tópicos: soltar no meio vira filho; na borda superior/inferior, vira irmão antes/depois.
- Zoom só do mapa com `Ctrl+roda`, pinça do trackpad ou `Ctrl+=`/`Ctrl+-` (o zoom da página do
  navegador fica desligado); `Ctrl+0` ajusta à tela, arrastar o fundo move o mapa.
- Ramos recolhidos mostram quantos tópicos estão ocultos.

**Estilos e layouts**
- Layouts: mapa mental (dois lados balanceados), lógico à direita/esquerda, organograma, árvore e
  chaves (filhos numa chave vertical com cotovelos arredondados; a espinha passa em degradê da cor
  de um tópico para a do próximo).
- Personalizar o mapa (painel Formato › Mapa): cor do fundo (preto, grafites, azul-noite, branco,
  papel ou qualquer cor), **cor do mapa** (uma cor só para o tema central e todos os ramos, ou o
  colorido do tema) e grade de pontos ligada ou desligada. O texto se ajusta para continuar legível;
  escolher outro tema volta às cores dele. Vale também para a exportação.
- 7 temas: Aurora, Grafite (escuro), Oceano, Floresta, Pôr do sol, Noite (escuro, texto sem caixas,
  imagens grandes; feito para o layout Chaves) e Mono.
- Modelo "Roteiro de vídeo": tema central com imagem e legenda, tópicos em chave no tema Noite.
- Por tópico: forma (arredondado, retângulo, cápsula, sublinhado, sem forma), preenchimento,
  cor do texto, borda, negrito, itálico e tamanho da fonte.
- Marcadores: prioridade 1–5, progresso, bandeiras e símbolos; notas por tópico.

**Mais recursos de mapa mental**
- Relações (`Ctrl+L`, depois clique no destino): setas curvas entre quaisquer tópicos, com rótulo,
  lado da curva e sentido ajustáveis.
- Limites (`Ctrl+B`): contorno com rótulo em volta de um ramo. Resumos (`Ctrl+]`): chave que agrupa
  tópicos irmãos selecionados, com texto próprio.
- Tópicos flutuantes: duplo clique no vazio, ou arraste um tópico para fora do mapa; arrastar um
  flutuante para cima de outro tópico o encaixa de volta.
- Link (`Ctrl+K`, só http(s) e e-mail, abre numa aba nova), rótulos e imagem por tópico (escolher
  arquivo ou colar).
- Seleção múltipla (`Ctrl`/`Shift`+clique, `Ctrl+A`), copiar/recortar/colar subárvores (também como
  texto recuado entre apps), duplicar (`Ctrl+D`), `Alt+setas` para reordenar, recuar e avançar.
- Buscar e substituir (`Ctrl+F`, sem diferenciar acentos), modo foco num ramo (`Ctrl+Shift+F`) e
  estrutura em lista editável só pelo teclado (`Ctrl+Shift+O`).

**Modo apresentação** (botão Apresentar ou `F5`)
- Só o mapa mental inteiro, enquadrado e em tela cheia, sem barra, painel, grade, seleção nem
  controles. O cursor some com o mouse parado. `Esc` sai.
- Roda do mouse (ou `+`/`-`) dá zoom no ponto do cursor; arrastar move o mapa; `0` ou duplo
  clique no vazio volta ao mapa inteiro.
- Clicar num tópico recolhe ou expande o ramo (o número mostra quantos estão ocultos); clicar no
  tema central recolhe ou expande todos os ramos principais. Isso vale só na apresentação: o mapa
  salvo não muda.

**Visual de vidro líquido**
- Barra, docks, painel, menus, busca, avisos, botões e cartões da tela inicial são de vidro:
  fundo desfocado com distorção líquida (filtro SVG), borda chanfrada com brilho e halo suave, e
  hover com efeito de mola. Segue o claro/escuro do tema do mapa. Filtro e cartão reutilizável em
  `src/renderer/components/ui/liquid-glass.tsx`; estilos no fim de `styles.css`.

**Tela de carregamento**
- Ao abrir o site, o logo do System Mind se revela num bloco de vidro (WebGL2) e a tela se dissolve
  na tela inicial (~4 s). Clique ou qualquer tecla pula; com "reduzir movimento" ela passa rápido.
  Componente em `src/renderer/components/ui/liquid-glass-logo-reveal.tsx`, adaptado de
  zanwei/glass-icon-reveal (MIT), sem Tailwind.

**Tela inicial**
- Novo mapa em branco (mapa mental, lógico, organograma, árvore, chaves) ou a partir de modelos
  (Roteiro de vídeo, Brainstorm, Planejamento de projeto, Resumo de estudo, Reunião), com escolha de
  tema e prévia ao vivo.
- Mapas salvos com miniatura, data relativa e busca.
- Volta ao início pelo logo ou `Ctrl+Shift+H`.

**Exportação** (tudo baixado direto pelo navegador)
- PNG em 2x, SVG vetorial, PDF de uma página (o mapa como imagem em alta resolução), Markdown
  (tema → título, principais → seções, resto → listas, notas como citação) e o arquivo `.smind`.
  `Ctrl+Shift+E` exporta PNG.

## Arquitetura

```
src/renderer/platform/  api.ts: contrato de armazenamento e arquivos; web.ts: biblioteca no
                        IndexedDB, downloads, PDF, arrastar arquivos e service worker
src/renderer/model/     documento imutável, temas, aparência e motor de layout (sem DOM)
src/renderer/components Canvas (render, zoom, arrastar, edição), Inspector, ícones e marcadores
src/renderer/export/    SVG, PNG e Markdown
src/renderer/public/    manifesto, service worker e ícones do site
tests/                  testes do modelo e de não sobreposição em todos os layouts
```

Segurança: CSP no build (`script-src 'self'`, sem `object-src`), links só http(s) e mailto, abertos
com `noopener`. Arquivos `.smind` são validados por completo ao abrir.

## Próximos passos possíveis
- Importar e exportar `.xmind`.
- Gráfico de Gantt e tópicos com tarefas/datas.
- PDF vetorial com texto selecionável.
