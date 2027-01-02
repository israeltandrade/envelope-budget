# Backup, restauração e migração — Envelope Budget

Este guia explica como exportar, importar, conferir e migrar dados usando o **backup JSON versionado** — o contrato universal de portabilidade do app (web ↔ desktop, desktop ↔ desktop, recuperação pós-operções destrutivas).

---

## 1. Conceitos-chave

| Conceito | Descrição |
|---|---|
| **Backup JSON** | Arquivo único (schema v2, `BACKUP_SCHEMA_VERSION = 2`) contendo **todas** as entidades: Fontes de Saldo, Receitas, Envelopes, Movimentações (ativas + arquivadas) e Notas da Toolbox. É o **veículo oficial** de portabilidade e recuperação. |
| **Exportação CSV** | Um arquivo por grupo de entidade (valores em reais, ex.: `1.234,56`). Útil para planilhas e auditoria; **não restaura** dados. |
| **Restauração atômica** | Importar JSON faz **wipe + load em transação única** (Dexie) sobre as 5 tabelas. Falha de validação **nunca** altera a base atual. |
| **Contrato universal bidirecional** | O mesmo JSON funciona web → desktop, desktop → web, desktop → desktop. Sem campos exclusivos do Tauri ([ADR-0019](docs/adr/0019-migracao-navegador-desktop-por-backup-versionado.md)). |
| **Origem nunca é apagada** | Migração não remove a base de origem (IndexedDB do navegador ou WebView do desktop). A remoção é ação explícita do usuário. |

---

## 2. Acessar o modal de Backup

- **Desktop / Web (perfil amplo):** Botão **Backup** na Toolbox lateral (ícone de disco).
- **Perfil compacto / Modo foco:** Botão **Backup** na CompactToolboxToolbar (mesmo ícone).
- Atalho: `Ctrl+Shift+B` (quando a Toolbox está acessível).

O modal abre como diálogo modal (`role="dialog"`, `aria-modal="true"`), centralizado, com backdrop.

---

## 3. Exportar backup JSON (salvar estado completo)

1. Abra o modal de **Backup**.
2. Seção **Backup completo (JSON)** → clique **Exportar JSON**.
3. **Diálogo nativo** de salvar arquivo abre (Tauri) ou **download** inicia (navegador, fallback se `showSaveFilePicker` indisponível).
4. Escolha local e nome (sugestão: `envelope-budget-backup-YYYY-MM-DD.json`).
5. Confirme. Ao concluir:
   - Toast verde: "Backup JSON exportado." (confirmação nativa) ou "Download do backup JSON iniciado." (fallback).
   - Timestamp "Última exportação" atualiza no rodapé do modal.

> **Dica:** Guarde o arquivo fora da máquina (disco externo, nuvem, pendrive). É sua apólice contra perda de dados, migração de máquina, ou recuperação após **Reset granular** (ADR-0022, em implementação).

---

## 4. Importar / restaurar backup JSON (substituir dados atuais)

> ⚠️ **Ação irreversível:** Importar **substitui todos os dados atuais** pelo conteúdo do arquivo. Faça um backup do estado atual **antes** se houver dúvida.

1. Abra o modal de **Backup**.
2. Seção **Backup completo (JSON)** → clique **Importar JSON**.
3. Selecione o arquivo `.json` de backup.
4. **Etapa 1 — Parse/Validação (automática):**
   - Schema v2 válido? (`BACKUP_SCHEMA_VERSION = 2`)
   - IDs únicos por entidade? (sem duplicatas)
   - Estrutura esperada? (5 listas + metadados)
   - Se **falhar**: erro em vermelho, **nada é alterado**.
5. **Etapa 2 — Preview / Sumário (modal `BackupRestoreModal`):**
   - Tabela com contagens por entidade (Fontes, Receitas, Envelopes, Movimentações, Notas).
   - Totais financeiros (soma de saldos, previstos, realizados).
   - Nome do arquivo e data do backup (metadado `exportedAt`).
   - Botões: **Cancelar** (volta, nada muda) / **Confirmar restauração**.
6. **Etapa 3 — Commit explícito:**
   - Clique **Confirmar restauração**.
   - Executa `service.restoreBackup(data)` → wipe + load transacional.
   - Toast verde: "Backup importado: todos os dados foram substituídos."
   - Timestamp "Última restauração" atualiza.

