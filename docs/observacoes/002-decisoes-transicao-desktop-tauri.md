---
title: "Decisões do plano de transição desktop (Tauri 2)"
project: "envelope-budget"
date: "2026-12-29"
status: "Consolidado — portado para a main"
base: "docs/arquitetura-tauri-proposta.md"
language: "pt-BR"
---

# Decisões do Plano de Transição Desktop (Tauri 2)

Registro consolidado do interrogatório conduzido em 2026-12-29, tomando
`docs/arquitetura-tauri-proposta.md` (proposta arquitetural Tauri 2) como base e
cruzando cada ponto em aberto com o estado real do branch (commit `17c3315`,
`main`). Nenhum código foi alterado neste processo.

Cada decisão abaixo deve ser decomposta em ADRs numerados em `docs/adr/`
(Fase 0), seguindo a numeração local existente (0001–0014).

## 1. Persistência do MVP desktop

**Decisão (Q1):** manter Dexie/IndexedDB dentro do WebView do Tauri para o MVP
desktop. SQLite fica adiado para fase posterior (Fase 6 da proposta),
condicionado a evidências concretas (inspeção do banco, transações/constraints
não atendidas, backup em arquivo, volume).

**Condições registradas:**

- A base do navegador (IndexedDB de origem) **nunca é apagada** após a
  importação do JSON no desktop.
- A migração navegador → desktop só é considerada concluída após validação e
  conferência de contagens (ver §8).
- Os armazenamentos são distintos por natureza: o IndexedDB do navegador não é
  compartilhado com o WebView do Tauri. A migração é sempre explícita, via JSON.

**Fato verificado no repo:** a persistência atual é 100% Dexie
(`src/infra/dexie-repositories.ts`, `EnvelopeBudgetDatabase` em
`src/infra/database.ts`, Dexie v4). Não há `localStorage` como repositório.

## 2. Ordem de validação de plataformas

**Decisão (Q2):** Linux primeiro, com `.deb` como artefato inicial de
validação em KDE Plasma/Wayland e XFCE. Windows (MSI ou NSIS) e macOS (`.app`/
DMG) entram nas fases de MVP/estabilidade (Fases 3–4 da proposta) e **não
bloqueiam** o spike inicial.

**Spike da Fase 1 — escopo restrito (Q5):**

- Adicionar Tauri 2; Vite como SPA estática; abrir a UI atual em janela própria.
- Provar persistência do Dexie entre reinicializações do app.
- Provar execução offline.
- **Fora do escopo:** diálogo nativo, toolbar, SQLite, novos menus, assinatura.

**Critério de saída do spike:** build empacotado abre sem terminal, sem Node na
máquina-alvo, sem aba externa de navegador; dados sobrevivem ao restart.

## 3. `BackupFilePort` — fronteira de arquivos

**Decisão (Q3 + Q11):** mover a fronteira de arquivos da UI para `infra`, com
contrato em `application`:

- `BrowserBackupFileAdapter`: encapsula o comportamento atual de
  `src/ui/download.ts` (`showSaveFilePicker` com fallback anchor).
- `TauriBackupFileAdapter`: plugin `dialog` + **comando Rust próprio** para
  leitura/escrita, com validação de caminho e conteúdo no Rust.

**Racional da opção (b) (comando Rust próprio):** elimina a capability `fs` do
WebView (`default.json` fica sem permissão de filesystem), mantendo a lista de
permissões mínima e a validação no backend nativo. O plugin `fs` pode ser
reavaliado depois, apenas com caso de uso real.

