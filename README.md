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

## Build desktop (.deb)

O shell Tauri 2 em `src-tauri/` empacota o build web estático (Vite) num
binário Rust + `.deb` com metadados mínimos (ADR [0015](docs/adr/0015-shell-desktop-tauri-2.md));
sem assinatura e sem updater no MVP (ADR [0021](docs/adr/0021-release-e-assinatura-sem-updater-no-mvp.md)).

Pré-requisitos de build (Debian/MX Linux e derivados):

- Toolchain Rust via [rustup](https://rustup.rs) (`source "$HOME/.cargo/env"`);
- Pacotes de desenvolvimento do WebKitGTK:

  ```bash
  sudo apt install build-essential pkg-config libssl-dev libxdo-dev \
    libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev libayatana-appindicator3-dev
  ```

- `npm install` (inclui `@tauri-apps/cli`, devDependency).

Comando de build (só o bundle `.deb`; o build web é executado automaticamente
pelo `beforeBuildCommand` da configuração do Tauri):

```bash
npm run tauri build -- --bundles deb
# alternativa sem instalar o CLI: npx @tauri-apps/cli build --bundles deb
```

Artefato gerado: `src-tauri/target/release/bundle/deb/envelope-budget-*.deb`
(identificador placeholder `com.israeltandrade.envelope-budget`, ícones em
`src-tauri/icons/`). O pacote empacota apenas o binário Rust + assets web
estáticos — não depende de Node/npm em execução; o runtime do sistema só
precisa do WebKitGTK/GTK instalados.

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
