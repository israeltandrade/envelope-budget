# Especificação Funcional Corrigida — Controle Financeiro, Envelopes e Investimentos (v3.0)

> **Propósito:** Documentar todas as regras de negócio, fórmulas matemáticas, fluxos de agregação e validações extraídas do sistema original, com todos os bugs estruturais e inconsistências corrigidos.

---

## 1. Visão Geral dos Domínios

O sistema estrutura-se em cinco domínios interdependentes:
1. **Fontes de Saldo:** contas bancárias, carteiras físicas, corretoras, benefícios e reservas onde o dinheiro está custodiado.
2. **Entradas / Ativos:** categorias de receita previstas e apuração do realizado.
3. **Envelopes / Passivos:** categorias orçamentárias de despesa previstas e apuração do gasto.
4. **Movimentações Diárias:** registo cronológico de transações que alimenta dinamicamente os saldos das fontes, as entradas realizadas e os gastos nos envelopes.
5. **Portfólio de Investimentos:** acompanhamento individual de ativos e consolidação por classe de investimento (alocação atual vs. objetivo, rebalanceamento, rentabilidade e tempo investido).

---

## 2. Regras de Fontes de Saldo

Cada **Fonte de Saldo** possui:
- `nome`: texto único e obrigatório (ex.: `BANCO BRADESCO`, `CARTEIRA ISRAEL`, `POTE CASEIRO`, `TICKET RESTAURANTE`).
- `montante_inicial`: valor monetário (`>= 0`, padrão `0,00`).
- `montante_minimo`: valor monetário de reserva/segurança desejado (`>= 0`, padrão `0,00`).

### Cálculos por Fonte
- **`movimentacao`:** soma algébrica de todas as movimentações associadas a esta fonte.
- **`montante_final`:** `montante_inicial + movimentacao`.
- **`saldo_minimo_vs_final`:** `montante_final - montante_minimo`
  - Resultado `> 0`: folga financeira acima do mínimo estipulado.
  - Resultado `< 0`: défice/alerta abaixo do mínimo estipulado.

### Totais Gerais de Fontes
- **`saldo_inicial_geral`:** $\sum \text{montante\_inicial}$ de todas as fontes ativas.
- **`saldo_minimo_geral`:** $\sum \text{montante\_minimo}$ de todas as fontes ativas.
- **`movimentacao_geral`:** $\sum \text{movimentacao}$ de todas as fontes ativas.
- **`saldo_atual_geral`:** $\sum \text{montante\_final}$ de todas as fontes ativas *(corrige a dependência indireta da versão original, garantindo integridade mesmo se houver movimentações sem fonte válida)*.
- **`saldo_minimo_vs_atual_geral`:** $\sum \text{saldo\_minimo\_vs\_final}$ (equivalente a `saldo_atual_geral - saldo_minimo_geral`).

---

## 3. Regras de Entradas / Ativos

Cada **Categoria de Entrada** possui:
- `categoria`: texto único e obrigatório (ex.: `AJUDA FINANCEIRA`, `GERÊNCIA DE BANDAS`, `VENDAS`).
- `valor_previsto`: valor monetário estimado para o período (`>= 0`, padrão `0,00`).

### Cálculos por Categoria de Entrada
- **`porcentagem`:**
  - Se `total_entradas_previstas = 0`: `0,00%`.
  - Caso contrário: `valor_previsto / total_entradas_previstas`.
- **`ocasioes`:** contagem de movimentações válidas classificadas nesta `categoria` *(corrigido para varrer 100% do intervalo de movimentações em todas as categorias, incluindo `VENDAS`)*.
- **`realizado`:** soma dos valores das movimentações classificadas nesta `categoria`.
- **`saldo_previsto_vs_realizado`:** `realizado - valor_previsto`
  - Resultado `< 0`: montante que falta receber para atingir a meta prevista.
  - Resultado `>= 0`: meta atingida ou superada.

### Totais de Entradas
- **`total_entradas_previstas`:** $\sum \text{valor\_previsto}$ de todas as categorias de entrada.
- **`total_entradas_realizadas`:** $\sum \text{realizado}$ de todas as categorias de entrada.
- **`saldo_entradas_previsto_vs_real`:** $\sum \text{saldo\_previsto\_vs\_realizado}$ (equivalente a `total_entradas_realizadas - total_entradas_previstas`).

---

## 4. Regras de Envelopes / Passivos

Cada **Envelope** possui:
- `envelope`: texto único e obrigatório (ex.: `MERCADO`, `CONSERTOS`, `SAÚDE`, `INTERNET`, `PRESENTES`).
- `valor_previsto`: limite/orçamento previsto para o período (`>= 0`, padrão `0,00`).

### Cálculos por Envelope
- **`porcentagem`:**
  - Se `total_envelopes_previstos = 0`: `0,00%`.
  - Caso contrário: `valor_previsto / total_envelopes_previstos`.
- **`ocasioes`:** contagem de movimentações válidas classificadas neste `envelope`.
- **`gasto`:** soma algébrica das saídas classificadas neste `envelope` (valores negativos `<= 0` na convenção com sinal).
- **`saldo_previsto_vs_gasto`:** `valor_previsto + gasto` (como `gasto <= 0`, corresponde a `valor_previsto - |gasto|`)
  - Resultado `>= 0`: saldo ainda disponível no envelope.
  - Resultado `< 0`: estouro do orçamento do envelope.

