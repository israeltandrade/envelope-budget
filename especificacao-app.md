# Especificação de Produto e Engenharia — Aplicativo de Finanças Pessoais, Envelopes e Investimentos

> **Destinatário:** Agente de Engenharia / Arquitetura de Software.
>
> **Escopo:** Especificação completa de domínio, modelos de dados, motor de cálculo, regras semânticas de transações, investimentos e experiência do utilizador. Este documento é totalmente independente de qualquer implementação tabular prévia.

---

## 1. Visão do Produto e Princípios de Design

O aplicativo é um sistema integrado de **gestão financeira pessoal baseada no método de envelopes (orçamento limite por categoria)** combinado com **controle multi-contas (fontes de saldo)** e **gestão de carteira de investimentos**.

### Princípios Arquiteturais Fundamentais

1. **Semântica acima de matemática manual:** O utilizador nunca deve digitar sinais negativos (`-`) ou criar lançamentos dobrados manualmente. O motor transacional infere automaticamente o impacto contábil a partir do tipo da operação (`Entrada`, `Saída` ou `Transferência`).
2. **Separação estrita entre Dados Salvos e Dados Calculados:** Saldos atuais, gastos por envelope, receitas realizadas, quantidade de ocorrências, percentuais e desvios de alocação são **sempre calculados dinamicamente** a partir dos cadastros base e das movimentações registradas.
3. **Prevenção de estados inválidos:** Divisões por zero, valores negativos em campos de valor, transferências para a mesma conta e metas de investimento que não somam `100%` são tratados nativamente pelas regras de domínio e pela interface.
4. **Feedback visual imediato (Semântica de Cores):**
   * **Verde (Positivo/Saudável):** saldos acima do mínimo, envelopes com orçamento disponível, metas de receita atingidas — inclusive o **Excedente** de Receita, quando o realizado supera o previsto — e rentabilidade positiva.
   * **Vermelho (Alerta/Negativo):** fontes abaixo da reserva mínima, envelopes estourados, saldo negativo e rentabilidade negativa.
   * **Neutro/Informativo:** valores zerados, metas atingidas na exatidão (`0,00`) e indicadores de rebalanceamento.
   * **Escala percentual e formatação:** percentuais de progresso/consumo são exibidos em pt-BR com 1 casa decimal (`20,0%`, `66,7%`, `98,6%`, `113,0%`) e seguem a escala única: em Envelopes, neutro (`slate`) abaixo de `75%`, âmbar de `75%` a `100%` (incluindo `100,0%` exato como atenção de limite atingido) e vermelho acima de `100%` (**Estouro**); em Receitas, neutro abaixo de `100%` e esmeralda escuro ao atingir/superar `100%` (**Excedente**), sempre com a barra limitada a `100%`. Sem previsão (`previsto = 0`) e com realizado > 0, exibe-se `100,0%+` com barra cheia e destaque correspondente (vermelho em Envelopes, esmeralda escuro em Receitas).

---

## 2. Modelo de Dados (Entidades e Esquema)

### 2.1. `BalanceSource` (Fonte de Saldo / Custódia)
Representa qualquer local onde o dinheiro é guardado (conta corrente, carteira física, reserva em espécie, vale-refeição/alimentação, conta em corretora).

| Campo | Tipo | Obrigatório | Regra / Padrão | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | Sim | Chave Primária | Identificador único |
| `name` | `String` | Sim | Único | Nome da fonte (ex.: *Banco Bradesco*, *Carteira*, *Ticket Restaurante*) |
| `initial_balance` | `Decimal(14,2)` | Sim | `>= 0.00`, padrão `0.00` | Saldo inicial no início do acompanhamento |
| `minimum_balance` | `Decimal(14,2)` | Sim | `>= 0.00`, padrão `0.00` | Reserva mínima desejada (piso de segurança) |
| `is_archived` | `Boolean` | Sim | padrão `false` | Permite desativar fontes antigas sem perder histórico |

### 2.2. `IncomeCategory` (Receita / Ativo)
Representa as origens previstas de entrada de recursos.

| Campo | Tipo | Obrigatório | Regra / Padrão | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | Sim | Chave Primária | Identificador único |
| `name` | `String` | Sim | Único | Nome da categoria (ex.: *Salário*, *Ajuda Financeira*, *Vendas*) |
| `planned_amount` | `Decimal(14,2)` | Sim | `>= 0.00`, padrão `0.00` | Receita esperada para o período |
| `is_archived` | `Boolean` | Sim | padrão `false` | Arquivamento lógico |

### 2.3. `ExpenseEnvelope` (Envelope de Orçamento / Passivo)
Representa os compartimentos de despesa com teto orçamentário.

| Campo | Tipo | Obrigatório | Regra / Padrão | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | Sim | Chave Primária | Identificador único |
| `name` | `String` | Sim | Único | Nome do envelope (ex.: *Mercado*, *Saúde*, *Internet*, *Transporte*) |
| `planned_amount` | `Decimal(14,2)` | Sim | `>= 0.00`, padrão `0.00` | Limite orçamentário destinado ao envelope |
| `is_archived` | `Boolean` | Sim | padrão `false` | Arquivamento lógico |

### 2.4. `Transaction` (Lançamento Financeiro Unificado)
Entidade central de movimentações. Todo valor armazenado em `amount` é **estritamente positivo (`> 0`)**; o campo `type` determina se o valor soma ou subtrai nos saldos.

| Campo | Tipo | Obrigatório | Regra / Padrão | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | Sim | Chave Primária | Identificador único |
| `date` | `Date` | Sim | ISO-8601 | Data efetiva da movimentação |
| `description` | `String` | Não | Vazio permitido; exibido como "Sem descrição" | Histórico/descrição do lançamento |
| `type` | `Enum` | Sim | `INCOME`, `EXPENSE` ou `TRANSFER` | Natureza semântica da transação |
| `amount` | `Decimal(14,2)` | Sim | `> 0.00` | Valor monetário positivo da operação |
| `source_id` | `UUID` | Sim | FK `BalanceSource` | Fonte creditada (`INCOME`) ou debitada (`EXPENSE`, `TRANSFER`) |
| `destination_source_id` | `UUID` | Condicional | FK `BalanceSource` | Obrigatório se `type = TRANSFER` (e diferente de `source_id`); nulo nos demais casos |
| `income_category_id` | `UUID` | Condicional | FK `IncomeCategory` | Opcional/recomendado se `type = INCOME`; nulo nos demais casos |
| `envelope_id` | `UUID` | Condicional | FK `ExpenseEnvelope` | Opcional/recomendado se `type = EXPENSE`; nulo nos demais casos |

### 2.5. `InvestmentAsset` (Posição de Investimento)
Representa um ativo financeiro individual na carteira do utilizador.

| Campo | Tipo | Obrigatório | Regra / Padrão | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | Sim | Chave Primária | Identificador único |
| `name` | `String` | Sim | Não vazio | Nome ou ticker do ativo (ex.: *ITSA4*, *HGLG11*, *Bitcoin*, *Tesouro IPCA 2035*) |
| `asset_class` | `Enum` | Sim | Ver catálogo 2.6 | Classe padronizada do ativo |
| `institution` | `String` | Sim | Não vazio | Instituição custodiante / corretora / carteira |
| `started_at` | `Date` | Sim | `<= hoje` | Data do primeiro aporte na posição |
| `invested_amount` | `Decimal(14,2)` | Sim | `>= 0.00` | Capital líquido aportado (custo de aquisição) |
| `current_value` | `Decimal(14,2)` | Sim | `>= 0.00` | Valor atual de mercado |
| `target_pct` | `Decimal(7,6)` | Sim | `0.000000` a `1.000000` | Meta de participação no portfólio (`0%` a `100%`) |

### 2.6. Catálogo Canónico `AssetClass`
Enumeração fechada utilizada tanto no cadastro do ativo quanto nos agrupamentos consolidados:
`STOCKS` (Ações), `CDB` (CDB), `CRYPTO` (Cripto Ativos), `EQUITY_FUND` (Fundo de Ações), `FX_FUND` (Fundo Cambial), `DI_FUND` (Fundo DI), `REIT` (Fundo Imobiliário), `MULTIMARKET_FUND` (Fundo Multimercado), `GOLD_FUND` (Fundo de Investimento em Ouro), `FIXED_INCOME_FUND` (Fundo de Renda Fixa), `LCA` (LCA), `LCI` (LCI), `TREASURY` (Tesouro Direto), `TRADE` (Trade).

---

## 3. Motor de Cálculo e Regras de Negócio

### 3.1. Cálculo de Saldos por Fonte (`BalanceSource`)
Para cada fonte cadastrada:

- **`total_entradas_fonte`:** soma de `Transaction.amount` onde `type = INCOME` e `source_id = fonte.id`, **somada** à soma de `Transaction.amount` onde `type = TRANSFER` e `destination_source_id = fonte.id`.
- **`total_saidas_fonte`:** soma de `Transaction.amount` onde `type = EXPENSE` e `source_id = fonte.id`, **somada** à soma de `Transaction.amount` onde `type = TRANSFER` e `source_id = fonte.id`.
- **`movimentacao_liquida`:** `total_entradas_fonte - total_saidas_fonte`.
- **`saldo_atual`:** `fonte.initial_balance + movimentacao_liquida`.
- **`diferenca_saldo_minimo`:** `saldo_atual - fonte.minimum_balance`
  - Resultado `> 0`: folga financeira acima do mínimo estipulado.
  - Resultado `< 0`: défice/alerta abaixo do mínimo estipulado.

**Indicadores Globais de Caixa (todas as fontes ativas):**
- **`saldo_inicial_geral`:** soma de `initial_balance` de todas as fontes.
- **`saldo_minimo_geral`:** soma de `minimum_balance` de todas as fontes.
- **`movimentacao_geral`:** soma de `movimentacao_liquida` de todas as fontes *(nota: transferências internas anulam-se automaticamente no total geral)*.
- **`saldo_atual_geral`:** soma de `saldo_atual` de todas as fontes.
- **`diferenca_minimo_geral`:** `saldo_atual_geral - saldo_minimo_geral`.

### 3.2. Cálculo de Receitas (`IncomeCategory`)
Para cada Receita cadastrada:

