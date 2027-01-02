# Envelope Budget

Aplicativo web **local-first** de finanças pessoais por envelopes, em português (pt-BR) e BRL. Confronta o **plano** (Valores Previstos) com o **realizado** (Movimentações) sem exigir que o usuário digite sinais negativos.

## Estado atual (MVP)

Walking skeleton do app com o primeiro fluxo vertical:

- **Fontes e Planejamento**: resumo do plano e listas de **Fontes de Saldo**,
  **Receitas** e **Envelopes** na mesma tela — criar, listar, editar e
  arquivar.
- **Balanço Planejado** = receitas previstas − envelopes previstos, e
  **Balanço Realizado** = receitas realizadas − gastos realizados, ambos com
  cor por sinal, somas e participação (%) recalculadas a cada edição.
- **Arquivados**: bloco único em Fontes e Planejamento e seção recolhível no
  Extrato, com ações de desarquivar, excluir permanentemente e histórico
  preservado.
- **Movimentações**: registrar **Saída** (debita a Fonte e consome o Envelope),
  **Entrada** (credita a Fonte e realiza uma Receita) e **Transferência**. O
  tipo define o sinal contábil; nunca se digita valor negativo.
- **Extrato** na mesma tela de Movimentações: histórico completo das
  Movimentações ativas e arquivadas, com filtros combináveis (tipo, fonte,
  receita, envelope e período), coluna de **Saldo Atual**, edição inline,
  arquivamento e exclusão permanente. O cartão é recolhível (inicia expandido)
  e a lista tem altura fixa para 10 registros, rolando dentro do cartão em
  20/50/100; é paginada em 10/20/50/100 registros por página (preferência
  persistida no navegador), com contagem e navegação de páginas.
- O plano confronta o **previsto** com o **realizado**: Envelopes mostram Gasto,
  Ocasiões, Restante e **Estouro** (vermelho quando acima do teto); Receitas
  mostram Realizado, Ocasiões e % do previsto. Saldos das Fontes atualizam na
  hora.
- Nome único, **Saldo Inicial** e **Saldo Mínimo** (valores ≥ 0).
- **Saldo atual** calculado como Saldo Inicial + movimentação líquida.
- **Distância ao Saldo Mínimo** em verde (folga) ou vermelho (abaixo do piso).
- Arquivamento lógico como remoção padrão. **Exclusão permanente** é o segundo passo, apenas para itens já arquivados: mostra a prévia da cascata (Movimentações afetadas e total) e exige confirmação irreversível (ADR-0008).

Transferências, Extrato (edição/remoção de Movimentação), Dashboard e backup
estão implementados nas fatias atuais (issues #5–#8); o Extrato foi fundido na
aba Movimentações na issue #23.

## Como rodar

```bash
npm install
npm run dev       # http://localhost:5173
npm test          # Vitest: seams A, B, C + smoke de UI
npm run build     # typecheck + build de produção
npm run typecheck
npm run lint      # Biome (formatter + linter)
npm run check:brl # bane literais "R$ ..." em expectativas de teste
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

## Documentação

- **[Instalação desktop (.deb)](docs/instalacao-desktop.md)** — pré-requisitos (WebKitGTK), build, instalação, desinstalação e atualização manual.
- **[Backup, restauração e migração](docs/backup-restauracao.md)** — exportar/importar JSON, CSV, conferência de contagens, migração navegador↔desktop e recuperação pós-Reset.
