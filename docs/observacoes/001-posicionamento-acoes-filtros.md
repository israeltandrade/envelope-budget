# Especificação UI: Posicionamento de Ocultar, Ações e Filtros em Seções

## Problema Identificado

Em cards com criação de item (Fontes de Saldo / Receitas / Envelopes), o botão `Ocultar ^` ficava colado ao botão de criação (`Nova Fonte` / `Nova Receita` / `Novo Envelope`) no canto superior direito. Isso misturava controle de visualização do card com comandos sobre os dados e quebrava o padrão em que `Ocultar ^` fica sozinho no canto superior direito (Resumo do plano e Extrato). Além disso, exigia espaçamento absoluto artificial e posicionamento que não escalava.

Quando uma seção combinar botões de ação e filtros no futuro, misturá-los na mesma linha geraria poluição visual e ambiguidade de propósito.

## Regra de Camadas Adotada

### Linha 1 — Header do card
Manter título e descrição à esquerda e **apenas** `Ocultar ^` / `Mostrar v` no canto superior direito, como em Resumo do plano e Extrato.

### Linha 2 — Faixa de ações (quando houver)
Posicionar os botões de ação (ex.: `Nova Fonte`, `Nova Receita`, `Novo Envelope`) em uma faixa/linha própria, separada dos filtros, dentro do corpo colapsável do card, abaixo do header e acima do conteúdo (inclusive acima da mensagem de lista vazia).

### Linha 3 — Filtros de lista (quando aplicável)
Se o conteúdo da seção for uma lista/tabela e existirem filtros, renderizá-los em bloco/faixa própria logo abaixo da faixa de ações e diretamente ligada à lista (sem botões de criação na mesma linha dos filtros). Ordem canônica: header → ações → filtros → lista.

### Comportamento ao ocultar
Recolher a faixa de ações, filtros (se houver) e o conteúdo/tabela junto com o corpo do card, deixando apenas o header visível.

## Decisão Técnica e Contrato

Diferente da investigação preliminar explorada na branch de protótipo `feature/posicionamento-acoes-filtros` (commit `ee363c6`), que propôs um wrapper `CollapsibleSection` e uma prop especulativa de ações em `MovementList`, a solução adotada preserva o princípio de costura única:

1. **Protótipo descartado como base de implementação:** serviu apenas como referência de layout e de asserções de teste. O wrapper intermediário foi descartado para evitar duplicação de componentes colapsáveis.
2. **Costura única no componente Disclosure (`src/ui/Disclosure.tsx`):** a faixa de ações foi dobrada no próprio contrato da prop `action`.
   - Com `action`: a faixa é renderizada dentro da região de conteúdo do `<details>`, com borda inferior sutil (`border-b border-slate-200 px-5 py-4 flex flex-wrap items-center gap-2`). O `<summary>` não reserva espaçamento extra e o div absoluto deixa de existir.
   - Sem `action`: o componente mantém renderização idêntica à anterior.
   - Chamadores (`PlanPage.tsx` — Fontes de Saldo, Receitas, Envelopes) continuam passando a prop `action` exatamente com a mesma assinatura, sem alteração de chamadas.
3. **Escopo preservado:** a lista de movimentações (`MovementList`) e o Extrato não sofreram alterações; não há prop de ações especulativa.
