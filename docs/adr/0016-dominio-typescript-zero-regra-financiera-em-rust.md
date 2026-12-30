# 16. Domínio permanece em TypeScript; zero regra financeira em Rust

## Status

Proposto → **Aprovado** — decisão registrada na Fase 0 (ticket #186).

Fonte: observação 002, §4 (decisão Q4 — composition root e fronteira de
camadas) e tabela §11 (tema ADR-0016).

## Contexto

O backend Rust do Tauri é deliberadamente mínimo (ADR 0015), mas nada
impediria, por costume ou por pressão de "integração nativa", que regras
financeiras migrassem para `src-tauri`. A base documental
(`docs/arquitetura-tauri-proposta.md`, §4.2/§10.1) já proíbe que
`src-tauri` conheça "regras financeiras duplicadas já implementadas em
TypeScript". O ADR 0002 (núcleo de cálculo puro em TypeScript) é a
âncora: toda a lógica de saldo, envelopes, faturas e movimentações é
testada em TS e não pode ter duas fontes de verdade.

## Decisão

- **Domínio e aplicação permanecem 100% em TypeScript.** `src-tauri`
  está limitado a: ciclo de vida da janela, registro de plugins,
  configuração, comando de arquivo de backup (Fase 2, ADR 0018) e
  runtime info. **Zero regra financeira em Rust** — saldos, envelopes,
  cartões/faturas, investimentos, validação de movimentações e
  serialização de domínio não são (re)implementados em Rust.
- **Fronteira de importação**: zero `window.__TAURI__` e zero
  `@tauri-apps/*` em `domain`, `application` e componentes comuns de `ui`.
  No estado atual do spike, a regra é **zero ocorrências em todo o
  frontend**; quando o runtime Tauri existir (Fase 2), **somente o
  composition root** (`src/app/bootstrap.ts`, com
  `createWebRuntime()`/`createTauriRuntime()` e o detector de ambiente
  confinado a ele) pode conhecer Tauri.
- A escolha do runtime ocorre **uma única vez** na composição;
  nenhum serviço ou componente faz verificação de plataforma espalhada
  (proibido o `if (window.__TAURI__)` dentro de serviços financeiros).

## Alternativas consideradas

1. **Portar parte do domínio para Rust/WASM** ("aproveitar o Tauri") —
  descartada: duplicaria a fonte de verdade das regras financeiras,
  violaria o ADR 0002 (núcleo puro TS testável em isolamento) e exigiria
  manter duas lógicas; sem justificativa de performance mensurável.
2. **Permitir `window.__TAURI__` pontual em serviços/camadas internas** —
  descartada: o detector de ambiente fora do composition root espalha
  dependência de plataforma pelo núcleo e impede a injeção limpa de
  adaptadores (runtimes web/tauri separados da Fase 2).
3. **Congelar apenas por convenção, sem teste-guarda** — descartada: a
  fronteira erode silenciosamente na Fase 2; a spec #185 exige um
  teste-guarda que varre os fontes do frontend e falha se API Tauri
  aparecer fora da camada permitida (Seam 2).

## Consequências / riscos

- O teste-guarda de fronteira (Seam 2 da spec #185) é obrigatório a
  partir do spike e evolui com a regra: zero ocorrências agora → "só no
  composition root" na Fase 2.
- O backend Rust permanece auditável e pequeno: janela, plugins,
  comando de arquivo, runtime info — nada de lógica de negócio.
- A suíte de testes existente deve continuar passando **sem
  modificação** — prova objetiva de que o núcleo não foi contaminado.
- Risco aceito: qualquer futuro "atalho" de regra em Rust exige ADR
  próprio e justificativa mensurável (mesmo critério do ADR 0017).

## Condição de reavaliação

Reabre **somente** se aparecer evidência mensurável de que uma regra
financeira específica não é viável em TS dentro do WebView (ex.:
gargalo de performance comprovado em volume real) — nunca por
preferência de stack ou "padrão Tauri". Qualquer reavaliação é feita em
ADR novo, sem mexer no ADR 0002 até ser formalmente substituído.