### Totais de Envelopes e Balanço Orçamentário
- **`total_envelopes_previstos`:** $\sum \text{valor\_previsto}$ de todos os envelopes.
- **`total_saidas_realizadas`:** $\sum \text{gasto}$ de todos os envelopes.
- **`saldo_saidas_previsto_vs_real`:** `total_envelopes_previstos + total_saidas_realizadas`.
- **`entradas_previstas_vs_envelopes_previstos`:** `total_entradas_previstas - total_envelopes_previstos`
  - Resultado `> 0`: capacidade planejada de poupança/superávit.
  - Resultado `< 0`: orçamento de gastos planejado superior às receitas previstas.

---

## 5. Regras de Movimentações Diárias

Cada **Movimentação** contém:
- `data`: data da operação.
- `descricao`: descrição textual.
- `fonte_saldo`: referência obrigatória a uma Fonte de Saldo existente.
- `valor_realizado`: valor monetário com sinal (`> 0` para créditos/entradas; `< 0` para débitos/saídas).
- `categoria_entrada`: referência opcional a uma Categoria de Entrada (mutuamente exclusiva com `envelope`).
- `envelope`: referência opcional a um Envelope (mutuamente exclusiva com `categoria_entrada`).

### Regras de Conciliação
1. **Receitas:** `valor_realizado > 0` e `categoria_entrada` preenchida. Incrementa o saldo da `fonte_saldo` e o `realizado` da categoria.
2. **Despesas:** `valor_realizado < 0` e `envelope` preenchido. Reduz o saldo da `fonte_saldo` e consome o orçamento do `envelope`.
3. **Transferências entre fontes:** registadas como par simétrico (débito `-X` na fonte de origem e crédito `+X` na fonte de destino), sem preencher `categoria_entrada` nem `envelope`. Alteram os saldos individuais de cada fonte, mas têm impacto nulo (`0,00`) no `saldo_atual_geral` e nos totais de entradas/envelopes.
4. **Saldo real das movimentações:** $\sum \text{valor\_realizado}$ de todos os lançamentos válidos.

---

## 6. Regras do Portfólio de Investimentos

### 6.1. Dicionário Canónico de Tipos de Investimento
Para eliminar a falha de correspondência entre abreviações e nomes por extenso da versão original, todos os ativos e agregadores devem partilhar uma enumeração canónica única:
- `ACOES` (Ações)
- `CDB` (CDB)
- `CRYPTO` (Cripto Ativos)
- `FND_ACOES` (Fundo de Ações)
- `FND_CAMB` (Fundo Cambial)
- `FND_DI` (Fundo DI)
- `FND_IMOB` (Fundo Imobiliário)
- `FND_MULT` (Fundo Multimercado)
- `FND_OURO` (Fundo de Investimento em Ouro)
- `FND_RF` (Fundo de Renda Fixa)
- `LCA` (LCA)
- `LCI` (LCI)
- `TES_DIR` (Tesouro Direto)
- `TRADE` (Trade)

### 6.2. Cálculos por Posição / Ativo
Entradas por ativo: `nome_aplicacao`, `tipo_investimento`, `instituicao`, `data_inicial`, `valor_aplicado`, `saldo_atual`, `objetivo_percentual`.

- **`participacao_portfolio`:** `saldo_atual / portfolio_atual` (ou `0,00%` se `portfolio_atual = 0`).
- **`objetivo_valor`:** `portfolio_atual * objetivo_percentual`.
- **`excedendo`:** $\max(0,\; \text{saldo\_atual} - \text{objetivo\_valor})$ *(corrige o retorno booleano `FALSE` quando não há excesso)*.
- **`faltando`:** $\max(0,\; \text{objetivo\_valor} - \text{saldo\_atual})$.
- **`rentabilidade_valor`:** `saldo_atual - valor_aplicado`.
- **`rentabilidade_percentual`:**
  - Se `valor_aplicado = 0`: `null` / `"-"` (evita divisão por zero).
  - Caso contrário: `(saldo_atual / valor_aplicado) - 1`.
- **`tempo_investido`:** diferença calendário entre `data_atual` e `data_inicial`, decomposta em `anos`, `meses` e `dias`.

### 6.3. Totais Gerais e Consolidação por Tipo
- **`data_inicial_portfolio`:** menor `data_inicial` entre os ativos registados.
- **`portfolio_aplicacoes`:** $\sum \text{valor\_aplicado}$.
- **`portfolio_atual`:** $\sum \text{saldo\_atual}$.
- **`rentabilidade_total_valor`:** $\sum \text{rentabilidade\_valor}$ (`portfolio_atual - portfolio_aplicacoes`).
- **`rentabilidade_total_percentual`:** `(portfolio_atual / portfolio_aplicacoes) - 1` (se `portfolio_aplicacoes > 0`).
- **`objetivo_total_percentual`:** $\sum \text{objetivo\_percentual}$ (deve totalizar `100,00%`).
- **Para cada `tipo_investimento`:**
  - `quantidade`: contagem de ativos com o mesmo `tipo_investimento` canónico.
  - `saldo_total_atual`: $\sum \text{saldo\_atual}$ dos ativos desse tipo.
  - `participacao_portfolio`: `saldo_total_atual / portfolio_atual` (se `portfolio_atual > 0`).
  - `objetivo_percentual`: $\sum \text{objetivo\_percentual}$ dos ativos desse tipo.
  - `objetivo_valor`: `portfolio_atual * objetivo_percentual`.
  - `excedendo`: $\max(0,\; \text{saldo\_total\_atual} - \text{objetivo\_valor})$.
  - `faltando`: $\max(0,\; \text{objetivo\_valor} - \text{saldo\_total\_atual})$.