# 10. Modo foco isola o layout mantendo as seções montadas

## Status

Proposto → Aprovado → Implementado → Suportado

## Contexto

Depois do merge da v1 do Modo foco, a experiência de rolagem se degrada em relação à navegação normal:

- as seções inativas continuam no fluxo do documento apenas com `opacity: 0` e `visibility: hidden`, somando altura e tornando a barra de rolagem desproporcional em seções curtas;
- a trava de rolagem por listeners reajusta a posição a cada evento de `scroll`, provocando flicker, retorno de posição e sensação de travamento com scrollbar ou wheel em listas longas (Fontes de saldo, Receitas, Extrato);
- o scrollspy e o fade continuam reagindo a medições de elementos ocultos durante o foco;
- as setas discretas ficam alinhadas à esquerda e somam vãos extras ao ritmo vertical, e a paginação de 10 itens empurra paginador e setas para fora da área confortável.

## Decisão

### Isolamento de layout mantendo o DOM montado

Com o Modo foco ligado, apenas a seção focada participa do fluxo do documento. As seções inativas continuam montadas no DOM — preservando estado local de paginação, seleção, filtros e formulário — e mantêm os estilos inline `opacity: 0`, `visibility: hidden` e `pointer-events: none`, que são contrato dos testes congelados. A ocultação de layout (`display: none` computado via classe `hidden` no `Disclosure` e no wrapper do bloco) remove as seções inativas e seus wrappers do fluxo, evitando altura e margens vazias do `space-y-10`.

As páginas deixam de usar a trava de rolagem por listeners (`useFocusScrollLock`). A rolagem da `window` volta a ser nativa e limitada pelo documento real: título da aba + seção focada + setas + folga final. O hook legado de trava permanece intacto no módulo apenas para os testes congelados que o exercitam diretamente.

### Scrollspy suspenso e retomado após o reflow

`useActiveSection` recebe uma opção de suspensão. Durante o foco, recálculos geométricos por `scroll`, `resize` e `IntersectionObserver` são ignorados e a seção ativa só muda por navegação explícita (clique, wheel ou setas). Ao desligar o foco, o efeito reexecuta após o reflow das seções que voltaram ao fluxo e recalcula a seção ativa com a geometria real.

### Reposicionamento no toggle

Ao ligar o foco, a viewport é reposicionada imediatamente com `behavior: 'auto'` (sem animação concorrendo com o fade-in):

- primeira seção → `navigateToPageTop`, mantendo o `h2` + `InfoHint` visível e abrindo o `Disclosure` se estiver fechado;
- demais seções → `navigateToSection`, ancorando o card abaixo do header + 24px e abrindo o `Disclosure` se necessário.

Ao desligar, reposiciona imediatamente na âncora da seção que estava focada. O hook compartilhado guarda o último id focado em ref porque a seção derivada fica nula fora do foco. Trocar de seção durante o foco não dispara esse reposicionamento (a navegação tem rolagem própria). Trocar de aba com o foco ligado mantém o toggle e foca a primeira seção da nova aba; a aba Backup permanece sem isolamento.

### Setas centralizadas com 48px

O componente compartilhado de bloco de seção com setas renderiza um wrapper vertical `flex flex-col gap-12` (48px entre card e seta) com cada seta dentro de um contêiner `flex justify-center`. O wrapper externo `space-y-10` permanece entre blocos, exigido pelos testes congelados, mas não incide entre seta e card. A seta anterior aparece no topo apenas quando há seção anterior e a seguinte no rodapé apenas quando há próxima.

### Fade-in somente da seção entrante

`useSectionFade` ganha a opção `fadeInOnly`, ativada pelo `SectionNavigator` quando `focusMode` está ligado: a transição emite `in` por 150ms e depois `idle`, sem fase `out`. A seção que sai desaparece imediatamente com a troca de layout; a entrante faz fade-in com `transition-opacity duration-150 ease-out` e `motion-reduce:transition-none`. O comportamento padrão (`out` → `in` → `idle`) permanece fora do foco.

### Paginação adaptada com teto de 5

`FOCUS_MODE_PAGE_SIZE = 5` e `useFocusPageSize` retornam `min(tamanhoBase, 5)` no foco. O teto é aplicado em Fontes de saldo, Receitas, Envelopes, Itens arquivados, nas duas tabelas de Alertas prioritários do Dashboard, em `DistributionChart`, `ProgressListSection` e no Extrato. `usePagedRows` volta à página 1 quando o tamanho efetivo muda (ligar/desligar o foco). No Extrato o seletor 10/20/50/100 é substituído pelo aviso estático `Modo foco: 5 por página`, sem alterar a preferência persistida; ao desligar, o seletor é restaurado com o valor escolhido.

### Folga final na seção focada

`useSectionPage` recebe o id da seção focada; no foco, `useTrailingSectionSpace` mede essa seção como última visível e a folga é aplicada ao bloco inteiro (depois da seta inferior). Ao desligar, a folga volta à última seção real da lista. No Dashboard, `trailingStyleFor` passa a ser aplicado a todas as seções (sem efeito fora do foco quando a folga é zero), preservando o comportamento normal.

## Alternativas consideradas

1. **Rolagem interna na seção focada** (contêiner com `overflow-y-auto` próprio) — descartada: cria uma segunda barra de rolagem, muda o dono do scroll, quebra o cabeçalho sticky e as âncoras/scrollspy existentes, e exigiria recompensar a altura do viewport.
2. **Compensação de scrollbar** (`padding-right`/largura reservada) — descartada: apenas disfarça a barra desproporcional; as seções inativas continuam somando altura ao documento e o flicker da trava permanece.
3. **Desmontar as seções inativas no foco** — descartada: perde estado local (paginação, seleção, filtros, formulário preenchido) ao alternar foco e quebra o contrato de DOM montado dos testes congelados.
4. **Manter a trava/clamp de posição nas páginas** — descartada: é a causa direta do flicker, do retorno de posição e da sensação de travamento ao usar scrollbar ou wheel em listas longas.
5. **Manter a folga final no card em vez do bloco** — descartada: no foco a margem ficaria entre o card e a seta inferior, empurrando a seta para longe e deixando o respiro final depois dela.

## Consequências

- A barra de rolagem reflete apenas a seção focada, e wheel/scrollbar voltam ao comportamento nativo sem listeners de trava.
- O contrato inline das seções inativas (`opacity: 0`, `visibility: hidden`, `pointer-events: none`, `display` inline não-`none`) é preservado; a ocultação de layout é feita por classe/wrapper, mantendo os testes congelados verdes sem alteração.
- `useFocusScrollLock` permanece no código como módulo legado, referenciado apenas pelos testes congelados; nenhuma página o usa mais.
- O scrollspy fica suspenso no foco e é recalculado após o reflow ao desligar, sem piscar seções ocultas.
- A paginação de 5 em todas as listas, incluindo Dashboard e Extrato, mantém paginador e setas visíveis; a preferência do Extrato não é perdida.
- Novos testes ficam em arquivo separado (`modoFocoV2.test.tsx`), cobrindo isolamento de layout, suspensão/retomada do scrollspy, fade-in, setas centralizadas, folga na seção focada e teto de 5.
- A decisão está refletida na Decisão #34 de `especificacao-app.md`; `GLOSSARY.md` permanece focado no domínio financeiro.