- **`valor_realizado`:** soma de `Transaction.amount` de todas as transações onde `type = INCOME` e `income_category_id = categoria.id`.
- **`ocasioes`:** contagem de transações onde `type = INCOME` e `income_category_id = categoria.id`.
- **`saldo_previsto_vs_realizado`:** `valor_realizado - categoria.planned_amount`
  - Resultado `< 0`: quanto falta receber para atingir o previsto.
  - Resultado `>= 0`: meta de receita atingida ou superada.
- **`porcentagem_prevista`:**
  - Se `total_entradas_previstas = 0`: retorna `0%`.
  - Caso contrário: `categoria.planned_amount / total_entradas_previstas`.

**Indicadores Globais de Receitas:**
- **`total_entradas_previstas`:** soma de `planned_amount` de todas as categorias de receita.
- **`total_entradas_realizadas`:** soma de `valor_realizado` de todas as categorias de receita.
- **`saldo_geral_entradas`:** `total_entradas_realizadas - total_entradas_previstas`.

### 3.3. Cálculo de Envelopes (`ExpenseEnvelope`)
Para cada envelope cadastrado:

- **`valor_gasto`:** soma de `Transaction.amount` de todas as transações onde `type = EXPENSE` e `envelope_id = envelope.id` *(armazenado e somado como valor positivo `>= 0`)*.
- **`ocasioes`:** contagem de transações onde `type = EXPENSE` e `envelope_id = envelope.id`.
- **`saldo_restante`:** `envelope.planned_amount - valor_gasto`
  - Resultado `>= 0`: saldo ainda disponível no envelope (exibir em verde/neutro).
  - Resultado `< 0`: envelope estourado pelo valor excedente (exibir em vermelho).
- **`porcentagem_orcamento`:**
  - Se `total_envelopes_previstos = 0`: retorna `0%`.
  - Caso contrário: `envelope.planned_amount / total_envelopes_previstos`.
- **`percentual_consumido`:**
  - Se `envelope.planned_amount = 0`: retorna `null` (indica gasto em envelope sem orçamento definido).
  - Caso contrário: `valor_gasto / envelope.planned_amount`.

**Indicadores Globais de Orçamento:**
- **`total_envelopes_previstos`:** soma de `planned_amount` de todos os envelopes.
- **`total_gastos_realizados`:** soma de `valor_gasto` de todos os envelopes.
- **`saldo_geral_envelopes`:** `total_envelopes_previstos - total_gastos_realizados`.
- **`balanco_planejado`:** `total_entradas_previstas - total_envelopes_previstos` *(indica a capacidade planejada de poupança ou sobra orçamentária do período)*.

### 3.4. Cálculo do Portfólio e Rebalanceamento (`InvestmentAsset`)

**Totais Base da Carteira:**
- **`portfolio_aplicado`:** soma de `invested_amount` de todos os ativos.
- **`portfolio_atual`:** soma de `current_value` de todos os ativos.
- **`data_inicial_portfolio`:** menor data `started_at` entre todos os ativos cadastrados.
- **`rentabilidade_total_valor`:** `portfolio_atual - portfolio_aplicado`.
- **`rentabilidade_total_percentual`:**
  - Se `portfolio_aplicado = 0`: retorna `null` (exibir `"-"`).
  - Caso contrário: `(portfolio_atual / portfolio_aplicado) - 1`.
- **`soma_metas_percentuais`:** soma de `target_pct` de todos os ativos *(deve fechar em `100%`; exibir aviso se for diferente)*.

**Cálculos por Posição Individual:**
- **`participacao_atual`:**
  - Se `portfolio_atual = 0`: retorna `0%`.
  - Caso contrário: `ativo.current_value / portfolio_atual`.
- **`valor_objetivo`:** `portfolio_atual * ativo.target_pct`.
- **`excedendo`:** `max(0, ativo.current_value - valor_objetivo)` *(quanto o ativo está acima da meta)*.
- **`faltando`:** `max(0, valor_objetivo - ativo.current_value)` *(quanto falta aportar no ativo para atingir a meta)*.
- **`rentabilidade_valor`:** `ativo.current_value - ativo.invested_amount`.
- **`rentabilidade_percentual`:**
  - Se `ativo.invested_amount = 0`: retorna `null` (exibir `"-"`).
  - Caso contrário: `(ativo.current_value / ativo.invested_amount) - 1`.
- **`tempo_investido`:** diferença de calendário entre `data_atual` e `ativo.started_at`, exibida em `anos`, `meses` e `dias`.

**Consolidado por Classe de Ativo (`AssetClass`):**
Para cada classe do catálogo `AssetClass`, filtrando os ativos com o mesmo `asset_class`:
- **`quantidade_ativos`:** contagem de ativos pertencentes àquela classe.
- **`saldo_total_classe`:** soma de `current_value` dos ativos daquela classe.
- **`participacao_classe`:**
  - Se `portfolio_atual = 0`: retorna `0%`.
  - Caso contrário: `saldo_total_classe / portfolio_atual`.
- **`objetivo_percentual_classe`:** soma de `target_pct` dos ativos daquela classe.
- **`valor_objetivo_classe`:** `portfolio_atual * objetivo_percentual_classe`.
- **`excedendo_classe`:** `max(0, saldo_total_classe - valor_objetivo_classe)`.
- **`faltando_classe`:** `max(0, valor_objetivo_classe - saldo_total_classe)`.

---

## 4. Experiência do Utilizador e Fluxos de Tela

### 4.1. Fluxo Inteligente de Novo Lançamento
O formulário de lançamento pede **Data** e **Tipo** na primeira linha (em ordem de tabulação), **Descrição** e **Valor** na segunda linha (ambos ocultos até que **Tipo** seja selecionado), e os campos condicionais na terceira linha. O **Tipo** é obrigatório e não tem valor pré-selecionado.

Quando **Tipo** está vazio, um helper neutro imediatamente abaixo do select **Tipo** mostra "Escolha o tipo para exibir os campos restantes." em `text-xs text-slate-500` — instrução de preenchimento, **sem** ícone de alerta e **sem** `role="alert"` (essa semântica se reserva a erro de validação após envio, bloqueio real ou ação irreversível) — e os campos **Descrição** e **Valor** não são exibidos. O helper some ao selecionar um **Tipo** (Entrada, Saída ou Transferência), quando os campos **Descrição** e **Valor** ficam disponíveis para preenchimento.

Campos condicionais por Tipo (Linha 3, lado a lado a partir do breakpoint `sm`):

**Campos condicionais por Tipo (Linha 3, lado a lado a partir do breakpoint `sm`):**

1. **Tipo `Saída`:**
   * Campos: `Fonte de saldo` (obrigatório), `Envelope` (obrigatório).
   * Ao salvar: subtrai `Valor` da `Fonte de Saldo` e soma `Valor` ao total gasto do `Envelope`.

2. **Tipo `Entrada`:**
   * Campos: `Fonte de saldo` (obrigatório), `Receita` (obrigatório).
   * Ao salvar: soma `Valor` na `Fonte de Saldo` e soma `Valor` ao total realizado da `Receita`.

3. **Tipo `Transferência`:**
   * Campos: `Fonte de saldo (origem)` (obrigatório), `Fonte de saldo (destino)` (obrigatório, exclui a origem já selecionada).
   * Ao salvar: cria uma única transação do tipo `TRANSFER` que subtrai `Valor` da `Fonte de Origem` e soma `Valor` na `Fonte de Destino` simultaneamente, sem afetar receitas nem envelopes.

Os rótulos e placeholders dos campos usam sentence case (`Fonte de saldo`, `Fonte de saldo (origem)`, `Fonte de saldo (destino)`; placeholders `Selecione a fonte de saldo`, `Selecione a fonte de saldo (origem)`, `Selecione a fonte de saldo (destino)`), inclusive na edição.

Se a Fonte, Receita ou Envelope necessário ainda não existir, o próprio formulário oferece criá-lo num modal. O que já foi digitado é preservado e o novo item volta já selecionado no registro. Textos explicativos longos das telas ficam num ícone `i` ao lado do título, com o balão dividido frase a frase; o balão abre após uma breve pausa com o ponteiro sobre o ícone e também por clique. Na aba **Movimentações**, o balão do título traz seis linhas independentes, em sentence case, uma ideia por linha, sem `;` ou `—` unindo ideias: `Fontes de saldo: Onde o dinheiro fica guardado no dia a dia (ex.: conta bancária, carteira).`, `Saldo mínimo: Referência de segurança para acompanhar quando uma fonte se aproxima do limite.`, `Receitas: Entradas previstas que ajudam a planejar o mês (ex.: salário).`, `Envelopes: Limites de gasto definidos por categoria para orientar o consumo.`, `Valor previsto: Meta de planejamento do envelope, não um saldo separado.` e `Itens arquivados: Mantêm o histórico sem poluir o uso atual e podem ser restaurados quando necessário.`. As opções de Tipo aparecem na ordem `Entrada`, `Saída`, `Transferência`.

**Troca de Tipo:** preserva `Data`, `Descrição`, `Valor` e a `Fonte` selecionada; limpa sempre o segundo seletor (Envelope, Receita ou Fonte de Destino).

Após registrar, a Movimentação já aparece no **Extrato**, logo abaixo do formulário. Toda Movimentação pode ser editada no Extrato; a edição permite trocar o Tipo, limpando a referência anterior (Envelope, Receita ou Fonte de destino) e pedindo a nova referência correspondente.

Campos obrigatórios são marcados com `*` e o rótulo fica vermelho quando a tentativa de registro falha; após registrar, o formulário volta ao estado inicial.

### 4.2. Telas Principais da Aplicação

Datas são exibidas no padrão brasileiro `dd/mm/aaaa`, embora continuem armazenadas em `aaaa-mm-dd`. Em todas as listas, os títulos das colunas são clicáveis para ordenar: o primeiro clique ordena em ordem crescente (texto alfabético, data cronológica, valores numéricos), o segundo inverte e o terceiro volta à ordem original da tela. Enquanto uma ordenação personalizada estiver ativa, uma barra indica a coluna e o sentido escolhidos e oferece **Voltar à ordem padrão**; sem ordenação personalizada, essa barra não aparece.

**Sentence case global:** abas, títulos de página/seção, botões/CTAs e cabeçalhos de tabela usam sentence case (apenas a primeira letra em maiúscula), preservando nomes próprios e siglas (`BRL`, `ENV`, `R$`). Exemplos canônicos: `Fontes e planejamento`, `Fontes de saldo`, `Nova fonte`, `Nova receita`, `Novo envelope`, `Valor previsto`, `Saldo atual`, `Ações`. Não há `uppercase` nesses elementos nem Title Case em botões de criação; a caixa alta fica restrita ao eyebrow da marca, às pills FNT/REC/ENV e ao micro-label "Total" da rosca.