> A restauração rejeita **antes do preview** incompatibilidade de schema e duplicidade de IDs. Falha de validação **nunca** altera a base atual ([ADR-0019](docs/adr/0019-migracao-navegador-desktop-por-backup-versionado.md), decisão Q6).

---

## 5. Exportar CSV (intercâmbio tabular)

- Seção **Exportar CSV** → um botão por grupo:
  - **Fontes de saldo**
  - **Receitas**
  - **Envelopes**
  - **Movimentações**
- Cada clique abre diálogo nativo / download com nome sugerido: `envelope-budget-<grupo>-YYYY-MM-DD.csv`.
- CSV inclui **todos os registros** (ativos + arquivados), valores em reais (ex.: `1.234,56`), BOM UTF-8.
- **CSV não restaura** — use apenas para planilhas, auditoria, exportação contábil.

---

## 6. Conferência de contagens e totais (validação pós-restauração)

Após importar JSON, **sempre confira** no app:

| Verificação | Onde olhar |
|---|---|
| **Fontes de Saldo** | Aba "Fontes e planejamento" → cards de saldo (Saldo Atual, Distância ao Mínimo). |
| **Receitas** | Mesma aba → lista de Receitas (Previsto, Realizado, %). |
| **Envelopes** | Mesma aba → lista de Envelopes (Gasto, Ocasiões, Restante, **Estouro** em vermelho). |
| **Movimentações** | Aba "Movimentações" → Extrato (contagem de páginas, total de registros, Saldo Atual final). |
| **Notas da Toolbox** | Ícone de nota na Toolbox → Nota geral, Nota da aba, Nota da seção. |
| **Totais financeiros** | Dashboard → Balanço Planejado vs. Realizado. |

> Se alguma contagem divergir do preview mostrado no modal de restauração, **não prossiga** — reexporte o backup de origem e valide o arquivo.

---

## 7. Migração navegador ↔ desktop

### Navegador → Desktop (primeira vez no desktop)

1. **No navegador:** Abra o modal de Backup → **Exportar JSON** → salve o arquivo.
2. **No desktop:** Instale o `.deb` (ver [docs/instalacao-desktop.md](instalacao-desktop.md)), abra o app.
3. **No desktop:** Modal de Backup → **Importar JSON** → selecione o arquivo exportado no passo 1.
4. Confira contagens/totais (seção 6).
5. **Origem intacta:** A base do navegador (IndexedDB) permanece inalterada. Rode as duas versões em paralelo até confirmar.

### Desktop → Navegador (voltar ou sincronizar)

1. **No desktop:** Modal de Backup → **Exportar JSON**.
2. **No navegador:** Abra a versão web → Modal de Backup → **Importar JSON**.
3. Confira contagens. A base do desktop permanece intacta.

### Desktop → Desktop (nova máquina / reinstalação)

1. Máquina antiga: **Exportar JSON** → copie o arquivo (USB, nuvem, rede).
2. Máquina nova: Instale `.deb` → **Importar JSON** → confira.

> **Nunca** copie o diretório de dados do WebView (`~/.local/share/envelope-budget/`) entre máquinas — não é portável, quebra a validação de schema/IDs e acopla as instalações ([ADR-0019](docs/adr/0019-migracao-navegador-desktop-por-backup-versionado.md), alternativas 2 e 3 rejeitadas).

---

## 8. Recuperação após operações destrutivas (Reset granular)

O **Reset granular** (ADR-0022, em implementação) permite zerar escopos inteiros:
- **Geral:** todas as entidades + Notas + estado de fábrica.
- **Por grupo:** Envelopes, Categorias de Receita, Planejamento por Período, Movimentações.

**Salvaguardas obrigatórias do Reset (ADR-0022):**
- Prévia de impacto com contagens diretas e em cascata.
- Confirmação em dois passos.
- Atalho (não bloqueante) para **exportar backup JSON antes** de confirmar.

### Protocolo de recuperação

