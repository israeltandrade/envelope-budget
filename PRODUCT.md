# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Pessoa física no Brasil administrando as próprias finanças pessoais, sozinha, pelo navegador, com os dados guardados localmente no dispositivo (ADR-0001). O uso hoje é pessoal, do autor; as decisões de produto devem manter viável abrir o aplicativo para outras pessoas no futuro (confirmação do usuário no `init`).

Trabalho a realizar: planejar o período por **Envelopes** (tetos de gasto por categoria) e **Fontes de Saldo** (onde o dinheiro está), registrar as **Movimentações** reais e confrontar o **plano** com o **realizado** para ajustar o planejamento.

## Product Purpose

Aplicativo web **local-first** de gestão financeira pessoal baseada no método de envelopes, combinada com controle multi-contas (**Fontes de Saldo**) e, na fase 2, uma carteira de **Investimentos**. Existe para dar ao usuário a visão de quanto pode gastar em cada envelope, onde o dinheiro realmente está e quanto o realizado se afastou do previsto, substituindo o controle em planilha ([`especificacao-planilha.md`](especificacao-planilha.md)).

Sucesso significa: o usuário consegue manter o plano do período, registrar cada movimentação sem cálculo manual de sinais e enxergar na hora gasto, **Estouro**, **Realizado**, saldos e **Folga** por fonte — com os dados íntegros e recuperáveis no próprio navegador.

## Positioning

Confronta **Valor Previsto** × **Realizado** por envelope e por receita, ligando o plano ao dinheiro custodiado nas **Fontes de Saldo**, sem nunca exigir que o usuário digite valores negativos ou lançamentos dobrados: o tipo da **Movimentação** (`Entrada`, `Saída` ou `Transferência`) define o sinal contábil. O **Envelope** é plano, não custódia; o dinheiro mora nas **Fontes de Saldo**. Enquanto o MVP cobre o laço central de orçamento, a carteira de **Investimentos** está modelada no domínio e prevista para a fase 2 (ADR-0004).

## Operating Context

- Uso no navegador, em um só dispositivo; dados no IndexedDB do navegador via Dexie (sobrevivem a reload), sem backend.
- Planejamento mensal: o **Período** de referência é o mês corrente.
- Moeda BRL e interface em pt-BR nativo, com terminologia fixada no [`GLOSSARY.md`](GLOSSARY.md).
- Backup/exportação é obrigatório desde o primeiro dia; sincronização entre dispositivos está fora do escopo do MVP (ADR-0001).
- Substitui um controle em planilha cujas regras estão em [`especificacao-planilha.md`](especificacao-planilha.md); a especificação vigente do app é [`especificacao-app.md`](especificacao-app.md).

## Capabilities and Constraints

Implementado no MVP (abas **Fontes e Planejamento**, **Movimentações**, **Dashboard** e **Backup**):

- Cadastro e arquivamento de **Fontes de Saldo** (nome único, **Saldo Inicial** e **Saldo Mínimo** ≥ 0), **Receitas** e **Envelopes**; confronto previsto × realizado com **Gasto**, **Ocasiões**, **Restante**, **Estouro**, **Excedente**, **Saldo Atual** e **Folga**.
- **Movimentações** tipadas (**Entrada**, **Saída**, **Transferência**) com valor sempre positivo; **Rascunho de Movimentação** só produz efeito no **Realizado** ao ser confirmado.
- **Extrato** com filtros combináveis, paginação, edição inline, arquivamento e **Exclusão permanente** em segundo passo (somente para itens já arquivados, com prévia da cascata; ADR-0008).
- **Arquivamento** lógico como remoção padrão, preservando o histórico das movimentações vinculadas.
- Dashboard com resumo financeiro, progresso, distribuição e alertas; backup e restauração.

Restrições e decisões duráveis:

- Dinheiro é inteiro em centavos (ADR-0003); cálculos em núcleo puro (ADR-0002); dados calculados nunca são persistidos como verdade.
- App single-user, local-first, sem backend e sem autenticação (ADR-0001).
- **Investimentos** (ativos, classes, portfólio, metas de alocação, rebalanceamento) ficam para a fase 2, com formas mantidas extensíveis (ADR-0004).
- Em aberto (não decidido): modelo de distribuição/hospedagem para outras pessoas e sincronização entre dispositivos.

## Brand Commitments

- Nome: **Envelope Budget**.
- Idioma da interface e do domínio: pt-BR; moeda: BRL.
- Terminologia do domínio fixada no [`GLOSSARY.md`](GLOSSARY.md) (ex.: **Fonte de Saldo**, **Envelope**, **Movimentação**, **Estouro**, **Folga**).
- Nenhum logo, asset, identidade visual ou referência de marca obrigatória está definido; identidade visual em aberto (confirmação do usuário no `init`).

## Evidence on Hand

- Especificações: [`especificacao-app.md`](especificacao-app.md) e [`especificacao-planilha.md`](especificacao-planilha.md).
- Domínio e decisões: [`GLOSSARY.md`](GLOSSARY.md), [`docs/adr/`](docs/adr/) e [`docs/observacoes/001-posicionamento-acoes-filtros.md`](docs/observacoes/001-posicionamento-acoes-filtros.md).
- Código e testes do MVP em `src/` (seams A, B, C e smoke de UI descritos no [`README.md`](README.md)).
- Carteira de investimentos existe apenas como modelo/especificação, sem implementação.
- Ausências que não devem ser fabricadas: usuários reais, depoimentos, estudos de caso, imprensa, métricas de uso, benchmarks de mercado e dados financeiros reais.

## Product Principles

1. **Semântica acima de matemática manual:** o usuário informa o tipo e o valor positivo; o motor infere o sinal e nunca pede lançamentos dobrados.
2. **Plano e realizado separados:** o envelope é limite planejado, não custódia; saldo mora na **Fonte de Saldo**, e todo indicador derivado (saldo, gasto, %, folga) é recalculado a partir dos cadastros e movimentações.
3. **Dados do usuário em primeiro lugar:** local-first, sem backend, com backup/exportação como recurso obrigatório e sem sincronização declarada.
4. **Remoção segura por padrão:** arquivar preserva histórico; exclusão permanente é segundo passo, só para arquivados, com prévia do que será perdido.
5. **Prevenir estados inválidos:** valores negativos, divisões por zero, transferências para a mesma fonte e nomes duplicados são barrados pelas regras de domínio e pela interface.
6. **pt-BR e BRL nativos:** idioma, moeda e terminologia do domínio não são traduções nem configurações opcionais.
