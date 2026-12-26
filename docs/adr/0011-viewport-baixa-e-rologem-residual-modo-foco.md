# 11. Adaptação de UI para viewports baixas/escaladas (≤ 720px) e rolagem residual no Modo foco

## Status

Proposto → Aprovado → Implementado → Suportado

## Contexto

Em telas baixas/escaladas (ex.: 1920×1080 a 150%, com viewport CSS de cerca de 1280×720 e altura útil ainda menor), a interface mantinha o ritmo vertical pensado para telas altas: `main` com `py-8`, vão de 48px entre card e setas, summary de seção `py-4`, linhas de tabela `py-4` e filtros em duas linhas. O resultado era rolagem vertical em todas as abas e pouco aproveitamento da altura útil.

No Extrato com Modo foco ativo, mesmo com o teto de 5 itens por página, as duas linhas de filtros somadas ao título da aba e às setas empurravam o paginador e deixavam apenas 4 itens visíveis sem rolar. Em Fontes de saldo, a folga final dinâmica aplicada à seção focada criava um vão em branco sob a seta de transição e uma barra de rolagem artificial. Além disso, o teto fixo de 5 itens não garantia o encaixe quando a altura útil real ficava abaixo de 720px, e o `h2` da aba com seu `InfoHint` consumia altura preciosa no foco em tela curta, ainda que o cabeçalho fixo, a aba ativa e o breadcrumb `› seção` já carregassem o contexto.

