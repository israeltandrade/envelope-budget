---
title: "Spec — Fase 3: MVP desktop (desktop Tauri 2 — Linux `.deb`)"
project: "envelope-budget"
date: "2027-01-01"
status: "Aprovada — pronta para decomposição em tickets (@to-tickets). T1 (saneamento documental) é pré-requisito obrigatório de merge antes da execução dos demais tickets."
base: "docs/arquitetura-tauri-proposta.md (§11, §15, §16); decisões Q1–Q15 (002-decisoes-transicao-desktop-tauri.md); #185; #197; encerramento #202/#203; GLOSSARY.md (Reset × Exclusão permanente)"
language: "pt-BR"
---

# Spec — Fase 3: MVP desktop

## Problem Statement

O usuário que instala o app desktop ainda recebe uma **janela de teste**, não um
produto: ícone e nome são placeholders, o **Backup** ocupa uma aba inteira de
navegação como se fosse um destino (quando é uma ação de utilidade), não existe
atalho de teclado com registro central, não há como saber qual versão do app/banco
de backup está rodando, e **não existe forma de zerar o aplicativo** — quem criou
dados de teste ou quer recomeçar precisa apagar item por item (via **Exclusão
permanente**, que exige arquivar antes) ou manipular arquivos por fora.

No repositório, o estado pós-Fase 2 (#203) cita ADRs 0016/0018/0020 em comentários
de código que **não existem na `main`** — os ADRs 0015–0021, a proposta
arquitetural e o registro de decisões Q1–Q15 vivem só em branches de spike. Essa
contradição documental é o pré-requisito de todo o resto.

## Solution

- **Saneamento documental (T1, pré-requisito obrigatório de merge):** portar
  ADRs 0015–0021, a proposta arquitetural e as decisões da transição para a
  `main`, com 4 emendas de reconciliação — eliminando a contradição de
  referências antes que qualquer ticket de execução comece.
- **Produto desktop:** identidade visual final; **Backup vira modal/popover
  global na toolbar** (sai da navegação); **Reset granular** na toolbar —
  **Geral** (estado de fábrica, incluindo Notas da Toolbox) ou **grupos de
  entidade** (Envelopes, Categorias de Receita, Planejamento por Período,
  Movimentações), com **cascata e contagem explícita por entidade** na prévia,
  confirmação em dois passos e atalho de backup antes (não bloqueante);
  `CommandRegistry` mínimo com atalhos padrão; painel de diagnóstico exibindo
  o triplo versionamento (`APP_VERSION` / `DATABASE_SCHEMA_VERSION` /
  `BACKUP_SCHEMA_VERSION`); navegação revisada; docs de instalação/backup;
  `.deb` validado pelo mantenedor.
- **Plataforma: só Linux `.deb`.** Windows e macOS (builds, assinatura,
  notarização, updater, canais) permanecem na **Fase 4** (conforme #185).

## User Stories

1. Como mantenedor, quero os ADRs 0015–0021, a proposta arquitetural e as
   decisões Q1–Q15 versionados na `main`, para que qualquer agente implemente
   a Fase 3 sem reabrir decisões já tomadas.
2. Como mantenedor, quero que as citações de ADR nos comentários de
   `src-tauri/` e `src/runtime/` resolvam para arquivos existentes na `main`,
   para que a documentação e o código contem a mesma história.
3. Como mantenedor, quero as emendas de reconciliação (Windows/macOS → Fase 4;
   diálogo nativo registrado como realizado na Fase 2; front-matter; errata
   apontando #203), para que os documentos portados não re-importem
   contradições conhecidas.
4. Como usuário desktop, quero o app com ícone, nome e identificador finais no
   lançador do sistema, para que eu o reconheça como aplicativo instalado e
   não como teste.
5. Como usuário, quero o Backup como ação de utilidade na toolbar (modal/
   popover global), para que exportar/restaurar não exija navegar até uma aba.
6. Como usuário, quero que a aba Backup deixe de existir na navegação
   principal, para que o app tenha um destino de navegação por conteúdo
   (Planejamento, Movimentações, Dashboard) e não por utilidade.
7. Como usuário, quero exportar e restaurar meu **Backup** exatamente como
   hoje (destino visível, cancelamento honesto, erro operacional distinto),
   para que a mudança de aba para modal não degrade o comportamento validado
   na Fase 2 (#202).
8. Como usuário, quero um **Reset Geral** que devolva o app ao estado de
   fábrica — todas as entidades, incluindo as Notas da Toolbox —, para que eu
   recomece do zero com um único gesto, sem exceção silenciosa.
9. Como usuário, quero que o Reset Geral seja precedido de uma **prévia de
   impacto** com contagens por entidade, para que eu saiba exatamente o que
   será apagado antes de confirmar.
10. Como usuário, quero que o Reset exija **dois passos explícitos** (seleção
    do escopo + botão destrutivo distinto), para que nenhum clique acidental
    apague meus dados.
11. Como usuário, quero um **atalho para exportar backup antes do Reset**
    (sugestão, não bloqueio), para que eu tenha caminho de volta sem fricção.
12. Como usuário, quero zerar somente os **Envelopes** (e seus vínculos), para
    que eu refaça meu planejamento de gastos sem perder Movimentações ou
    Fontes de Saldo.
13. Como usuário, quero zerar somente as **Categorias de Receita** (e vínculos),
    para que eu reestruture minhas fontes de renda mantendo o resto.
14. Como usuário, quero zerar somente o **Planejamento por Período**, para que
    eu reinicie os valores previstos sem perder Envelopes nem histórico.
15. Como usuário, quero zerar somente as **Movimentações**, para que eu limpe
    o realizado de teste e volte a trabalhar com os **Saldos Iniciais** das
    Fontes de Saldo.
16. Como usuário, quero que a prévia do Reset mostre a contagem de cada
    entidade afetada **direta e em cascata** (ex.: zerar Envelopes contando as
    Movimentações dependentes), para que o efeito em cadeia nunca me surpreenda.
17. Como usuário, quero que o Reset **nunca** ofereça zerar **Fontes de Saldo**
    fora do Reset Geral, para que meu dinheiro custodiado (saldo real) não seja
    confundido com o plano.
18. Como usuário, quero que o **Dashboard** não apareça como opção de Reset,
    para que a interface não sugira que uma visão derivada tem dado próprio.
19. Como usuário, quero que um Reset interrompido por falha não deixe a base
    em estado parcial, para que eu nunca fique com metade dos dados apagados.
20. Como usuário, quero que uma falha de Reset apareça como **erro
    operacional** explícito, para que eu nunca confunda falha com sucesso ou
    cancelamento (mesma honestidade do #202).
21. Como usuário, quero que o Reset funcione **idêntico na web e no desktop**,
    para que o comportamento não dependa do runtime.
22. Como usuário, quero que, após qualquer Reset, importar meu Backup v2 repita
    o estado integral anterior, para que o backup JSON continue sendo contrato
    universal de recuperação.
23. Como usuário, quero atalhos de teclado padrão para as ações principais,
    para que eu opere o app sem depender do mouse.
24. Como usuário, quero que os atalhos respeitem a ergonomia definida (foco em
    input/textarea, IME, `Esc` em modais, sem atalhos globais do SO), para que
    digitar não dispare ações por acidente.
25. Como usuário, quero que conflitos de atalho sejam detectados no registro
    central, para que duas ações nunca disputem a mesma tecla.
26. Como usuário, quero um painel de diagnóstico/dados com as três versões
    (`APP_VERSION`, `DATABASE_SCHEMA_VERSION`, `BACKUP_SCHEMA_VERSION`),
    para que eu reporte problemas e valide backups com informação precisa.
27. Como mantenedor, quero que as versões exibidas venham do `RuntimeInfoPort`
    existente (fonte única, sanity check contra o manifesto nativo), para que
    não surjam números hardcoded com drift.
28. Como usuário, quero uma navegação principal revisada (sem Backup como
    destino), para que a hierarquia da interface reflita conteúdo, não
    ferramentas.
29. Como usuário novo, quero documentação de instalação do `.deb` e de
    backup/restauração, para que eu consiga instalar e migrar sem ajuda.
30. Como mantenedor, quero um `.deb` empacotado com todos os critérios da fase,
    para que a validação humana (checklist final) seja executada sobre o
    produto real, não sobre o spike.
31. Como mantenedor, quero que a validação do `.deb` inclua o re-teste nomeado
    **"modo compacto no Tauri × navegador em 1280×720"** com **redimensionamento
    manual** da janela (ela abre maximizada por padrão desde a #202), para que
    eu isole divergência de WebView × bug de produto antes da Fase 4.

## Implementation Decisions

**Pré-requisito obrigatório — T1 (saneamento documental):**
- PR dedicado de docs apenas, cherry-pick de `8cea965` (proposta + decisões) e
  `2c3e4a5` (ADRs 0015–0021) a partir de `origin/t4/build-deb`; **o merge do T1
  precede a abertura/execução de T2–T8**.
- Emendas de reconciliação: (i) proposta §15 — "Build inicial Windows e macOS"
  sai da Fase 3 e entra na Fase 4; (ii) proposta §15 — "diálogo nativo em
  protótipo" sai da Fase 1 (realizado de fato na Fase 2, ticket #201) com nota
  de realização; (iii) front-matter de status atualizado; (iv) errata no topo
  da proposta apontando o estado real pós-#203 (`BackupFilePort`, exportação
  transacional, triplo versionamento, `RuntimeInfoPort`, janela maximizada).
- Verificações: `docs/adr/` contém 0001–0021 sem colisão de numeração; as
  citações de ADR-0016/0018/0020 no código resolvem na `main`; nenhum arquivo
  de código tocado.

**Plataforma e escopo:**
- Fase 3 = Linux `.deb` apenas. Builds, assinatura/notarização, updater e
  canais de Windows/macOS são Fase 4 (ADR-0021, #185).
- Nenhuma tabela nova, nenhuma migração de schema — o Reset opera sobre as 5
  tabelas existentes; `DATABASE_SCHEMA_VERSION = 4` intocado.

**Q7 — Backup de aba para modal/toolbar:**
- Remover a aba Backup (`TabId`), o footer condicional e a página como rota;
  backup vira modal/popover global na toolbar. A borda de entrega continua o
  `BackupFilePort` (#203) — nenhum comportamento de export/import muda.
- A suíte de testes da página (~700 linhas) é **reescrita como testes de
  modal/popover**; o acesso só é movido após varredura confirmar que nenhuma
  rota/teste depende da página (decisão §12 do registro de decisões).

**Reset granular (decisões confirmadas; ADR-0022):**
- **Escopos:** Geral (5 tabelas, incluindo `toolboxNotes`, estado de fábrica
  sem exceção) e grupos de entidade: Envelopes, Categorias de Receita,
  Planejamento por Período, Movimentações.
- **Cascata com contagem explícita por entidade (decide §4.5):** apagar um
  grupo apaga em cascata os dados dependentes (ex.: Envelopes levam as
  Movimentações que dependem deles); a prévia de impacto exibe a contagem de
  cada entidade, direta e em cascata, antes do passo 2. Sem bloqueio de grupo
  e sem pré-requisito de esvaziar outro grupo primeiro.
- **Fronteiras duras:** Fontes de Saldo só no Reset Geral (carregam saldo real);
  Dashboard ausente do modal (derivado/no-op); `toolboxNotes` só no Geral.
- **Salvaguardas:** prévia de impacto → dois passos (segundo passo é botão
  destrutivo distinto; **sem digitação de frase**); atalho de exportação de
  backup via `BackupFilePort` sugerido, não bloqueante.
- **Execução:** caso de uso em `application` + **wipe dedicado com transação
  única em `infra`** (precedente: `importAll`), **não** composição de purgas
  individuais — as validações por item da **Exclusão permanente** (ADR-0008)
  não escalam para escopo massivo e esse ADR permanece intacto. Zero regra em
  Rust; zero Tauri fora do composition root (guarda de fronteira vigente).
  Operação multi-runtime: idêntica em web e Tauri, testável 100% na suíte web.
- **Contraste canônico (GLOSSARY.md):** **Reset** (escopo massivo, sem
  arquivamento prévio, dois passos) ≠ **Exclusão permanente** (item a item, já
  arquivado, em cascata). Evitar "purga", "limpeza", "wipe", "formatação".
- **ADR-0022 aprovado** (Anexo A) — registrar como `docs/adr/0022-…` durante a
  execução do ticket do Reset (o T1 já terá portado 0015–0021, sem colisão).

**Q9 — `CommandRegistry` mínimo:**
- Registro central com ação + atalho padrão + detecção básica de conflito.
  Sem remapeamento persistido e sem paleta de comandos. Regras de ergonomia
  (foco em input/textarea, IME, `Esc` em modais, sem atalhos globais do SO no
  MVP) são requisitos desta spec.

**Painel de dados/diagnóstico:**
- Expor `APP_VERSION` / `DATABASE_SCHEMA_VERSION` / `BACKUP_SCHEMA_VERSION`
  via `RuntimeInfoPort` já existente (fonte única + sanity check contra o
  manifesto nativo, decisão D3 da Fase 2). Pendência nomeada pelo critério de
  aceite da #202 ("sem painel de UI (Fase 3)"). Sem números hardcoded.

**Navegação e docs:**
- Navegação principal revisada sem Backup como destino; docs de instalação do
  `.deb` (dependências do WebKitGTK como pré-requisito documentado) e de
  backup/restauração/migração.

**Validação final (`.deb`):**
- Checklist de aceite da fase executado pelo mantenedor sobre o build
  empacotado, **incluindo o re-teste nomeado "modo compacto no Tauri ×
  navegador em 1280×720" com redimensionamento manual** (a janela abre
  maximizada por padrão desde a #202 — sem desmaximizar, o critério de altura
  mascara o da largura). Resultado: se for bug de produto (CSS nosso),
  correção entra na Fase 3; se for divergência do WebKitGTK, anota na matriz
  da Fase 4.

## Testing Decisions

**Seams (confirmadas com o mantenedor; ideal = nenhuma seam nova):**
1. **Caso de uso de Reset em `application`** — a seam mais alta do comportamento
   novo: escopos, contagens diretas/cascata, atomicidade e erros operacionais
   testados aqui, na suíte web (a feature é multi-runtime).
2. **Modais de Backup e de Reset na UI** — reutilizam o padrão de teste de
   modal/popover já estabelecido no repo; testam comportamento externo (o que
   o usuário vê e clica), não estrutura interna.
3. **Repositório/wipe transacional em `infra`** — compartilha o padrão de teste
   de contrato dos repositórios Dexie (mesmo padrão de `importAll`).

Nenhuma seam nova além do caso de uso de Reset; os modais e o port de arquivos
já têm seus corredores estabelecidos.

**O que é um bom teste:** comportamento observável — contagens exibidas na
prévia, estado da base após Reset (completo, em cascata, ou intocado em falha),
distinção erro × cancelamento × sucesso, atalhos registrados e conflitos
detectados, versões expostas sem drift. Não testar detalhes internos do wipe
nem estrutura de componentes.

**Prior art:** testes do serviço de exclusão (prévias, segundo passo, itens
desaparecidos), testes de contrato do schema de backup (`ROOT_KEYS`, campos por
entidade), guarda de fronteira Tauri (varredura estática), testes de modal de
backup/restauração.

**Guardas contínuas:** guarda de fronteira verde (zero `@tauri-apps/*` fora do
composition root; zero `__TAURI__`), verificação de bundle web sem Tauri, CI
verde em cada ticket.

## Out of Scope

- **Windows/macOS:** builds, assinatura (Authenticode / Developer ID),
  notarização, updater, canais de distribuição, CI multiplataforma — **Fase 4**.
- **Matriz WebKitGTK cosmética** (os 8 itens anotados: selects, ícone de
  calendário, checkbox do Dashboard, fontes, scroll) — **Fase 4**, "anotar,
  não corrigir". Exceção diagnóstica: o re-teste 1280×720 sobe para o ticket
  de validação desta fase; a correção, se for divergência de WebView, segue
  Fase 4.
- **Fase 5 (bloqueada):** Investimentos e Cartões — exigem ADR próprio;
  Cartões exige `UnitOfWork` implementado antes.
- **Fase 6 (bloqueada):** SQLite — condicionado a evidências concretas;
  permanecer com Dexie é a decisão correta sem gatilho registrado.
- Remapeamento persistido de atalhos e paleta de comandos (pós-`CommandRegistry`
  mínimo).
- AppImage, MSI/NSIS, DMG, WinGet; novas tabelas ou migrações de schema;
  sincronização/backend (ADR-0001 local-first).

## Further Notes

- **Sequência de entrega T1–T8** (a formalizar em tickets pelo @to-tickets):
  T1 saneamento → T2 identidade visual → T3 backup modal (Q7) → T4 Reset
  granular + registro do ADR-0022 → T5 `CommandRegistry` (Q9) → T6 painel de
  diagnóstico → T7 navegação + docs → T8 `.deb` + validação humana. Edges
  duras: T4 bloqueado por T3 (toolbar/modal); T1 bloqueia T2–T7; T8 por
  último, execução humana.
- Este documento substitui o rascunho homônimo (histórico no git); o
  saneamento do T1 é a única coisa que a `main` precisa antes da execução.
- Critérios de aceite consolidados da fase: identidade final no lançador;
  backup como ação de utilidade; atalhos com detecção de conflito; painel de
  versões sem drift; Reset granular atendendo integralmente à seção de Reset;
  fluxos diários sem terminal; backup/restauração do comportamento #202
  preservado; suíte/CI/guarda de fronteira verdes; checklist humano registrado
  na issue da spec.

---

## Anexo A — ADR-0022 (aprovado; registrar em `docs/adr/` durante o ticket do Reset)

# 22. Reset granular por escopo — wipe dedicado em transação, distinto da Exclusão permanente

## Status

Aprovado — a registrar como `docs/adr/0022-reset-granular-por-escopo.md` na
execução do T4 (o T1 já terá portado 0015–0021, sem colisão de numeração).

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
