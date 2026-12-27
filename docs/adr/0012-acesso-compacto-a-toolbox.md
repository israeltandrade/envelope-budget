# 12. Acesso compacto à Toolbox em viewports baixas/escaladas e abaixo de 1872px

## Status

Proposto → Aprovado → Implementado → Suportado

## Contexto

A Toolbox lateral só aparece em viewports com largura `≥ 1872px` (Decisão #33). Em telas baixas/escaladas (ex.: 1920×1080 a 150%, com viewport CSS ~1280×720) e em qualquer largura abaixo de 1872px, o usuário perde o acesso rápido ao **Modo foco**, às **Notas** (geral, da aba, da seção) e a uma navegação rápida entre as seções da aba ativa. A v3 (ADR 0011 / Decisão #35) melhorou a densidade vertical dessas telas, mas registrou explicitamente que exibir a Toolbox abaixo de 1872px era descartado e que criar um novo ponto de acesso era uma decisão separada de UI.

Há duas restrições estruturais que moldam a solução:

- os testes congelados do cabeçalho rodam em 1024×768 (onde o critério compacto é verdadeiro), afirmam que o `<header>` contém exatamente os quatro botões de aba e comparam o HTML do cabeçalho; qualquer controle novo dentro da tag `<header>` quebraria esses contratos;
- os testes congelados da Toolbox lateral afirmam que abrir uma Nota pela lateral não instancia diálogo algum; compartilhar o estado de "Nota aberta" entre os dois acessos quebraria essa asserção no viewport de teste.

As Notas continuam sendo uma casca visual interativa (placeholder sem editor/salvamento), em paridade com a v1 da Toolbox (Decisão #33).

## Decisão

### Gatilhos irmãos do `<header>`, fora da tag

O acesso compacto é um componente renderizado no nível do `App`, como **irmão do `<header>`** no DOM (`ToolboxCompacta`), nunca descendente da tag. O cabeçalho preserva exatamente os quatro botões de aba e seu contrato congelado.

O grupo usa `fieldset` com `aria-label="Acesso compacto à Toolbox"` e expõe dois controles:

1. **Modo foco** — botão rápido com `aria-label`/`title` `Modo foco`, `aria-pressed` ligado ao mesmo `focusMode` do `FocusModeContext` usado pela Toolbox lateral (estado compartilhado), com o mesmo par de ícones `Eye`/`EyeOff` e a mesma barra indicadora inferior `aria-hidden`; alterna o foco em um clique.
2. **Ferramentas** — botão `⋯` com `aria-label`/`title` `Ferramentas`, `aria-expanded` refletindo o popover e `aria-controls="toolbox-compacto"` apontando para o id do popover.

O **Tema escuro** fica restrito à coluna lateral e **não** é duplicado no acesso compacto; o **Modo foco** também não é duplicado dentro do popover.

### Critério de visibilidade OR e fronteira testável

O hook `useViewportProfile` passa a rastrear também a **largura** além da altura, reativo a `resize`/zoom, e expõe `isCompactToolbox`:

```
isCompactToolbox = width < 1872 || height <= 720
```

com a constante `COMPACT_TOOLBOX_WIDTH_BREAKPOINT = 1872` e a função pura `resolveViewportProfile(height, width)`. As fronteiras exatas são fixadas por teste: `1871×900` e `1872×720` visíveis; `1872×721` e `1900×721` ocultos; `1900×720` e `1900×719` visíveis. Fora do perfil compacto o componente não é montado; ao cruzar para fora em resize, popover e modal em aberto são fechados.

### Coexistência largo+baixo

Quando `largura ≥ 1872px` **e** `altura ≤ 720px`, a coluna lateral e o acesso compacto coexistem visíveis. A coexistência é aceita e benigna: a coluna alta transborda verticalmente nesse cenário, enquanto o gatilho compacto garante o acesso. O CSS da coluna lateral (`hidden min-[1872px]:flex`) e seu comportamento **não são alterados**; não se esconde a coluna lateral. Em `≥ 1872px` e `≥ 721px`, o acesso compacto não é renderizado e a coluna lateral segue como ferramenta primária.

### Posicionamento e camadas

O grupo é `fixed` na faixa do cabeçalho (`left-1/2 top-0 -translate-x-1/2`, `h-16`, `z-40`), acima do cabeçalho (`z-30`) e abaixo dos modais (`z-50`), fora do fluxo do documento: não desloca tabs, tabelas nem a barra inferior de seções. Para assentar no **vão entre a marca e as abas** sem sobrepor nenhuma das duas (e sem medição dinâmica nem alteração do DOM/classe do `<header>` — contrato de snapshot congelado), uma media query estática em `src/index.css` no mesmo critério OR (`max-width: 1871.98px` ou `max-height: 720px`) converte o contêiner interno do header em grid de 3 colunas com um vão central reservado de `7rem` (`minmax(0,1fr) 7rem minmax(0,1fr)`, mantendo o `gap-3` existente): a marca assenta na coluna 1 (`justify-self: start`) e as abas na coluna 3 (`justify-self: end`), com o grupo (86px) centralizado no vão. O popover abre logo abaixo do grupo (`absolute top-full mt-2 w-64`, `z-40`, `shadow-sm`) e é transitório. O acesso não altera o DOM, a medição ou o layout do `<main>`.

### Popover: atalhos de seção e abridores de Nota

O popover é uma `<section id="toolbox-compacto" aria-label="Ferramentas">` não-modal, sem `role="dialog"` nem `aria-modal`. Contém:

- **Atalhos de seção** da aba ativa, renderizados como lista (`ul aria-label="Atalhos de seção"` com `li > button`), **nunca** como `<nav>` — preservando a contagem de landmarks de navegação dos testes existentes. A lista é publicada pelo `SectionNavigator` no contexto do cabeçalho (`pageSections`), acompanha ao vivo a aba ativa, fica vazia na aba **Backup** (limpeza no unmount/troca de aba, sem seções fantasmas) e fica **oculta em Modo foco**. O clique reutiliza o helper de navegação por âncora existente (`navigateToSection`) e publica a seção no indicador do cabeçalho (`setActiveSection`), em paridade com a barra inferior — sem nova lógica de domínio; o popover permanece aberto após o clique.
- Os **três abridores de Nota** (`Nota geral`, `Nota da aba`, `Nota da seção`), cada um com `aria-expanded` e `aria-controls="toolbox-compacto-nota"`.

### Modal de Nota por reuso do diálogo compartilhado

Abrir uma Nota fecha o popover e abre um modal pelo componente `Dialog` compartilhado: `id="toolbox-compacto-nota"`, `role="dialog"`, `aria-modal="true"`, backdrop `fixed inset-0 z-50` centralizado, fechamento por `Esc`, clique no backdrop ou botão **Fechar**, foco preso e restaurado. O conteúdo mantém paridade com a Decisão #33: título contextual (geral → `Nota geral`; aba → `Nota da aba — <aba ativa>`; seção → `Nota da seção — <seção ativa>` ou `Nota da seção — Sem seção ativa`, inclusive na aba Backup), botão **Fechar** e área placeholder vazia `aria-hidden` — **sem** editor (`textarea`/`input`/`contenteditable`) nem salvamento. O painel recebe `max-h-[calc(100dvh-2rem)] overflow-y-auto` para caber nos perfis curtos de 720px e 640px.

O estado de "qual Nota está aberta" no acesso compacto é **independente** do estado do drawer da Toolbox lateral: abrir Nota pela lateral nunca instancia o modal compacto, e abrir Nota compacta não fecha nem altera o drawer lateral. Abrir uma Nota fecha o popover e instancia um único modal cujo título contextual deriva da aba/seção ativas no momento da abertura; encerrá-lo por **Fechar**, `Esc` ou clique no backdrop limpa o estado compacto (ao reabrir o popover, todos os abridores têm `aria-expanded=false`).

### Fechamento do popover

O popover fecha por **clique-fora**, **`Esc`** e **perda de foco** para fora do grupo de gatilhos. Permanece aberto ao interagir com o próprio grupo (botão de Modo foco irmão, foco/clique no popover) e ao interagir com as abas do cabeçalho (ponteiro **ou** teclado) — a troca de aba o mantém aberto e atualiza os atalhos ao vivo. Fecha ao abrir uma Nota e ao sair do perfil compacto.

### Guardrails

Reaproveitam-se o `FocusModeContext`, o helper `navigateToSection`, o `Dialog` compartilhado e o contexto do cabeçalho; não há estado compartilhado novo nem chamada a serviços, domínio, núcleo ou Backup. Nada é gravado em `localStorage`/`sessionStorage`/IndexedDB. Não se alteram `src/domain/`, `src/core/`, serviços, `BackupPage`, a Toolbox lateral (CSS inclusive), a barra inferior de seções, o breakpoint `xl`/1872, os testes congelados nem `GLOSSARY.md` (que permanece focado no domínio financeiro, sem termos de UI).

## Alternativas consideradas

1. **Colocar os controles dentro do `<header>`** — descartado: quebra os contratos congelados (4 botões de aba e snapshot do HTML do cabeçalho) no viewport de teste 1024×768, onde o critério compacto é verdadeiro.
2. **Alterar o breakpoint da coluna lateral para aparecer abaixo de 1872px** — descartado: a coluna sobreporia o conteúdo e contraria a Decisão #33 e a advertência do ADR 0011.
3. **Duplicar Modo foco e/ou Tema escuro no popover** — descartado: Foco já tem controle rápido no botão irmão (evita duplicação de estado/ação) e o Tema escuro mantém o acesso compacto enxuto.
4. **Compartilhar o estado de Nota com a Toolbox lateral** — descartado: abrir Nota pela lateral instanciaria o diálogo compacto e quebraria a asserção congelada de "sem diálogo" em 1024px.
5. **Renderizar os atalhos como `<nav>`** — descartado: alteraria a contagem de landmarks de navegação e os contratos de teste existentes; uma lista simples resolve.
6. **Esconder a coluna lateral na coexistência largo+baixo** — descartado: a spec pede ambos visíveis e o CSS da coluna é contrato congelado; a coluna alta transborda, mas o gatilho garante o acesso.
7. **Cálculo dinâmico de posição/altura por medição ou `ResizeObserver` no popover** — descartado: perfis simples e classes fixas já atendem e são testáveis, seguindo a regra do ADR 0011.

## Consequências

- O acesso a Modo foco, Notas e atalhos de seção é restaurado em viewports baixas/escaladas e em qualquer largura abaixo de 1872px, sem tocar na coluna lateral.
- Os contratos congelados do cabeçalho e da Toolbox lateral permanecem intactos: os gatilhos vivem fora da tag `<header>` e o estado de Nota compacto é independente.
- Na coexistência largo+baixo (`≥ 1872px && ≤ 720px`), coluna lateral e gatilho compacto ficam ambos presentes, com CSS lateral inalterado e estado de Modo foco compartilhado.
- Popover e modal são transitórios (fecham por clique-fora/`Esc`/foco ou `Esc`/backdrop/**Fechar**), sem sobreposição permanente sobre tabelas ou barra inferior.
- A suíte dedicada fica consolidada em `src/ui/toolboxCompacta.test.tsx`, cobrindo visibilidade OR, gatilhos irmãos, Foco compartilhado, popover, modal de Nota, atalhos por aba (ocultos no foco, atualização ao vivo, vazios no Backup), coexistência largo+baixo e ausência de efeitos colaterais; os testes de fronteira pura/hook permanecem em `src/ui/viewportCompacto.test.ts`.
- A decisão está refletida na Decisão #36 de `especificacao-app.md` e na seção de acesso compacto do `DESIGN.md`; ADR 0010/0011 e Decisões #34/#35 permanecem como histórico e `GLOSSARY.md` não recebe termos de UI.