**Contrato obrigatório:** `BackupFilePort` distingue explicitamente
`completed` de `cancelled` (e erro operacional separado). No navegador, o
fallback anchor permanece honesto sobre não detectar cancelamento (comportamento
atual preservado pelos PRs #183/#184); no Tauri, `null` do diálogo nativo chega
ao caso de uso como `cancelled`, sem inferência por evento de download.

**Fato verificado no repo:** hoje o download é injetado na borda da UI
(`DownloadFn` em `BackupRestoreModal.tsx`, default `downloadTextFile`), com
`DownloadCancelledError` via `AbortError` do picker e retorno `'picker' |
'anchor'`. A migração para o port não muda esse comportamento observável — muda
a camada onde vive (de `ui` para `infra`, injetado no `BackupService`).

## 4. Composition root e fronteira de camadas

**Decisão (Q4):** `src/app/bootstrap.ts` como único composition root:

- `createWebRuntime()` / `createTauriRuntime()` escolhem os adaptadores.
- O detector de ambiente vive **somente** no bootstrap.
- Zero `window.__TAURI__` e zero imports `@tauri-apps/*` em `domain`,
  `application` e componentes comuns de `ui`. Zero regra financeira em Rust
  (`src-tauri` limitado a janela, plugins, comando de arquivo e runtime info).

**Fato verificado no repo:** a injeção atual é manual em `src/main.tsx`
(instanciação direta de repositórios Dexie + services). Não há acesso a
`window`/`document` fora de `src/ui`. A migração `main.tsx` → `app/bootstrap.ts`
é reorganização, não reescrita.

## 5. Migração e restauração: dry-run, preview e commit

**Decisão (Q6):** a restauração é um fluxo em `application` com três estágios
obrigatórios: parse/validação → preview/sumário → commit explícito do usuário.
Rejeição **antes** do preview para: incompatibilidade de schema e duplicidade de
IDs.

**Fato verificado no repo (validação da ressalva da Q15):**

- **Gravação atômica — ATENDIDO.** `DexieBackupRepository.importAll`
  (`src/infra/dexie-repositories.ts:219`) executa wipe+load dentro de uma única
  transação Dexie `rw` sobre as 5 tabelas (`clear` + `bulkPut`). Qualquer falha
  aborta a transação inteira: não há gravação parcial silenciosa.
  `BackupService.restoreBackup` envolve falhas em `BackupError`.
- **Duplicidade de IDs — ATENDIDO.** `parseBackupJson`
  (`src/application/backup-schema.ts:274`) rejeita IDs duplicados por entidade e
  chaves duplicadas em `toolboxNotes` (`:257`), além de validar integridade
  referencial entre entidades (`:356`). O `bulkPut` (upsert, last-wins) nunca
  recebe duplicatas pelo fluxo da UI.
- **Lacuna encontrada — exportação não é transacional.** `exportAll`
  (`dexie-repositories.ts:195`) lê as 5 tabelas com `Promise.all` **sem**
  transação. Uma escrita concorrente no meio da leitura pode produzir snapshot
  rasgado. Risco baixo no uso atual (single-user, uma aba), mas a exportação é
  o veículo oficial da migração desktop (Fase 2). **Ação registrada:** envolver
  `exportAll` em transação de leitura Dexie (`'r'`) na Fase 2, antes de
  recomendar a migração por JSON em produção.
- **Invariante a preservar:** `importAll` só deve receber dados já validados por
  `parseBackupJson` (hoje garantido por `importJson` e pelo fluxo
  `getRestoreSummary` → `restoreBackup`). Qualquer chamador futuro que burlar o
  parse reabre a brecha do last-wins silencioso.

## 6. UX, navegação e atalhos

**Decisão (Q7):** remover `BackupPage.tsx` como aba/rota de menu principal.
Backup passa a ser modal/popover global na toolbar (ação de utilidade, não
destino de navegação).

**Fato verificado no repo (condição da resposta):** `BackupPage` é uma aba real
(`TabId = 'plan' | 'movements' | 'dashboard' | 'backup'` em `src/ui/App.tsx`),
com footer condicional (`showBackupFooter`, `activeTab !== 'backup'`) e teste
próprio extenso (`src/ui/BackupPage.test.tsx`). A migração exige: remover a aba,
o footer condicional e reescrever os testes como testes de modal/popover. O
acesso só é movido **após** essa varredura confirmar que nenhuma rota/teste
depende dela como página.

**Decisão (Q9):** registro central de comandos (`CommandRegistry`) no escopo
mínimo: ação + atalho padrão + detecção básica de conflito. Sem remapeamento
persistido e sem paleta de comandos agora. Regras de ergonomia da proposta
(foco em input/textarea, IME, `Esc` em modais, sem atalhos globais do SO no MVP)
permanecem como requisitos da spec da Fase 3.

## 7. Cartões de crédito e investimentos

**Decisão (Q8):** política **Híbrido/Dual** para compras parceladas — o
Envelope é comprometido integralmente no ato da compra; a fatura do mês é
acompanhada separadamente para controle de pagamento. Pagamento de fatura não
gera segunda despesa no Envelope.

**Decisão (Q14):** ordem da Fase 5 — **Investimentos primeiro** (modelagem/ADR →
aportes/resgates nas Fontes → carteira), Cartões/Faturas depois.

**Decisão (Q15):** `UnitOfWork` compartilhado fica **adiado** para o ticket de
Cartões — não entra no escopo da transição desktop (Fases 1–4).

**Fato verificado no repo (ressalva da Q15):** não existe `UnitOfWork` hoje; as
transações Dexie são internas aos repositórios (`DexiePurgeRepository.purge` e
`DexieBackupRepository.importAll` são os dois pontos que já usam transação
multi-tabela). A ressalva "sem gravação parcial silenciosa" está **atendida**
pela transação única de `importAll` (ver §5). Quando Cartões chegar, o
`UnitOfWork` nasce com consumidor real (compra + N parcelas + fatura).

## 8. Compatibilidade e versionamento

**Decisão (Q10):** backup JSON é contrato universal bidirecional
desktop ↔ web. Payload neutro, sem campos exclusivos do Tauri. O usuário pode
voltar para o navegador a partir de qualquer export desktop.

**Decisão (Q13):** instituir o triplo versionamento a partir da Fase 2:
`APP_VERSION` / `DATABASE_SCHEMA_VERSION` / `BACKUP_SCHEMA_VERSION`, com
`DATABASE_SCHEMA_VERSION` inicial espelhando o estado atual do Dexie (v4).

**Fato verificado no repo:** só existe `BACKUP_SCHEMA_VERSION = 2`
(`src/application/backup-constants.ts`). Não há `APP_VERSION` nem
`DATABASE_SCHEMA_VERSION`.

**Migração navegador → desktop (Fase 2):** exportação na web → validação →
importação no desktop → conferência de contagens e totais → confirmação. A
origem permanece intacta; a versão web segue disponível durante toda a
transição.

## 9. Release, assinatura e atualizador

**Decisão (Q12):** MVP sem updater automático e sem assinatura formal
(instalação manual; alertas de "app não verificado" documentados). Assinatura
(Authenticode / Developer ID + notarização) e updater com chave protegida são
reavaliados na Fase 4, condicionados à existência de pipeline de release
estável. `DATABASE_SCHEMA_VERSION` + migrações aditivas protegem o rollback.

## 10. Critérios de bloqueio antes de abrir spec/tickets

1. **Spec de desktop:** só abre após o spike da Fase 1 passar nos critérios de
   saída (§2).
2. **Tickets de `BackupFilePort`:** só abrem após o spike verde + decisão da
   §3 validada contra a API real do plugin `dialog` (comportamento do `null`).
3. **Tickets de reorganização de UI** (toolbar/Configurações/atalhos): só abrem
   após spec da Fase 3, nunca junto com o spike.
4. **Tickets de Cartões/Investimentos:** bloqueados até a Fase 5 + ADR próprio;
   Cartões exigem `UnitOfWork` implementado antes.
5. **Migração navegador → desktop:** implementada na Fase 2; nunca apagar dados
   da origem; exigir `exportAll` transacional antes da recomendação de uso real.

## 11. ADRs a decompor na Fase 0

| ADR | Tema | Decisão de origem |
|---|---|---|
| ADR-0015 | Desktop shell Tauri 2 (por que não Electron) | Proposta §3 |
| ADR-0016 | Domínio permanece TypeScript; zero regra financeira em Rust | Q4 |
| ADR-0017 | Persistência Dexie-first no MVP desktop; SQLite condicionado | Q1 |
| ADR-0018 | `BackupFilePort` + cancelamento explícito + comando Rust próprio | Q3, Q11 |
| ADR-0019 | Migração navegador → desktop por backup versionado | Q1, Q6, Q10 |
| ADR-0020 | Capabilities mínimas (sem `fs` no WebView) | Q11 |
| ADR-0021 | Release e assinatura (sem updater no MVP) | Q12 |

## 12. Pendências factuais registradas (não são decisões)

- `exportAll` sem transação de leitura (§5) — ação da Fase 2.
- `BackupPage.test.tsx` (~700 linhas) precisa ser reescrito como teste de
  modal/popover quando a Q7 for implementada.
- `main.tsx` → `src/app/bootstrap.ts` é reorganização de composition root; os
  testes atuais instanciam services diretamente e não são afetados.