1. **Antes de confirmar qualquer Reset:** Exporte JSON (seção 3). Guarde o arquivo.
2. Se o Reset foi executado e o resultado não é o desejado:
   - Feche o app.
   - Reabra → Modal de Backup → **Importar JSON** → selecione o arquivo salvo no passo 1.
   - Confira contagens (seção 6).
3. O backup JSON é o **contrato universal de recuperação** — funciona idêntico web/desktop, pois a restauração usa o mesmo fluxo transacional (`DexieBackupRepository.importAll`, wipe + load em transação única).

> Mesmo sem o Reset implementado hoje, a regra vale para **qualquer operação destrutiva em massa** (ex.: exclusão permanente de muitos itens arquivados): exporte antes.

---

## 9. Estrutura do arquivo de backup (referência técnica)

```json
{
  "schemaVersion": 2,
  "exportedAt": "2026-12-13T10:30:00.000Z",
  "appVersion": "1.0.0",
  "balanceSources": [...],
  "incomeCategories": [...],
  "expenseEnvelopes": [...],
  "transactions": [...],
  "toolboxNotes": {
    "general": "texto",
    "tab:plan": "texto",
    "section:uuid": "texto"
  }
}
```

- `schemaVersion`: **2** (constante `BACKUP_SCHEMA_VERSION` em `src/application/backup-constants.ts`).
- `exportedAt`: ISO 8601 UTC.
- `appVersion`: versão do app que exportou (informativo).
- Entidades: arrays completos (inclui arquivados; campo `archivedAt` presente quando aplicável).
- `toolboxNotes`: objeto opcional (v2), chaves: `general`, `tab:<TabId>`, `section:<sectionId>`.

> O parser `parseBackupJson` aceita v1 (migra para v2) e v2; rejeita v3+ ou campos extras desconhecidos ([src/application/backup-schema.test.ts](../src/application/backup-schema.test.ts)).

---

## 10. Perguntas frequentes

**P: O backup JSON inclui anexos/imagens?**  
R: Não. O domínio não tem anexos (MVP). Se houver no futuro, entrará no schema com versionamento.

**P: Posso editar o JSON manualmente?**  
R: **Não recomendado.** IDs, referências cruzadas e invariantes (ex.: Saldo Mínimo ≤ Saldo Atual) são validadas na importação. Edição manual quebra a validação.

**P: O CSV pode ser importado?**  
R: Não. CSV é só exportação. O veículo de restauração é **exclusivamente JSON**.

**P: E se eu importar um backup de versão futura (schema v3)?**  
R: Rejeitado na Etapa 1 com erro claro: "schema version 3 not supported". A base atual não é tocada.

**P: O backup substitui as Notas da Toolbox?**  
R: Sim. `toolboxNotes` faz parte do backup v2. Importar restaura Notas geral, da aba e da seção.

**P: Preciso fechar o app antes de importar?**  
R: Não. A restauração é transacional e atômica dentro do app aberto. Mas fechar/reabrir após importar é boa prática para limpar caches de UI.

---

## 11. Referências

- [ADR-0018: BackupFilePort com cancelamento explícito](docs/adr/0018-backup-file-port-cancelamento-explicito.md) — contratos de arquivo (native dialogs, download fallback).
- [ADR-0019: Migração navegador → desktop por backup JSON versionado](docs/adr/0019-migracao-navegador-desktop-por-backup-versionado.md) — contrato universal, origem intacta, fluxo em 3 estágios.
- [ADR-0022: Reset granular por escopo](docs/observacoes/003-fase-3-mvp-desktop-rascunho.md#anexo-a--adr-0022-aprovado-registrar-em-docsadr-na-execucao-do-ticket-do-reset) — salvaguardas de backup antes de operações destrutivas (a registrar em `docs/adr/` no ticket do Reset).
- [especificacao-app.md](../especificacao-app.md) — regras de cálculo, entidades, fluxos de UI (seções de Backup).
- Código: `src/ui/BackupModal.tsx`, `src/ui/BackupRestoreModal.tsx`, `src/application/backup-service.ts`, `src/application/backup-file.ts`.

---

> **Resumo prático:**  
> **Antes de qualquer mudança arriscada → Exportar JSON.**  
> **Para mover dados → Exportar JSON na origem → Importar JSON no destino → Conferir contagens.**  
> **O JSON é seu seguro; o CSV é só para planilha.**