Toda seção de toda aba é recolhível pelo mesmo controle: pílula com fundo, rótulo `Mostrar`/`Ocultar` de largura fixa e chevron que gira. As seções de itens arquivados começam recolhidas; as demais começam expandidas. O cabeçalho de toda seção tem somente título, dica e a pílula `Ocultar`/`Mostrar` no canto superior direito. Ações de criação (Nova fonte, Nova receita, Novo envelope) ficam em faixa própria dentro do corpo colapsável, abaixo do header e acima do conteúdo — inclusive acima da mensagem de lista vazia; recolher a seção esconde a faixa de ações e o conteúdo juntos, restando apenas o cabeçalho. Quando uma seção combinar criação com filtros de lista, os filtros ficam em faixa própria abaixo da faixa de ações e ligados à lista: a ordem é header → ações → filtros → lista, e os dois tipos de controle nunca dividem a mesma linha. **Princípio de Pareamento de InfoHints:** os InfoHints devem parear com a estrutura da experiência, ou seja, 1 informação por elemento de UI, na ordem da tela, começando pelo header e seguindo sequencialmente para baixo.

**Altura das listas (decisão #30):** as listas de planejamento (Fontes de Saldo, Receitas, Envelopes) e a lista de Movimentações (Extrato) têm **altura natural**, sem rolagem vertical interna — crescem com o número de linhas e a barra de rolagem da página assume o overflow. A rolagem horizontal permanece isolada no contêiner da tabela. O cabeçalho sticky das colunas atua apenas em contêineres com rolagem interna; a única lista com rolagem interna é a de **Distribuição**, que mantém **teto de 48rem** com rolagem interna e paginação de 10 registros. **Fontes e planejamento** fixam a paginação em 10 itens por página; **Movimentações** mantêm seletor 10/20/50/100. **Paginação compacta (decisão #31, contrato canônico):** as duas colunas de **Previsto × Realizado** (Receitas e Envelopes) e as duas mini-tabelas de **Alertas prioritários** (Envelopes estourados e Fontes abaixo do mínimo) têm **altura natural**, sem rolagem vertical interna, e paginam 10 itens por página reutilizando o par compartilhado pela Distribuição (componente `Pagination` na variante compacta `px-0` + `usePagedRows` com `PLAN_PAGE_SIZE`, o mesmo usado em `DistributionChart.tsx`). Contrato único da faixa, válido para as duas seções: "Mostrando X–Y de N" visível com ≥ 1 item; navegação numerada apenas com mais de 10 itens (≥ 2 páginas); `N` conta o **conjunto visível** — pós-filtro quando a seção tem filtro (Previsto × Realizado), total da subseção quando não tem (Alertas); a faixa assenta *fora* de qualquer contêiner `overflow-x-auto`, abaixo da lista/tabela; cada coluna/subseção tem estado de página independente; mudança de conjunto de dados (alternar o filtro "Ocultar sem realização") volta à página 1 (remount por `key`/`resetPage`), enquanto controles de visualização (toggle/chevron de subseção de Alertas) **preservam** a página e ocultam a faixa junto com a tabela. Esse controle também passa a cobrir as duas colunas do **Previsto × Realizado** (Receitas e Envelopes), com o mesmo padrão de toggle discreto e preservação de página. As seções referenciam este contrato em vez de repeti-lo.

**Seleção múltipla e ação em massa em Fontes e planejamento:** as tabelas de Fontes de saldo, Receitas, Envelopes e Itens arquivados têm a coluna de seleção como primeira coluna, com `<col className="w-10" />` no agrupamento de colunas e checkbox nativo centralizado (`h-4 w-4 block mx-auto accent-slate-900`) nas células de cabeçalho e de linha; a ordem das colunas existentes permanece inalterada. O checkbox do cabeçalho representa apenas a página atual (marcado, indeterminado ou desmarcado), com `indeterminate` controlado por ref + `useEffect`, e seleciona/desmarca as linhas da página visível. Cada seção instancia seu próprio estado de seleção isolado (`useRowSelection`): selecionar, limpar ou filtrar/ordenar/paginar em uma seção não afeta as demais; Shift+Click seleciona o intervalo inclusivo a partir da âncora, que é zerada ao paginar, ordenar, trocar o tamanho de página ou usar o checkbox do cabeçalho. A seleção persiste ao paginar/ordenar, é limpa por `selectionResetKey` após ação em lote e sofre pruning automático quando um refetch remove ids selecionados da lista ativa.

Quando há ao menos um item selecionado, uma barra contextual aparece entre o conteúdo da seção e a tabela, com fundo `bg-slate-50` e borda `border-b border-slate-200`, exibindo `N selecionada`/`N selecionadas` (total global, inclusive de outras páginas) e os botões `Arquivar selecionados` nas seções ativas, `Excluir selecionadas` em Itens arquivados e `Limpar seleção`. O arquivamento em massa nas seções ativas abre o modal de confirmação em lote (`ConfirmBatchArchiveDialog`) com a quantidade, a lista de nomes e o aviso de que o histórico é preservado; ao confirmar, arquiva cada item reutilizando a operação individual, fecha o modal, limpa a seleção e faz refetch, reportando erro parcial de forma determinística no banner da página. A exclusão permanente em massa em Itens arquivados abre o modal consolidado (`ConfirmBatchDeleteDialog`, via `useBatchCascadeDelete`) com todos os itens selecionados identificados por tipo FNT/REC/ENV e nome, as Movimentações vinculadas deduplicadas (mais recentes primeiro), prévia limitada a 20 linhas com `e mais N Movimentação(ões)…`, total somado das Movimentações afetadas (incluindo tipos misturados) e o aviso de irreversibilidade; confirmada a operação, cada alvo é purgado sequencialmente pelo `DeletionService.preview`/`purge` (cada alvo é atômico, o lote não é atômico), sem alterar o contrato do serviço nem a regra de arquivar antes de excluir permanentemente.

**Decisão #32: cabeçalho fixo do aplicativo.** O cabeçalho global (marca "Envelope Budget" + título "Finanças por envelopes" + abas) é uma barra persistente no topo em todas as abas: `sticky top-0 z-30 h-16` (64px), superfície `bg-white/95 backdrop-blur` e borda `border-b border-slate-200`, em linha única — marca à esquerda (eyebrow sempre visível; `h1` em `text-lg sm:text-3xl`, truncável se faltar espaço) e faixa de abas à direita com `overflow-x-auto` sem quebra (`shrink-0 whitespace-nowrap`, scrollbar oculta), a única região com rolagem horizontal: a página nunca ganha overflow horizontal. A altura real do `<header>` é medida com `ResizeObserver` e publicada em `--app-header-offset` no `:root` (fallback `SECTION_ANCHOR_OFFSET_PX = 64`); as seções navegáveis recebem `scroll-margin-top: calc(var(--app-header-offset, 64px) + 24px)` (`SECTION_ANCHOR_GAP_PX = 24`, respiro explícito acima do cartão) e o scrollspy desconta a mesma altura real (`offsetTop`) das faixas de ativação (20%/30% da viewport abaixo do cabeçalho), de modo que clique, `Enter` e wheel deixam o título da seção visível logo abaixo do cabeçalho com respiro e `aria-current="location"` corresponde à seção visível abaixo da barra. O rollout cobre todas as abas com seções: **Fontes e planejamento** (Fontes de saldo, Receitas, Envelopes, Itens arquivados), **Movimentações** (Nova movimentação, Extrato) e **Dashboard** (Resumo financeiro, Previsto × Realizado, Distribuição, Alertas prioritários), cada uma com seu próprio `ariaLabel` (`Seções de Fontes e planejamento`, `Seções de Movimentações`, `Seções do Dashboard`) e o wrapper compartilhado de página. Comportamento geral do `SectionNavigator`: o primeiro item (`index === 0`, ex.: `Fontes de saldo`, `Nova movimentação`, `Resumo financeiro`) sempre rola a página ao topo (`window.scrollTo({ top: 0, behavior })`, `auto` com `prefers-reduced-motion`) e abre o Disclosure da primeira seção se estiver fechado, em vez de `scrollIntoView`, garantindo o `<h2>` da página (com seu `InfoHint`, quando houver) sempre visível abaixo do cabeçalho; os demais itens usam `scrollIntoView` com o `scroll-margin-top` sincronizado. No wheel local do índice (listener `{ passive: false }` exclusivo do `<nav aria-label="Áreas do aplicativo">`), que permite rolar entre as abas do cabeçalho sticky o contrato calibrado é limiar de 24px, degrau de 100px, teto de 4 seções por gesto, cooldown de 30ms e fallback de scroll lock de 30ms (`WHEEL_THRESHOLD_PX = 24`, `WHEEL_STEP_PX = 100`, `MAX_WHEEL_STEPS = 4`, `WHEEL_COOLDOWN_MS = 30`, `SCROLL_LOCK_FALLBACK_MS = 30`), normalizando `deltaMode` (`1 → ×16px`, `2 → viewport`), ignorando `Ctrl`/`Meta` e dominância horizontal, liberando a rolagem normal nos extremos e absorvendo rebotes encadeados em `consume` (renovando o cooldown sem disparar segunda navegação no mesmo tick). Os eventos de `IntersectionObserver`, `scroll` e `resize` são coalescidos em um único `requestAnimationFrame` por frame; toda navegação fixa o alvo no `scrollLock` até `scrollend` ou o fallback de 30ms, e depois só aplica uma seção diferente do alvo quando não há nova navegação ativa e a geometria está estável (janela de 120ms + duas verificações com mesmo candidato e `scrollTop` parado), evitando piscar `activeId` durante transições suaves. A publicação da seção ativa no cabeçalho só ocorre quando `id` e `label` mudam por valor. O cabeçalho exibe um micro-indicador discreto `› <seção ativa>` (ex.: `› Receitas`, `› Envelopes`, em `text-sm font-medium text-slate-600`) em **qualquer posição de rolagem** — inclusive a **primeira seção no topo absoluto** — e, nas seções além da primeira, independentemente da posição; fica limpo apenas quando não há seção ativa ou em abas sem `SectionNavigator` (Backup). O indicador é discreto `› <seção>` com a seta `›` estável em `text-slate-400` (`aria-hidden`) e o rótulo do texto em `translate-y-[1px] leading-none` (ajuste fino vertical apenas no rótulo, para assentar no centro óptico da linha do título sem depender da baseline do `h1`), na linha do título em `flex min-w-0 items-center gap-4` (respiro horizontal ampliado em relação ao `h1`), sem duplicar `h1`/`h2`; ao trocar de aba ou desmontar o navegador, e em abas sem `SectionNavigator` (Backup), o cabeçalho permanece limpo, só com marca e abas. A última seção efetivamente renderizada da lista de navegação de cada aba (`Envelopes` quando não há itens arquivados; `Itens arquivados` quando há; `Extrato` em Movimentações; `Alertas prioritários` no Dashboard) recebe uma folga inferior dinâmica (`margin-bottom`), calculada só quando necessário para que o topo dessa seção alcance o alvo do cabeçalho fixo (`headerOffset + SECTION_ANCHOR_GAP_PX`, com o piso da viewport), sem hardcode em `archived-items` e sem esticar o cartão com `min-h`; quando o conteúdo restante já permite a rolagem até o alvo, a folga é 0, e o cálculo é refeito em `ResizeObserver`/resize. O `SectionNavigator` usa `xl:w-60` (240px) com `xl:right-[max(1rem,calc(25vw_-_452px))]` para que `Nova movimentação` caiba sem truncar (rótulo do item `min-w-0 flex-1 truncate` com o círculo `shrink-0`), e o título do Disclosure de seção em Movimentações é `Nova movimentação` (o InfoHint do título da aba traz descrições contextualizadas de nova movimentação, os tipos ENTRADA/SAÍDA/TRANSFERÊNCIA e o extrato, sem repassar conceitos de Fontes de saldo/Envelopes). A barra fixa compartilha `z-30` com o `InfoPopover` (o portal no fim do `body` desenha por cima; escada: `z-10` cabeçalhos de tabela < `z-20` `SectionNavigator` < `z-30` cabeçalho e popover < `z-50` modais). A aba Backup não recebe `SectionNavigator`, não exibe barra inferior de seções nem indicador contextual no cabeçalho — mantém o cabeçalho limpo (marca e abas) e o `<h2>Backup</h2>` no fluxo da página, preservando sua lógica e conteúdo —, e as abas com seções mantêm o respiro inferior `pb-24` no mobile.

**Decisão #33: Toolbox compacta à esquerda (v1 UI-only).** A Toolbox é uma casca visual interativa renderizada no nível do `App` como `<aside aria-label="Toolbox">` irmã fora do `<main>` (nunca `<nav>` nem `nav.fixed`), `fixed z-20 w-60` (240px) no gutter esquerdo com `left: max(1rem, calc(25vw - 452px))` (espelhando o `SectionNavigator`) e `top: calc(var(--app-header-offset, 64px) + 2rem)`; permanece visível ao rolar, não altera o DOM/medição do `<main>` e preserva cabeçalho, âncoras, scrollspy, folga final, `h2 → 1ª seção` e largura útil das tabelas. Visível somente em viewport `>= 1872px` por CSS (`hidden min-[1872px]:flex`), oculta abaixo disso sem reservar espaço e sem montar/desmontar por JS (estado local preservado ao cruzar o threshold); o threshold customizado de 1872px é exceção documentada aos breakpoints padrão (em 1872px há 272px livres à esquerda do container: 16px de margem + 240px de coluna + 16px de respiro). A grade é um cartão branco `rounded-2xl border border-slate-200 bg-white p-2 shadow-sm` com `grid grid-cols-5 gap-1`; novos ícones quebram para novas linhas na mesma coluna. Cinco botões apenas com ícone SVG inline monocromático e tooltip nativo `title` em pt-BR sentence case, com nome acessível equivalente: **Modo foco** (toggle), **Nota geral**, **Nota da aba**, **Nota da seção** (drawer) e **Tema escuro** (toggle). Os toggles expõem `aria-pressed` (inicial não pressionado), alternam de forma independente, indicam o estado ativo com inversão visual e barra inferior (não dependem só de cor) e não alteram `color-scheme`, classes do `html`/`body`, CSS vars, tema real nem comportamento do app. Os três botões de nota expõem `aria-expanded`/`aria-controls` e controlam um único drawer não-modal logo abaixo da grade com a mesma largura da coluna (`w-full` no `w-60`), sem `role="dialog"`, sem backdrop, sem focus trap e sem `<nav>`; clicar no mesmo ícone fecha, clicar em outro troca o contexto, e **Fechar** ou `Esc` fecham. O drawer contém apenas título contextual, botão **Fechar** e área placeholder limpa (sem editor/salvamento): **Nota geral** → `Nota geral`; **Nota da aba** → `Nota da aba — <rótulo da aba ativa>`; **Nota da seção** → `Nota da seção — <rótulo da seção ativa>` ou `Nota da seção — Sem seção ativa` sem seção ativa publicada (incluindo **Backup**). Os títulos acompanham ao vivo a aba ativa e a seção ativa do scrollspy; trocar de aba mantém o drawer aberto. Todo o estado da Toolbox vive apenas em `useState` local (perdido no reload), sem gravar em `localStorage`/`sessionStorage`/IndexedDB e sem chamar serviços, domínio, núcleo ou o Backup. Tokens visuais do design (branco, borda `slate-200`, raios `rounded-2xl`/`rounded-lg`, foco visível), sem rose decorativo, animação de entrada ou transição de layout.

**Feedback visual de cores:**
- **Verde (Excedente/Positivo/Saudável):** saldos acima do mínimo, envelopes com orçamento disponível, receitas acima do previsto (excedente) e rentabilidade positiva.
- **Vermelho (Alerta/Negativo):** fontes abaixo da reserva mínima, envelopes estourados e saldo negativo.
- **Neutro/Informativo:** valores zerados, metas atingidas e indicadores de rebalanceamento.
- **Escala percentual:** todas as barras/percentuais de progresso ou consumo usam 1 casa decimal em pt-BR e a gradação única descrita nos princípios: Envelopes neutro (`slate`) < 75%, âmbar 75–100% (incluindo `100,0%` exato como limite atingido, não vermelho) e vermelho > 100% (barra a 100%); Receitas neutro < 100% e esmeralda escuro ≥ 100% (barra a 100%); sem previsão com realizado > 0 exibe `100,0%+` com barra cheia (vermelho em Envelopes, esmeralda escuro em Receitas).

1. **Dashboard Executivo:**
   * **Resumo unificado 3×3** (seção recolhível, expandida por padrão): card com 9 cartões dispostos em grade 3×3 — *Caixa* (Saldo Atual Total), *Plano* (Balanço Planejado), *Realizado* (Balanço Realizado) — com título e dica curta de período (`Período: ...`); a seção **não** tem `InfoHint` próprio (as definições pontuais dos 9 indicadores ficam nas descrições dos próprios cards, sem parede de texto). O `InfoHint` da aba **Dashboard** (`h2`, mesmo padrão `flex items-center gap-2` das abas Movimentações, Fontes e planejamento e Backup) consolida a visão em 3 linhas curtas em sentence case: "Visão consolidada do período atual: saldo das fontes ativas, valores planejados e realizados no mesmo recorte." / "O balanço (planejado ou realizado) é a diferença entre receitas e envelopes/gastos." / "Cada card traz a definição curta do próprio valor." Cada linha horizontal representa uma dimensão: horizontal 1 = Caixa (fontes), horizontal 2 = Plano (receitas e envelopes previstos), horizontal 3 = Realizado (entradas e saídas efetivas).
   * **Período no header**: cabeçalho da tela exibe o período atual (mês corrente) como selector centralizado, permitindo navegação para períodos anteriores. As cores dos cartões seguem a semântica: **Verde** (Positivo/Saudável) para saldos acima do mínimo e balanços positivos; **Vermelho** (Alerta/Negativo) para sobras/negativas; **Neutro/Informativo** para valores zero ou metas atingidas.
   * **Previsto × Realizado** (seção recolhível): duas colunas lado a lado a partir de `lg` (empilham em telas estreitas) — **Receitas** à esquerda e **Envelopes** à direita, com divisor sutil no desktop (`lg:border-l lg:border-slate-200 lg:pl-6` na coluna Envelopes, espelhando o ritmo `border-t`/`pt-4` dos Alertas). Cabeçalho por coluna: título em sentence case + subtítulo explicativo por extenso (sem siglas `REC`/`ENV`) + totalizador discreto (`tabular-nums`) em linha própria:
    - Cada coluna possui um toggle discreto de recolher embutido no próprio título (`h4` com botão `aria-expanded`/`aria-controls` e chevron de 14px que gira 180° em `duration-200`, em tom `slate-900`, sem repetir o botão pesado do Disclosure principal); título e contagem permanecem visíveis quando recolhida e ambas começam expandidas.
    - Ao recolher, oculta-se a lista e a faixa de paginação compacta, preservando a página atual. Estados independentes por coluna; o filtro "Ocultar sem realização" continua remontando a coluna (volta à página 1 + toggle reaberto). Estado vazio: nenhum controle é renderizado.
    - **Testes acoplados a atualizar na implementação** (identificados pela descrição do caso `it()`, não por número de linha — a localização muda com refactors): novos casos em `ProgressListSection.test.tsx` ("recolher a coluna oculta a lista e a faixa; título, subtítulo e totalizador permanecem visíveis", "recolher e reabrir a coluna preservam a página atual", "não renderiza o controle de recolher quando a lista está vazia") e em `DashboardPage.test.tsx` ("os toggles das colunas Receitas e Envelopes têm estados independentes", "alternar o filtro 'Ocultar sem realização' reabre os toggles e volta à página 1").
      - Receitas: subtítulo "Planejado vs. realizado de cada receita no período." e totalizador `Previsto R$ X · Realizado R$ Y`.
      - Envelopes: subtítulo "Planejado vs. gasto efetivo de cada envelope no período." e totalizador `Previsto R$ X · Gasto R$ Y`.
      - O totalizador soma o **conjunto geral da coluna** e é **invariável a página e ao filtro "Ocultar sem realização"** (exceção documentada: a faixa de paginação reflete a página atual; o totalizador, o total).
    Cada linha discrimina um item ativo (em vez de bloco único) com barra de progresso, detalhe `R$ X de R$ Y` (realizado de previsto, `whitespace-nowrap text-right tabular-nums`) e marcador discreto de estouro como elemento `shrink-0 whitespace-nowrap` *fora* do `truncate` do nome — nome elipsado nunca corta o marcador (padrão já usado na Distribuição): **Estourou** em Envelopes (`gasto > previsto`, rosa) e **Excedente** em Receitas (`realizado ≥ previsto`, com `previsto > 0`, esmeralda escuro). O valor `R$ X de R$ Y` é alinhado à direita na coluna e, sem espaço na linha do nome, quebra para a segunda linha ainda alinhado à direita. O filtro global **"Ocultar sem realização"** (marcado por padrão) oculta itens com realizado/gasto zerado; ao alterná-lo, cada coluna volta à página 1. Os percentuais usam 1 casa decimal em pt-BR e a escala única de cores; sem previsão (`previsto = 0`) com realizado > 0 exibe `100,0%+` com barra cheia. As colunas seguem o **contrato de paginação compacta (decisão #31)** do parágrafo "Altura das listas": um paginador por coluna, com estados de página independentes; ao alternar o filtro "Ocultar sem realização", cada coluna volta à página 1. *(Nota para `/domain-modeling`: o termo "totalizador" é vocabulário de interface ainda não canônico no GLOSSARY.md — avaliar entrada em separado.)* **Testes acoplados a atualizar na implementação** (identificados pela descrição do caso `it()`, não por número de linha — a localização muda com refactors): em `ProgressListSection.test.tsx` — os casos "usa escala única para Envelopes e marca estouro em rosa" e "usa escala única para Receitas e marca excedente em esmeralda escuro" (rótulos `(acima do orçamento)`/`(acima do previsto)` passam a ser os marcadores **Estourou**/**Excedente**); o caso "não marca excedente quando realizado é exatamente igual ao previsto" (com `≥`, realizado igual ao previsto passa a exibir **Excedente** — inverte a expectativa atual, mantida a expectativa da barra `100,0%` emerald-700); o caso "trata previsto zero com realizado > 0 como 100,0%+" (regex do rótulo antigo; o caso segue sem marcador, pois **Excedente** exige `previsto > 0`); o caso "applies max-height 48rem and overflow scroll" (rolagem interna `max-h-[48rem]`/`overflow-y-auto` removida pela decisão #31 — caso reescrito); em `DashboardPage.test.tsx` — o caso "shows income over planned in emerald green, not red" (busca o rótulo antigo de excedente de receita `(acima do previsto)`; passa a buscar **Excedente**).
    * **Distribuição** (seção recolhível, expandida por padrão): visão única de composição com seletor entre **Fontes de Saldo**, **Receitas** e **Envelopes** (nesta ordem, inicia em Fontes de Saldo). Descrição de duas linhas no cabeçalho (fixa + dinâmica por recorte):
      - Linha 1 (fixa): "Como o total está distribuído entre os itens ativos."
      - Linha 2 por recorte:
        - Fontes de Saldo: "Fontes de Saldo ativas: participação de cada uma no saldo positivo total."
        - Receitas: "Receitas ativas: participação de cada Receita no total previsto."
        - Envelopes: "Envelopes ativos: participação de cada Envelope no total previsto."
      Métrica por recorte: Fontes = **Saldo Atual** (`currentBalance`); Receitas = Valor Previsto (`planned`); Envelopes = Valor Previsto (`planned`).
      Rosca via `conic-gradient` com **Total** do recorte no centro e lista detalhada ao lado (cada item recebe a cor pela posição na ordem ordenada, com dez tons fixos e tom neutro `#64748b` do décimo primeiro em diante — sem repetir cores; a fatia da rosca usa a mesma cor da linha correspondente, nome, valor, **Participação** com 1 casa decimal pt-BR).
      - **Fontes de Saldo**: apenas saldos **positivos** geram fatia; total central = soma dos positivos. Fontes com Saldo Atual zero ou negativo não entram na rosca, mas aparecem na lista com valor e participação "—". Marcadores com precedência: "Saldo negativo" (saldo < 0, rosa discreto) > "Abaixo do mínimo" (distância ao mínimo < 0, rosa discreto). Linha de exclusão "Fora do gráfico: R$ X em saldo negativo." exibida apenas quando houver saldos negativos. Estados vazios: "Nenhuma Fonte de Saldo ativa." (sem nenhuma ativa) ou "Nenhuma Fonte de Saldo ativa tem saldo positivo." (ativas mas nenhuma positiva; lista dos não positivos permanece com marcadores e linha de exclusão).
      - **Receitas/Envelopes**: itens com Valor Previsto zerado ficam ocultos; estados vazios distinguem "nenhum item ativo" de "todos zerados". Envelopes em **Estouro** recebem marcador discreto "Estourou" em rosa, sem alterar fatia/valor/participação; Receitas sem marcador.
      Ordenação decrescente por valor (empate alfabético pt-BR). Lista paginada em 10 itens por página com o padrão "Mostrando X–Y de N" e controles de página (a troca de recorte volta à página 1), com teto 48rem e rolagem interna; cabeçalho discreto de colunas `Item`, `Valor` e `Participação` acima da lista quando houver linhas, no mesmo padrão visual dos cabeçalhos de tabela (`text-xs font-semibold tracking-wide text-slate-500`, sentence case e `whitespace-nowrap`); o rótulo central "Total" da rosca permanece em micro-label `text-[10px]`. Abaixo de `sm`, cada linha empilha o nome e, na linha seguinte, valor e participação à direita. Rosca e lista lado a lado a partir de `sm`. Acessibilidade: rosca com `role="img"` e `aria-label` por recorte com o total ("Distribuição do Saldo Atual por Fonte de Saldo — total …", "Distribuição do Valor Previsto por Receita — total …", "Distribuição do Valor Previsto por Envelope — total …"); seletor com `role="group"` e `aria-pressed`.
   * **Alertas prioritários** (seção recolhível): lista rápida de envelopes estourados (`saldo_restante < 0`) e fontes abaixo do mínimo (`diferenca_saldo_minimo < 0`), do mais grave ao menos grave (o núcleo já entrega a ordem; a UI preserva a ordem recebida). Selo ao lado do título com o total `N alerta ativo` / `N alertas ativos` — em tom neutro (`slate`) quando zero e em fundo rosado suave (`rose-50`) com texto `rose-800` quando há alertas. Linha de resumo dinâmica no `hint` do cabeçalho restrita à decomposição por categoria (`N envelopes estourados` / `1 envelope estourado`, `N fontes abaixo do mínimo` / `1 fonte abaixo do mínimo`), na ordem Envelopes → Fontes, separadas por ` · `, com ponto final, omitindo categorias zeradas, sem repetir o total e ausente quando não há alertas — o separador ` · ` vive **somente** no hint; o corpo dos alertas não usa `·` nem bolinha decorativa. O corpo é dividido em **duas mini-tabelas** (uma por categoria), com rótulos exclusivamente nos cabeçalhos de coluna — o corpo não repete rótulos. Cada cabeçalho de coluna usa `scope="col"` e o padrão único das tabelas (`text-xs font-semibold tracking-wide text-slate-500 whitespace-nowrap`, sentence case, sem `uppercase`) com padding compacto `px-4 py-2`. Quando as duas categorias existem, a segunda é separada por um fio sutil `border-t border-slate-200` com respiro `pt-4`. Cada categoria tem **apenas um toggle discreto de recolher** embutido no próprio título (`h4` com botão `aria-expanded`/`aria-controls` e chevron de 14px que gira 180° em `duration-200`, sem repetir o botão pesado do Disclosure principal); título e contagem permanecem visíveis quando recolhida e ambas começam expandidas:
  - **Envelopes estourados**: título `Envelopes estourados (N)` em `rose-700` (sentence case, sem `uppercase`); colunas `Envelope | Gasto | Previsto | Estouro` — nome à esquerda (`break-words` para nomes longos), numerais à direita em `tabular-nums` sem quebra; a coluna **Estouro** (`overBudget`, valor sempre positivo) em `rose-700` com `font-semibold tabular-nums`.
  - **Fontes abaixo do mínimo**: título `Fontes abaixo do mínimo (N)` em `rose-700` (sentence case, sem `uppercase`); colunas `Fonte | Saldo atual | Saldo mínimo | Abaixo do mínimo` — nome à esquerda, numerais à direita em `tabular-nums` sem quebra; a coluna **Abaixo do mínimo** (`deficit`, valor sempre positivo) em `rose-700` com `font-semibold tabular-nums`.
  O sinal negativo permanece apenas no **Saldo atual** quando ele é negativo (ex.: `-R$ 975,00`); **Previsto**, **Saldo mínimo**, **Estouro** e **Abaixo do mínimo** são sempre exibidos como valores positivos. Cada mini-tabela vive em contêiner `overflow-x-auto`: acima de `sm` cabe dentro do cartão sem barra; em mobile (< `sm`) a tabela rola horizontalmente e os cabeçalhos permanecem a única fonte de rótulos. Receitas, se um dia entrarem, usam terceira tabela com colunas `Receita | Realizado | Previsto | Excedente` e cor convergente (`emerald-700`). Estado vazio: "Nenhum alerta: tudo dentro do plano.". **Paginação (decisão #31):** segue o **contrato canônico de paginação compacta** do parágrafo "Altura das listas" — um paginador por subseção, com estados de página independentes. O toggle de recolher (chevron) **preserva a página** — reabrir volta à última — e oculta a faixa junto com a tabela; o selo de total no cabeçalho e o hint de resumo continuam contando o **total geral**, independentes de paginação. Comportamento novo, sem testes acoplados existentes: a implementação adiciona testes de paginação por subseção e de preservação de página no toggle.

2. **Fontes e planejamento:**
   * **Fontes de saldo** (seção recolhível): dica "Saldos atuais e distância até o saldo mínimo." (sentence case — "saldo mínimo" minúsculo no meio da frase); colunas `Fonte de saldo | Saldo inicial | Saldo mínimo | Saldo atual | Movimentações | Distância do mínimo | Ações`; saldo inicial, saldo mínimo, saldo atual, **Movimentações** (contagem total de transações que tocam a fonte — origem ou destino de transferência; uma mesma transação conta no máximo uma vez por fonte, inclusive na auto-transferência), distância do saldo mínimo; botão **Nova fonte** abre modal dedicado (criação) e "Editar" na linha abre o mesmo modal em modo edição. A ação de criação fica em faixa própria dentro do corpo colapsável, abaixo do header e acima da lista — recolher a seção a esconde junto com o conteúdo. A lista é paginada (10 fixos), com paginador numerado e "Mostrando X–Y de N". Nas colunas **Saldo atual** e **Distância do mínimo**, o valor segue a cor por sinal — verde (`text-emerald-600`) para `> 0`, neutro (`text-slate-600`) para `0` e vermelho (`text-rose-600`) para `< 0` — sem sufixos textuais redundantes (`negativo`, `abaixo do mínimo`).
   * **Receitas** e **Envelopes** (seções recolhíveis independentes): botões **Nova receita** e **Novo envelope** abrem modais dedicados (criação); "Editar" na linha abre o mesmo modal em modo edição. Formulários inline removidos.
   * Lista de Receitas: colunas `Receita | Valor previsto | Participação | Realizado | Movimentações | % do previsto | Ações`; coluna "% do previsto" exibe barra compacta e percentual com 1 casa decimal em pt-BR na escala única de cores — `—` discreto (`text-slate-500`) quando Previsto = 0 e Realizado = 0; neutro (`text-slate-600` / `bg-slate-400`) abaixo de `100%`; `100,0%+` com barra cheia esmeralda (`text-emerald-700` / `bg-emerald-700`) quando Previsto = 0 e Realizado > 0; Realizado ≥ Previsto em esmeralda escuro (`text-emerald-700` / `bg-emerald-700`, Excedente); coluna **Movimentações** com contador de movimentações do período.
   * Lista de Envelopes: colunas `Envelope | Valor previsto | Participação | Gasto | Movimentações | % do previsto | Ações`; a célula **% do previsto** exibe apenas a barra compacta e o percentual com 1 casa decimal (sem valor restante nem `Acima em R$ ...`): abaixo de `75%` neutro (`text-slate-600` / `bg-slate-400`); de `75%` a `100%` âmbar (`text-amber-500` / `bg-amber-500`), incluindo `100,0%` exato como atenção de limite atingido (não é Estouro); acima de `100%` vermelho (`text-rose-600` / `bg-rose-600`, Estouro) com barra limitada a `100%`. Sem teto (`Previsto = 0`) e gasto zero exibe `Sem teto` discreto (`text-slate-500`); sem teto com gasto > 0 exibe `100,0%+` com barra vermelha cheia (`text-rose-600` / `bg-rose-600`). Mantém contador de **Movimentações**, valor previsto e valor gasto.
   * **Itens arquivados** (seção recolhível, recolhida por padrão e ausente quando vazia): **lista única unificada** com colunas `FNT/REC/ENV` (pílula pastel característica), `Item`, `Movimentações` (histórico total de transações ativas vinculadas), `Ações` — todas em sentence case. Sem subgrupos separados; sem selo "Arquivada/Arquivado"; paginador numerado de 10 itens. O botão visível da ação destrutiva é **Excluir**, com o fluxo completo do `ConfirmDeleteDialog`.
   * **Coluna `Ações` (padrão Extrato) nas tabelas de Fontes e planejamento:** cabeçalho centralizado (`text-center`), divisória vertical `border-l border-slate-200` contínua do `<thead>` até o último `<td>` do `<tbody>` (presente no cabeçalho e em todas as células, inclusive na coluna sticky, sem quebrar), coluna compacta (`w-px min-w-max shrink-0 whitespace-nowrap px-2`) fixa à direita a partir de `sm` sobre superfície opaca (`bg-white` nas tabelas de planejamento; `bg-slate-50` no cabeçalho) e botões em `flex items-center justify-center gap-2` com `whitespace-nowrap` — o respiro de `8px` entre **Editar** e **Arquivar** (ou **Desarquivar** e **Excluir**) é igual ao respiro entre os botões e as bordas esquerda/direita da coluna.
   * **Eixos verticais compartilhados (`<colgroup>`):** as tabelas de **Fontes de saldo** e de **Receitas/Envelopes** usam o mesmo `<colgroup>` de 7 colunas a partir de `sm` — `21%` (1ª coluna, com `min-w-[12rem]`), `13%`, `14%`, `14%`, `11%`, `15%` e a coluna `Ações` sem largura percentual — para que as divisórias verticais de dados fiquem alinhadas entre si ao empilhar as seções. Paddings horizontais: `px-4` nas colunas 1–5 e `pl-4 pr-3` na coluna imediatamente à esquerda de `Ações` (que mantém `px-2` e o padrão sticky/divisória). A tabela segue em layout automático (`min-w-full text-sm sm:w-full`, sem `table-fixed`), preservando o `shrink-to-content` de `Ações`; em `sm`–`lg`, valores `whitespace-nowrap` e a `ProgressBar` (`w-32`) garantem a largura mínima pelo `min-content` e a rolagem horizontal fica isolada no contêiner da tabela.

3. **Movimentações:**
   * **Registrar Movimentação** (seção recolhível, expandida por padrão): Tipo, Valor, Data, Descrição e as referências do tipo; a Movimentação registrada aparece imediatamente no Extrato abaixo. A dica da seção traz uma ideia por linha, em sentence case, sem `;` unindo ideias: "Saída consome o envelope e entrada realiza a receita." / "Campos com * são obrigatórios.".
   * **Extrato** (seção recolhível): filtros combináveis por intervalo de datas inclusivo (`Data inicial`/`Data final`), Fonte de saldo, tipo (`Entrada`, `Saída`, `Transferência`), categoria ou envelope, incorporados ao cartão da lista. Colunas em sentence case: `Data | Descrição | Tipo | Fonte de saldo | REC / ENV / Transf. → FNT | Valor | Saldo atual | Ações`. A coluna **Saldo atual** mostra o saldo corrente da Fonte. A coluna **Fonte de saldo** mostra a Fonte onde a movimentação ocorre (origem, na Transferência); o nome é limitado a `max-w-[9rem]` (`w-[9rem] max-w-[9rem] min-w-0`) e, quando trunca, oferece o mesmo gatilho inline `Expandir`/`Recolher` da Descrição (`aria-expanded`/`aria-controls`, medição por `scrollWidth > clientWidth`, altura natural da linha, sem popover nem rolagem interna), enquanto a referência mantém `title` e truncamento em `max-w-[9rem]`; os cabeçalhos das duas colunas usam `headerClassName="w-[9rem] max-w-[9rem]"` e `px-2` para manter o `SortIcon` livre do rótulo de referência. O cabeçalho e o rótulo do filtro da coluna de referência usam o rótulo textual compacto em uma linha só (`REC / ENV / Transf. → FNT`, `whitespace-nowrap`, sem pills embutidas) e nome acessível `Receita / Envelope — Transferência para Fonte de saldo`, mantendo o `<select>` alinhado na base aos demais filtros; na célula, empilha o pill e o nome da referência em duas linhas, alinhada ao topo: na linha 1, o pill (Receita ou Envelope) e, na Transferência, `Transf.` + seta `→` + pill `FNT` + `:`, com o texto "para" em `.sr-only` entre a seta e o pill para leitores de tela; na linha 2, o nome da referência truncado com `title` (`max-w-[9rem]`), alinhado à esquerda, com respiro `mt-1`. A altura da linha cresce naturalmente quando necessário. A lista é paginada no cliente: seletor de 10/20/50/100 registros por página (padrão 10, preferência persistida localmente), contagem "Mostrando X–Y de N" e navegação "Página X de Y" com primeira/anterior/próxima/última. Trocar filtro, ordenação ou tamanho de página volta à página 1. Os inputs de período `type="date"` com rótulos visíveis **Data inicial** e **Data final** (antes **De** e **Até**) são promovidos à linha 1 do grid como células irmãs de **Descrição** e **Tipo** — sem o `<fieldset>` aninhado nem o `<legend>` `Período` (slot dividido em `grid grid-cols-2 gap-2` no slot 1 da Linha 1, irmão de **Descrição** e **Tipo** na grade de 3 slots `lg:grid-cols-3`), sem select mensal: o intervalo é inclusivo nas duas pontas (`date >= Data inicial` e `date <= Data final`, comparando strings `YYYY-MM-DD`), campo vazio é limite aberto, ambos vazios mostram todos, datas futuras são permitidas e o filtro é independente do Período do Dashboard. Intervalo invertido (`Data inicial > Data final`) não é trocado automaticamente: exibe erro inline rose sob o par ("A data inicial deve ser anterior ou igual à data final.") com `aria-invalid`, `aria-describedby` e `role="alert"`, resulta em zero linhas ("Nenhuma Movimentação corresponde aos filtros.", sem paginação) e `max` em **Data inicial** (igual a **Data final** quando preenchido) e `min` em **Data final** atuam como guardrails; o erro some ao corrigir ou limpar. O estado vazio de cada input exibe o `dd/mm/aaaa` suavizado em `text-slate-400` (mesmo peso visual dos placeholders `Buscar...`, `Mín.` e `Máx.`), enquanto a data preenchida mantém `text-slate-900`; o erro de intervalo invertido (rose) e o foco permanecem inalterados. Qualquer alteração ou limpeza de data chama `resetView()` (página 1 e scroll ao topo); com ao menos uma data preenchida, o grupo mostra o botão textual **Limpar período**, que limpa ambas; **Limpar filtros** também limpa as duas datas e chama `resetView()`. Limpeza granular: cada filtro individual (**Descrição**, **Tipo**, **Fonte de saldo**, referência e **Faixa de Valor**) tem um botão textual e discreto de limpar (**Limpar fonte de saldo** no filtro de Fonte de saldo, **Limpar referência** no filtro de referência), visível apenas quando ativo, que zera somente o seu filtro — a referência zera categoria + envelope + fonte de destino de uma vez, e o slot composto **Valor mínimo**/**Valor máximo** (na Linha 2, slot 3, `grid grid-cols-2 gap-2` com rótulo individual no topo de cada input) zera ambos juntos —, limpa a seleção e retorna à página 1; **Limpar filtros** continua limpando todos os filtros, a seleção e a página 1. A lista tem altura natural, sem rolagem vertical interna (decisão #30) e, na largura padrão (container principal `max-w-[1360px]`, cartão em largura máxima ~83rem, viewport ≥ 1280px, validado em 1280×800 e 1366×768), não exibe rolagem horizontal e **Saldo atual** fica visível sem corte inicial: células e cabeçalhos usam `px-3` (em vez de `px-5`; **Fonte de saldo** e referência usam `px-2` nos cabeçalhos), **Descrição** passa a `w-[15rem] min-w-[15rem] max-w-none` (absorve a sobra de largura dos caps de 9rem e aproveita melhor a largura útil) e os nomes em **Fonte de saldo** e na coluna de referência são limitados a `max-w-[9rem]`, respectivamente — igualando o cap das duas colunas para que nomes curtos, como "Ajuda financeira", não cortem antes do necessário; os cabeçalhos usam `w-[9rem] max-w-[9rem]` com `px-2`, e o nome da Fonte de saldo que trunca ganha o gatilho inline `Expandir`/`Recolher` (`aria-expanded`/`aria-controls`, `scrollWidth > clientWidth`, altura natural, sem popover nem rolagem interna); a rolagem horizontal permanece isolada no contêiner da tabela, preservando as 8 colunas, a tipografia e a ausência de rolagem horizontal na largura padrão. As células da linha usam `py-4` uniforme — **Descrição** e **Tipo** inclusas — alinhadas às demais colunas (Data, Fonte de saldo, Valor e Saldo atual), e o gatilho `Expandir`/`Recolher` da Descrição não desloca a linha de base. Abaixo da largura padrão, a rolagem horizontal permanece isolada no contêiner da tabela, com **Ações** sticky à direita. A coluna **Descrição** mostra **uma linha truncada** por padrão (`min-w-0` + `truncate`) e oferece um gatilho acessível por teclado (`aria-expanded`) que expande/recolhe o texto completo **inline**, na altura natural da tabela — sem popover, sem balão e sem rolagem vertical interna; o gatilho aparece sempre que a prévia realmente transborda (largura do conteúdo renderizado maior que a largura visível da célula, medida no DOM) e nunca por contagem de caracteres — Descrições que cabem na coluna não exibem gatilho. Nomes e referências longos continuam truncando com `title` em `max-w-[9rem]` para manter a tabela dentro da largura sem esconder a identidade da linha. A coluna **Valor** é `shrink-0 whitespace-nowrap text-right tabular-nums` com largura mínima protegida, para que o `R$` nunca seja cortado nem sobreposto; a coluna **Ações** é `shrink-0 whitespace-nowrap` e compacta, **centralizada** sobre os botões: os botões ficam em `flex items-center justify-center gap-2`, o cabeçalho **Ações** em `text-center`, e a célula/cabeçalho sticky usam `w-px` (shrink-to-content) com `px-2` para que a sobra de largura da tabela não infle a coluna; a célula **Saldo atual** usa `pl-3 pr-2`, de modo que as quatro distâncias — **Saldo atual** → divisória, divisória → **Editar**, **Editar** → **Excluir** e **Excluir** → borda direita — fiquem no mesmo ritmo de 8px, com o respiro externo acompanhando o `gap-2`, com o botão visível **Excluir**. Ambas as linhas de filtros usam `items-end` e a mesma grade de 3 slots `lg:grid-cols-3`, alinhando perfeitamente as colunas entre as duas linhas: Linha 1 (**Período** no slot 1, **Descrição** no slot 2, **Tipo** no slot 3) e Linha 2 (**Fonte de saldo** no slot 1, **Referência** no slot 2, **Faixa de Valor** no slot 3). Os rótulos individuais (**Data inicial**, **Data final**, **Descrição**, **Tipo**, **Valor mínimo**, **Valor máximo**) usam `mb-2 block text-xs font-medium text-slate-600`, no mesmo eixo vertical; o erro de intervalo invertido e os botões `Limpar período` / `Limpar faixa de valor` ficam abaixo do `grid-cols-2` ocupando a largura do respectivo slot composto. Correções estruturais da linha: a célula **Saldo atual** usa `whitespace-nowrap` — o sinal negativo de um saldo `-R$ ...` nunca quebra em outra linha; a célula **Ações** mantém superfície opaca do tom da linha (`pinnedBg`) e, a partir de `sm`, fixa-se à direita (`sm:sticky sm:right-0 sm:z-10 sm:border-l sm:border-slate-200`) com o cabeçalho **Ações** fixado na mesma borda sobre `bg-slate-50`. Assim a coluna de ações permanece sempre inteira e visível enquanto as demais colunas rolam horizontalmente no contêiner; abaixo de `sm` a tabela rola horizontalmente até revelar a coluna completa, sem truncar o botão. Os botões de ação da linha (Editar/Excluir) incluem descrição e data no nome acessível; o aviso completo das consequências — **Excluir permanentemente** e a prévia em cascata — vive no `ConfirmDeleteDialog`. O mesmo contrato vale para a tabela de itens arquivados (botão **Excluir**, com superfície `bg-white` na célula fixa). Os cabeçalhos de coluna compartilham o padrão único `text-xs font-semibold tracking-wide text-slate-500 whitespace-nowrap` (sentence case, sem `uppercase`). A página atual é sempre limitada à última válida.
   * **Seleção e exclusão em lote no Extrato:** uma coluna estreita de checkbox (`w-10 px-3`, sem sticky) antecede **Data**. O input nativo de cada linha é `block mx-auto` dentro da célula `align-middle`, então o checkbox fica centralizado vertical e horizontalmente na linha, independente da quebra de linha de Descrição, Fonte de saldo ou Referência (ao expandir uma descrição, o checkbox acompanha o novo centro da linha); o do cabeçalho usa `align-middle` explícito no `th`, alinhado ao eixo dos rótulos do cabeçalho. O checkbox nativo de cada linha tem nome acessível `Selecionar Movimentação: <descrição> (<data>)`; somente o checkbox alterna a seleção (clique na linha não seleciona; Espaço alterna como clique). O checkbox do cabeçalho opera apenas na página atual: fica marcado se todas as linhas da página estão selecionadas, indeterminado se algumas, e clicar no estado indeterminado marca todas; não existe atalho "selecionar todas as filtradas", `Shift+Click` no cabeçalho age como clique normal e limpa a âncora. `Shift+Click` no checkbox de uma linha aplica ao intervalo inclusivo entre a âncora (última linha alternada sem Shift, por mouse ou Espaço) e o alvo o estado resultante do alvo (marca ou desmarca o intervalo), preserva linhas fora do intervalo, não move a âncora e, sem âncora na página atual, age como clique normal. A seleção é um conjunto de ids que persiste ao paginar, ordenar e trocar o tamanho de página; a âncora é zerada ao paginar, filtrar, ordenar, trocar o tamanho de página ou usar o checkbox do cabeçalho. A seleção é limpa ao alterar ou limpar qualquer filtro (incluindo "Limpar filtros"), ao refetch remover ids selecionados e após exclusão em lote bem-sucedida. Com ao menos uma linha selecionada, uma faixa contextual aparece dentro do cartão, entre os filtros e a tabela, com `role="region"` e `aria-live="polite"`: mostra `N selecionada`/`N selecionadas` (total global, inclusive de outras páginas) e os botões em contorno rose `Excluir selecionadas` e `Limpar seleção`; não há edição em lote. A exclusão em lote reutiliza o `ConfirmDeleteDialog` único: título no padrão singular/plural (`Excluir permanentemente movimentação?` / `Excluir permanentemente N movimentações?`), resumo `Você está prestes a excluir N Movimentação(ões) selecionada(s). Esta ação não pode ser desfeita.`, prévia em ordem `newestFirst` limitada a 20 linhas seguidas de `e mais N Movimentação(ões)…`, rodapé `Total das Movimentações afetadas` (soma dos valores positivos, apenas orientação; exibido também com tipos misturados), botões `Cancelar` (foco inicial) e `Excluir permanentemente`, sem aviso adicional de Transferências. A exclusão remove somente os ids explicitamente selecionados, em uma única transação atômica all-or-nothing que revalida todos os ids; se algum não existir, nada é excluído, o modal permanece aberto com o erro inline e a seleção é preservada. No sucesso, o modal fecha, a seleção é limpa, a lista é reconsultada e a página é limitada à última válida por `usePagedRows`, sem toast nem banner; o fluxo unitário de `Excluir`/`Editar` permanece inalterado.
   * No Extrato, a linha recebe tom de fundo pelo Tipo: Entrada (Receita) em esmeralda suave, Saída (Envelope) em rosa suave e Transferência em neutro; o rótulo do Tipo acompanha o tom e o realce de hover preserva o código de cor.

4. **Carteira de Investimentos:**
   * Cabeçalho consolidado: patrimônio aplicado, patrimônio atual, rentabilidade (`R$` e `%`) e tempo total investido (`X anos, Y meses, Z dias`).
   * Visão por **Classe de Ativo** (tabela/gráfico comparando `% Atual` vs. `% Objetivo` e apontando quanto falta aportar ou quanto excede em cada classe).
   * Visão detalhada por **Posição Individual** com atualização rápida de saldo atual e indicador de rebalanceamento (`Faltando R$ X` / `Excedendo R$ Y`).

### 4.3. Aba Backup

A aba **Backup** centraliza a exportação e importação do estado completo do aplicativo. Ela segue os princípios arquiteturais do ADR-0001 (local-first, backup obrigatório desde o dia 1), ADR-0002 (núcleo de cálculo puro — o backup transporta apenas os dados base, nunca valores derivados) e ADR-0003 (valores monetários em centavos inteiros — o JSON serializa `initialBalance`, `minimumBalance`, `plannedAmount`, `amount` como inteiros em centavos).

#### 4.3.1. Exportação JSON (backup completo)

* **Botão "Exportar JSON"**: gera e baixa um arquivo `envelope-budget-backup-YYYY-MM-DD.json`.
* **Conteúdo do arquivo (versão do esquema `schemaVersion: 2`):**
  - `schemaVersion`: inteiro que identifica a versão do formato (atual = 2). Versões futuras mantêm retrocompatibilidade via migração no parser.
  - `exportedAt`: data/hora ISO 8601 da geração do backup (ex.: `2026-12-18T14:30:00.000Z`).
  - `balanceSources[]`: todas as Fontes de Saldo, inclusive arquivadas (`isArchived: true`).
  - `incomeCategories[]`: todas as Receitas, inclusive arquivadas.
  - `expenseEnvelopes[]`: todos os Envelopes, inclusive arquivados.
  - `transactions[]`: todas as Movimentações, inclusive arquivadas; cada uma carrega `type` (`INCOME` | `EXPENSE` | `TRANSFER`), referências (`sourceId`, `destinationSourceId?`, `incomeCategoryId?`, `envelopeId?`), `amount` (centavos, inteiro > 0), `date` (`YYYY-MM-DD`), `description`, `isArchived`, e opcional `createdAt` (timestamp Unix, apenas metadado de auditoria, não CSV).
* **Integridade referencial**: o JSON só é válido se todo `sourceId`, `destinationSourceId`, `incomeCategoryId` e `envelopeId` referenciar um `id` existente dentro do próprio arquivo. IDs duplicados dentro de uma mesma lista são rejeitados.
* **Arquivados incluídos**: itens com `isArchived: true` são exportados normalmente; isso garante que a restauração recupere o histórico completo (ADR-0001).
* **Valores monetários**: serializados como inteiros em centavos (ADR-0003), nunca como ponto flutuante ou string formatada.

#### 4.3.2. Importação JSON (restauração com validação e prévia)

O fluxo de importação é em três etapas, desenhado para evitar perda acidental de dados:

1. **Validação estrita (dry-run, sem tocar no banco)**: ao selecionar um arquivo `.json`, o parser (`parseBackupJson`) valida:
   - JSON bem-formado.
   - Raiz com chaves exatamente conhecidas (`schemaVersion`, `exportedAt`, `balanceSources`, `incomeCategories`, `expenseEnvelopes`, `transactions`).
   - `schemaVersion` inteiro, não superior à versão suportada (atual = 2). Versões antigas (v1) são migradas automaticamente para v2.
   - Cada entidade contém apenas campos permitidos; campos obrigatórios presentes; tipos corretos (texto não vazio, booleanos, inteiros em centavos ≥ 0; `amount` > 0).
   - `type` de transação ∈ {`INCOME`, `EXPENSE`, `TRANSFER`}; regras de presença/ausência das referências por tipo respeitadas (`destinationSourceId` só em `TRANSFER` e diferente de `sourceId`; `incomeCategoryId` só em `INCOME`; `envelopeId` só em `EXPENSE`).
   - IDs únicos por lista; referências cruzadas resolvidas internamente.
   - Se qualquer validação falha, o arquivo é rejeitado com mensagem de erro clara; o modal de confirmação **não** é aberto.

2. **Prévia de restauração (modal de confirmação)**: após validação bem-sucedida, abre-se o modal "Restaurar backup?" apresentando:
    - **Texto introdutório em linhas separadas, alinhado à esquerda** (acompanhando o bloco de resumo): "Esta operação substituirá todos os dados atuais do dispositivo pelos dados contidos no arquivo." e "A ação não poderá ser desfeita." (a frase antiga "Importar o backup substituirá TODOS os dados atuais…" foi removida).
    - **Resumo do backup importado** (extraído via `getRestoreSummary`), em bloco chave-valor alinhado à esquerda:
      - `Arquivo:` o nome do arquivo selecionado, sem truncamento.
      - `Gerado em:` a data/hora de geração (`exportedAt`, ISO 8601) formatada em `dd/mm/aaaa às HH:mm` no fuso local — o mesmo helper e padrão da linha "Última exportação" no cabeçalho da aba.
      - `Conteúdo:` um item por linha — `X Fontes de Saldo`, `Y Receitas`, `Z Envelopes`, `W Movimentações` — e, quando `W > 0`, uma linha adicional `Período: dd/mm/aaaa a dd/mm/aaaa` com o intervalo das Movimentações; quando `W = 0`, exibe `0 Movimentações` e omite a linha de período. A versão do arquivo (`schemaVersion`) não aparece na UI do modal: a validação de compatibilidade fica no fluxo de leitura/importação.
      - `Arquivados: N`: linha discreta (`N` = soma dos contadores de arquivados), exibida somente quando `N > 0`.
    - **Banner de atenção (tom rose suave, texto centralizado, isolado abaixo do resumo, em largura total)**: usa o `warning` de `getRestoreSummary` — "Esta operação substituirá todos os dados atuais do dispositivo. Para guardá-los, baixe o backup atual antes de confirmar." — exibido sempre que houver resumo.
    - **Botão "Baixar backup atual"** (outline secundário): permite baixar um JSON do estado atual *antes* de confirmar, servindo como escape hatch (BACKUP-05). O download usa a mesma exportação JSON completa.
    - **Hierarquia de botões**: "Cancelar" (discreto/ghost, sem borda — fecha o modal, dados atuais intactos), "Baixar backup atual" (outline secundário em slate), "Restaurar e substituir" (destrutivo sóbrio, sólido sem borda pesada). `Esc` e clique no backdrop cancelam sem efeitos colaterais; `focus trap` mantido; nada de `window.confirm()`. O rodapé é uma linha `flex flex-wrap justify-end gap-3` na ordem **Cancelar → Baixar backup atual → Restaurar e substituir**, com `whitespace-nowrap` em cada botão: ao quebrar em telas estreitas, as linhas permanecem alinhadas à direita e a ação destrutiva fecha a última linha.

3. **Persistência transacional (wipe + load all-or-nothing)**: ao confirmar, `BackupService.restoreBackup` delega ao `BackupRepository.importAll`, que executa a substituição atômica de todo o banco (IndexedDB via Dexie). Se a escrita falhar, o erro é propagado e o estado anterior permanece inalterado (transação Dexie com rollback automático).

#### 4.3.3. Exportação CSV (unidirecional, RFC 4180, com BOM)

* **Um arquivo por entidade** (`balanceSources`, `incomeCategories`, `expenseEnvelopes`, `transactions`), baixados individualmente via botões "Fontes de Saldo", "Receitas", "Envelopes", "Movimentações".
* **Formato RFC 4180**:
  - Delimitador: vírgula.
  - Quebra de linha: CRLF (`\r\n`).
  - Campos de texto: sempre entre aspas duplas (`"`); aspas internas dobradas (`""`).
  - Números e booleanos: sem aspas.
  - Referências opcionais ausentes: célula vazia.
  - Cabeçalhos: iguais aos nomes dos campos canônicos (ex.: `id,name,initialBalance,minimumBalance,isArchived` para Fontes de Saldo).
* **BOM UTF-8** (`\uFEFF`) prefixado no arquivo para leitura correta no Excel/Planilhas.
* **Escopo**: inclui itens arquivados (`isArchived: true`).
* **Unidirecional**: CSV **não** restaura dados — serve apenas para análise externa, auditoria ou migração manual. A restauração completa usa exclusivamente o backup JSON.

#### 4.3.4. Políticas de versionamento do JSON, campos e integridade referencial

* **Versionamento semântico do esquema** (`schemaVersion` inteiro):
  - A versão corrente é **2**.
  - Importação rejeita arquivos com `schemaVersion > 2` (futuro não suportado).
  - Importação aceita `schemaVersion < 2` aplicando migração (`migrateFromV1ToV2`) antes da validação completa.
  - Nova versão só é introduzida quando houver mudança breaking no formato (adição/remoção de campo obrigatório, mudança de tipo, nova entidade). Adição de campo opcional ou metadado JSON-only (`createdAt`) **não** incrementa a versão.
* **Fonte única de verdade dos campos** (`backup-constants.ts`): `ENTITY_FIELDS` define, para cada entidade, `fields` (canônicos, serializados no JSON e cabeçalhos CSV) e `required` (subconjunto obrigatório no JSON). `JSON_ONLY_METADATA` lista campos aceitos no JSON mas nunca no CSV (`createdAt` em `transactions`). Writer, reader e CSV exporter consomem essa mesma definição — impossível divergência entre JSON e CSV.
* **Integridade referencial**: validada no parser (`parseBackupJson`):
  - IDs únicos dentro de cada lista.
  - `sourceId` de toda transação existe em `balanceSources`.
  - `destinationSourceId` (se presente) existe em `balanceSources` e ≠ `sourceId`.
  - `incomeCategoryId` (se presente) existe em `incomeCategories`.
  - `envelopeId` (se presente) existe em `expenseEnvelopes`.

#### 4.3.5. Aderência aos ADRs

| ADR | Como a Aba Backup adere |
|-----|-------------------------|
| **ADR-0001** Local-first, single-user | Backup/export é funcionalidade de dia 1; JSON completo permite mover dados entre dispositivos/navegadores sem backend. |
| **ADR-0002** Pure calculation core | Backup transporta apenas registros base (entidades brutas). Valores derivados (saldos atuais, realizados, percentuais, alertas) são **recalculados** pelo núcleo puro após a restauração — nunca serializados. |
| **ADR-0003** Money as integer cents | JSON serializa todos os valores monetários (`initialBalance`, `minimumBalance`, `plannedAmount`, `amount`) como inteiros em centavos. Parser rejeita não-inteiros ou negativos. CSV espelha os mesmos inteiros (sem formatação BRL). |

---

## 5. Regras de Validação e Integridade

1. `Transaction.amount` deve ser estritamente maior que `0`.
2. Em transações `TRANSFER`, `source_id` e `destination_source_id` são obrigatórios e devem ser diferentes entre si (`source_id != destination_source_id`).
3. O **arquivamento** (`is_archived = true`) é a remoção padrão de `BalanceSource`, `IncomeCategory`, `ExpenseEnvelope` e `Transaction`; ele preserva as transações vinculadas e mantém o histórico.
3.1. A **exclusão permanente** só é permitida para itens já arquivados. Antes de confirmar, exibir a prévia dos efeitos em cascata: `BalanceSource` exclui todas as transações em que é origem ou destino (incluindo transferências para outras fontes); `ExpenseEnvelope` exclui as saídas vinculadas; `IncomeCategory` exclui as entradas vinculadas; `Transaction` exclui apenas a si mesma. A operação deve ser atômica e irreversível (ADR-0008).
3.2. A **exclusão em lote de Movimentações** remove somente os ids selecionados explicitamente (nunca todo o conjunto filtrado) numa única transação `rw` atômica, que revalida a existência de todos os ids antes de qualquer remoção e não executa exclusões individuais em sequência: se algum id tiver desaparecido, nenhuma Movimentação é excluída e o erro é exibido inline no `ConfirmDeleteDialog`, preservando o modal e a seleção. A prévia lista as Movimentações selecionadas em ordem `newestFirst`, no máximo 20, e o total é apenas orientação; no sucesso, a seleção é limpa e a lista é reconsultada.
4. Na tela de investimentos, exibir aviso não-bloqueante sempre que a soma de `target_pct` de todos os ativos for diferente de `100%`, informando a diferença percentual restante para fechar a alocação alvo.