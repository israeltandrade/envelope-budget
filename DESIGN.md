---
name: Envelope Budget
description: Sistema visual do app local-first de finanças por envelopes — superfícies slate, acento rose contido e números tabulares.
colors:
  ink-900: "oklch(20.8% 0.042 265.755)"
  ink-700: "oklch(37.2% 0.044 257.287)"
  ink-600: "oklch(44.6% 0.043 257.281)"
  ink-500: "oklch(55.4% 0.046 257.417)"
  ink-400: "oklch(70.4% 0.04 256.788)"
  surface-page: "oklch(98.4% 0.003 247.858)"
  surface-card: "#ffffff"
  surface-muted: "oklch(96.8% 0.007 247.896)"
  border-subtle: "oklch(92.9% 0.013 255.508)"
  border-strong: "oklch(86.9% 0.022 252.894)"
  positive: "oklch(59.6% 0.145 163.225)"
  positive-strong: "oklch(50.8% 0.118 165.612)"
  negative: "oklch(58.6% 0.253 17.585)"
  negative-strong: "oklch(51.4% 0.222 16.935)"
  negative-soft: "oklch(96.9% 0.015 12.422)"
  warning: "oklch(47.3% 0.137 46.201)"
  warning-bar: "oklch(76.9% 0.188 70.08)"
  info: "oklch(68.5% 0.169 237.323)"
  info-soft: "oklch(95.1% 0.026 236.824)"
typography:
  display:
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: "2rem"
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: "1.75rem"
    letterSpacing: "-0.025em"
  heading:
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: "1.75rem"
  body:
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: "1.25rem"
  label:
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: "1rem"
    letterSpacing: "0.025em"
  numeric:
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: "1.25rem"
    fontFeature: "'tnum'"
rounded:
  lg: "0.5rem"
  xl: "0.75rem"
  2xl: "1rem"
  full: "9999px"
spacing:
  xs: "0.5rem"
  sm: "0.75rem"
  md: "1rem"
  lg: "1.25rem"
  xl: "1.5rem"
  page: "2rem"
components:
  button-primary:
    backgroundColor: "{colors.ink-900}"
    textColor: "{colors.surface-card}"
    rounded: "{rounded.lg}"
    padding: "0.5rem 1rem"
  button-primary-hover:
    backgroundColor: "{colors.ink-700}"
  button-secondary:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.ink-700}"
    rounded: "{rounded.lg}"
    padding: "0.5rem 1rem"
  button-danger:
    backgroundColor: "{colors.negative}"
    textColor: "{colors.surface-card}"
    rounded: "{rounded.lg}"
    padding: "0.5rem 1rem"
  input:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.ink-900}"
    rounded: "{rounded.lg}"
    padding: "0.5rem 0.75rem"
  card:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.ink-900}"
    rounded: "{rounded.2xl}"
    padding: "1.25rem"
  modal:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.ink-900}"
    rounded: "{rounded.2xl}"
    padding: "1.5rem"
---

# Design System: Envelope Budget

## Overview
**Estrela do Norte criativa: "A Mesa de Conferência"**

O sistema visual de Envelope Budget é uma mesa de conferência financeira: silenciosa, clara e utilitária, com a precisão de um livro-razão e a calma de um caderno de contas bem organizado. A superfície é papel frio em slate claro; cartões brancos contêm as listas, tabelas e formulários; a tinta slate-900 conduz títulos e ações primárias. Nada compete com o número.

A cor só entra onde há significado: rose sinaliza alerta, valor negativo, **Estouro** e ação destrutiva; emerald confirma o que é saudável, a meta atingida em Receitas ou o **Realizado**; amber avisa na faixa de alerta de Envelopes; sky informa; o restante é neutro em slate. O acento rose é contido de propósito — vive em fundos pastel 50/100, bordas 200 e textos 600/700, nunca como cor decorativa ou de marca. A leitura é de aplicativo operacional: densidade compacta, hierarquia por peso e tamanho, números sempre tabulares e alinhados para comparação imediata.

A profundidade é quase plana: bordas finas definem superfícies, sombras leves apenas levantam cartões e modais. Não há sino global, central de notificações nem pilha de toasts; os alertas moram no cartão **Alertas prioritários** do Dashboard e os avisos de formulário ficam inline ao lado do campo. Confirmações e edições destrutivas acontecem em modais da própria interface, com sobreposição escurecida, foco preso e cancelamento explícito.

**Key Characteristics:**
- Superfícies slate claras com cartões brancos de borda fina (`slate-200`) e sombra mínima (`shadow-sm`).
- Tinta slate-900 como cor primária de ação e navegação; nenhum azul de marca.
- Rose contido e semântico (alerta, negativo, Estouro, destruição) e paleta de significado fixa: emerald, amber e sky.
- Numeralidade tabular (`tabular-nums`) em dinheiro, percentuais, contagens, paginação e prévias de exclusão.
- Modais centrados e nativos do produto (overlay `slate-900/50`, `rounded-2xl`, `shadow-xl`), com confirmação explícita para ações irreversíveis.
- Sem sino global, sem toasts globais e sem animações de entrada; movimento restrito a transições de cor e rotação do chevron.

## Colors
Paleta fria de base slate com quatro famílias semânticas estritas; a cor nunca decora, apenas informa.

### Primary
- **Ink Slate** (`oklch(20.8% 0.042 265.755)` / `ink-900`): títulos, texto de ênfase, botão primário, aba ativa e número do total; hover do primário em `ink-700`.
### Semantic
- **Ledger Rose** (`oklch(58.6% 0.253 17.585)` / `negative`): texto de alerta, valores negativos, **Estouro**, saldo abaixo do mínimo e confirmação destrutiva; `negative-strong` (`oklch(51.4% 0.222 16.935)`) aprofunda textos de alerta e títulos de seção de erro.
- **Soft Rose** (`oklch(96.9% 0.015 12.422)` / `negative-soft`): fundo de mensagens de erro, avisos de formulário e linhas de saída no Extrato; rose-100/200 aparecem em pills e bordas de alerta.
- **Realized Emerald** (`oklch(59.6% 0.145 163.225)` / `positive`): valores positivos, **Realizado**, folga saudável, meta atingida/superada em Receitas e mensagens de sucesso; `positive-strong` (`oklch(50.8% 0.118 165.612)`) escurece o **Excedente**.
- **Amber Notice** (`oklch(47.3% 0.137 46.201)` / `warning`): texto de avisos e linha em edição inline; `warning-bar` (`oklch(76.9% 0.188 70.08)`) é o preenchimento da faixa de alerta de Envelopes (75% a 100%, incluindo o limite atingido).
- **Info Sky** (`oklch(68.5% 0.169 237.323)` / `info`): acentos informativos; `info-soft` (`oklch(95.1% 0.026 236.824)`) é o fundo da pill **FNT** e o callout de ajuda usa sky-50 com borda sky-200 e texto sky-900.
### Neutral
- **Page Mist** (`oklch(98.4% 0.003 247.858)` / `surface-page`): fundo do `body` e matiz de blocos internos.
- **Card White** (`#ffffff` / `surface-card`): superfície de cartões, modais, tabelas e cabeçalho.
- **Muted Slate** (`oklch(96.8% 0.007 247.896)` / `surface-muted`): controles, pills de alternância, linhas de cabeçalho de tabela e fundos de hover neutros.
- **Hairline Slate** (`oklch(92.9% 0.013 255.508)` / `border-subtle`): borda de cartões, divisores e contorno de tabelas; `border-strong` (`oklch(86.9% 0.022 252.894)`) delineia inputs e botões secundários.
- **Secondary Inks**: `ink-700` (`oklch(37.2% 0.044 257.287)`) para rótulos e botões secundários; `ink-600` (`oklch(44.6% 0.043 257.281)`) para texto de apoio e números em tabela; `ink-500` (`oklch(55.4% 0.046 257.417)`) para descrições e cabeçalhos de tabela; `ink-400` (`oklch(70.4% 0.04 256.788)`) para placeholders e ícones inativos (não usados como texto informativo). Cartões de resumo, listas e alertas usam apenas a escala slate; não há tokens `gray-*`.

### Named Rules
**The Rose Signal Rule.** Rose nunca é cor de marca nem decoração: aparece apenas como sinal de alerta, valor negativo, Estouro, saldo abaixo do mínimo ou ação destrutiva — em fundos 50/100, bordas 200 ou texto/preenchimento 600/700.
**The Palette Discipline Rule.** Fora de slate, só existem emerald (positivo/meta atingida), rose (negativo/alerta/Estouro), amber (aviso/faixa de alerta) e sky (info); a paleta do gráfico de distribuição nunca usa vermelho ou rosa.

