# Roadmap de Evolução da Aba Backup - 11 tickets

Gerado automaticamente baseado na especificação completa de refatoração e evolução.

---

## Resumo

- **Total Tickets:** 11
- **Por Priority:**
  - High: 6
  - Medium: 4
  - Low: 1
- **Por Squad:** backend(4), infra(1), frontend(5), docs(1)
- **Por Epic:** higiene(1), contrato(1), flusso(3), modal(2), ui(3), documentacao(1)


---

## Tickets

### BACKUP-01 - Remover arquivo duplicado DexieBackupRepository (high)

**Type:** bugfix | **Squad:** backend, infra | **Size:** small

**Acceptance Criteria:**
1. Deve haver apenas UMA implementação de DexieBackupRepository em src/infra/dexie-repositories.ts
2. Remover src/infra/dexie-backup-repository.ts (arquivo morto)
3. Atualizar src/main.tsx para importar de './dexie-repositories' em vez de './dexie-backup-repository'
4. Atualizar src/infra/dexie-backup-repository.test.ts para importar de './dexie-repositories'
5. Todos os testes passam sem duplicação

> A classe existe em dois arquivos - remover um duplicado

---

### BACKUP-02 - Atualizar política de versionamento JSON (high)

**Type:** feature | **Squad:** backend, infra | **Size:** small

**Acceptance Criteria:**
1. Permitir BACKUP_SCHEMA_VERSION > 1 em backup-file.ts (substituir restrição por checagem runtime)
2. Adicionar função migrateFromV1ToV2 em backup-schema.ts (vazia para v1, expandir futuro)
3. Mensagens de erro claras para schemaVersion > atual

> Permitir v2, atualmente aceita apenas v1

**Bloqueia:** BACKUP-06

---

### BACKUP-03 - getBackupMetadata para prévia (medium)

**Type:** task | **Squad:** backend | **Size:** small

**Acceptance Criteria:**
1. Criar getBackupMetadata em backup-file.ts para retornar: exportedAt, schemaVersion, counts por entidade, counts arquivadas, intervalo de dates, isEmpty
2. Criar type BackupMetadata em backup-file.ts se necessário

> Função para gerar summary

**Bloqueia:** BACKUP-06
**Depende de:** BACKUP-04

---

### BACKUP-04 - Add RestoreSummary ao BackupService (high)

**Type:** feature | **Squad:** backend | **Size:** small

**Acceptance Criteria:**
1. Criar método getRestoreSummary em backup-service.ts
2. Retornar objeto com BackupMetadata + warning
3. Usar parseBackupJson para validar (lança erro se inválido)
4. Criar type RestoreSummary se necessário

> Método getRestoreSummary

**Bloqueia:** BACKUP-05

---

### BACKUP-05 - Botão baixar backup atual (high)

**Type:** feature | **Squad:** frontend | **Size:** small

**Acceptance Criteria:**
1. Adicionar botão 'Baixar backup atual' antes de 'Restaurar e substituir'
2. Botão estilo secondary/outline como 'Cancelar'
3. Baixar JSON atual quando clicado (detalhed no devNotes)
4. Disabled quando isBusy

> Export JSON atual para download: chamar service.exportJson() e passá-lo para downloadTextFile. Nome: envelope-budget-backup-{isoDate}.json

**Bloqueia:** BACKUP-06

---

### BACKUP-06 - Implementar BackupRestoreModal (high)

**Type:** feature | **Squad:** frontend | **Size:** medium

**Acceptance Criteria:**
1. Criar BackupRestoreModal.tsx
2. Modal com isOpen/onConfirm/onCancel/summary
3. Exibir prévia (dry-run summary) em cards:
   - Date/hora geração (pt-BR), schemaVersion, counts totais, counts arquivadas, intervalo dates
   - Aviso de substituição total
   - Botão secundário baixar backup atual
   - Botões padrão (Cancelar, Confirmar)
   - Acessibilidade: focus trap, Esc/backdrop cancelando sem efeitos
   - Sem usar window.confirm() ou alert()
   - Feedback de sucesso pós-restauração: role status

