# Envelope Budget

Aplicativo web **local-first** de finanças pessoais por envelopes, em português (pt-BR) e BRL. Confronta o **plano** (Valores Previstos) com o **realizado** (Movimentações) sem exigir que o usuário digite sinais negativos.

## Estado atual (MVP)

Walking skeleton do app com o primeiro fluxo vertical:

- **Fontes de Saldo**: criar, listar, editar na própria linha e arquivar.
- **Envelopes & Orçamento**: criar, listar, editar na própria linha e arquivar
  **Envelopes** e **Categorias de Receita**, com **Valor Previsto** (≥ 0) e
  nome único por tipo.
- **Balanço Planejado** = total de entradas previsto − total de envelopes
  previsto, com somas e participação (%) recalculadas a cada edição.
- **Arquivadas**: seção separada, com ação de desarquivar e histórico preservado.
- **Movimentações**: registrar **Saída** (debita a Fonte e consome o Envelope)
  e **Entrada** (credita a Fonte e realiza a Categoria de Receita). O tipo define
  o sinal contábil; nunca se digita valor negativo.
- O plano confronta o **previsto** com o **realizado**: Envelopes mostram Gasto,
  Ocasiões, Restante e **Estouro** (vermelho quando acima do teto); Categorias de
  Receita mostram Realizado, Ocasiões e % do previsto. Saldos das Fontes atualizam
  na hora.
- Nome único, **Saldo Inicial** e **Saldo Mínimo** (valores ≥ 0).
- **Saldo atual** calculado como Saldo Inicial + movimentação líquida.
- **Distância ao Saldo Mínimo** em verde (folga) ou vermelho (abaixo do piso).
- Arquivamento lógico: **Fontes de Saldo, Categorias de Receita e Envelopes** não têm exclusão física; Movimentações podem ser arquivadas (remoção lógica com histórico preservado).

Transferências, Extrato (edição/remoção de Movimentação), Dashboard e backup
estão implementados nas fatias atuais (issues #5–#8).

## Como rodar

```bash
npm install
npm run dev       # http://localhost:5173
npm test          # Vitest: seams A, B, C + smoke de UI
npm run build     # typecheck + build de produção
npm run typecheck
```

Os dados ficam no IndexedDB do navegador (Dexie) e sobrevivem a reload.

## Arquitetura

```
src/
├── domain/       tipos e dinheiro (inteiro em centavos) — sem React/Dexie
├── core/         cálculo puro: saldo atual, movimentação líquida, distância
├── application/  serviço de aplicação + portas de repositório
├── infra/        adaptador Dexie/IndexedDB
└── ui/           React + Tailwind
```

Seams de teste:

- **A — application service** (`src/application/*.test.ts`): comportamento com núcleo real e repositórios em memória.
- **B — núcleo puro** (`src/core/*.test.ts`, `src/domain/money.test.ts`): tabelas de fórmulas e bordas.
- **C — adaptador Dexie** (`src/infra/*.test.ts`): contrato com `fake-indexeddb`.
- **UI** (`src/ui/App.test.tsx`): smoke de fluxo com React Testing Library.

Contexto de domínio e decisões: [`GLOSSARY.md`](GLOSSARY.md), [`docs/adr/`](docs/adr/) e as especificações [`especificacao-app.md`](especificacao-app.md) / [`especificacao-planilha.md`](especificacao-planilha.md).
