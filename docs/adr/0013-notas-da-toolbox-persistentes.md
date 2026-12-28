# 13. Notas da Toolbox persistentes no IndexedDB (com transporte em backup JSON)

## Status

Proposto → Aprovado → **Implementado**

## Contexto

As três ferramentas da Toolbox — **Nota geral**, **Nota da aba** e **Nota da
seção** — existem hoje apenas como **casca visual interativa**: botões que abrem
um drawer lateral (`Toolbox.tsx`, ≥1872px) ou um modal compacto
(`SectionNavigator.tsx`), ambos com um placeholder dashed `aria-hidden`,
**sem editor, sem salvamento e sem serviço** (Decisão #33, Decisão #36 e
ADR 0012). O ADR 0012 registrou explicitamente o guardrail *"Nada é gravado em
localStorage/sessionStorage/IndexedDB"* para a fase visual.

Para transformar as Notas em rascunhos de uso real, é preciso um editor, um
serviço e uma camada de persistência que respeitem os contratos vizinhos:

- a **`App.test.tsx`** assera que o drawer da Nota não contém
  `textarea`/`textbox`/`contenteditable` e que interagir com a Toolbox não
  chama serviços nem grava em storage nem abre IndexedDB;
- o contrato congelado do drawer exige que ele tenha **exatamente um botão**
  (`['Fechar']`);
- o perfil curto **1280×684** (e ≤640) abre a Nota no modal compacto, onde a
  rolagem deve permanecer interna (ADR 0011).

O objetivo é persistir as Notas de forma local-first (ADR 0001), **sem
sincronização cross-device**, mantendo `schemaVersion: 2` do backup e **sem**
enxergar CSV, e **sem** poluir o domínio financeiro nem o `GLOSSARY.md`.

## Decisão

> **Implementado** (feature de Notas da Toolbox entregue: tabela `toolboxNotes`
> em `version(4)`, `ToolboxNotesService`, editor compartilhado, backup JSON
> v2-compat com `toolboxNotes`, docs sincronizados). Decisão registrada como
> Decisão #37 em `especificacao-app.md`.

### Modelo de dado: um rascunho por contexto

Cada Nota é **um único corpo de texto livre por contexto** (scratchpad), e
**não** uma lista de lançamentos datados com CRUD. Os três contextos:

- **Nota geral** — um único rascunho global;
- **Nota da aba** — um rascunho por aba ativa;
- **Nota da seção** — um rascunho por (aba ativa, seção ativa).

### Chave canônica

A identidade de cada Nota é uma string única, produzida por um **helper puro**
`resolveToolboxNoteKey(kind, tabId, sectionId): string | null` (módulo
`src/application/toolbox-note-key.ts`), única fonte da chave — usada pela UI,
pelo serviço e pelo backup:

- `kind === 'general'` → `'general'`;
- `kind === 'tab'` → `tab/{tabId}` (ex.: `tab/plan`);
- `kind === 'section'` → `section/{tabId}/{sectionId}` (ex.:
  `section/plan/income-list`); quando **não há seção ativa** (`sectionId`
  nulo, ex.: aba Backup) → **`null`** (não existe chave canônica).

A seção **sempre escopada à aba** elimina colisão cross-aba e **não colide com o
scrollspy** (que usa apenas o `sectionId`) nem com os rótulos. O valor em
`null` desabilita o botão da Nota da seção (abaixo) e não persiste nada.

### Persistência (Seam C): tabela `toolboxNotes` em `version(4)`

Novo store **`toolboxNotes`** no `EnvelopeBudgetDatabase`, declarado em
**`version(4)`** com índice apenas `'key'` (PK). O registro é mínimo:

```ts
// src/domain/toolbox-note.ts
export interface ToolboxNote { key: string; text: string }
```

- **sem `updatedAt`** e **sem coluna `kind`** — o `kind` deriva da `key`
  (fonte única);
- a chave é uma string (aceita `/`), válida como chave do IndexedDB;
- a migração é **aditiva** (nova tabela, sem `beforeupgrade`): bancos existentes
  mantêm os registros das 4 tabelas e ganham a 5ª vazia.

Port `ToolboxNoteRepository` (`get`/`save`/`remove`/`listAll`) em
`src/application/ports.ts` e adaptador `DexieToolboxNoteRepository` em
`src/infra/dexie-repositories.ts`.

### Serviço (Seam A): `ToolboxNotesService`

Onde vivem a **normalização** e o **descarte de vazios**:

- `trim` nas pontas, **preservando `\n`** internos;
- **teto de 2000 caracteres** (o editor também usa `maxLength=2000`; o serviço
  é backstop);
- corpo vazio/só-espaços após trim → **`remove(key)`** (não persiste registro
  vazio);
- delega gravação ao repositório (upsert idempotente).

### Ciclo de save e concorrência

- **debounce de 500 ms** após o último tecla + **flush (await) ao fechar** a
  superfície (Fechar/`Esc`/backdrop) — esta é a **garantia** de persistência no
  fluxo normal;
- **unmount**: `clearTimeout` do debounce pendente (sem escrita-zumbi);
- **`beforeunload`/`pagehide`**: **best-effort apenas** (reconhecido: um
  `await` no IndexedDB no unload pode não completar); perda máxima = a última
  tecla dentro da janela de 500 ms num *hard-close*;
- **sem botão "Salvar"** (preserva o contrato `['Fechar']`);
- **concorrência multi-aba/same-origin: last-write-wins**, upsert idempotente,
  **sem** guard de versão (single-user, ADR 0001; é um rascunho).

### Backup: coleção raiz opcional, v2-compat, fora do CSV

