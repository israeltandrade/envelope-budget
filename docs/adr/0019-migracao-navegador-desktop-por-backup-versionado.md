# 19. Migração navegador → desktop por backup JSON versionado; origem nunca apagada

## Status

Proposto → **Aprovado** — decisão registrada na Fase 0 (ticket #186);
fluxo guiado implementado na Fase 2.

Fonte: observação 002, §1 (condições da decisão Q1), §5 (decisão Q6 —
restauração em três estágios e invariante atômica) e §8 (decisão Q10 —
backup JSON como contrato universal bidirecional); tabela §11 (tema
ADR-0019).

## Contexto

O IndexedDB do navegador **não é compartilhado** com o WebView do
Tauri: são armazenamentos distintos por natureza (observação 002, §1).
Logo, os dados do navegador não chegam ao desktop automaticamente. O
mecanismo existente e já versionado para portabilidade é o **backup
JSON** (`BACKUP_SCHEMA_VERSION = 2`), com exportação/restauração
integral. A restauração atende hoje a invariante de gravação atômica
(wipe + load em transação única Dexie sobre as 5 tabelas) e rejeita
incompatibilidade de schema e duplicidade de IDs **antes** do commit
(observação 002, §5).

## Decisão

- A migração navegador → desktop acontece **pelo backup JSON
  versionado**, nunca por cópia compartilhada de armazenamento:
  **exportar na web → validar → importar no desktop → conferir
  contagens e totais → confirmar** (observação 002, §8).
- O backup JSON é **contrato universal bidirecional**
  desktop ↔ web: payload neutro, **sem campos exclusivos do Tauri**; o
  usuário pode voltar para o navegador a partir de qualquer export
  desktop (decisão Q10).
- **A origem nunca é apagada**: a base do navegador (IndexedDB de
  origem) permanece intacta após a importação; a versão web segue
  disponível durante toda a transição. A migração só é considerada
  concluída após validação e conferência de contagens (observação 002,
  §1 e §8).
- O fluxo de restauração permanece um fluxo em `application` com
  **três estágios obrigatórios**: parse/validação → preview/sumário →
  commit explícito do usuário; rejeição **antes** do preview para
  incompatibilidade de schema e duplicidade de IDs; falha de validação
  **nunca** altera a base atual (decisão Q6).

## Alternativas consideradas

1. **Compartilhar/copiar o IndexedDB do navegador para o WebView** —
  descartada: os armazenamentos são distintos por natureza (diferentes
  origens/contextos); não existe mecanismo legítimo de "apontar" um
  banco web para o desktop, e tentar via perfil do navegador acopla as
  duas instalações.
2. **Copiar o diretório de dados do WebView entre instalações** —
  descartada: não portável entre sistemas, frágil e fora do contrato
  versionado; perde a validação de schema/IDs.
3. **Migração por CSV por entidade** — descartada: CSV é formato de
  intercâmbio tabular, não substituto do backup completo (perde
  integridade referencial e coleções de metadado); o backup JSON
  versionado é o veículo oficial.
4. **Apagar a origem após a importação** — descartada: a semântica é
  **migração com origem intacta**; a remoção é ação explícita do
  usuário, nunca automática.

## Consequências / riscos

- O fluxo **guiado** de migração (UI de exportar/importar com
  conferência) é da Fase 2 e depende da `BackupFilePort` (ADR 0018) e
  da **exportação transacional** (envolver `exportAll` em transação de
  leitura Dexie `'r'` — pendência factual registrada na observação 002,
  §5/§12; sem ela, snapshot rasgado em escrita concorrente pode
  produzir backup inconsistente).
- Antes de recomendar a migração por JSON em uso real, a exportação
  transacional é **pré-requisito** (observação 002, §10, item 5).
- A invariante "restauração atômica, apenas com dados validados"
  permanece coberta pelos testes existentes, sem modificação.
- Risco: o usuário pode manter duas bases divergentes (web +
  desktop) — mitigado pela orientação de manter backup externo até
  conferir que o desktop contém todos os registros esperados.

## Condição de reavaliação

Reabre quando o triplo versionamento (`APP_VERSION` /
`DATABASE_SCHEMA_VERSION` / `BACKUP_SCHEMA_VERSION`, Fase 2) exigir
política de compatibilidade entre versões do app e schema (hoje:
backup é contrato bidirecional e a origem nunca é apagada). A mudança
requer ADR próprio; até lá, a migração segue exclusivamente por backup
JSON versionado, com conferência de contagens/totais antes da
confirmação.