> Modal com dry-run summary

**Bloqueia:** BACKUP-03, BACKUP-04
**Depende de:** BACKUP-07

---

### BACKUP-07 - Atualizar BackupPage.tsx (high)

**Type:** feature | **Squad:** frontend | **Size:** small

**Acceptance Criteria:**
1. Importar BackupRestoreModal em BackupPage.tsx
2. Mudar fluxo: validar -> summary -> abrir modal -> (se confirmar) persistir
3. Remover IMPORT_CONFIRM_MESSAGE
4. Limpar ref fileInputRef
5. Bloquear ações quando isBusy true

> Validar -> summary -> modal -> persistir

**Bloqueia:** BACKUP-06

---

### BACKUP-09 - Default loading state (medium)

**Type:** bugfix | **Squad:** frontend | **Size:** small

**Acceptance Criteria:**
1. Todas ações com disabled quando isBusy true
2. isBusy bloqueia apenas leitura/gravação
3. Modal e errors (alert/status) não bloqueados
4. Status transientes não interrompidos

> isBusy deve ser estado que impede ações de banco

**Bloqueia:** Nenhum

---

### BACKUP-10 - Hierarquia visual Export/Import (medium)

**Type:** feature | **Squad:** frontend | **Size:** small

**Acceptance Criteria:**
1. Exportar JSON = ação primária (solid)
2. Importar JSON = secundário (outline neutro em slate — sem âmbar)
3. Importar nunca compete visualmente com Export
4. Visual com export > import > csv

> Importação é destrutiva - separar visualmente comunica o risco

> **Nota (#60/#61):** o sinal de risco migrou do botão âmbar para o modal. "Importar JSON" segue outline neutro em slate (borda `slate-300`, texto `slate-700`, hover `slate-100`), sem qualquer classe âmbar. O aviso de substituição total e a dica de escape hatch ("baixar o backup atual antes de confirmar") agora moram no modal "Restaurar backup?".

**Bloqueia:** Nenhum

---

### BACKUP-11 - Status lastExport/lastRestore (medium)

**Type:** feature | **Squad:** frontend | **Size:** small

**Acceptance Criteria:**
1. Add metadado localStorage: { lastExport, lastRestore }
2. Exibir no header aba Backup:
   - 'Última exportação: dd/mm/aaaa às HH:mm'
   - 'Última restauração: dd/mm/aaaa às HH:mm'
3. Se nenhum, não mostrar
4. Usar localStorage
5. Sem notificações globais
6. Sem count/read/unread

> Indicador no header de aba Backup

**Bloqueia:** Nenhum

---

### BACKUP-12 - Atualizar especificacao-app.md (medium)

**Type:** docs | **Squad:** docs | **Size:** small

**Acceptance Criteria:**
1. Adicionar seção 4.3 'Aba Backup' ao especificacao
2. Descrever fluxo JSON, modal confirmation, escopo CSV
3. Atualizar versionamento, integridade referencial
4. Aderir ADRs (0001, 0002, 0003)
5. Verificar que telas estão alinhadas

> Spec deve ser consistente com implementação

**Bloqueia:** Nenhum

---

## Fluxo de Trabalho

1. BACKUP-01 (higiene) - mais urgente, remove duplicata
2. BACKUP-02 (contrato) - preparação para v2
3. BACKUP-03 + BACKUP-04 (backend) - estrutura summary
4. BACKUP-05 + BACKUP-06 (frontend) - modal de confirmação
5. BACKUP-07 (frontend) - integrar modal na página
6. BACKUP-09 + BACKUP-11 (frontend) - loading states e status
7. BACKUP-10 (frontend) - hierarquia visual
8. BACKUP-12 (docs) - atualizar spec
