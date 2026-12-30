# 18. `BackupFilePort` com `completed`/`cancelled`/erro explícitos; no desktop, plugin `dialog` + comando Rust próprio

## Status

Proposto → **Aprovado** — **decisão registrada** na Fase 0 (ticket #186);
**implementação é da Fase 2** (fora do escopo do spike).

Fonte: observação 002, §3 (decisões Q3 + Q11) e tabela §11 (tema
ADR-0018).

## Contexto

Hoje o download de backup é injetado **na borda da UI**: `DownloadFn` em
`BackupRestoreModal.tsx`, com default `downloadTextFile` (`src/ui/download.ts`
— `showSaveFilePicker` com fallback de anchor), `DownloadCancelledError`
via `AbortError` do picker e retorno `'picker' | 'anchor'`
(comportamento atual preservado pelos PRs #183/#184). O problema:
condicionais de plataforma na UI e um cancelamento que, no fallback de
anchor, **não é detectável** de forma honesta. No desktop, o Tauri
exige decidir como a UI alcança o filesystem sem dar capability `fs` ao
WebView (ADR 0020).

## Decisão

Mover a fronteira de arquivos **da UI para `infra`**, com o contrato em
`application`:

- **`BackupFilePort`** distingue explicitamente três resultados:
  `completed` (com valor), `cancelled` e **erro operacional separado** —
  falha de leitura/escrita **nunca** é reportada como cancelamento.
- **`BrowserBackupFileAdapter`** encapsula o comportamento atual
  (`showSaveFilePicker` + fallback de anchor). Onde o navegador não
  fornece confirmação confiável (fallback de anchor), o adaptador
  **permanece honesto**: não infere cancelamento que não pode detectar
  — comportamento observável de hoje, inalterado.
- **`TauriBackupFileAdapter`** usa o plugin `dialog` para escolher o
  caminho e um **comando Rust próprio** (opção b) para a
  leitura/escrita, com **validação de caminho e conteúdo no Rust**. O
  `null` retornado pelo diálogo nativo chega ao caso de uso como
  `cancelled`, **sem inferência por evento de download**.
- Racional da opção (b): elimina a capability `fs` do WebView
  (`default.json` fica sem permissão de filesystem), mantém a lista de
  permissões mínima (ADR 0020) e move a validação para o backend
  nativo. O plugin `fs` pode ser **reavaliado depois, apenas com caso
  de uso real**.

## Alternativas consideradas

1. **Plugin `fs` do Tauri com scope restrito** (leitura/escrita direto
  no WebView) — descartada no MVP: amplia a superfície de permissões
  por um caminho que um comando Rust próprio atende melhor; reavaliação
  possível com caso de uso concreto.
2. **Manter a fronteira na UI** (`DownloadFn` no componente,
  condicionais de plataforma espalhadas) — descartada: a camada errada
  para a decisão; a UI não deve escolher mecanismo de arquivo.
3. **Inferir cancelamento por ausência de evento de download** —
  descartada: confunde "nada aconteceu" com "o usuário cancelou"; o
  contrato exige `cancelled` explícito.
4. **Comando Rust genérico de "executar arquivo"** — descartada: o
  comando é específico de backup (leitura/escrita de texto validado),
  nunca executa conteúdo importado como código.

## Consequências / riscos

- A migração para o port **não muda o comportamento observável no
  navegador** — muda a camada onde o download vive (de `ui` para
  `infra`, injetado no `BackupService`).
- A validação de caminho/conteúdo fica no Rust: o WebView nunca recebe
  uma capability `fs`; `default.json` permanece sem permissão de
  filesystem (coerente com ADR 0020).
- O contrato do port é exercitado pelos **mesmos testes de contrato**
  dos adaptadores web e Tauri (cancelamento e falha incluídos), sem
  tocar na invariante de restauração atômica (observação 002, §5).
- A implementação da `TauriBackupFileAdapter` depende da validação da
  decisão contra a **API real do plugin `dialog`** (comportamento do
  `null`) — critério de bloqueio da Fase 2 (observação 002, §10).
- Risco: se o plugin `dialog` mudar de semântica entre versões do Tauri,
  o adaptador deve ser atualizado, não o contrato.

## Condição de reavaliação

Reabre o mecanismo desktop quando um caso de uso real justificar o
plugin `fs` (ex.: fluxos que exijam listagem/existência de
diretórios além de backup) — com revisão das capabilities (ADR 0020).
Reabre também se o comportamento real do `null` no plugin `dialog`
divergir do pressuposto da decisão (bloqueio registrado na Fase 2).
