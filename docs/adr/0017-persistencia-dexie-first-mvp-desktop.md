# 17. Persistência Dexie-first no MVP desktop; SQLite condicionado a evidências

## Status

Proposto → **Aprovado** — decisão registrada na Fase 0 (ticket #186);
SQLite é evolução da Fase 6, condicionada.

Fonte: observação 002, §1 (decisão Q1) e tabela §11 (tema ADR-0017).

## Contexto

A persistência atual é 100% Dexie (Dexie v4, `EnvelopeBudgetDatabase` em
`src/infra/database.ts`, repositórios em `src/infra/dexie-repositories.ts`),
com suíte de contrato dos repositórios e backup JSON versionado
(`BACKUP_SCHEMA_VERSION = 2`). O Tauri oferece o plugin SQL/SQLite, mas
trocar de banco na mesma transição do shell combinaria duas mudanças
arriscadas (novo shell + novo banco) num único release.

## Decisão

- O **MVP desktop mantém Dexie/IndexedDB dentro do WebView do Tauri**
  (decisão Q1 da observação 002): não reescrever repositórios, preservar
  testes e lógica atuais, e validar Tauri/empacotamento/usabilidade
  isoladamente.
- **SQLite fica adiado para a Fase 6 da proposta, condicionado a
  evidências concretas**: inspeção do banco por ferramentas
  convencionais, transações/constraints não atendidas pelo adaptador
  atual, backup em arquivo consistente, volume/consultas que demonstrem
  limitação real do IndexedDB, ou requisitos operacionais de
  interoperabilidade. Sem ao menos um requisito concreto, permanecer
  com Dexie é a decisão correta.
- Se a troca ocorrer: o adaptador SQLite implementa **os mesmos
  contratos** dos repositórios Dexie e passa pela **mesma suíte de
  testes de contrato**; a migração parte do backup JSON versionado.
- O **triplo versionamento** (`APP_VERSION` /
  `DATABASE_SCHEMA_VERSION` / `BACKUP_SCHEMA_VERSION`) entra na Fase 2,
  com `DATABASE_SCHEMA_VERSION` inicial espelhando o estado atual do
  Dexie (v4) (decisão Q13 da observação 002).

## Alternativas consideradas

1. **SQLite desde o MVP desktop** — descartada: combina duas mudanças
  arriscadas no mesmo release; exige reescrever repositórios e
  invalidar parte da suíte de contrato sem justificativa mensurável.
2. **Permanecer em IndexedDB sem plano de saída** — descartada: a
  decisão é registrada com critério explícito de reavaliação, não um
  "por enquanto" sem saída.
3. **localStorage como persistência desktop** — descartada (precedente
  do ADR 0001): pequena, sem índices e síncrona; não é repositório.

## Consequências / riscos

- A base do navegador **não é compartilhada** com o WebView do Tauri —
  as migrações são sempre explícitas, via backup JSON (ADR 0019).
- O backup JSON continua sendo o formato de portabilidade universal
  (contrato bidirecional desktop ↔ web).
- Se a Fase 6 justificar SQLite, o custo de mudança é um novo
  adaptador + migração a partir do backup JSON, sem reescrever
  `domain`/`application`.
- Risco: IndexedDB não é um arquivo de banco convencional (o usuário não
  copia/inspeciona diretamente); o backup JSON é o veículo de
  inspeção/recuperação — um dos gatilhos da Fase 6.

## Condição de reavaliação

Reabre na **Fase 6** quando ao menos um requisito concreto da lista da
decisão (Q1) for evidenciado: inspeção/recuperação do banco por
ferramentas convencionais, transações/constraints não atendidas,
backup em arquivo consistente, volume/consultas limitando o IndexedDB,
ou interoperabilidade. A troca exige ADR próprio com mapeamento de
schema e migrações, sem afetar este ADR até então.