- **`schemaVersion` permanece 2**; `toolboxNotes` é adicionada à whitelist
  `ROOT_KEYS` e ao `BackupData` como **campo opcional**
  (`toolboxNotes?: ToolboxNote[]`);
- **writer** (`serializeBackup`) sempre emite `toolboxNotes` (mesmo `[]`);
- **reader** (`parseBackupJson`) trata **ausência como `[]`** — arquivos v2
  legíveis sem a chave fazem um **restore completo** que **apaga as Notas**
  (estado final = importado), sem falhar;
- o `DexieBackupRepository` estende o transaction do `importAll` para a 5ª
  tabela (`clear` + `bulkPut(data.toolboxNotes ?? [])`);
- **`toolboxNotes` fica FORA de `EntityKind`/CSV** — não toca
  `ENTITY_FIELDS`/`csvHeaders`/`CSV_ENTITIES`; é uma **coleção raiz à parte**
  (precedente: `createdAt`, que é "JSON-only metadata").

### Editor: componente único e Nota da seção sem seção ativa

Um **`<NoteTextEditor>` compartilhado** (drawer lateral + modal compacto):
`textarea` de **altura fixa** com **scroll interno** (zero deslocamento de
layout ao digitar). Com **`activeSection` nulo** (ex.: aba Backup), o botão
**Nota da seção** fica **desabilitado** (visual apagado, não clicável) e
**nenhuma superfície/editor abre** — o estado "Sem seção ativa" e o hint
"Abra uma seção para anotar" foram removidos por serem inúteis. Uma Nota da
seção aberta que perde a seção (troca para Backup) fecha após **flush** do
texto pendente; em troca para outra aba com seções permanece aberta e migra
para a 1ª seção da nova aba. O título principal de cada Nota é curto
(`Nota geral` / `Nota da aba` / `Nota da seção`), com subtítulo contextual
(aba/seção ativa) logo abaixo, espaçado (`mt-1.5`) e em linha única
(`whitespace-nowrap`), mantendo o nome acessível contextual completo; o botão
da Nota ativa no drawer usa a mesma inversão escura (`bg-slate-900 text-white`)
do compacto.

### Estabilidade visual em perfil curto

Em **1280×684** (e ≤640), a Nota abre no `Dialog` compacto
(`max-h-[calc(100dvh-2rem)] overflow-y-auto`); o `textarea` de altura fixa rola
**dentro** do modal, **sem rolagem residual de página** (política do ADR 0011:
novos testes em arquivo separado).

### Testes congelados suprimidos

Esta decisão **reverte de propósito** o guardrail do ADR 0012 "nada em
IndexedDB". Três asserções congeladas são **atualizadas** (não apenas
acrescentadas):

- `App.test.tsx` — o drawer da Nota passa a **ter** `textarea` (e o botão
  da Nota da seção fica desabilitado em aba sem seções, como Backup);
- `App.test.tsx` e `toolboxCompacta.test.tsx` — interagir com a Nota **chama
  `ToolboxNotesService`/grav em `toolboxNotes`** (abrir já dispara `get`);
  **Modo foco** e **Tema escuro** continuam **sem** gravar nada.

O escopo da reversão é restrito às **Notas**: as demais ferramentas da Toolbox
seguem sem persistência.

## Alternativas consideradas

1. **Lista de lançamentos datados por contexto** — descartada: exigiria UI de
   CRUD que o objetivo não pede e complicaria backup/CSV; rascunho único é o
   modelo natural das três Notas.
2. **Bump para `schemaVersion: 3`** — descartada: o requisito é
   **compatibilidade com v2**; a chave raiz **opcional** preserva a importação
   de arquivos legíveis sem romper a identidade do esquema.
3. **Notas no CSV** — descartada: texto multi-linha não mapeia bem em colunas
   RFC 4180; Nota é rascunho pessoal, não dado financeiro partilhável; o CSV
   segue com as 4 entidades (precedente `createdAt`).
4. **Guard de `updatedAt` (conflito otimista)** — descartada: single-user;
   last-write-wins é mais simples e suficiente; pode ser adicionada depois se
   surgirem abas concorrentes reais.
5. **Auto-purgar Nota órfã de `archived-items`** — descartada: perda
   indesejada numa condição suave; a Nota **permanece** (órfã, invisível
   enquanto a seção não existir), e só o descarte de **vazios** (Q5) remove.
6. **Novo termo no `GLOSSARY.md`** — descartada: Nota é um rascunho de UI,
   não conceito do domínio financeiro; mantém-se a política do ADR 0012 de
   GLOSSARY livre de termos de UI.

## Consequências

- Nova 5ª tabela IndexedDB (`toolboxNotes`) e `version(4)` aditiva.
- O backup JSON ganha uma **coleção raiz opcional** (`toolboxNotes`);
  legíveis v2 sem a chave importam como **restore completo com Notas
  apagadas**; o CSV não muda.
- `EntityKind`/CSV e o núcleo financeiro permanecem intactos.
- Três testes congelados são **atualizados** (drawer tem `textarea`; interação
  de Nota grava em `toolboxNotes`); **Modo foco**/**Tema escuro** seguem sem
  gravação.
- Novo arquivo de teste separado cobre estabilidade visual em **1280×684** e
  ≤640.
- ADR 0012 (fase visual) permanece como histórico; este ADR 0013 o **suprime**
  de forma **delimitada às Notas**.
- `GLOSSARY.md` permanece focado no domínio financeiro, sem termos de UI.
- A decisão está refletida na **Decisão #37** de `especificacao-app.md` e na
  extensão de `docs/persistence.md` (tabela `toolboxNotes`, v4).
