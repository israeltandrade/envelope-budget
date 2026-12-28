# Envelope Budget — Como os dados permanecem (persistência)

> Documento de referência para consumo por outra LLM / agente de código.
> Foco: **o que faz os dados continuarem lá quando você fecha e reabre a
> aplicação** — o mecanismo de permanência real do sistema.
>
> **Escopo**: descreve a persistência de **estado** (Fontes, Movimentações,
> Receitas, Envelopes) e as preferências de interface.
> **Fora de escopo**: o arquivo de backup/exportação em JSON (o recurso
> `Backup` é um recurso de *export/import* de dados, não a base de
> permanência — é apenas um meio de *transportar* o que já está persistido).

---

## 1. TL;DR (para ler primeiro)

- Os dados financeiros **moram no `IndexedDB` do navegador**, através da
  biblioteca **Dexie** (v4.4.7). Não há servidor, banco remoto, API ou
  backend (ADR-0001: *local-first, single-user, no backend*).
- O banco é um **único banco IndexedDB chamado `envelope-budget`**, com
  **5 tabelas**: `balanceSources`, `incomeCategories`, `expenseEnvelopes`,
  `transactions` e `toolboxNotes` (Notas da Toolbox — rascunhos de texto livre;
  ver seção 16).
- A conexão é aberta **lazy** e **escopada por origem** (`scheme + host +
  port` do app). O nome do banco (`envelope-budget`) é o que agrupa as
  tabelas; a **origem** é o que isola o banco de outros sites.
- O `IndexedDB` **persiste em disco** dentro do perfil do navegador. Fechar a
  aba, reabrir a página, reiniciar o navegador ou até reiniciar a máquina —
  os dados continuam lá, **desde que** o navegador não tenha limpado os dados
  do site e a origem seja a mesma.
- O app **só persiste registros-base** (fontes, movimentações, planos).
  **Valores derivados** (Saldo Atual, Folga, gasto por envelope, receita
  realizada, percentuais, alertas) **não são gravados**: são sempre
  **recomputados** a partir dos registros-base pelo núcleo puro
  (`src/core`, ADR-0002). Nunca procure um "campo de saldo" gravado — ele não
  existe no banco.
- Existe um **canal secundário** em `localStorage` para **preferências de
  UI** (tamanho de página, timestamps de último export/restore de backup).
  Esse canal **NÃO guarda dados financeiros**; perdê-lo não perde o estado do
  orçamento.
- **Sem sincronização cross-device** (fora do escopo do MVP, ADR-0001).

---

## 2. Visão do mecanismo em camadas

A persistência é isolada em camadas ("seams") para que o teste e a troca de
backend sejam possíveis sem tocar na regra de negócio:

```
UI (React)                     src/ui/*
  └─ serviços de aplicação      src/application/*-service.ts     [Seam A]
       └─ ports (interfaces)    src/application/ports.ts          (contrato)
            └─ adaptadores      src/infra/dexie-repositories.ts   [Seam C]
                 └─ banco       src/infra/database.ts  (EnvelopeBudgetDatabase)
                      └─ IndexedDB (browser)  ← onde o disco guarda os bytes

Núcleo de cálculo (puro)      src/core/*, src/domain/*           [Seam B]
   ↑ alimentado pelos services com registros-base; devolve números derivados
```

- **Seam A** — *application services* (`BalanceSourcesService`,
  `MovementsService`, `PlanService`, `DashboardService`, `DeletionService`,
  `BackupService`, `ToolboxNotesService`). Donos das regras de negócio e da
  validação de esquema de entrada. Falam com os **ports** por DI (injeção de dependência).
- **Seam B** — *núcleo puro* (`src/core` + `src/domain`). Matemática de
  dinheiro sem I/O. Não importa React nem Dexie.
- **Seam C** — *adaptadores de infra* (`src/infra/dexie-repositories.ts`,
  `database.ts`). **Única** camada que toca Dexie/IndexedDB.
- **Ports** (`src/application/ports.ts`) — interfaces que desacoplam A de C.

> Por que isso importa para a permanência: a **única** coisa que escreve no
> disco é a Seam C. Tudo que você vê persistido é o que passou por `db.*` em
> `src/infra`. Se quiser trocar o motor, troca-se a Seam C; a regra não muda.

---

## 3. O motor: IndexedDB via Dexie

### 3.1 O que é o IndexedDB (de forma precisa)

