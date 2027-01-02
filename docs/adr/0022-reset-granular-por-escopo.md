# 22. Reset granular por escopo — wipe dedicado em transação, distinto da Exclusão permanente

## Status

**Aprovado** — decisão registrada na spec da Fase 3 (Anexo A, issue #204);
implementado no ticket T4 (#208).

Fonte: Anexo A da spec da Fase 3 (`#204`).

## Contexto

O domínio tem remoção individual irreversível (ADR-0008: **Exclusão
permanente**, segundo passo explícito, só de item já arquivado, em cascata) e
gravação atômica de referência (`DexieBackupRepository.importAll`, wipe + load
em transação única — precedente da Fase 2). Não existe operação para zerar um
escopo inteiro (tudo, ou um grupo de entidades), e "compor N exclusões
permanentes" para isso reutiliza validações pensadas para item a item (prévia
por item, segundo passo por item, exigência de arquivamento prévio) que não
correspondem à intenção de um reset massivo.

## Decisão

O **Reset** é uma operação nova e dedicada, distinta da Exclusão permanente:

- **Escopos:** Geral (todas as entidades, incl. `toolboxNotes`, estado de
  fábrica) e grupos de entidade (Envelopes, Categorias de Receita, Planejamento
  por Período, Movimentações). Fontes de Saldo só no Geral; Dashboard (derivado)
  não é escopo.
- **Cascata com contagem explícita por entidade:** apagar um grupo leva os
  dados dependentes; a prévia de impacto exibe contagens diretas e em cascata
  antes do passo de confirmação. Sem bloqueio de grupo e sem pré-requisito de
  esvaziar outro grupo primeiro.
- **Execução:** caso de uso em `application` + wipe transacional único em
  `infra` (precedente `importAll`), funcionando idêntico em web e Tauri — não é
  feature de desktop; zero regra em Rust; zero Tauri fora do composition root.
- **Salvaguardas de UI:** prévia de impacto; confirmação em dois passos; atalho
  (não bloqueante) para exportar backup via `BackupFilePort` antes.
- **ADR-0008 permanece intacto** para exclusão individual.

## Alternativas consideradas

- **Compor `DeletionService.purge` por entidade:** rejeitado — validações por
  item (arquivamento prévio, segundo passo item a item) não escalam para escopo
  massivo e a transação multi-grupo ficaria fora do serviço.
- **Reimportar backup vazio via `importJson`:** rejeitado — sobrecarregaria o
  fluxo de restauração (parse/preview/commit de dados) com uma semântica
  diferente (destruição deliberada) e acoplaria UX de reset a mensagens de
  restauração.
- **Regra de wipe em Rust (`src-tauri`):** rejeitado — violaria ADR-0016 (zero
  regra financeira/dados em Rust) e duplicaria a operação entre runtimes.

## Consequências

- Operação destrutiva de escopo massivo: o custo de "mudar de ideia" é alto
  para o usuário final, o que justifica as salvaguardas obrigatórias (prévia +
  dois passos) como parte deste ADR, não detalhe de UI.
- Backup JSON v2 continua o caminho de recuperação universal: após qualquer
  Reset, importar o backup repõe o estado integral.
- Dependências entre grupos resolvidas por cascata com contagem explícita por
  entidade na prévia de impacto (decisão registrada na spec da Fase 3).