A ocultação da Toolbox abaixo de 1872px (Decisão #33) e o fallback para a navegação inferior em 1280×720 são decisões deliberadas aceitas e não são defeitos a corrigir. A lógica da aba Backup não deve ser alterada.

## Decisão

### Perfil curto de viewport derivado da altura

Introduz-se um **perfil curto de viewport**, derivado exclusivamente da altura (`window.innerHeight ≤ 720px`) e reativo a `resize`/zoom:

- **Compactação global em ≤ 720px**, nas abas com `SectionNavigator` (Fontes e planejamento, Movimentações, Dashboard): escala forte controlada do ritmo vertical — vão das setas de 48px para 16px, `main` com padding vertical de 32px para 16px, summary do `Disclosure` de `py-4` para `py-3`, espaçamentos/paddings dos filtros do Extrato reduzidos, linhas das tabelas/listas (Extrato, Fontes de saldo, Receitas, Envelopes, Itens arquivados, tabelas de Alertas e colunas do Previsto × Realizado) de `py-4` para `py-2.5`, paginação de `py-3` para `py-2`, reserva inferior para a barra fixa de navegação reduzida ao necessário (de `pb-24` para `pb-16`). Tipografia, alvos de toque essenciais e ordem do DOM não mudam. Em **≥ 721px**, nada muda em relação à v2.
- **Modo foco em perfil curto**:
  - a folga final dinâmica da seção focada passa a ser zero, eliminando o vão em branco e a rolagem artificial sob a seta (ex.: Fontes de saldo);
  - o `h2` da aba vira `sr-only` e o `InfoHint` é ocultado/não renderizado, mantendo o cabeçalho fixo + aba ativa + breadcrumb;
  - os filtros do Extrato iniciam colapsados por padrão, com toggle acessível (`aria-expanded`/`aria-controls`), indicador discreto de filtros ativos e `Limpar filtros` disponível; ao abrir, a rolagem volta a ser natural. O aceite de zero rolagem vale com filtros colapsados e sem filtros ativos;
  - o teto de itens por página passa a depender da altura: **5 em 641–720px** e **4 em ≤ 640px**, mantendo 5 em **> 720px** (v2). O aviso do Extrato reflete o teto efetivo (`Modo foco: N por página`). Não há cálculo dinâmico de linhas nem perfil por largura.
- **Fora do Modo foco** e em **≥ 721px**, todo o comportamento atual (v2) permanece intacto, inclusive os contratos dos testes congelados.

### Folga final no foco

No Modo foco com perfil curto (`focusMode && innerHeight ≤ 720px`), a folga final dinâmica não é aplicada à seção focada (bloco e card sem `margin-bottom` de folga); a rolagem fica limitada ao conteúdo real. Em Modo foco com altura ≥ 721px e fora do foco, a folga dinâmica continua como na v2.

### Título da aba

No Modo foco com perfil curto, o `h2` da aba recebe ocultação visual mantendo-se acessível como `sr-only` e o `InfoHint` é ocultado/não renderizado. Aplica-se às abas com `SectionNavigator`; a aba Backup não é alterada. Fora dessa condição, `h2` + `InfoHint` seguem como na v2.

### Filtros do Extrato

No Modo foco com perfil curto, os filtros iniciam colapsados por padrão, controlados por estado local e por um botão toggle acessível (`aria-expanded`/`aria-controls`). Quando há filtros ativos e o painel está colapsado, exibir indicador discreto com a contagem por grupo de filtro (Período, Descrição, Tipo, Fonte de saldo, Referência, Faixa de Valor) e manter `Limpar filtros` disponível. Ao expandir, renderizar os campos existentes sem alteração de comportamento; a rolagem natural da página é permitida. Fora da condição, os filtros ficam sempre visíveis e o toggle não aparece.

### Teto por altura no foco

O tamanho efetivo no Modo foco é `min(tamanhoBase, 5)` para `innerHeight > 640px` e `min(tamanhoBase, 4)` para `innerHeight ≤ 640px`; fora do foco devolve o tamanho base intacto. O teto se aplica a todas as listas paginadas já cobertas pela v2: Fontes de saldo, Receitas, Envelopes, Itens arquivados, as duas tabelas de Alertas prioritários, `DistributionChart`, `ProgressListSection` e Extrato. O reset para página 1 ocorre quando o tamanho efetivo muda. O aviso do Extrato exibe o teto efetivo (4 ou 5), mantendo o seletor 10/20/50/100 oculto no foco e restaurado com a preferência persistida ao desligar.

### Sem cálculo dinâmico

Não usar medição de linhas/altura real nem `ResizeObserver` para decidir a quantidade de itens; apenas perfis de altura simples.

### Testes congelados

Nenhum teste existente é editado, incluindo os da v2. Todo comportamento novo fica condicionado ao perfil `≤ 720px` (e `≤ 640px` para o teto 4), mantendo o perfil de teste atual (768/800px) no contrato antigo. Novos testes ficam em arquivos separados.

### Guardrails

Não alterar domínio, núcleo, serviços, lógica da `BackupPage` nem testes congelados.

## Alternativas consideradas

1. **Cálculo dinâmico de linhas por medição/`ResizeObserver`** — descartado: over-engineering; perfis de altura simples são suficientes e testáveis.
2. **Perfil por largura** — descartado: a contagem de itens depende exclusivamente da altura (com filtros colapsados e linhas de altura estável).
3. **Exibir Toolbox abaixo de 1872px** — descartado: decisão deliberada #33; criar novo ponto de acesso é uma decisão separada de UI.
4. **Alterar breakpoint `xl` da coluna lateral de seções** — descartado: em 1280×720 o fallback para a barra inferior é aceito; mexer no breakpoint sobrepõe conteúdo.

## Consequências

- A compactação visual melhora o aproveitamento vertical em telas baixas/escaladas sem regredir o layout em alturas ≥ 721px.
- A eliminação da folga final no foco curto resolve o vão em branco e a rolagem artificial em Fontes de saldo.
- A ocultação do `h2`/`InfoHint` no foco curto libera altura útil sem perder contexto (cabeçalho fixo + aba ativa + breadcrumb).
- Os filtros colapsados do Extrato permitem que a tabela + paginador caibam na viewport com zero rolagem residual.
- O teto adaptativo por altura (5/4) garante o encaixe mesmo quando a altura útil real fica abaixo de 720px.
- Os contratos dos testes congelados (gap-12, folga de 504px em 800px) permanecem intactos.
- Novos testes ficam em arquivos separados (`viewportCurtoT3.test.tsx`, `viewportCurtoT4.test.tsx`).
- A decisão está refletida na Decisão #35 de `especificacao-app.md`; `GLOSSARY.md` permanece focado no domínio financeiro.
- ADR 0010/Decisão #34 permanecem como histórico da v2.

## Alternativas consideradas (continuação)

- **Rolagem interna na seção focada** (contêiner com `overflow-y-auto` próprio) — descartada: cria uma segunda barra de rolagem, muda o dono do scroll, quebra o cabeçalho sticky e as âncoras/scrollspy existentes.
- **Compensação de scrollbar** (`padding-right`/largura reservada) — descartada: apenas disfarça a barra desproporcional; as seções inativas continuam somando altura ao documento.
- **Desmontar as seções inativas no foco** — descartada: perde estado local (paginação, seleção, filtros, formulário preenchido) ao alternar foco e quebra o contrato de DOM montado dos testes congelados.

## Consequências adicionais

- A folga final zero no foco fica restrita ao perfil curto (`≤ 720px`) para preservar o contrato congelado da v2 em altura ≥ 800px.
- O `innerHeight` real em 1920×1080@150% (descontando a barra do navegador) será confirmado na checagem visual; o degrau `≤ 640px` cobre o caso em que a altura útil fica abaixo de 720px.
- A compactação do Previsto × Realizado foi aplicada como redução do espaçamento entre itens (`space-y-5 → space-y-2.5`), já que essas linhas não possuíam padding vertical `py-4` anteriormente.