- O **IndexedDB** é a API de banco **NoSQL, orientado a objetos, assíncrono,
  persistente em disco** do navegador. É diferente do `localStorage`:
  - aguenta **muitos MB/GB** (cota do navegador, tipicamente uma fração do
    espaço livre do disco);
  - é **binário e assíncrono**;
  - suporta **índices** (query por chave secundária);
  - é **escopado por origem** (origin): o banco só é visível para a mesma
    `scheme://host:port` que o abriu.

- A ADR-0001 registrou a decisão de usar IndexedDB e **rejeitar** `localStorage`
  para os dados de domínio ("too small, no indexing, synchronous").
  `localStorage` ficou restrito ao canal de preferências (seção 9).

### 3.2 Dexie (v4.4.7)

- `dexie` é uma camada de conveniência sobre IndexedDB (ORM leve). O app usa
  o driver **nativo de IndexedDB do navegador** (`window.indexedDB`).
- Em testes (Node/vitest) o driver real não existe; o pacote
  `fake-indexeddb` (v6.2.9, `fake-indexeddb/auto`) **emula** `globalThis
  .indexedDB` para que o *mesmo* código `Seam C` rode idêntico — é isso que
  permite testar "persistiu entre conexões" sem navegador (seção 10).

### 3.3 Nome e instância do banco

`src/infra/database.ts`:

```ts
export const DEFAULT_DATABASE_NAME = 'envelope-budget'

export class EnvelopeBudgetDatabase extends Dexie {
  balanceSources!: Table<BalanceSource, string>
  transactions!: Table<FinancialTransaction, string>
  incomeCategories!: Table<IncomeCategory, string>
  expenseEnvelopes!: Table<ExpenseEnvelope, string>
  toolboxNotes!: Table<ToolboxNote, string>

  constructor(name = DEFAULT_DATABASE_NAME) {
    super(name)
    this.version(1).stores({ balanceSources: '...', transactions: '...' })
    this.version(2).stores({ incomeCategories: '...', expenseEnvelopes: '...' })
    this.version(3).stores({ transactions: '...' }) // + índice isArchived
    this.version(4).stores({ toolboxNotes: 'key' }) // Notas da Toolbox
  }
}
```

- O banco é criado **uma vez**, no escopo do módulo `src/main.tsx`:

```ts
// src/main.tsx
const database = new EnvelopeBudgetDatabase()   // nome = 'envelope-budget'
```

- `new EnvelopeBudgetDatabase()` **NÃO abre** a conexão imediatamente. O
  IndexedDB é aberto **lazy**, na primeira operação que precisa dele
  (ou num `.open()` explícito — o app não chama `.open()` em lugar nenhum; é
  sempre lazy). Dexie reutiliza uma única conexão por nome de banco dentro da
  página.
- A instância é um **singleton de módulo**: `main.tsx` cria um único
  `EnvelopeBudgetDatabase` e injeta os adaptadores a partir dele. (O
  `StrictMode` do React pode re-executar o render, mas o objeto de banco e os
  adaptadores são criados uma vez, fora do componente.)

### 3.4 Escopo por origem (o detalhe que mais derruba expectativas)

- O banco `envelope-budget` **só existe e é alcançável a partir da mesma
  origem** que o abriu. Origem = `scheme + host + porta`.
  - Dev (`vite`, porta padrão `5173`), preview (`vite preview`, porta
    padrão `4173`) e produção (o host/porta de deploy) são **origens
    distintas** → **três bancos distintos**, cada um com os próprios dados.
  - Abrir em `https://` vs `http://`, ou em `localhost` vs um domínio, também
    separa bancos.
- Consequência prática: dados **não** migram de dev para produção nem entre
  portas diferentes; só o *mesmo* endereço (idêntica origem) reabre o *mesmo*
  banco.

---

## 4. O esquema (stores + índices, por versão)

Índices declarados em `src/infra/database.ts`. Sintaxe Dexie:
- **primeiro campo** = **chave primária** (aqui, `id` nas 4 tabelas
  financeiras e `key` em `toolboxNotes` — sempre explícito, nunca
  auto-incremento).
- `&campo` = **índice secundário ÚNICO** (violação de duplicidade rejeita a
  escrita no banco).
- `campo` = **índice secundário não-único**.