## Typography
**Display / Body / Label Fonts:** Inter com fallback `ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`, declarada em `src/index.css`. Uma única família sem serifa para toda a interface; títulos em negrito com tracking apertado, rótulos em **sentence case** e números sempre tabulares.

### Hierarchy
- **App title** (700, 1.125rem/1.75rem no mobile e 1.875rem/2.25rem a partir de `sm`, tracking -0.025em — `text-lg sm:text-3xl font-bold tracking-tight`): título "Finanças por envelopes" no cabeçalho do app.
- **Display** (700, 1.5rem/2rem, tracking -0.025em — `text-2xl font-bold tracking-tight`): títulos de página (Fontes e planejamento, Movimentações, Dashboard, Backup).
- **Title** (700, 1.25rem/1.75rem, tracking -0.025em — `text-xl font-bold tracking-tight`): título de diálogos e modais.
- **Heading** (600, 1.125rem/1.75rem — `text-lg font-semibold`): títulos de cartões Disclosure e seções da página de Backup.
- **Body** (400, 0.875rem/1.25rem — `text-sm`): texto corrente, células de tabela, campos e botões; descrições auxiliares em `text-sm text-slate-500`.
- **Label** (600, 0.75rem/1rem, tracking 0.025em — `text-xs font-semibold tracking-wide`): cabeçalhos de tabela, sobrescritos de seção e itens de alerta. Cabeçalhos de coluna usam **sentence case** (sem `uppercase`) e nunca quebram no meio do rótulo (`whitespace-nowrap`). A caixa alta permanece apenas no eyebrow da marca, nas pills de sigla FNT/REC/ENV e no micro-label "Total" da rosca.
- **Numeric** (400–600, 0.875rem/1.25rem, `tabular-nums`): dinheiro, percentuais, contagens e paginação; cartões de resumo elevam o valor para `text-2xl font-semibold`.
- **Micro-label** (600, 0.625rem/1rem, tracking 0.025em): rótulo central "Total" da rosca de Distribuição; os cabeçalhos de coluna da lista seguem o Label padrão das tabelas.
- **Eyebrow** (600, 0.75rem/1rem, tracking 0.2em — `text-xs font-semibold uppercase tracking-[0.2em]`): marca "Envelope Budget" no topo do app.

### Named Rules
**The Ledger Type Rule.** Toda comparação numérica usa `tabular-nums` e alinhamento à direita em tabelas e listas; a única exceção monoespaçada é a prévia de exclusão em cascata (`font-mono tabular-nums`), onde o valor precisa congelar a coluna durante a conferência.
**The Sentence Case Rule.** Abas, títulos de página/seção, botões/CTAs e cabeçalhos de tabela usam **sentence case** — apenas a primeira letra em maiúscula, preservando nomes próprios e siglas (`BRL`, `ENV`, `R$`). Não há `uppercase` nesses elementos nem Title Case em botões de criação: "Fontes e planejamento", "Nova fonte", "Valor previsto", "Ações". A caixa alta fica restrita ao eyebrow da marca, às pills FNT/REC/ENV e ao micro-label "Total". O sentence case estende-se a subtítulos de seção (o `hint` do Disclosure), helpers sob campos e conteúdo de `InfoHint`: substantivos comuns do domínio no meio da frase ficam minúsculos (`saldo mínimo`, `envelope`, `receita`, `tipo`, `fontes ativas`, `balanço planejado`, `balanço realizado`); maiúsculas permanecem apenas em siglas/códigos (`FNT`, `REC`, `ENV`, `BRL`, `CSV`, `JSON`) e nos nomes próprios de telas/abas citados como literais (`Extrato`, `Dashboard`).
**The Inline Expansion Rule.** Descrições longas e nomes longos de **Fonte de saldo** no Extrato mostram uma linha truncada por padrão (`truncate`, respectivamente na largura fixa da Descrição e em `max-w-[9rem]`) e oferecem um gatilho acessível por teclado (`aria-expanded`/`aria-controls`) que revela o texto completo no lugar, na altura natural da tabela — sem popover, sem balão e sem rolagem vertical interna; o gatilho só aparece quando `scrollWidth > clientWidth` na prévia renderizada, nunca por contagem de caracteres.

