# Envelope Budget

Contexto de finanças pessoais que combina o método de **envelopes** (teto de gasto planejado por categoria) com o controle de **Fontes de Saldo** (onde o dinheiro está) e uma carteira de **investimentos**. O valor central é confrontar o **plano** com o **realizado** pelas movimentações, revelando o que a realidade impôs sobre o planejamento para sugerir adaptações.

## Fontes e dinheiro

**Fonte de Saldo**:
Local onde o dinheiro está custodiado: conta bancária, carteira física, reserva em espécie, vale (refeição/alimentação) ou conta em corretora. Tem um **Saldo Inicial** e um **Saldo Mínimo** desejados.
_Avoid_: conta, banco.

**Saldo Inicial**:
Saldo de abertura de uma **Fonte de Saldo** no início do acompanhamento.

**Saldo Mínimo**:
Piso de segurança desejado de uma **Fonte de Saldo**; ficar abaixo dele é um alerta, não um erro.
_Avoid_: reserva, buffer.

**Saldo Atual**:
Saldo corrente de uma **Fonte de Saldo** — o **Saldo Inicial** mais o efeito líquido das **Movimentações**.
_Avoid_: saldo, total da conta.

**Folga**:
Distância do saldo atual de uma **Fonte de Saldo** em relação ao seu **Saldo Mínimo**; positiva é folga acima do piso, negativa é déficit.
_Avoid_: folga financeira.

**Movimentação**:
Registro datado de uma operação que afeta uma **Fonte de Saldo**. É sempre de um tipo: **Entrada**, **Saída** ou **Transferência**. O valor é sempre positivo; o tipo determina o sinal contábil.
_Avoid_: transação, lançamento.

**Rascunho de Movimentação**:
A **Movimentação** em elaboração, antes de confirmada: valor, data, descrição e as referências do tipo (**Envelope**, **Receita** ou **Fonte de Saldo** de destino), ainda incompletos. Só a confirmação produz efeito no **Realizado**.
_Avoid_: pré-lançamento, formulário, transação pendente.

**Entrada**:
**Movimentação** que credita uma **Fonte de Saldo** e realiza uma **Receita**.

**Saída**:
**Movimentação** que debita uma **Fonte de Saldo** e consome o orçamento de um **Envelope**.

**Transferência**:
**Movimentação** que move dinheiro entre duas **Fontes de Saldo** sem tocar em receitas ou envelopes; o impacto no total geral é nulo.

**Vínculo**:
Referência associada a uma **Movimentação**: uma **Receita** para Entrada, um **Envelope** para Saída, ou uma **Fonte de Saldo** de Destino para Transferência. É o "destino" lógico da operação.

**Extrato**:
Visão de todas as **Movimentações** — ativas e arquivadas —, filtrada, ordenada e paginada; é onde o histórico é consultado, editado, arquivado ou excluído.
_Avoid_: movimentações recentes, histórico completo.

## Planejamento

**Receita**:
Origem prevista de entrada de recursos (ex.: salário, vendas, ajuda financeira). Tem um **Valor Previsto** e um **Realizado**.
_Avoid_: categoria de receita, entrada.

**Envelope**:
Teto de gasto planejado para uma categoria (ex.: mercado, saúde, transporte). É **plano**, não custódia: o dinheiro não mora no envelope — ele confronta **Valor Previsto** com **Gasto**. A diferença entre plano e realidade é o que sugere adaptações.
_Avoid_: categoria de despesa, pote, conta.

**Valor Previsto**:
Orçamento/limite planejado do **Período** para uma **Receita** ou um **Envelope**.

**Período**:
Janela de planejamento — hoje, o mês corrente.
_Avoid_: ciclo, competência.

**Plano**:
Conjunto planejado de um **Período**: os **Valores Previstos** de receitas e envelopes.

## Realizado e indicadores

**Realizado**:
Soma do que de fato aconteceu: entradas efetivadas numa **Receita** ou **Gasto** num **Envelope**.