| Versão | Tabelas / mudanças |
|--------|--------------------|
| `1` | cria `balanceSources` (`'id, &name, isArchived'`) e `transactions` (`'id, sourceId, destinationSourceId, type, date, incomeCategoryId, envelopeId'`) |
| `2` | adiciona `incomeCategories` e `expenseEnvelopes` (ambas `'id, &name, isArchived'`) |
| `3` | adiciona o índice `isArchived` a `transactions` (agora `'id, sourceId, destinationSourceId, type, date, incomeCategoryId, envelopeId, isArchived'`) |
| `4` | **implementada (ADR-0013, Decisão #37)** — adiciona a tabela `toolboxNotes` (`'key'`); detalhada na seção 16 |

### 4.1 `balanceSources` — Fontes de Saldo
`'id, &name, isArchived'`
- `id` (PK, string), `&name` (único), `isArchived` (índice para filtragem).

### 4.2 `incomeCategories` — Receitas planejadas
`'id, &name, isArchived'`

### 4.3 `expenseEnvelopes` — Envelopes planejados
`'id, &name, isArchived'`

### 4.4 `transactions` — Movimentações
`'id, sourceId, destinationSourceId, type, date, incomeCategoryId, envelopeId, isArchived'`
- PK `id`; índices secundários não-únicos para query por origem, destino,
  tipo, data, vínculo de receita/envelope e status de arquivamento.

> **Atenção a um detalhe sutil de unicidade de nome**: `&name` impõe
> unicidade **no valor exato** de `name` no banco. A regra *real* do app é
> unicidade **normalizada** (trim + `localeCompare` sensível a acento, ver
> `sameName` em `src/application/validation.ts`), aplicada **na camada de
> serviço** contra `listAll()`. Ou seja: o índice do banco não cobre todos os
> casos que o app considera "mesmo nome" — quem garante a regra forte é a
> Seam A, não o banco.

---

## 5. A forma exata dos registros persistidos

Estes são **os objetos que vão byte a byte para o IndexedDB** (via
serialização structured-clone). Tipos definidos em `src/domain`.

### 5.1 `BalanceSource` (`src/domain/balance-source.ts`)

```ts
{
  id: string            // UUID (crypto.randomUUID)
  name: string          // nome normalizado (trim) na criação
  initialBalance: Cents // número inteiro de centavos
  minimumBalance: Cents // número inteiro de centavos
  isArchived: boolean   // soft delete (ver 5.4)
}
```

### 5.2 `FinancialTransaction` (`src/domain/balance-source.ts`)

```ts
{
  id: string            // UUID
  date: string          // 'YYYY-MM-DD' (ISO, comparável lexicograficamente)
  description: string   // opcional (pode ser vazio após trim)
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER'
  amount: Cents         // SEMPRE positivo (ADR-0006); o sinal vem de `type`
  sourceId: string      // Fonte de Saldo de origem (referência)
  destinationSourceId?: string  // só TRANSFER
  incomeCategoryId?: string     // só INCOME
  envelopeId?: string           // só EXPENSE
  isArchived: boolean
  createdAt?: number    // OPCIONAL — ver nota 5.5
}
```

### 5.3 `IncomeCategory` / `ExpenseEnvelope` (`src/domain/plan.ts`)

Ambos são `PlannedItem`:

```ts
{
  id: string
  name: string
  plannedAmount: Cents  // valor previsto
  isArchived: boolean
}
```

### 5.4 `isArchived` é soft delete, não exclusão

- **Arquivar** é a única remoção "normal": grava `isArchived = true` mas a
  linha **permanece no banco**. As visões ativas filtram em memória no serviço
  (`!record.isArchived`); o "Extrato" (`includeArchived`) mostra tudo.
- **Exclusão permanente** (purge, ADR-0008) só existe para itens já
  arquivados e é um passo à parte; ela apaga do banco via transação Dexie
  (seção 6.3).

### 5.5 `createdAt` (nota para não se enganar)

- `createdAt` **não é setado pelo app** quando uma Movimentação é criada —
  ele **só** aparece quando uma Movimentação chega **por restore de backup**
  (o JSON do backup carrega esse campo).
- Serve de **quebra de empate** na ordenação mais-recente-primeiro: quando
  duas Movimentações têm a mesma `date`, o maior `createdAt` vem primeiro;
  ausente é tratado como `0`.
- É um campo **JSON-only metadata**: não vira coluna do CSV e é opcional no
  esquema de backup (`src/application/backup-constants.ts`).

### 5.6 Dinheiro: `Cents` inteiro (ADR-0003)

- Todo valor monetário é **inteiro de centavos** (`number`, `Number.isSafeInteger`).
  Nunca `float`. Formatação para BRL acontece só na borda de UI. Percentuais/
  alvos de alocação são frações exatas em `[0, 1]`.

### 5.7 `ToolboxNote` (`src/domain/toolbox-note.ts`)

```ts
{
  key: string   // chave canônica (general | tab/{tabId} | section/{tabId}/{sectionId})
  text: string  // corpo normalizado (trim preservando \n, teto de 2000 caracteres)
}
```

- Rascunho de UI (ADR-0013); não é dado financeiro e **não** tem `isArchived`,
  `createdAt` nem `updatedAt`.
- Corpo vazio após normalização **não** vira registro: o serviço chama
  `remove(key)`.

### 5.8 `id`: de onde vem

- `src/application/ids.ts`:
  ```ts
  export function generateDefaultId(): string {
    return (
      globalThis.crypto?.randomUUID?.() ?? `id-${Date.now()}-${Math.random()}`
    )
  }
  ```
- UUIDv4 via `crypto.randomUUID()` (com fallback numérico não-criptográfico
  para ambientes sem `crypto`). O serviço injeta a geradora por DI, permitindo
  substituí-la em teste.

---

## 6. O caminho de escrita (write path)

Adaptadores em `src/infra/dexie-repositories.ts`. Todos assíncronos.

### 6.1 Adiciona / Atualiza

- `add` → `db.<table>.add(item)` (falha se a PK ou um índice único já existe).
- `save` → `db.<table>.put(item)` (insere **ou** sobrescreve).
- `archive` / `unarchive` (apenas `transactions`) →
  `db.transactions.update(id, { isArchived: ... })` (update parcial, sem
  reconstruir o objeto).

Exemplos concretos:

```ts
// DexieBalanceSourceRepository
async add(source)  { await this.db.balanceSources.add(source) }
async save(source) { await this.db.balanceSources.put(source) }

// DexieTransactionRepository (arquivamento)
async archive(id)     { await this.db.transactions.update(id, { isArchived: true }) }
async unarchive(id)   { await this.db.transactions.update(id, { isArchived: false }) }
```

### 6.2 Exclusão permanente em cascata (Purge, ADR-0008)

`DexiePurgeRepository` executa tudo num **único transaction Dexie**
(all-or-nothing) sobre as 4 tabelas financeiras (Notas não entram no purge):

```ts
await this.db.transaction('rw',
  [db.balanceSources, db.incomeCategories, db.expenseEnvelopes, db.transactions],
  async () => {
    if (transactionIds.length > 0) await db.transactions.bulkDelete([...transactionIds])
    // e apaga o alvo na tabela certa (kind)
  })
```

- O **serviço** (Seam A) decide a cascata; o **adaptador** (Seam C) só executa.
- `purgeTransactions(ids)` revalida cada id dentro da transação (`bulkGet`);
  se **qualquer** id não existir, **não apaga nada** e resolve `false`.

### 6.3 Import de backup (mutação de todo o estado)

`DexieBackupRepository.importAll` — **wipe total + reload atômico**:

```ts
await this.db.transaction('rw', [ ...as 5 tabelas... ], async () => {
  await Promise.all(TABLES.map(t => db.table(t).clear()))     // limpa tudo
  await Promise.all([
    db.balanceSources.bulkPut(data.balanceSources),
    db.incomeCategories.bulkPut(data.incomeCategories),
    db.expenseEnvelopes.bulkPut(data.expenseEnvelopes),
    db.transactions.bulkPut(data.transactions),
    db.toolboxNotes.bulkPut(data.toolboxNotes ?? []), // ausência = Notas vazias
  ])
})
```

- `exportAll` faz o inverso: `toArray()` das 5 tabelas e devolve arrays
  plain (isso que *alimenta* o arquivo de backup; não é a permanência em si).
- O backup JSON (`schemaVersion: 2`) carrega `toolboxNotes` como coleção raiz
  opcional (sempre emitida pelo writer; ausência no reader vira `[]`), fora do
  CSV — ver seção 16.5.

---

## 7. O caminho de leitura (read path) e "reabrir e encontrar tudo"

### 7.1 O que carrega as telas

- As listas vêm de **`listAll()`** nos repositórios → `db.<table>.toArray()`.
- Cada página usa o hook `useEntityList` (`src/ui/useEntityList.ts`) para o
  padrão de carregamento: dispara o load, **cancela ao unmount**, mantém o
  último dado em tela enquanto um refetch chega, expõe `isLoading` e
  `loadError`. O `deps` decide **quando** recarregar.
- `Dashboard` compõe dois serviços em paralelo (`Promise.all`) e passa pelo
  núcleo puro (`summarizeDashboard`).

### 7.2 O fluxo "fechar e reabrir", passo a passo

1. **Fechamento**: fechar a aba/app **não** fecha nem apaga o banco
   IndexedDB. Os bytes já estão **flushados para o disco** pelo navegador.
   (O único handler de `beforeunload`/`pagehide` é o flush best-effort das
   Notas da Toolbox, seção 16.4; o app não chama `close()` — só testes chamam
   `database.close()`/`delete()`.)
2. **Reabertura**: novo carregamento da página → `main.tsx` executa e cria
   `new EnvelopeBudgetDatabase()` (nome `envelope-budget`).
3. **Lazy open**: na primeira operação (ex.: o load inicial da aba
   "Fontes e planejamento"), Dexie abre o **IndexedDB `envelope-budget` da
   mesma origem** — aquele onde os dados já estão no disco.
4. **Leitura**: `listAll()`/`toArray()` traz de volta todos os registros-base
   persistidos; o núcleo puro recomputa os derivados; a tela repopula **exatamente
   como estava**.

> Prova direta do mecanismo (teste em `src/infra/dexie-repositories.test.ts`):
> escreve um registro, faz `database.close()`, abre **`new
> EnvelopeBudgetDatabase(mesmoNome)`** de novo e lê o mesmo registro →
> "persists data across database connections".

### 7.3 O que é **recomputado**, não lido de disco

Saldo Atual, Folga, gasto por Envelope, receita realizada, percentuais,
ordenação e alertas de dashboard: **derivados no `src/core`** a cada
chamada de serviço, sempre dos registros-base correntes. **Nada** disso é
gravado; se você reabrir, é refeito. (ADR-0002.)

---

## 8. O que **persiste** e o que **não** persiste

### Persiste (IndexedDB `envelope-budget`, do disco do perfil)
- Todas as 4 tabelas financeiras: Fontes, Receitas, Envelopes, Movimentações
  (inativas incluídas — `listAll()` traz as arquivadas).
- A tabela `toolboxNotes` (Notas da Toolbox: geral, por aba e por seção).
- As preferências de UI em `localStorage` (seção 9) — mesmo canal "sobrevive à
  reinicialização".

### NÃO persiste / é perdido quando…
- O usuário **limpa os dados do site** (DevTools → Application → Storage, ou
  configurações do navegador "apagar dados de navegação").
- Se usa **navegação anônima/privada**: o armazenamento IndexedDB/`localStorage`
  é **efêmero** e morre com a sessão.
- A **origem muda** (dev vs preview vs produção; `http` vs `https`; porta
  diferente; host diferente) → banco distinto.
- **Troca de navegador ou de máquina**: não há sincronização (fora do escopo
  do MVP, ADR-0001) — de aí a importância do recurso de *export* (seção
  "fora de escopo" acima).
- **Evicção por cota** após muito tempo sem uso em navegadores com política
  agressiva (caso raro; não é comportamento normal de uso).

> Nota de múltiplas abas: duas abas com a **mesma origem** acessam o **mesmo**
> banco; o IndexedDB coordena via evento `versionchange`/transações, mas o app
> **não** implementa lógica de concorrência multi-aba. (Não é a regra
> principal de permanência — só um aviso para quem vai mexer em escrita
> simultânea.)

---

## 9. Canal secundário: `localStorage` (preferências de UI)

Separado do estado financeiro. **Perdê-lo não perde o orçamento.**

| Chave | Onde | O guarda | Comportamento |
|-------|------|----------|---------------|
| `extrato.page-size` | `src/ui/MovementList.tsx` | tamanho de página escolhido na listagem de Movimentações/Extrato | lido na abertura; se inválido, volta ao padrão (10). Escrita protegida por `try/catch` (storage indisponível → segue em memória). |
| `envelope-budget.lastExport` | `src/ui/BackupPage.tsx` | timestamp (formato local) do **último** export de backup | informativo. |
| `envelope-budget.lastRestore` | `src/ui/BackupPage.tsx` | timestamp do **último** restore de backup | informativo. |

- Escopo: também por **origem**.
- Escrita/leitura síncronas; chaves fixas; sem índice.
- **Não** contém registros financeiros — apenas UI/timestamps.

---

## 10. Como a permanência é provada em teste

- `fake-indexeddb/auto` fornece `globalThis.indexedDB` em Node/vitest, de modo
  que a **mesma** `Seam C` roda sem navegador.
- Padrão dos testes de infra (`src/infra/dexie-repositories.test.ts`,
  `dexie-backup-repository.test.ts`):
  - `beforeEach`: nome único por teste (`envelope-budget-test-N`), `new
    EnvelopeBudgetDatabase(nome)`.
  - `afterEach`: `await database.delete()`.
  - **Prova de persistência**: grava, `database.close()`, reabre com **o mesmo
    nome** e lê → mesmo registro (fontes, transações, receitas, envelopes).
  - Prova de transacionalidade do purge: purge em cascata apaga alvo +
    movimentações **juntas**; `purgeTransactions` com um id inexistente **não
    apaga nada** e resolve `false`.

- O `in-memory-repositories.ts` (`src/test/`) é um adaptador **não-persistente**
  para testes de serviços (Seam A) — existe para isolar regra de negócio de
  storage; **não** representa a permanência.

---

## 11. Migração de esquema (versioning)

- O banco evolui por `this.version(n).stores(...)` em `database.ts`.
  - v1 → v2: **adiciona** as tabelas `incomeCategories` e `expenseEnvelopes`
    (nova planilha de domínio).
  - v2 → v3: **adiciona** o índice `isArchived` a `transactions`.
  - v3 → v4: **adiciona** a tabela `toolboxNotes` (PK `key`, ADR-0013).
- **Não há** `beforeupgrade`/função de upgrade customizada: Dexie cria os
  stores/índices novos automaticamente ao subir a versão; os registros
  existentes **mantêm** seus campos. Como as mudanças foram *aditivas*
  (nada renomeou/removeu campo), não houve migração de dados.
- Regra prática: qualquer **nova versão** declarada só é executada quando o
  app abre um banco cuja versão salva for menor; num banco recém-criado, roda
  a cadeia até a versão atual.

---

## 12. Mapa de arquivos (onde cada peça de persistência vive)

| Responsabilidade | Arquivo |
|------------------|---------|
| Definição do banco (nome, tabelas, versões/índices) | `src/infra/database.ts` |
| Adaptadores Dexie (CRUD, purge, backup in/out) | `src/infra/dexie-repositories.ts` |
| Ports / interfaces de repositório | `src/application/ports.ts` |
| Serviços de aplicação (regras, validação, injeção de ids) | `src/application/*-service.ts` |
| Geração de id (UUID) | `src/application/ids.ts` |
| Regras de normalização/duplicidade | `src/application/validation.ts` |
| Formas de registros | `src/domain/balance-source.ts`, `src/domain/plan.ts`, `src/domain/toolbox-note.ts`, `src/domain/money.ts`, `src/domain/period.ts` |
| Chave canônica e serviço das Notas | `src/application/toolbox-note-key.ts`, `src/application/toolbox-notes-service.ts` |
| Núcleo puro (derivações, nada de I/O) | `src/core/*.ts` |
| Cria a instância do banco + injeta tudo | `src/main.tsx` |
| Padrão de carregamento das telas | `src/ui/useEntityList.ts` |
| Preferências de UI (`localStorage`) | `src/ui/MovementList.tsx`, `src/ui/BackupPage.tsx` |
| Testes de permanência (fake-indexeddb) | `src/infra/dexie-repositories.test.ts`, `src/infra/dexie-backup-repository.test.ts` |
| Adaptador em memória (não-persistente, p/ testes de serviço) | `src/test/in-memory-repositories.ts` |

---

## 13. ADRs relevantes para a permanência

- **ADR-0001** — local-first, single-user, sem backend; dados no IndexedDB do
  navegador; *backup/export obrigatório desde o dia 1*; sem sync cross-device.
- **ADR-0002** — núcleo de cálculo puro: derivados **não são armazenados**.
- **ADR-0003** — dinheiro em centavos inteiros.
- **ADR-0008** — exclusão permanente em dois passos (arquivar → purgar).
- **ADR-0005** — snapshot do período atual; sem histórico de planos no MVP.
- **ADR-0013** — Notas da Toolbox persistentes no IndexedDB (`toolboxNotes`,
  `version(4)`) com transporte em backup JSON v2-compat (seção 16).

---

## 14. Gotchas para outra LLM (checklist rápido)

1. **Não** há "campo de saldo gravado": saldo/gasto/percentual sempre
   recompute do registro-base. Não crie um `balance` no banco.
2. **Unicidade de nome forte é da camada de serviço** (`sameName`), **não**
   do índice `&name` (que é valor exato).
3. **Arquivar ≠ apagar**: `isArchived` é flag; linhas arquivadas continuam no
   banco e aparecem no Extrato.
4. **Purge é atômico** (transação Dexie sobre as 4 tabelas financeiras); revalida ids e, se
   algo não existe, **não** apaga nada.
5. **Backup import = wipe + reload** atômico; é uma mutação total do estado,
   separada do mecanismo de permanência.
6. **Permanência é por origem**: dev/preview/produção e `http`/`https` são
   bancos separados; limpar dados do site / anônimo apaga tudo.
7. **`createdAt` só vem de backup** (ausente = 0 na ordenação); não setado na
   criação.
8. **`localStorage` ≠ dados financeiros**: só preferência/timestamp;
   `extrato.page-size`, `envelope-budget.lastExport/lastRestore`.
9. **Escrever no disco é da Seam C**; regra de negócio é da Seam A; cálculo é
   da Seam B. Não misture camadas.
10. **Sem sincronização multi-device**; o único meio de mover estado é o
    recurso de export (JSON/CSV).

---

## 15. Glossário de termos usados neste doc

| Termo | Significado neste doc |
|-------|-----------------------|
| **Fonte de Saldo** | local custodiante do dinheiro (tabela `balanceSources`) |
| **Movimentação** | operação datada (tabela `transactions`); tipo: Entrada/Saída/Transferência |
| **Receita** | origem prevista de entrada (tabela `incomeCategories`) |
| **Envelope** | teto de gasto planejado (tabela `expenseEnvelopes`) |
| **Cents** | número inteiro de centavos (dinheiro nunca em float) |
| **Arquivar** | soft delete (`isArchived=true`), linha permanece no banco |
| **Purge** | exclusão permanente em cascata (transação atômica) |
| **Seam A/B/C** | camadas: serviço / núcleo puro / adaptador de storage |
| **Seam C** | a única camada que toca o IndexedDB |

---

## 16. Extensão: Notas da Toolbox (ADR-0013, Decisão #37 — **implementada**)

> Seção aditiva ao doc. Descreve **como a feature de Notas estende** a
> persistência acima. **Implementada**: o banco está em **`version(4)`** /
> 5 tabelas (`toolboxNotes` incluída) e o backup JSON ganhou a coleção raiz
> opcional `toolboxNotes`.

### 16.1 Por que existe e o que muda

As três Notas da Toolbox (`'general' | 'tab' | 'section'`,
`src/domain/toolbox-note.ts`) deixam de ser **casca visual** (ADR-0012/Decisão #36:
"sem editor/salvamento, nada em IndexedDB") e passam a ser **rascunhos
persistentes**. O guardrail "nada em IndexedDB" do ADR-0012 é **suprimido de
propósito, delimitado às Notas** (Modo foco e Tema escuro seguem sem
persistência).

### 16.2 Nova tabela `toolboxNotes` (Dexie `version(4)`)

- Declarada em `src/infra/database.ts`:
  `this.version(4).stores({ toolboxNotes: 'key' })` (PK `key`, sem índice
  secundário; migração **aditiva**, sem `beforeupgrade`).
- Registro mínimo (`src/domain/toolbox-note.ts`):

  ```ts
  export interface ToolboxNote { key: string; text: string }
  ```

- **Sem** `updatedAt` e **sem coluna `kind`** — o `kind` deriva da `key`.
- A `key` é canônica (`resolveToolboxNoteKey`, seção 16.3); aceita `/` como
  string no IndexedDB.

### 16.3 Chave canônica (fonte única, helper puro)

`resolveToolboxNoteKey(kind, tabId, sectionId): string | null`
(`src/application/toolbox-note-key.ts`), usada por **UI + serviço + backup**:

| kind | chave | exemplo |
|------|-------|---------|
| `general` | `'general'` | rascunho único global |
| `tab` | `tab/{tabId}` | `tab/plan` |
| `section` | `section/{tabId}/{sectionId}`; **`null` se `sectionId` é nulo** | `section/plan/income-list` |

- `section` **sempre escopada à aba** ⇒ sem colisão cross-aba e **sem colisão
  com o scrollspy** (que usa só o `sectionId`) nem com os rótulos.
- `null` (sem seção ativa, ex. aba Backup) ⇒ botão **Nota da seção**
  desabilitado, nenhuma superfície/editor abre e nada é gravado; uma Nota da
  seção aberta fecha após flush ao trocar para aba sem seções (e migra para a
  1ª seção ao trocar para aba com seções).

### 16.4 Camadas (Seam A / C) e regras

- **Port** `ToolboxNoteRepository` (`get`/`save`/`remove`/`listAll`) em
  `src/application/ports.ts`; **adaptador** `DexieToolboxNoteRepository` em
  `src/infra/dexie-repositories.ts`.
- **Serviço** `ToolboxNotesService` (Seam A, `src/application/`) — dono das
  regras: `trim` (preservando `\n`), **teto 2000 caracteres**, **descarte de
  corpo vazio** (`remove(key)`), upsert idempotente (last-write-wins).
- **Ciclo de save**: debounce **500 ms** + **flush ao fechar** (garantia) +
  cancela no unmount + `beforeunload`/`pagehide` best-effort; **sem botão
  "Salvar"** (preserva `['Fechar']`).
- **Validação no backup** (`parseBackupJson`): `toolboxNotes`, quando presente,
  deve ser array de objetos `{ key, text }` exatos, ambos textos não vazios, sem
  chaves duplicadas.

### 16.5 Transporte em backup (coleção raiz opcional, v2-compat, fora do CSV)

- `schemaVersion` **permanece 2**. `toolboxNotes` entra na whitelist
  `ROOT_KEYS` e no `BackupData` como **campo opcional**
  (`toolboxNotes?: ToolboxNote[]`) em `src/application/ports.ts`.
- **Writer** (`serializeBackup`) sempre a emite (mesmo `[]`); **reader**
  (`parseBackupJson`) trata **ausência como `[]`** ⇒ **restore completo apaga
  as Notas** (estado final = importado), sem falhar.
- `DexieBackupRepository.importAll` estende o transaction para a 5ª tabela
  (`clear` + `bulkPut(data.toolboxNotes ?? [])`).
- **Fora de `EntityKind`/CSV** (precedente `createdAt`); `ENTITY_FIELDS`,
  `csvHeaders` e `CSV_ENTITIES` (4 arquivos) **não mudam**.
- `BackupMetadata.counts` ganha `toolboxNotes` (0 quando ausente) para o
  preview de restauração.

### 16.6 Editor e estabilidade visual

- Um **`<NoteTextEditor>` único** (`textarea` de altura fixa + scroll interno)
  no drawer lateral (`Toolbox.tsx`) e no modal compacto (`SectionNavigator.tsx`),
  através do wrapper `NoteEditorContent` (carrega a chave no abrir via `get` e
  remonta o editor por chave) consumido via `ToolboxNotesContext` (fornecido em
  `App`, service injetado em `main.tsx` como prop — mesma DI dos demais
  services).
- Sem seção ativa (`section` com chave `null`, ex. aba Backup), o botão da
  Nota da seção fica **desabilitado** (visual apagado, não clicável), nenhum
  drawer/modal abre e não há chamadas ao serviço; "Sem seção ativa" e o hint
  "Abra uma seção para anotar" foram removidos.
- Título principal curto (`Nota geral` / `Nota da aba` / `Nota da seção`) com
  subtítulo contextual (aba/seção) abaixo, espaçado (`mt-1.5`) e em linha
  única (`whitespace-nowrap`); o nome acessível contextual completo permanece.
  O botão da Nota ativa no drawer usa a mesma inversão escura do compacto.
- **1280×684** (e ≤640): Nota abre no `Dialog`
  (`max-h-[calc(100dvh-2rem)] overflow-y-auto`); texto rola **dentro** do modal,
  **sem rolagem residual de página** (ADR-0011; teste em arquivo separado).
- **Abertura = `get(key)`** (carrega no abrir, não no mount do app).

### 16.7 Contratos afetados

- 3 testes congelados **atualizados** (não só acrescentados):
  - `App.test.tsx` — drawer passa a **ter** `textarea` (e o botão da Nota da
    seção fica desabilitado em aba sem seções, como Backup);
  - `App.test.tsx` e `toolboxCompacta.test.tsx` — interagir com a Nota
    **chama `ToolboxNotesService`/grava em `toolboxNotes`**; Modo foco e Tema
    escuro seguem **sem** gravação.
- `InMemoryBackupRepository.data`, `seed` e `importAll` expõem o campo
  `toolboxNotes` para os testes de Seam A/backup.
- Teste de estabilidade visual em arquivo separado
  (`src/ui/viewportCurtoNota.test.tsx`): 1280×684 e ≤640.