## Layout
- **Container:** coluna centralizada `mx-auto max-w-[1360px] px-4`; cabeçalho fixo `sticky top-0 z-30 h-16` com `border-b border-slate-200 bg-white/95 backdrop-blur`; conteúdo principal com `py-8`.
- **Ritmo vertical:** páginas empilham seções com `space-y-6` (1.5rem); páginas com `SectionNavigator` usam `space-y-8` (2rem) e o alvo de seção recebe `scroll-margin-top: calc(var(--app-header-offset, 64px) + 24px)` — altura real do cabeçalho fixo (medida por `ResizeObserver`, fallback `SECTION_ANCHOR_OFFSET_PX = 64`) mais respiro explícito de 24px (`SECTION_ANCHOR_GAP_PX`) acima do cartão; a última seção efetivamente renderizada da lista de navegação (`Envelopes` sem arquivados; `Itens arquivados` quando há) recebe uma folga inferior dinâmica (`margin-bottom` calculada por `computeTrailingSectionSpace`/`useTrailingSectionSpace` e recalculada em `ResizeObserver`/resize) apenas quando o conteúdo natural não permite ao seu topo alcançar o alvo do cabeçalho fixo (altura real + 24px de respiro), sem `min-h` no cartão — quando o conteúdo restante já basta, a folga é 0; dentro de cartões e formulários usa-se `gap-4`/`gap-5` e `space-y-4`; rodapés de diálogo usam `mt-6` com botões `gap-3` alinhados à direita.
- **Cabeçalho e navegação:** barra fixa em linha única (`mx-auto flex h-full max-w-[1360px] items-center justify-between gap-3 px-4`): marca à esquerda (`min-w-0`, eyebrow sempre visível + linha do `h1` `text-lg sm:text-3xl`, truncável, que ganha o micro-indicador `› <seção ativa>` em qualquer posição de rolagem — inclusive a **primeira seção no topo absoluto** — e, nas seções além da primeira, independentemente da posição; fica limpo apenas quando não há seção ativa ou em abas sem `SectionNavigator`, como Backup; o título e o indicador ficam em `flex min-w-0 items-center gap-4` (respiro horizontal ampliado), com a seta `›` estável (`text-slate-400`, `aria-hidden`) e o rótulo do texto em `self-center`-equivalente `translate-y-[1px] leading-none` (ajuste fino vertical apenas no rótulo), `text-sm font-medium text-slate-600`) e faixa de abas à direita (`min-w-0`, `flex gap-2 overflow-x-auto`, sem wrap, scrollbar oculta) — única região com rolagem horizontal, de modo que o cabeçalho nunca gere overflow de página. Cada aba é botão `shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-sm`; a ativa recebe `bg-slate-900 font-semibold text-white`, as inativas `text-slate-600 hover:bg-slate-100`. O `App` mede a altura real do `<header>` com `ResizeObserver` e publica `--app-header-offset` no `:root` (fallback `SECTION_ANCHOR_OFFSET_PX = 64`), consumida pelas âncoras e pelo `offsetTop` do scrollspy; a marca e as abas nunca duplicam `h1`/`h2`.
- **Grades:** cartões de resumo em `grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3`; formulários em `grid gap-4`/`gap-5` com `sm:grid-cols-2` ou `sm:grid-cols-3`; gráfico de distribuição em `sm:grid-cols-[auto_minmax(0,1fr)]` com `sm:gap-x-10`; duas colunas de progresso no Dashboard em `lg:grid-cols-2`.
- **Breakpoints observados:** variantes padrão `sm` (640px), `lg` (1024px) e `xl` (1280px, exclusiva do `SectionNavigator`) do Tailwind; sem breakpoints customizados.
- **Disclosure:** cartão com cabeçalho `px-5 py-4` (título + contagem + dica; toggle "Mostrar/Ocultar" à direita) e corpo com `border-t border-slate-200`. Ordem canônica das camadas: cabeçalho → faixa de ações (`px-5 py-4 border-b border-slate-200`, ex.: "Nova fonte", "Nova receita", "Novo envelope") → filtros → lista/tabela. Ocultar recolhe ações, filtros e conteúdo.
- **Tabelas:** largura total (`min-w-full`), rolagem horizontal permitida (`overflow-x-auto`); cabeçalho `sticky top-0 z-10 bg-slate-50`; linhas `divide-y divide-slate-100`; altura natural nas listas de planejamento e no Extrato (decisão #30: sem rolagem vertical interna; o cabeçalho sticky atua apenas em contêiner com rolagem interna; no Extrato, a expansão inline de uma descrição cresce a linha na altura natural) e nas colunas do **Previsto × Realizado** e nas mini-tabelas de **Alertas** (decisão #31: mesma regra de altura natural, com paginação de 10 registros na faixa compacta "Mostrando X–Y de N"); a lista de Distribuição mantém teto `max-h-[48rem]` com rolagem interna e paginação de 10 registros — continua sendo a única lista com rolagem vertical interna. **Contrato canônico da paginação compacta (decisão #31):** a faixa usa `border-t border-slate-200 px-0 py-3 text-xs text-slate-600 tabular-nums` — a família visual da paginação do Extrato (bullet **Extrato**), sem o padding horizontal `px-5`, na variante `compact` do componente `Pagination` (a mesma usada em `DistributionChart.tsx`); página ativa `border-slate-900 bg-slate-900 text-white rounded-lg` e setas `rounded-lg border border-slate-300`. "Mostrando X–Y de N" visível com ≥ 1 item; navegação numerada apenas com mais de 10 itens (≥ 2 páginas); `N` conta o conjunto visível (pós-filtro quando a seção tem filtro; total da subseção quando não tem); a faixa assenta *fora* de qualquer `overflow-x-auto`, abaixo da lista/tabela; estado de página independente por coluna/subseção; mudança de conjunto de dados volta à página 1, toggle de visualização preserva. Seções referenciam este contrato em vez de repeti-lo.
- **Densidade:** compacta e escaneável — células `px-5 py-4`, cabeçalhos `px-5 py-3`, cartões `p-5`, rodapé de paginação `px-5 py-3 text-xs`; no Extrato, células e cabeçalhos usam `px-3` (largura compacta do bullet **Extrato**); nas tabelas de **Fontes e planejamento** (Fontes de saldo, Receitas e Envelopes), células e cabeçalhos usam `px-4` (`pl-4 pr-3` na coluna imediatamente à esquerda de **Ações**), com `<colgroup>` compartilhado de 7 colunas a partir de `sm` (`21% / 13% / 14% / 14% / 11% / 15%` + **Ações** sem largura) para alinhar os eixos verticais de dados entre as três tabelas.

### Named Rules
**The Column Rule.** Colunas numéricas são alinhadas à direita com `tabular-nums`; texto à esquerda e ações à direita; nas tabelas de Fontes e planejamento e no Extrato, a coluna **Ações** é compacta e centralizada (padrão Extrato: cabeçalho `text-center`, botões `justify-center`, coluna `w-px min-w-max` com `px-2`, divisória `border-l border-slate-200` contínua do `thead` ao último `td` e respiro simétrico de 8px — `gap-2` entre botões = `px-2` até as bordas da coluna); cabeçalhos de tabela — em todas as tabelas, em Alertas prioritários e na lista de Distribuição — compartilham o mesmo padrão `text-xs font-semibold tracking-wide text-slate-500` (sentence case, sem `uppercase`) com `whitespace-nowrap` (rótulos como "Fonte de saldo" e "Saldo atual" nunca quebram no meio; o cabeçalho de referência usa o rótulo textual compacto em uma linha) e permanecem fixos no topo quando a lista tem rolagem interna (no Extrato, de altura natural, o cabeçalho rola com a página). No Extrato, a coluna **Valor** é `shrink-0 whitespace-nowrap text-right tabular-nums` com largura mínima protegida para nunca cortar o `R$`; a coluna **Descrição** é `min-w-0`/`truncate` (uma linha por padrão) com gatilho `aria-expanded` de expansão inline; o nome em **Fonte de saldo** também é `truncate` em `max-w-[9rem]` com o mesmo gatilho inline; a coluna **Ações** é `shrink-0 whitespace-nowrap` e compacta, com o botão visível **Excluir**. As duas mini-tabelas de Alertas e a lista de Distribuição também compartilham a tipografia das células — nome em `font-medium text-slate-900` e valores em `whitespace-nowrap text-right tabular-nums text-slate-600` (o rose `font-semibold text-rose-700` fica restrito a **Estouro**/**Abaixo do mínimo**) — e um layout comum de colunas numéricas: a partir de `sm`, as mini-tabelas usam `sm:table-fixed sm:w-full` com `<colgroup>` de três colunas iguais em `sm:w-40` (largura dimensionada pelo cabeçalho mais longo, "Abaixo do mínimo", sem corte no meio da palavra), a coluna do nome absorve o restante do cartão (`break-words`) e a distância entre as três colunas à direita é igual nas duas tabelas; abaixo de `sm` o layout volta a auto e a tabela rola no contêiner `overflow-x-auto`.

## Elevation & Depth
Superfícies quase planas: a hierarquia vem de cor de fundo (slate-50 → branco → slate-50/100) e de bordas de 1px; sombras são reservadas a elevação real.

- **Camada 0 — fundo:** `body` em slate-50 (`surface-page`), sem sombra.
- **Camada 1 — cartões:** branco, borda 1px `slate-200`, `rounded-2xl`, `shadow-sm`; é o único nível de sombra no conteúdo de página.
- **Camada 2 — blocos internos:** `bg-slate-50` (resumo importado, cartões de resumo), `bg-slate-100` (pills, segmentos), `bg-amber-50/50` (linha em edição), `bg-emerald-50/60` e `bg-rose-50/60` (linhas por tipo de movimentação) — sem sombra.
- **Camada 3 — popovers informativos e cabeçalho fixo:** callout sky em portal `fixed z-30`, borda `sky-200`, `rounded-xl`, `shadow-lg`; o cabeçalho fixo (`sticky top-0 z-30 h-16`, `bg-white/95 backdrop-blur`, `border-b border-slate-200`) compartilha o `z-30` com o popover — o portal no fim do `body` desenha por cima do cabeçalho (desempate por ordem de DOM).
- **Camada 4 — modais:** overlay fixo `bg-slate-900/50` (`z-50`, `p-4`) com painel branco `rounded-2xl shadow-xl`; `max-w-md` para diálogos padrão e `max-w-2xl` com `max-h-[90vh] overflow-y-auto` para restauração de backup e exclusão em cascata.

**Shadow Vocabulary:**
- `shadow-sm`: cartões de seção, cartões de formulário e segmento ativo do controle de recorte.
- `shadow-lg`: único callout de ajuda (InfoPopover).
- `shadow-xl`: painéis de modal/diálogo sobre o overlay escurecido.

### Named Rules
**The Paper Surface Rule.** Cartões vivem em `rounded-2xl border border-slate-200 bg-white shadow-sm`; nada na página carrega sombra maior, e `shadow-lg`/`shadow-xl` são reservados a popovers e modais.

## Shapes
- **Cartões e modais:** raio de 1rem (`rounded-2xl`) em cartões Disclosure, cartões de formulário, painéis de diálogo e o modal de restauração.
- **Cartões de resumo:** raio de 0.75rem (`rounded-xl`) nos nove cartões de indicadores do Dashboard.
- **Controles:** raio de 0.5rem (`rounded-lg`) em botões, inputs, selects, botões de ação de tabela, paginação e toggle "Mostrar/Ocultar"; o segmento interno do seletor de recorte usa `rounded-md` (0.25rem) dentro de um trilho `rounded-lg`.
- **Formas totalmente arredondadas:** `rounded-full` em pills de referência FNT/REC/ENV, badge de contagem de alertas, trilho e preenchimento da barra de progresso, pontos da distribuição e ponto do alerta.
- **Bordas:** 1px é a espessura única — `slate-200` em cartões e divisores, `slate-300` em controles, `rose-200` em botões/ações destrutivas e blocos de alerta, `sky-200` no callout de ajuda, `slate-900` no botão de página ativo.
- **Corte:** `overflow-hidden` recorta o cartão Disclosure; `overflow-x-auto` isola tabelas largas — inclusive as mini-tabelas de Alertas prioritários, cada uma em seu próprio contêiner de rolagem horizontal; no Extrato e nas tabelas de Fontes e planejamento (Fontes de saldo, Receitas, Envelopes e itens arquivados) a coluna **Ações** fixa-se à direita a partir de `sm` sobre superfície opaca (`bg-white` nas tabelas de planejamento, tom da linha no Extrato) com divisória `border-l border-slate-200` contínua do `thead` ao último `td`, para que os botões nunca fiquem cortados; nenhum uso de cantos assimétricos ou recortes ornamentais.

### Named Rules
**The Quiet Radius Rule.** Cartões e modais ficam em `rounded-2xl` (1rem), cartões de resumo em `rounded-xl` (0.75rem) e controles em `rounded-lg` (0.5rem); não há superfícies clicáveis com cantos retos nem raios maiores que 1rem.

## Components

### Cabeçalho e navegação
Caráter: faixa branca translúcida sóbria, persistente no topo, que ancora a marca e as quatro áreas do app sem competir com o conteúdo.
- **Estrutura:** `<header>` fixo `sticky top-0 z-30 h-16 border-b border-slate-200 bg-white/95 backdrop-blur` em linha única; marca `min-w-0` em eyebrow `text-slate-400` sempre visível + linha do `h1` `text-lg sm:text-3xl font-bold tracking-tight text-slate-900` (truncável). O micro-indicador de seção (breadcrumb) exibe a seção ativa em **qualquer posição de rolagem** — inclusive a **primeira seção no topo absoluto** — e, nas seções além da primeira, independentemente da posição; a linha do `h1` e o indicador formam um `flex min-w-0 items-center gap-4` (respiro horizontal ampliado em relação ao título), com a seta `›` estável (`text-slate-400`, `aria-hidden`) e o rótulo do texto em `flex items-center` no indicador, `translate-y-[1px] leading-none` (ajuste fino vertical apenas no rótulo, para assentar no centro óptico da linha do título sem depender da baseline do `h1`), `text-sm font-medium text-slate-600`, sem duplicar `h1`/`h2` — fica limpo apenas quando **não há seção ativa** ou em abas sem `SectionNavigator` (Backup); `nav` com `aria-label="Áreas do aplicativo"` e `min-w-0`. A altura real do `<header>` é medida com `ResizeObserver` e publicada em `--app-header-offset` no `:root` (fallback `SECTION_ANCHOR_OFFSET_PX = 64`), alimentando o `scroll-margin-top` das seções e o `offsetTop` do scrollspy.
- **Abas:** "Fontes e planejamento", "Movimentações", "Dashboard" e "Backup"; faixa `flex gap-2 overflow-x-auto` sem quebra (`[scrollbar-width:none] [&::-webkit-scrollbar]:hidden`), botões `shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-sm`, ativa com `bg-slate-900 text-white font-semibold` e `aria-current="page"`, inativa `text-slate-600 hover:bg-slate-100`. Sem ícones, sem sino, sem avatar.

### Botões
Caráter: retangulares, firmes e silenciosos; a hierarquia vem do preenchimento (slate-900 → branco → rose-600), nunca de tamanho.
- **Primário:** `rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700`; usado em salvar, registrar, exportar JSON e criar itens.
- **Secundário:** `rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100`; usado em cancelar, importar JSON e exportações CSV.
- **Fantasma/terciário:** cancelar em modal `rounded-lg px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100`.
- **Destrutivo:** confirmação irreversível em `rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-500`; ações de linha "Arquivar"/"Excluir" em `rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-50`.
- **Ações de tabela:** "Editar" em `rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100`.
- **Estados:** `disabled:opacity-60 disabled:cursor-not-allowed` (alguns botões de exportação usam `disabled:opacity-50`); foco visível por anel do navegador ou `focus-visible:ring-2` em pills/ícone de ajuda; não há estado pressionado além do seletor de recorte (`aria-pressed` com `bg-white shadow-sm`).

### Campos de formulário
Caráter: inputs brancos de borda fina que só ganham contraste no foco; erro é sempre rose e imediatamente local ao campo.
- **Input/select padrão:** `w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-slate-500 focus:ring-2 focus:ring-slate-500`; selects gerenciam placeholder com `text-slate-400` e `data-placeholder="true"` para manter a opção vazia apagada.
- **Rótulo:** `mb-1 block text-sm font-medium text-slate-700`; obrigatório ganha asterisco rose via `after:content-['*']` (`text-rose-500`); opcional ganha `(opcional)` em slate-400 via pseudo-elemento; rótulo inválido vira `text-rose-600`.
- **Inválido:** borda `border-rose-400`, `aria-invalid`, texto de erro em bloco `rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700`; avisos de valor em `bg-amber-50`/`bg-amber-100` com texto `text-amber-800`; confirmação de sucesso em `bg-emerald-50` com texto `text-emerald-700`.
- **Valor monetário:** `AmountField` com `inputMode="decimal"`, seleção total ao focar, formatação BRL em pt-BR e aviso transitório quando o valor é ajustado para 2 casas decimais.
- **Data (`type="date"`):** no estado vazio, o `dd/mm/aaaa` é suavizado em `text-slate-400` — o mesmo peso visual dos placeholders `Buscar...`, `Mín.` e `Máx.` dos demais inputs de filtro — e a data preenchida mantém `text-slate-900`; o erro de intervalo invertido (rose) e o foco permanecem inalterados.

### Cartões Disclosure
Caráter: a unidade de organização do app — um cartão branco recolhível com cabeçalho, faixa de ações e corpo.
- **Superfície:** `overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm`; `<details>` nativo com `open` inicial configurável; quando usado como alvo de seção (`data-section-id`), recebe `scroll-margin-top: calc(var(--app-header-offset, 64px) + 24px)` (`SECTION_SCROLL_MARGIN_TOP`), garantindo respiro explícito acima do cartão abaixo do cabeçalho fixo.
- **Resumo:** `cursor-pointer list-none px-5 py-4 transition hover:bg-slate-50`; título `text-lg font-semibold text-slate-900` com contagem `(N)` e adorno opcional `InfoHint`; dica em `mt-1.5 text-sm text-slate-500 whitespace-pre-line`.
- **Toggle:** pill `rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 min-w-[100px]` com "Mostrar"/"Ocultar" e chevron SVG 16px que gira 180° em `duration-200`; `group-hover:bg-slate-200` e `group-focus-within:ring-2 group-focus-within:ring-slate-600`.
- **Corpo:** `border-t border-slate-200`; faixa de ações opcional `flex flex-wrap items-center gap-2 border-b border-slate-200 px-5 py-4`; tabelas ou conteúdo com `p-5`.

### SectionNavigator (abas com seções)
Caráter: índice flutuante silencioso, com ícone temático em contêiner circular e título sempre visível; vive nas abas com seções — Fontes e planejamento, Movimentações e Dashboard — e não é renderizado na aba Backup, que mantém cabeçalho limpo e sem barra inferior.
- **Composição:** um único `<nav>` por aba ativa, com rótulo próprio (`Seções de Fontes e planejamento`, `Seções de Movimentações`, `Seções do Dashboard`); `fixed` na base em telas menores que `xl` (barra compacta, horizontalmente rolável, `padding-bottom: max(0.375rem, env(safe-area-inset-bottom))`, inalterada) e coluna `fixed top-1/2 -translate-y-1/2 w-60` em `xl:` com posição horizontal adaptativa `xl:right-[max(1rem,calc(25vw_-_452px))]` (substituindo o `xl:right-4` anterior). A largura `w-60` (240px) dá folga para o rótulo `Nova movimentação` caber sem truncar; o rótulo do item usa `min-w-0 flex-1 truncate` para quebra controlada sem cortar o círculo do ícone (`shrink-0`). A wrapper da página usa `SECTION_PAGE_CLASS = 'space-y-8 pb-24 xl:pb-0'`, sem gutter lateral (`xl:pr-60` removido) — o navigator flutua sobre o conteúdo alinhado à grade da página, não empurra a largura.
- **Folga final dinâmica:** a última seção efetivamente renderizada da lista de navegação de cada aba (`Envelopes` quando não há itens arquivados; `Itens arquivados` quando há; `Extrato` em Movimentações; `Alertas prioritários` no Dashboard) recebe `margin-bottom` igual a `computeTrailingSectionSpace`: 0 quando o conteúdo natural restante já permite ao topo da seção alcançar `headerOffset + SECTION_ANCHOR_GAP_PX`; caso contrário, o mínimo para compensar a falta de rolagem, incluindo o piso da viewport. `useTrailingSectionSpace` mede o topo da seção e o fim natural do conteúdo (`<main>`), desconta a folga já aplicada e recalcula em `resize`/`ResizeObserver`; a folga nunca é hardcoded em `archived-items` nem estica o cartão com `min-h`.
- **Posicionamento adaptativo (`xl`):** `right: max(1rem, calc(25vw - 452px))` centraliza a barra `w-60` (240px) no espaço livre à direita do container principal. Derivação: o container `max-w-[1360px] px-4` tem borda direita de conteúdo em `50vw + 664px`; o espaço livre à direita é `50vw - 664px`; centralizar a barra nesse espaço dá `(50vw - 664px - 240px) / 2 = 25vw - 452px`, com piso de `1rem` para telas muito estreitas (`max`). Assim o índice acompanha a largura do conteúdo em vez de colar-se na moldura com `right-4`.
- **Conteúdo e fonte única:** seções reais de cada aba, em sentence case — em Fontes e planejamento, **Fontes de saldo** (`Wallet`), **Receitas** (`CircleDollarSign`, cifrão centralizado dentro de um círculo de raio 10 com haste vertical — silhueta circular de peso óptico equilibrado e leitura imediata em 16px, adotada em substituição à antiga sacola de dinheiro por reconhecimento e peso superiores), **Envelopes** (`Mail`, envelope de carta literal) e **Itens arquivados** (`Archive`, presente apenas quando há arquivados); em Movimentações, **Nova movimentação** (`PencilLine`) e **Extrato** (`ReceiptText`); no Dashboard, **Resumo financeiro** (`ChartColumn`), **Previsto × Realizado** (`ArrowLeftRight`), **Distribuição** (`ChartPie`) e **Alertas prioritários** (`TriangleAlert`), na mesma ordem visual dos Disclosures. Siglas `FNT`/`REC`/`ENV` não aparecem no navigator.
- **Links e estados:** `<a href="#…">` com `aria-current="location"` no ativo e ícone SVG inline monocromático (`currentColor`, traço 2px, `viewBox="0 0 24 24"`, `aria-hidden="true"`, `focusable="false"`); círculo em contêiner `rounded-full` (ativo preenchido em `slate-900` com texto branco), item ativo com fundo/contraste `bg-slate-100`/`text-slate-900` e título `font-semibold` — sem barra indicadora lateral (nenhum elemento absoluto no item ativo); anel `focus-visible:ring-2 focus-visible:ring-slate-600` — o estado ativo não depende só de cor.
- **Navegação e Disclosure:** clique/`Enter` chama `preventDefault` (sem alterar `#hash` ou histórico — app sem roteador). O primeiro item (`index === 0`) sempre rola a página ao topo com `window.scrollTo({ top: 0, behavior })` (`auto` com `prefers-reduced-motion`), abrindo antes o `<details>` da primeira seção se estiver fechado, em vez de `scrollIntoView` — assim o `<h2>` da página (com seu `InfoHint`, quando houver) permanece visível abaixo do cabeçalho fixo. Os demais itens abrem o `<details>` da seção alvo (`data-section-id` na `<section>` externa) e rolam até ela com `scrollIntoView({ block: 'start' })`, que respeita o `scroll-margin-top` de altura real do header + 24px de respiro; `prefers-reduced-motion` troca `smooth` por `auto`.
- **Wheel local:** listener `{ passive: false }` exclusivo do `<nav>` (nunca `window`/`document`); normaliza `deltaMode` (`1 → ×16px`, `2 → viewport`), ignora `Ctrl`/`Meta` e dominância horizontal, acumula até o limiar de `24px` (`WHEEL_THRESHOLD_PX`), avança de 1 até 4 seções por gesto conforme a intensidade (degrau de `100px` — `WHEEL_STEP_PX` — e teto de 4 seções por gesto — `MAX_WHEEL_STEPS = 4`), respeita cooldown de `30ms` (`WHEEL_COOLDOWN_MS`), usa fallback de scroll lock de `30ms` (`SCROLL_LOCK_FALLBACK_MS`), absorve rebotes/energia residual em `consume` renovando o cooldown sem disparar uma segunda navegação no mesmo tick e libera a rolagem normal nos extremos.

- **Wheel nas abas do header:** listener `{ passive: false }` exclusivo do `<nav aria-label="Áreas do aplicativo">` do sticky header, amarrado à física do wheel local do `SectionNavigator` com as mesmas decisões Q1–Q5:
  - **Q1 (sem reset de scroll vertical):** a troca de aba por wheel não toca no `scrollY` da página; o positionamento vertical permanece inalterado.
  - **Q2 (revelação horizontal com `scrollIntoView`):** quando a aba alvo ficar fora da visão horizontal, chama `scrollIntoView({ block: 'nearest', inline: 'nearest' })` na aba nova, sem alterar o eixo vertical.
  - **Q3 (sem mover foco):** o foco de teclado não é movido durante o wheel; `aria-current="page"` é atualizado visualmente.
  - **Q4 (guarda de re-seleção):** `activeSection` é limpo só quando `nextTab !== activeTab` (re-clique/re-seleção na aba ativa preserva o breadcrumb).
  - **Q5 (clamp plan..backup sem wrap):** os `steps` de `resolveWheelAction` são clampados ao intervalo `plan..backup` (sem wrap-around/loop infinito). A mesma função `resolveWheelAction` e a constante `WHEEL_COOLDOWN_MS` são reutilizadas, sem duplicar fórmula.

- **Scrollspy:** `IntersectionObserver` no contêiner rolável real (`window` ou `root` injetável) com faixa de ativação 20–30% da viewport abaixo do cabeçalho; o `offsetTop` usa a altura real do header publicada no contexto do App (`--app-header-offset` via `ResizeObserver`, fallback `SECTION_ANCHOR_OFFSET_PX = 64`), em vez de um valor fixo. `IntersectionObserver`, `scroll` e `resize` são coalescidos em um único `requestAnimationFrame` por frame (com cancelamento no cleanup/unmount), evitando alternância concorrente de `activeId`. Fallback geométrico no fim da página (última seção) e em página não rolável (primeira). Toda navegação fixa `activeId` com `scrollLock` até `scrollend` ou `30ms` de fallback; após a liberação, uma seção diferente do alvo programado só é aplicada quando não há nova navegação ativa e a geometria está estável (janela de `120ms` + duas verificações com o mesmo candidato e `scrollTop` parado), impedindo que uma transição suave em curso faça `activeId` piscar/intermediar. Seção condicional removida (ex.: `Itens arquivados` 1 → 0) recua para a seção restante anterior mais próxima. A seção ativa é **sempre** publicada no contexto do cabeçalho para o micro-indicador `› <seção>` (separador em `text-slate-400`) em qualquer posição de rolagem — inclusive a **primeira seção no topo absoluto** — e a publicação só ocorre quando `id`/`label` mudam por valor (sem republicação duplicada); ao trocar de aba, em abas sem `SectionNavigator` (Backup) e na desmontagem do navigator, o cabeçalho fica limpo (`null`).

### Tabelas e listas
Caráter: planilha domesticada — cabeçalho fixo, linhas finas, números à direita e ações à direita.
- **Estrutura:** `table min-w-full divide-y divide-slate-200 text-sm`; `thead` fixo `bg-slate-50`; `th` com `px-5 py-3` e o padrão único de rótulo `text-xs font-semibold tracking-wide text-slate-500 whitespace-nowrap` em sentence case (sem `uppercase`), ordenável quando clicável (seta dupla em SVG 10px, coluna ativa em slate-900, inativa slate-500; botão também `whitespace-nowrap`).
- **Linhas:** `tbody` com `divide-y divide-slate-100`; células `px-5 py-4`; nome do item `font-medium text-slate-900`; valores `text-right tabular-nums text-slate-600`; coluna **Ações** no padrão do Extrato (ver **The Column Rule**): cabeçalho `text-center`, célula compacta `w-px min-w-max ... px-2 py-4` fixa à direita a partir de `sm` com divisória `border-l border-slate-200` contínua do `thead` ao último `td`, botões em `flex items-center justify-center gap-2` (respiro simétrico de 8px entre botões e bordas da coluna).
- **Ordenação:** cabeçalho clicável alterna asc/desc; barra de reset aparece só com ordenação ativa: `border-b border-slate-200 bg-slate-50/70 px-5 py-2 text-xs text-slate-600`, com link `underline underline-offset-2 hover:text-slate-900`.
- **Extrato:** linhas recebem matiz por tipo — Entrada `bg-emerald-50/60`, Saída `bg-rose-50/60`, Transferência `bg-slate-100/60` — com `hover:bg-slate-50`; filtros combináveis em grade `sm:grid-cols-2 lg:grid-cols-3` (3 slots por linha, `items-end`), alinhando perfeitamente as colunas da Linha 1 (**Período** no slot 1, **Descrição** no slot 2, **Tipo** no slot 3) com as da Linha 2 (**Fonte de saldo** no slot 1, **Referência** no slot 2, **Faixa de Valor** no slot 3). Os inputs de período `type="date"` rotulados **Data inicial** e **Data final** (antes **De**/**Até**) ficam no slot 1 da Linha 1 dentro de um `<div className="min-w-0">` com container interno `<div className="grid grid-cols-2 gap-2">` — rótulo individual no topo de cada input, sem o `<fieldset>` aninhado nem o `<legend>` `Período` (`role="group"` removido); o erro inline rose sob o par e o botão textual **Limpar período** ficam abaixo do `grid-cols-2` ocupando a largura do slot; sem select mensal; o estado vazio exibe o `dd/mm/aaaa` suavizado em `text-slate-400` (mesmo peso dos placeholders dos demais inputs de filtro) e a data preenchida mantém `text-slate-900`, com o erro de intervalo invertido (rose) e o foco inalterados; intervalo invertido mostra erro inline em `text-xs font-medium text-rose-700` com `role="alert"` e campos com borda `border-rose-400`, e o botão textual **Limpar período** usa `text-xs font-medium text-slate-600 underline underline-offset-2`; cada filtro individual (**Descrição**, **Tipo**, **Fonte de saldo**, referência e **Faixa de Valor**) tem um botão de limpar no mesmo padrão textual discreto (**Limpar fonte de saldo** no filtro de Fonte de saldo, **Limpar referência** no filtro de referência), visível apenas quando ativo, que zera somente o seu filtro (a referência zera categoria + envelope + fonte de destino de uma vez; o slot composto **Faixa de Valor** no slot 3 da Linha 2 usa `grid grid-cols-2 gap-2` com rótulo individual **Valor mínimo** / **Valor máximo** no topo de cada input e zera ambos juntos), limpa a seleção e retorna à página 1 — **Limpar filtros** continua limpando todos os filtros, a seleção e a página 1; paginação `border-t border-slate-200 px-5 py-3 text-xs text-slate-600` com página ativa `border-slate-900 bg-slate-900 text-white rounded-lg` e setas `rounded-lg border border-slate-300`. A célula **Saldo atual** usa `whitespace-nowrap` para que o sinal negativo de `-R$ ...` nunca quebre em outra linha. A célula **Valor** usa `shrink-0 whitespace-nowrap text-right tabular-nums` e largura mínima protegida (o `R$` nunca é cortado); a célula **Descrição** usa `min-w-0` e `truncate` para manter uma linha por padrão e ceder espaço às colunas da esquerda, com um gatilho acessível (`aria-expanded`) que expande/recolhe o texto completo **inline**, na altura natural da tabela, sem popover e sem rolagem vertical interna; o nome da **Fonte de saldo** em `max-w-[9rem]` usa o mesmo padrão de medição e expansão inline. A célula **Ações** usa `shrink-0 whitespace-nowrap`, superfície opaca do tom da linha (`pinnedBg`: `bg-emerald-50`/`bg-rose-50`/`bg-slate-50`) e, a partir de `sm`, fixa-se à direita (`sm:sticky sm:right-0 sm:z-10 sm:border-l sm:border-slate-200`, com `group-hover:bg-slate-50` acompanhando o hover da linha); o cabeçalho **Ações** fixa-se na mesma borda com fundo `bg-slate-50`. Na célula **Ações** do Extrato, os botões **Editar** e **Excluir** usam `gap-2` — o mesmo ritmo genérico das demais tabelas — e a coluna assenta compacta e **centralizada** sobre os botões: o grupo usa `flex items-center justify-center gap-2`, o cabeçalho **Ações** fica em `text-center`, a célula e o cabeçalho sticky usam `w-px` (shrink-to-content) com `px-2` para que a sobra de largura da tabela não infle a coluna, e a célula **Saldo atual** usa `pl-3 pr-2`, de modo que as quatro distâncias — **Saldo atual** → divisória, divisória → **Editar**, **Editar** → **Excluir** e **Excluir** → borda direita — compartilhem o mesmo ritmo de 8px, com o respiro externo acompanhando o `gap-2`; as células da linha usam `py-4` uniforme (**Descrição** e **Tipo** inclusas), alinhadas às demais colunas, e o gatilho `Expandir`/`Recolher` da Descrição não desloca a linha de base. Na primeira linha de filtros, a grade usa `items-end` para manter os campos **Data inicial**/**Data final**, **Descrição** e **Tipo** alinhados na base, e os quatro rótulos (**Data inicial**, **Data final**, **Descrição**, **Tipo**) compartilham `mb-2 block text-xs font-medium text-slate-600`, no mesmo eixo vertical (sem o `legend` **Período**; os inputs de período são células irmãs na mesma linha). O Extrato usa largura compacta: células e cabeçalhos com `px-3` (a coluna/cabeçalho **Ações** sticky usa `w-px px-2` para o ritmo de bordas sem absorver sobra lateral), **Descrição** passa a `w-[15rem] min-w-[15rem] max-w-none` (absorvendo a sobra de largura liberada pelos caps de 9rem e aproveitando melhor a largura útil), nomes em **Fonte de saldo** e na coluna de referência limitados a `max-w-[9rem]` (`SourceCell` com `w-[9rem] max-w-[9rem] min-w-0` e `headerClassName="w-[9rem] max-w-[9rem]"` nos dois cabeçalhos, com `px-2` nesses `th` para o `SortIcon` não encavalar no rótulo de referência; quando o nome da Fonte de saldo trunca em 9rem, a célula oferece o gatilho inline `Expandir`/`Recolher` com `aria-expanded`/`aria-controls`, medido por `scrollWidth > clientWidth` e crescendo a linha em altura natural, sem popover nem rolagem interna); o cabeçalho e o rótulo do filtro de referência usam o rótulo textual compacto em uma linha só (`REC / ENV / Transf. → FNT`, `whitespace-nowrap`, sem pills embutidas), com nome acessível `Receita / Envelope — Transferência para Fonte de saldo`; a coluna de referência empilha o pill na linha 1 (na Transferência, `Transf. → FNT:`, com `sr-only "para"` entre a seta e o pill) e o nome truncado com `title` na linha 2, com respiro `mt-1` entre as linhas. Na largura padrão (container principal `max-w-[1360px]`, cartão em largura máxima ~83rem, viewport ≥ 1280px, validado em 1280×800 e 1366×768) não há rolagem horizontal e **Saldo atual** fica visível sem corte inicial; abaixo dela, a rolagem permanece isolada no contêiner da tabela com **Ações** sticky à direita. O botão visível **Excluir** (`whitespace-nowrap`) mantém a coluna inteira e visível enquanto as demais colunas rolam horizontalmente no contêiner; abaixo de `sm` a tabela rola até revelar a coluna completa, sem truncar o botão. O aviso completo das consequências — **Excluir permanentemente** e a prévia em cascata — vive no `ConfirmDeleteDialog`, nunca no rótulo da linha. A tabela de itens arquivados segue o mesmo contrato, com superfície `bg-white` na célula fixa. A primeira coluna do Extrato é a de seleção (`w-10 px-3`, checkbox nativo `h-4 w-4 accent-slate-900`, sem sticky): o input nativo é `block mx-auto` dentro da célula `align-middle`, então o checkbox da linha fica centralizado vertical e horizontalmente, independente da quebra de linha de Descrição, Fonte de saldo ou Referência (ao expandir uma descrição, o checkbox acompanha o novo centro da linha); o do cabeçalho usa `align-middle` explícito no `th`, no eixo dos rótulos do cabeçalho; o checkbox do cabeçalho representa apenas a página atual (marcado/indeterminado/desmarcado) e o da linha tem nome acessível com descrição e data. Com ao menos uma seleção, a faixa contextual fica entre os filtros e a tabela, dentro do cartão: `border-b border-slate-200 bg-slate-50 px-5 py-3`, texto `N selecionada`/`N selecionadas` em `text-sm font-medium text-slate-700` e botões `Excluir selecionadas` (contorno rose `border-rose-200 bg-white text-rose-700 hover:bg-rose-50`) e `Limpar seleção` (contorno neutro), ambos `rounded-lg px-3 py-1.5 text-xs font-medium`.
- **Distribuição:** donut de 14rem (`h-56 w-56 rounded-full`) com centro branco `inset-8` exibindo "Total" em micro-label `text-[10px]` e o valor em BRL; paleta funcional de dez cores em ordem fixa — emerald `#10b981`, sky `#0ea5e9`, amber `#f59e0b`, violet `#8b5cf6`, cyan `#06b6d4`, orange `#f97316`, lime `#84cc16`, indigo `#6366f1`, teal `#14b8a6`, yellow `#eab308` — sem vermelho ou rosa, reservados a alerta; legenda com ponto de 0,625rem e nome do item no padrão das células de tabela (`font-medium text-slate-900`), com as colunas `valor` e `participação` em `whitespace-nowrap text-right tabular-nums text-slate-600`, mesma tipografia dos valores das tabelas de Alertas. Cabeçalhos internos da lista (`Item`, `Valor`, `Participação`) seguem o padrão único de coluna (`text-xs font-semibold tracking-wide text-slate-500 whitespace-nowrap`, sentence case); acima de dez itens, os excedentes usam o tom neutro `#64748b` no lugar de repetir cores; abaixo de `sm`, cada linha empilha o nome e, na linha seguinte, valor e participação à direita.
- **Dashboard — Previsto × Realizado:** duas colunas lado a lado a partir de `lg` (empilham em telas estreitas) — **Receitas** à esquerda e **Envelopes** à direita — com divisor sutil no desktop (`lg:border-l lg:border-slate-200 lg:pl-6` na coluna Envelopes, espelhando o ritmo `border-t`/`pt-4` dos Alertas). Cabeçalho por coluna: título em sentence case + subtítulo explicativo por extenso (Receitas: "Planejado vs. realizado de cada receita no período."; Envelopes: "Planejado vs. gasto efetivo de cada envelope no período.") + totalizador discreto em linha própria (`text-xs tabular-nums`): Receitas `Previsto R$ X · Realizado R$ Y`; Envelopes `Previsto R$ X · Gasto R$ Y` — soma do **conjunto geral da coluna**, invariável a página e ao filtro "Ocultar sem realização" (a faixa reflete a página; o totalizador, o total). Linha: nome `truncate` com `title`, marcador discreto `shrink-0 whitespace-nowrap` *fora* do `truncate` — **Estourou** em Envelopes (`gasto > previsto`, `text-rose-600`) e **Excedente** em Receitas (`realizado ≥ previsto`, com `previsto > 0`, `text-emerald-700`) — e valor `R$ X de R$ Y` em `whitespace-nowrap text-right tabular-nums`, alinhado à direita; sem espaço na linha do nome, quebra para a segunda linha ainda alinhado à direita. Altura natural, sem rolagem interna; a paginação segue o **contrato canônico de paginação compacta** (bullet **Tabelas**, decisão #31) — um paginador por coluna, estados de página independentes; alternar o filtro "Ocultar sem realização" volta ambas à página 1 (remount por `key` ou `resetPage`). **Toggle por coluna**: cada coluna do Previsto × Realizado possui um botão discreto de recolher no próprio `h4` (`aria-expanded`/`aria-controls`, chevron 14px girando 180° em `duration-200`, tom `slate-900`); título e contagem permanecem visíveis quando recolhida; ambas começam expandidas; estados independentes (Receitas e Envelopes não se afetam).
- **Pills de referência e contagem:** `FNT` em `bg-sky-100 text-sky-800 ring-sky-200`; `REC` em `bg-emerald-100 text-emerald-800 ring-emerald-200`; `ENV` em `bg-rose-100 text-rose-800 ring-rose-200`; base `inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold uppercase tracking-wide ring-1 ring-inset transition hover:brightness-95`; badge de alertas em `bg-rose-50 text-rose-800` (com alertas) ou `bg-slate-100 text-slate-600` (sem alertas).

### Modais e diálogos
Caráter: portas de confirmação nativas do produto — escuras atrás, claras na frente, com uma ação principal clara e escape sempre visível.
- **Overlay:** `fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4`; clique no fundo cancela quando não está ocupado; rolagem do body travada preservando a largura da barra.
- **Painel:** `w-full max-w-md rounded-2xl bg-white p-6 shadow-xl` em diálogos padrão; restauração de backup e exclusão em cascata usam `max-w-2xl`, `p-8` (restauração) e `max-h-[90vh] overflow-y-auto`.
- **Cabeçalho:** título `text-xl font-bold tracking-tight text-slate-900` ligado por `aria-labelledby`; descrição `mt-2 text-sm text-slate-500`/`text-slate-600`.
- **Ações:** rodapé `mt-6 flex flex-wrap justify-end gap-3` com cancelar à esquerda/fantasma, ação de apoio (ex.: "Baixar backup atual") e confirmação à direita; confirmação destrutiva em rose-600 com hover rose-500.
- **Comportamento:** `role="dialog"`, `aria-modal="true"`, foco preso por Tab/Shift+Tab, Escape fecha (bloqueado durante envio), foco inicial no primeiro campo ou no botão Cancelar em confirmações destrutivas, foco restaurado ao elemento de origem ao fechar; nunca usar `window.confirm`/`window.alert`. O `BackupRestoreModal` usa botão de fundo irmão ao painel (nunca ancestral) e mostra resumo do arquivo em bloco `rounded-xl bg-slate-50 p-4` com linhas `dt`/`dd` e aviso `rounded-lg bg-rose-50 text-rose-700`.
- **Confirmação de exclusão:** resumo de impacto em bloco `rounded-xl border border-rose-200 bg-rose-50 p-4` com contagem e lista das movimentações afetadas (até 20 linhas; excedente em `e mais N Movimentação(ões)…`), total em `font-mono tabular-nums`, e botão final rose-600. O mesmo diálogo confirma exclusões unitárias e em lote; no lote, o título usa plural (`Excluir permanentemente N movimentações?`), a prévia segue `newestFirst`, o rodapé `Total das Movimentações afetadas` é mantido mesmo com tipos misturados e não há aviso adicional de Transferências. Erros de exclusão aparecem inline em `role="alert"` sem fechar o modal; foco inicial em `Cancelar`.

### Barra de progresso e indicadores
Caráter: régua única de leitura do previsto × realizado, com a mesma escala de cor em todo o app.
- **Trilho:** `h-1.5 overflow-hidden rounded-full bg-slate-200`; preenchimento `block h-full rounded-full` com largura limitada a 100% (`clamped`) e `aria-valuemin/max/now/text`.
- **Escala de cor (tabela de cores/limiares):**

  | Contexto | Faixa | Barra | Texto | Significado |
  | --- | --- | --- | --- | --- |
  | Envelopes (`% do previsto`) | `< 75%` | `bg-slate-400` | `text-slate-600` | Neutro (abaixo do limiar) |
  | Envelopes | `75–100%` (inclui `100,0%` exato) | `bg-amber-500` | `text-amber-500` | Faixa de alerta; `100,0%` exato = limite atingido, não é Estouro |
  | Envelopes | `> 100%` ou `100,0%+` (sem teto com gasto) | `bg-rose-600` | `text-rose-600` | Estouro (barra limitada a 100%) |
  | Receitas (`% do previsto`) | `< 100%` | `bg-slate-400` | `text-slate-600` | Neutro (meta ainda não atingida) |
  | Receitas | `≥ 100%` ou `100,0%+` (sem previsão com realizado) | `bg-emerald-700` | `text-emerald-700` | Meta atingida / Excedente (barra limitada a 100%) |

  Sem dados (`previsto = 0` e realizado = 0) exibe `—` discreto (`text-slate-500`) com barra vazia; em Envelopes sem teto e sem gasto a célula exibe `Sem teto` (`text-slate-500`).
- **Rótulo:** percentual em `text-xs tabular-nums whitespace-nowrap` ao lado da barra; valor de resumo em cartões de indicador usa `text-2xl font-semibold` e cor por sinal (`text-emerald-600` positivo, `text-rose-600` negativo, `text-slate-600` zero).
- **Cartões de resumo:** nove cartões no Dashboard em `rounded-xl bg-slate-50 p-4 flex flex-col` (variantes `bg-emerald-50` para receitas realizadas e `bg-rose-50` para gastos realizados), rótulo `text-sm font-medium text-slate-600`, valor `mt-1 text-2xl font-semibold tabular-nums` e descrição `mt-2 text-xs text-slate-600`.

### Alertas e feedback
Caráter: tudo o que precisa de atenção aparece perto do fato; nenhuma notificação global interrompe o fluxo.
- **Dashboard — Alertas prioritários:** cartão Disclosure com badge de contagem no cabeçalho; o corpo traz duas mini-tabelas por categoria — **Envelopes estourados** (`Envelope | Gasto | Previsto | Estouro`) e **Fontes abaixo do mínimo** (`Fonte | Saldo atual | Saldo mínimo | Abaixo do mínimo`). Cada categoria tem **apenas um toggle discreto de recolher** embutido no próprio título (`h4` com botão `aria-expanded`/`aria-controls` e chevron de 14px que gira 180° em `duration-200`, sem repetir o botão pesado do Disclosure principal): título `Envelopes estourados (N)` / `Fontes abaixo do mínimo (N)` em `text-sm font-semibold tracking-wide text-rose-700 tabular-nums` (sentence case, sem `uppercase`) e contagem permanecem visíveis quando recolhida, e ambas começam expandidas. Cabeçalhos de coluna seguem o padrão único `text-xs font-semibold tracking-wide text-slate-500 whitespace-nowrap` (sem `uppercase`) com `scope="col"` e padding compacto `px-4 py-2`. Quando ambas as categorias existem, a segunda abre com separador sutil `border-t border-slate-200` e respiro `pt-4`. Os rótulos vivem exclusivamente nos cabeçalhos de coluna: sem bolinha decorativa, sem separador `·` no corpo (o `·` vive apenas no hint de resumo do cabeçalho do Disclosure) e sem repetição de rótulo por linha. Célula de nome à esquerda em `font-medium text-slate-900` com `break-words`; células numerais à direita em `whitespace-nowrap tabular-nums text-slate-600` sem quebra; as colunas **Estouro** e **Abaixo do mínimo** em `font-semibold tabular-nums text-rose-700` com valor sempre positivo (o sinal negativo aparece apenas no **Saldo atual**, quando é negativo). A partir de `sm`, as duas mini-tabelas compartilham o mesmo layout fixo (`sm:table-fixed sm:w-full` com `<colgroup>` de três colunas numéricas iguais em `sm:w-40`), igualando o ritmo e a distância entre as colunas à direita nas duas tabelas e garantindo que "Abaixo do mínimo" nunca seja cortado; a coluna do nome absorve a largura restante (`break-words`). Cada mini-tabela vive em contêiner `overflow-x-auto`: em mobile (< `sm`) o layout é auto, a tabela rola horizontalmente e os cabeçalhos permanecem a única fonte de rótulos. Paginação (decisão #31): segue o **contrato canônico de paginação compacta** (bullet **Tabelas**) — um paginador por subseção, estados de página independentes; o toggle de recolher preserva a página (reabrir volta à última) e oculta a faixa junto com a tabela; selo de total e hint de resumo contam o total geral, independentes de paginação.
- **Mensagens inline:** erro de página/carga em `rounded-2xl border border-slate-200 bg-white px-5 py-8 text-sm text-rose-700` ou faixa `rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700`; sucesso em `rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700`; aviso em `rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800`; lista de campos faltantes em bloco `bg-rose-50` com título em negrito.
- **Ajuda contextual:** `InfoHint` é um botão de ícone "i" (SVG inline 16px) ao lado de títulos; abre `InfoPopover` em portal `fixed z-30 max-h-[70vh] overflow-y-auto rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-sm leading-relaxed text-sky-900 shadow-lg`, por hover após 700ms ou clique para fixar; Escape, clique fora, rolagem ou resize fecham. **Uso por nível:** um `InfoHint` por título de aba, ao lado do `h2` no mesmo padrão `flex items-center gap-2` (Fontes e planejamento, Movimentações, Dashboard e Backup), com resumo curto da visão da aba; seções Disclosure usam `titleAdornment` apenas para regras curtas (máx. 3 linhas, uma ideia por `<p>`, sem `;` unindo ideias) — ex.: a aba **Dashboard** concentra no `InfoHint` do título a visão consolidada em 3 linhas curtas (recorte do período, leitura do balanço e definições por card); a aba **Movimentações** mantém o `InfoHint` do título contextualizado (nova movimentação, os tipos ENTRADA/SAÍDA/TRANSFERÊNCIA e o extrato) sem repassar conceitos de Fontes de saldo/Envelopes; o **Resumo financeiro** não tem `InfoHint` próprio: cabeçalho com título + dica de período e definições pontuais na descrição de cada card (`mt-2 text-xs text-slate-600`), sem parede de texto.

### Backup
Caráter: duas seções brancas de conferência — uma para o arquivo completo, outra para as planilhas — com o histórico das últimas operações em texto discreto.
- **Cartões:** dois `<section>` `rounded-2xl border border-slate-200 bg-white p-5 shadow-sm`; título `text-lg font-semibold text-slate-900`, descrição `mt-1.5 text-sm text-slate-500` e faixa de botões `mt-4 flex flex-wrap gap-3`.
- **Metadados:** bloco `mt-2 flex flex-col gap-0.5 text-sm text-slate-500` acima dos cartões, com as linhas "Última exportação" e "Última restauração" empilhadas, uma por linha.
- **Restauração:** o modal `max-w-2xl p-8` mostra o resumo do arquivo (Arquivo, Gerado em, Conteúdo por entidade, Arquivados em amber-700 quando houver), o banner de substituição em rose (`rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700`, texto centralizado, largura total, frase fechada: "Esta operação substituirá todos os dados atuais do dispositivo. Para guardá-los, baixe o backup atual antes de confirmar.") e o rodapé `mt-6 flex flex-wrap justify-end gap-3` com **whitespace-nowrap em cada botão**, na ordem **Cancelar** (foco inicial) → **Baixar backup atual** (secundário) → **Restaurar e substituir** (rose-600): ao quebrar em telas estreitas, as linhas permanecem alinhadas à direita e a ação destrutiva fecha a última linha.

### Named Rules
**The Modal Gate Rule.** Toda ação destrutiva ou que substitui dados abre um diálogo do produto (`role="dialog"`, `aria-modal="true"`, overlay `bg-slate-900/50`, painel `rounded-2xl bg-white p-6 shadow-xl`) com Cancelar e confirmação explícita; nunca use `window.confirm`, `window.alert` ou confirmação apenas por toast.
**The Destructive Copy Rule.** O rótulo visível da ação de linha é **Excluir** (curto, em sentence case). O termo completo **Excluir permanentemente**, a prévia em cascata e o aviso de irreversibilidade vivem exclusivamente no `ConfirmDeleteDialog`; o `aria-label` da linha continua contextual (descrição + data).
**The Neutral Instruction Rule.** Orientações de preenchimento e estados iniciais neutros (ex.: o helper do campo **Tipo** vazio em **Nova movimentação**) são texto discreto `text-xs text-slate-500` no contexto imediato do campo — **sem** ícone de alerta (rose/âmbar) e **sem** `role="alert"`. O tom de alerta, o ícone de alerta e `role="alert"` reservam-se a erro de validação após envio, bloqueio real de carga/submissão ou ação irreversível; `role="status"` cobre sucesso e avisos não-bloqueantes.

## Do's and Don'ts
### Do:
- **Do** use `bg-slate-900` para ação primária e aba ativa, com hover `bg-slate-700`, e reserve rose para alerta, negativo, Estouro e destruição.
- **Do** monte cartões com `rounded-2xl border border-slate-200 bg-white shadow-sm` e cabeçalho Disclosure em `px-5 py-4`; mantenha a ordem cabeçalho → ações → filtros → lista.
- **Do** alinhe dinheiro e contagens à direita com `tabular-nums` e formatação pt-BR/BRL; use `text-xs font-semibold tracking-wide text-slate-500 whitespace-nowrap` em cabeçalhos de coluna em sentence case (padrão único entre tabelas, Alertas e Distribuição) e mantenha o `thead` fixo no topo com `sticky top-0 z-10 bg-slate-50` quando houver rolagem interna.
- **Do** mantenha abas, títulos, botões/CTAs e cabeçalhos em sentence case; use "Excluir" na linha e deixe o aviso completo no modal destrutivo.
- **Do** aplique a escala única de progresso: neutro (slate) abaixo do limiar, amber de 75% a 100% em Envelopes (incluindo o `100,0%` exato como limite atingido), rose em Estouro de Envelope e emerald-700 em meta atingida/Excedente de Receita.
- **Do** use inputs e selects `rounded-lg border border-slate-300 px-3 py-2 text-sm` com foco `focus:border-slate-500 focus:ring-2 focus:ring-slate-500`; marque inválido com `border-rose-400`, rótulo rose-600 e mensagem inline `bg-rose-50 text-rose-700`.
- **Do** confirme destruição e restauração em modal do produto com foco inicial em Cancelar, armadilha de foco, Escape e resumo do impacto antes da confirmação.
- **Do** mantenha avisos e sucessos inline ao lado da ação; no Dashboard, concentre alertas no cartão "Alertas prioritários".
- **Do** use os tokens slate, rose, emerald, amber e sky; mantenha `InfoHint`/`InfoPopover` para ajuda contextual e `transition` apenas em hover e na rotação de 200ms do chevron.
### Don't:
- **Don't** adicione sino global, central de notificações, pilha de toasts ou ponto vermelho no cabeçalho; o cabeçalho tem apenas marca e abas.
- **Don't** use rose como cor de marca ou decoração, nem use vermelho/rosa na paleta do gráfico de distribuição.
- **Don't** aplique sombras maiores que `shadow-sm` em cartões; `shadow-lg` é exclusivo do popover de ajuda e `shadow-xl` exclusivo de modais.
- **Don't** use `window.confirm`, `window.alert` ou prompts nativos do navegador para confirmar ações.
- **Don't** crie raios maiores que 1rem (`rounded-2xl`) em superfícies nem use `rounded-full` fora de pills, progresso, pontos e badges.
- **Don't** introduza animações de entrada, transições de layout ou motion decorativo; as únicas transições são cor/opacidade e a rotação do chevron em `duration-200`.
- **Don't** use gradientes como decoração nem ícones externos: o único gradiente é o `conic-gradient` funcional do donut de Distribuição e os ícones são SVGs inline.
- **Don't** use `uppercase` em abas, títulos, botões ou cabeçalhos de tabela, nem Title Case em CTAs de criação; a caixa alta é só do eyebrow da marca, das pills FNT/REC/ENV e do micro-label "Total".
- **Don't** use `font-mono` em valores rotineiros; ele aparece apenas na prévia de exclusão em cascata (`font-mono tabular-nums`).
