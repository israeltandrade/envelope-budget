---
title: "Rascunho — Fase 3: MVP desktop (spec para revisão)"
project: "envelope-budget"
date: "2027-01-01"
status: "Rascunho — NÃO é spec oficial. Pronto para revisão do mantenedor antes de virar issue #spec."
base: "docs/arquitetura-tauri-proposta.md (§11, §15, §16); decisões Q1–Q15 (002-decisoes-transicao-desktop-tauri.md); #185; #197; encerramento #202/#203"
language: "pt-BR"
---

# Fase 3 — MVP desktop (rascunho de spec)

## 0. Contexto e pré-requisitos

- Fase 0/1 encerrada com veredito **"Spike APROVADO com observações"** (#185/#190).
- Fase 2 encerrada: PR #203 mergiado, #202 fechado — `BackupFilePort`, exportação
  transacional (`'r'`), triplo versionamento via `RuntimeInfoPort`, janela
  maximizada por padrão. **O bloqueio "Fases 3–5 permanecem bloqueadas"
  registrado na #197 caiu com este encerramento.**
- Contradição pendente: ADRs 0015–0021, `docs/arquitetura-tauri-proposta.md` e
  `docs/observacoes/002-decisoes-transicao-desktop-tauri.md` existem apenas na
  branch `spike/tauri-fase-0-1` (local) e `origin/t4/build-deb` — a `main` cita
  esses ADRs em comentários de código (`src-tauri/capabilities/default.json`,
  `src-tauri/src/main.rs`) mas não os contém. O **T1 deste plano** resolve.

## 1. T1 — Checklist de saneamento da `main` (pré-requisito de toda a fase)

PR dedicado (`docs/…` apenas; **nenhum arquivo de código tocado, zero mudança de comportamento**):

- [ ] Criar branch de docs a partir de `main` atual.
- [ ] Cherry-pick de `8cea965` (`docs/arquitetura-tauri-proposta.md` +
      `docs/observacoes/002-decisoes-transicao-desktop-tauri.md`) e de `2c3e4a5`
      (ADRs 0015–0021), ambos de `origin/t4/build-deb`.
- [ ] **Emenda (i)** — proposta §15, Fase 3: mover "Build inicial Windows e
      macOS" para a Fase 4 (alinhamento com o fora-de-escopo da #185).
- [ ] **Emenda (ii)** — proposta §15, Fase 1: remover "integrar um diálogo
      nativo de salvar/abrir em protótipo" (realizado de fato na Fase 2,
      ticket #201/PR #203); registrar a realização em nota.
- [ ] **Emenda (iii)** — front-matter de status dos dois docs atualizado para
      refletir o porte (ex.: "Consolidado — portado para a main").
- [ ] **Emenda (iv)** — nota de errata no topo da proposta apontando o estado
      real pós-Fase 2 (#203): `BackupFilePort` implementado, exportação
      transacional, triplo versionamento, `RuntimeInfoPort`, janela maximizada.
- [ ] Verificação: `docs/adr/` contém 0001–0021 sem colisão de numeração.
- [ ] Verificação: as citações de ADR-0016/0018/0020 nos comentários de
      `src-tauri/` e `src/runtime/` passam a resolver para arquivos existentes
      na `main`.
- [ ] CI verde (nenhum código tocado; apenas docs).

## 2. Escopo da Fase 3

**Objetivo:** experiência de produto (não janela de teste): identidade, toolbar,
Configurações/atalhos, navegação revisada, Reset granular e `.deb` validado.

- **Plataforma: só Linux `.deb`.** Windows e macOS (builds, assinatura,
  notarização, updater, canais) permanecem na **Fase 4** (decisão Q3; #185).
- **Dentro:** identidade visual final; Q7 (Backup de aba → modal/toolbar);
  Reset granular (seção 4); Q9 (`CommandRegistry` mínimo); painel de
  dados/diagnóstico via `RuntimeInfoPort` (pendente nomeada pela #202);
  navegação revisada; docs de instalação/backup; `.deb` + validação humana.
- **Fora (Fase 4):** matriz WebKitGTK e correções cosméticas (anotar, não
  corrigir — §5); assinatura/notarização/updater; CI multiplataforma.
- **Fora (Fase 5/6):** Investimentos, Cartões, `UnitOfWork`, SQLite —
  **permanecem bloqueados** (Q1/Q14/Q15; decisão §10.4 do registro de decisões).

## 3. Tickets (sequência linear confirmada)

| # | Ticket | Conteúdo essencial | Dependência |
|---|---|---|---|
| T1 | Saneamento documental | Checklist da seção 1 | — |
| T2 | Identidade visual | Ícones/nome/identificador finais (hoje: placeholder do spike #189) | T1 |
| T3 | Q7 — Backup sai de aba | Remover aba Backup (`TabId`), footer condicional e `BackupPage` como rota; backup vira modal/popover global na toolbar; **reescrever `BackupPage.test.tsx` (~700 linhas) como testes de modal** (decisão §12) | T1 |
| T4 | Reset granular | Seção 4 + ADR-0022 | T3 (toolbar/modal) |
| T5 | Q9 — `CommandRegistry` mínimo | Ação + atalho padrão + detecção de conflito; sem remapeamento persistido, sem paleta de comandos; regras de ergonomia (foco em input/textarea, IME, `Esc` em modais, sem atalhos globais do SO) | T1 |
| T6 | Painel de dados/diagnóstico | Expor `APP_VERSION` / `DATABASE_SCHEMA_VERSION` / `BACKUP_SCHEMA_VERSION` via `RuntimeInfoPort` já existente; sem números hardcoded | T1 |
| T7 | Navegação revisada + docs | Navegação principal sem Backup como destino; docs de instalação e backup | T3, T5 |
| T8 | `.deb` + validação humana | Build empacotado + checklist de aceite da fase executado pelo mantenedor | T2–T7 |

## 4. Reset granular (seção própria da spec; ADR-0022 anexo)

### 4.1. Modelo de escopos

O modal de Reset (toolbar, herdeiro do corredor da Q7) oferece dois níveis:

- **Geral:** todas as entidades — as 5 tabelas, **incluindo `toolboxNotes`** —
  devolvendo o app ao estado de fábrica. Sem exceção silenciosa.
- **Grupos de entidade** (o nível "seções"): recortes por domínio, exibidos no
  modal independente de aba:
  - **Envelopes** (com seus vínculos de planejamento);
  - **Categorias de Receita** (com vínculos);
  - **Planejamento por Período**;
  - **Movimentações** (todas as Movimentações; efeito colateral documentado:
    cada **Fonte de Saldo** volta ao **Saldo Inicial**, pois Saldo Atual =
    Saldo Inicial + efeito líquido das Movimentações).

**Regras confirmadas:**
- **Fontes de Saldo só no Reset Geral** — carregam saldo real, não são plano.
- **Dashboard não aparece no modal** — é derivado (no-op); ausente, não
  desabilitado, para não confundir.
- Backup JSON v2 permanece contrato universal: após qualquer Reset, importar o
  backup repõe o estado integral.

### 4.2. Interação e salvaguardas (confirmadas)

1. **Prévia de impacto:** antes de qualquer confirmação, contagens por entidade
   do escopo escolhido (padrão já usado pela Exclusão permanente).
2. **Confirmação em dois passos:** passo 1 = seleção do escopo + prévia;
   passo 2 = botão destrutivo explícito e distinto. **Sem digitação de frase.**
3. **Atalho de backup antes:** botão sugerindo exportar backup (via
   `BackupFilePort`); **sugerido, não obrigatório**.
4. Estados de busy e de erro operacional explícitos — falha nunca vira sucesso
   falso (precedente #202/#203).

### 4.3. Fronteira técnica (confirmadas)

- **Wipe dedicado com transação própria** na camada de aplicação/infra —
  **não** é composição de `DeletionService.purge` por entidade (as validações
  de segundo passo item a item não fazem sentido em escopo massivo).
  Precedente transacional: `DexieBackupRepository.importAll`.
- **ADR-0008 permanece intacto** para exclusão individual (item a item, já
  arquivado, em cascata).
- Zero regra financeira em Rust; zero `window.__TAURI__`/`@tauri-apps/*` fora
  do composition root — a guarda de fronteira (#187/#196) continua valendo.
- O Reset é operação do domínio de aplicação: funciona idêntico em web e Tauri
  (não é feature de desktop), o que permite testá-la 100% na suíte web.

### 4.4. Critérios de aceite do T4 (Reset)

- [ ] Modal acessível pela toolbar; sem rota/aba própria.
- [ ] Escopo Geral apaga as 5 tabelas, incluindo `toolboxNotes`.
- [ ] Grupos de entidade conforme §4.1 (sem Fontes de Saldo; sem Dashboard).
- [ ] Prévia de impacto com contagens antes do passo 2.
- [ ] Dois passos explícitos; segundo passo é botão destrutivo distinto.
- [ ] Atalho de exportação de backup antes (não bloqueante).
- [ ] Operação atômica: falha no meio não deixa estado parcial (transação única).
- [ ] Falha apresentada como erro operacional; sem sucesso falso.
- [ ] Guarda de fronteira verde (zero Tauri fora do composition root).
- [ ] Após Reset Geral, import de backup v2 repõe o estado integral.
- [ ] Suíte web cobre o fluxo inteiro (feature multi-runtime).

### 4.5. Ponto aberto a resolver na spec final

- **Dependências entre grupos:** apagar **Envelopes** com Movimentações
  vigentes — bloquear o grupo, apagar em cascata (com contagens na prévia) ou
  exigir grupo Movimentações vazio primeiro? _Recomendação do rascunho:_
  cascata com contagens explícitas na prévia, coerente com o espírito da
  Exclusão permanente (ADR-0008/0009).

## 5. Encaminhados (permanecem fora, prontos para spec futura)

### Fase 4 — matriz WebKitGTK (anotada, não corrigida)

Fontes: `002-divergencias-webkitgtk-desktop.md`, #190, #202.

1. `<select>` nativo — fundo marrom no modo escuro (ignora `dark:bg-[#1E293B]`).
2. `<select>` nativo — altura/padding maiores que na web (claro e escuro).
3. Candidato de correção: `appearance: none` + seta em CSS.
4. Ausência de ícone de calendário no campo de data.
5. Checkbox azul escuro no Dashboard.
6. Diferenças de fontes.
7. Diferenças de scroll.
8. **Re-teste nomeado: "modo compacto no Tauri × navegador em 1280×720"** —
   pelo critério OR (`largura < 1872px OU altura ≤ 720px`) o modo compacto
   deveria estar ativo em 1280 de largura. ⚠️ A janela abre **maximizada** por
   padrão desde #202: o re-teste deve **redimensionar manualmente** para
   1280×720 (ou desmaximizar), senão o critério de altura pode mascarar o
   resultado esperado da largura.

Também na Fase 4 (bloqueadas até lá): testes KDE/Wayland + XFCE, Windows e
macOS, assinatura/notarização (Authenticode / Developer ID), pipeline de
release, updater — este último condicionado a assinatura e publicação estáveis
(Q12, ADR-0021).

### Fases 5 e 6 — bloqueadas

- **Fase 5 (Investimentos → Cartões):** exige ADR próprio por subdomínio;
  Cartões exige `UnitOfWork` implementado antes (Q14/Q15). Nenhum ticket agora.
- **Fase 6 (SQLite):** condicionada a evidências concretas (Q1, ADR-0017);
  sem gatilho registrado, permanecer com Dexie é a decisão correta.

## 6. Critérios de aceite da Fase 3 (consolidado)

Todos demonstrados em um build `.deb` empacotado (evolução da proposta §16):

- [ ] Identidade visual final (ícone/nome no lançador).
- [ ] Backup é ação de utilidade na toolbar (modal/popover), não aba.
- [ ] `CommandRegistry` com atalhos padrão e detecção de conflito.
- [ ] Painel de diagnóstico exibe as três versões sem drift da fonte única.
- [ ] Reset granular atende a todos os critérios da seção 4.4.
- [ ] Fluxos diários funcionam sem terminal; dados persistem entre sessões.
- [ ] Backup/restauração confiáveis (comportamento #202 preservado).
- [ ] Suíte e CI permanecem verdes; guarda de fronteira verde.
- [ ] Checklist executado pelo mantenedor (T8) e registrado na issue da spec.

---

## Anexo A — ADR-0022 (rascunho; registrar em `docs/adr/` quando a spec abrir)

# 22. Reset granular por escopo — wipe dedicado em transação, distinto da Exclusão permanente

## Status

Proposto (rascunho no documento da Fase 3; não registrado ainda)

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
- **Execução:** caso de uso em `application` + wipe transacional único em
  `infra` (precedente `importAll`), funcionando idêntico em web e Tauri — não é
  feature de desktop; zero regra em Rust; zero Tauri fora do composition root.
- **Salvaguardas de UI:** prévia de impacto com contagens por entidade antes da
  confirmação; confirmação em dois passos; atalho (não bloqueante) para exportar
  backup via `BackupFilePort` antes.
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

- Nova operação destrutiva de escopo massivo → o custo de "mudar de ideia" é
  alto para o usuário final (dados apagados), o que justifica as salvaguardas
  obrigatórias (prévia + dois passos) como parte do ADR, não detalhe de UI.
- Backup JSON v2 continua o caminho de recuperação universal: após qualquer
  Reset, importar o backup repõe o estado integral.
- O ponto de dependências entre grupos (apagar Envelopes com Movimentações
  vigentes) fica na spec da Fase 3, com recomendação de cascata com contagens.