**Gasto**:
Total consumido de um **Envelope** pelas **Saídas**; comparado ao **Valor Previsto** revela **Estouro** ou folga.

**Disponível**:
O que resta do **Valor Previsto** de um **Envelope** (ou do total dos Envelopes) após os **Gastos** do **Período**: previsto menos gasto; negativo indica **Estouro**.
_Avoid_: crédito, sobra.

**Ocasiões**:
Contagem de **Movimentações** enquadradas numa **Receita** ou **Envelope**.

**Movimentações vinculadas**:
Contagem total de **Movimentações** ativas que tocam uma **Fonte de Saldo** (como origem ou destino de transferência), **Receita** ou **Envelope**, em qualquer período. Na lista de itens arquivados, mostra o histórico de dependências que correm risco se o item for excluído permanentemente.

**Estouro**:
Situação em que o **Gasto** de um **Envelope** ultrapassa o **Valor Previsto**.

**Excedente**:
Situação em que o **Realizado** de uma **Receita** atinge ou ultrapassa o **Valor Previsto** (com previsto > 0). É o espelho positivo do **Estouro**: indica meta de receita cumprida ou superada.
_Avoid_: superávit, excesso.

**Balanço Planejado**:
Total de receitas previstas menos total de envelopes previstos — a capacidade de poupança planejada do **Período**.

**Balanço Realizado**:
Total de receitas realizadas menos total de gastos realizados; positivo é sobra real, negativo é gasto acima da receita, zero é equilíbrio.

**Arquivamento**:
Desativação lógica de uma **Fonte de Saldo**, **Receita** ou **Envelope** que já tenha histórico, preservando as **Movimentações** vinculadas. É a remoção padrão.
_Avoid_: exclusão.

**Exclusão permanente**:
Remoção física e irreversível de um item **já arquivado** e, em cascata, das **Movimentações** que dependem dele. A confirmação sempre mostra a prévia dos registros afetados. Na UI, o botão visível da linha é **Excluir**; **Exclusão permanente** permanece como termo de domínio e como aviso completo dentro do modal destrutivo.
_Avoid_: delete, purge, reset (operação distinta, de escopo massivo).

**Reset**:
Zeragem em massa e atômica dos dados de um escopo escolhido — **Geral** (todas as entidades, estado de fábrica) ou grupos de entidade — sempre precedida de prévia de impacto e confirmação em dois passos. Distingue-se da **Exclusão permanente** por atingir um escopo inteiro de uma vez, sem exigir arquivamento prévio.
_Avoid_: purga, limpeza, wipe, formatação.

## Distribuição

**Distribuição**:
Visão de composição de um recorte do domínio — **Envelopes** por **Valor Previsto**, **Receitas** por **Valor Previsto** ou **Fontes de Saldo** por **Saldo Atual** — em que cada item ativo aparece com sua **Participação** no total.
_Avoid_: alocação (reservado a investimentos), composição.

**Participação**:
Fração de um item no total do recorte em que aparece: o **Valor Previsto** total dos **Envelopes** ou das **Receitas**, ou o saldo positivo total das **Fontes de Saldo**.
_Avoid_: fatia, percentual de alocação.

## Investimentos

**Ativo**:
Posição individual da carteira (ex.: um papel, um fundo, uma cripto), com classe, instituição, valor aplicado e valor atual.

**Classe de Ativo**:
Enumeração canônica e fechada que padroniza os tipos de investimento (ações, CDB, cripto, fundos, tesouro etc.).

**Portfólio**:
Carteira consolidada — soma dos **Ativos** por valor atual.

**Meta de Alocação**:
Fração-alvo de um **Ativo** ou **Classe de Ativo** no **Portfólio**; a soma das metas deve fechar 100%.

**Rebalanceamento**:
Confronto entre alocação atual e **Meta de Alocação**, indicando quanto falta aportar (*faltando*) ou quanto excede (*excedendo*) em cada ativo/classe.
