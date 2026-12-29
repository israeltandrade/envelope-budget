# 14. Dark Mode real — estado de tema unificado, persistência local e anti-FOUC

## Status

Proposto → Aprovado → **Implementado**

## Contexto

O botão **Tema escuro** da Toolbox (Decisões #33/#36, ADR 0012) é hoje uma
**casca visual**: o estado `darkMode` vive em três lugares independentes —
`useState` local em `Toolbox.tsx`, campos `darkMode`/`setDarkMode` do
`CompactToolboxContext` (estado do `App` em `compactDarkMode`) — e nenhum
deles altera o tema real do app. A Decisão #33 registrou explicitamente o
guardrail *"os toggles … não alteram `color-scheme`, classes do
`html`/`body`, CSS vars, tema real nem comportamento do app"*, e o ADR 0013
(Notas persistentes) o preservou para **Modo foco** e **Tema escuro**.

Para o modo escuro virar tema de verdade (spec #175), o toggle precisa:

- ser **único** entre a Toolbox lateral (≥1872px) e o rodapé compacto
  (<1872px ou ≤720px), refletindo instantaneamente nas duas superfícies;
- **persistir** a escolha entre recargas (sem servidor, ADR 0001 local-first);
- **não flashar** o tema claro no carregamento (FOUC) — a escolha salva, ou a
  preferência de sistema quando não há escolha, precisa estar no DOM antes do
  bundle renderizar;
- manter o **Modo foco** 100% independente (a asserção de independência dos
  testes congelados permanece, agora exercitada com o tema real).

## Decisão

> **Implementado** (ticket #176 — core do estado de tema). Decisão registrada
> como Decisão #38 em `especificacao-app.md`.

### Fonte única: `ThemeContext` / `ThemeProvider` / `useTheme`

Novo módulo `src/ui/theme.tsx` espelhando o padrão do `FocusModeContext`
(`src/ui/focusMode.ts`):

- `ThemeContext` expõe `{ theme: 'light' | 'dark'; setTheme(theme);
  toggleTheme() }`;
- `ThemeProvider` monta no **raiz da árvore de UI** no `App` (fora do
  `FocusModeContext.Provider`), dono do estado;
- `useTheme()` tem **fallback seguro**: sem provider (testes diretos de
  página), o tema é `'light'` e `setTheme`/`toggleTheme` são no-ops — páginas
  isoladas não quebram.

**Remoção do estado duplicado**: `Toolbox.tsx` abandona o `useState` local de
`darkMode`; `compactToolboxContext.tsx` abandona `darkMode`/`setDarkMode`; o
`App` abandona `compactDarkMode`. Toolbox lateral e rodapé compacto passam a
consumir `useTheme()` — toggle em qualquer superfície reflete na outra.

### Resolver puro + chave canônica

`resolveInitialTheme(stored, systemPref)` é um **resolver puro** (precedente
da Costura A `movementTypeColors.test.ts`):

- `stored` válido (`'light'` | `'dark'`, da chave canônica
  **`envelope-budget-theme`** do `localStorage`) vence;
- sem chave (ou valor inválido), segue a preferência de sistema
  (`prefers-color-scheme: dark` ⇒ `'dark'`);
- default `'light'`.

**Sem listener vivo de `matchMedia`**: a preferência de sistema é apenas
fallback inicial; o app não acompanha a preferência depois (o usuário escolhe,
a escolha persiste). No mount, o provider **reconcilia** com a classe já
presente no DOM (o script anti-FOUC já a aplicou).

### Aplicação: `.dark` no `<html>` + `color-scheme`

Cada mudança aplica/remove `.dark` em `document.documentElement` e define
`color-scheme` (`'dark'`/`'light'`) coerente. **Cada mudança grava** a
escolha em `localStorage`; a escolha inicial **quando vem do sistema** (primeira
visita, sem chave) nunca é regravada — a semântica de primeira visita é
"seguir o sistema" em cada recarga.

Tailwind v4 (sem `tailwind.config.js`): a variant `dark` é registrada via CSS
em `src/index.css` — `@custom-variant dark (&:where(.dark, .dark *));` — com
regras de contraparte mínima: `.dark { color-scheme: dark; }`, `body` em tema
escuro (fundo base `#0B1120`, texto off-white) e `select option` (off-white).
A estilização completa das superfícies é assunto dos tickets seguintes da spec
#175 (177–181): **zero regressão no tema claro** neste ticket.

### Anti-FOUC: script inline síncrono no `<head>`

O `index.html` ganha um `<script>` **inline síncrono** no `<head>` (antes do
bundle module) que reproduz o mesmo resolver — chave `envelope-budget-theme`
válida vence, senão `prefers-color-scheme`, senão claro — e aplica `.dark` no
`<html>` antes do primeiro paint. A `color-scheme` vem do CSS
(`:root { color-scheme: light }` / `.dark { color-scheme: dark }`).

### Estado ativo do toggle: `#2563EB` com ícone branco

Em **ambas as superfícies**, o toggle ativo tem fundo `#2563EB` (Tailwind
`blue-600`) com ícone branco, **distinto** da inversão `slate-900` das demais
ferramentas — e mantém a **barra indicadora inferior `aria-hidden`** (estado
que não depende só de cor, guardrail de acessibilidade da Decisão #33).
Paridade de `aria-pressed` entre Toolbox e rodapé compacto.

### Testes congelados atualizados (precedente ADR 0013)

Esta decisão **reverte de propósito** o guardrail da Decisão #33 *"o botão de
tema não altera o tema real"*, delimitado **ao Tema** (Modo foco continua sem
gravação e sem efeito sobre o DOM):

- `App.test.tsx` — "alterna Modo foco e Tema escuro de forma independente …":
  o Tema escuro passa a **aplicar `.dark` no `<html>`** (`color-scheme`
  coerente), **gravar `envelope-budget-theme`** e **refletir no rodapé
  compacto**; a asserção de independência do Modo foco permanece (o foco não
  toca no tema, o tema não toca no foco);
- `App.test.tsx` — "não grava em storage …": a interação com o Tema escuro
  passa a gravar **apenas** a chave `envelope-budget-theme` (outro qualquer
  em `localStorage`/`sessionStorage`/serviços continua proibido);
- `focusMode.test.tsx` — "alternar Tema escuro não interfere no estado do
  Modo foco": exercitado agora com `ThemeProvider` (o clique altera o tema
  real) mantendo a asserção de que o estado do Modo foco não é afetado.

## Alternativas consideradas

1. **Listener vivo de `matchMedia`** (acompanhar o sistema em tempo real) —
   descartada: o app já tem controle explícito; reagir silenciosamente à
   preferência do SO depois do carregamento sobreporia a escolha do usuário.
   A preferência de sistema entra só como **fallback inicial** (resolver puro,
   testável sem jsdom de `matchMedia`).
2. **Estado no `App` + contexto próprio** (estender o `CompactToolboxContext`)
   — descartada: duplicaria a fonte de estado entre Toolbox lateral e rodapé
   compacto (exatamente o defeito atual); o padrão `FocusModeContext`
   (módulo + provider + fallback seguro) já está estabelecido e é o
   precedente certo.
3. **Persistir a escolha da primeira visita** (gravar o fallback do sistema)
   — descartada: mudaria a semântica "primeira visita segue o sistema" em
   cada recarga; a gravação acontece apenas nas **mudanças** do usuário.
4. **Variante `dark` por media query de sistema** (`@media
   (prefers-color-scheme: dark)`) — descartada: não há toggle sob controle do
   usuário nem persistência; o ticket exige escolha explícita + localStorage.
5. **Novo termo no `GLOSSARY.md`** — descartada: tema é estado de UI, não
   conceito do domínio financeiro (política do ADR 0012/0013).

## Consequências

- O guardrail "o botão de tema não altera o tema real" da Decisão #33 é
  **suprimido de propósito, delimitado ao Tema**: `Modo foco` segue sem
  gravação e sem efeito sobre o DOM (independência mantida e testada).
- Primeira chave `envelope-budget-theme` em `localStorage`; storage indisponível
  (ex.: modo privado) degrada para tema em memória sem quebrar o app.
- O `<html>` passa a receber `.dark`/`color-scheme` — pré-condição dos
  tickets de superfícies (177–181), que consomem a variant `dark:` sem tocar
  nas classes claras (zero regressão no tema claro).
- Três testes congelados são **atualizados** (não apenas acrescentados),
  no precedente do ADR 0013; a Costura A (resolver puro) e a Costura B
  (provider + superfícies em jsdom) entram como novos arquivos de teste
  (`theme.test.tsx`).
- ADRs 0012/0013 e as Decisões #33/#36/#37 permanecem como histórico; este
  ADR 0014 os **suprime de forma delimitada ao Tema escuro**.
- `GLOSSARY.md` permanece focado no domínio financeiro, sem termos de UI.
- A decisão está refletida na **Decisão #38** de `especificacao-app.md`.

## Implementação completa (tickets #177–#181)

A estilização escura cobre todas as superfícies e componentes descritos na
spec #175, sempre como contraparte `dark:` das classes claras: navegação e
superfícies globais (#177), pílulas semânticas e linhas do Extrato (#178),
controles/formulários/alertas/modais (#179), Dashboard (#180) e varredura
final com tokens documentados em `DESIGN.md` (#181). A paleta fixa do
gráfico de distribuição permanece preservada. `src/infra`, o serviço de
backup e `GLOSSARY.md` não foram alterados; nenhuma classe clara foi
removida (zero regressão no tema claro).
