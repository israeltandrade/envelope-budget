# 20. Capabilities mínimas e scopes restritos (sem `fs` no WebView)

## Status

Proposto → **Aprovado** — decisão registrada na Fase 0 (ticket #186);
aplicada desde o spike (Fase 1).

Fonte: observação 002, §3 (decisão Q11 — racional da opção b: elimina a
capability `fs` do WebView, `default.json` sem permissão de
filesystem) e §2 (escopo do spike: sem plugin de diálogo no spike);
tabela §11 (tema ADR-0020).

## Contexto

O Tauri 2 controla, por **capabilities** (`src-tauri/capabilities/`),
quais comandos e plugins cada janela/WebView pode chamar. O fluxo de
backup do desktop exige acesso a arquivos (diálogo + leitura/escrita
validada no Rust, ADR 0018). A pergunta é **quanta** permissão de
filesystem, se alguma, o WebView recebe — e o princípio é que a
superfície de ataque comece **mínima** e só cresça com caso de uso
real.

## Decisão

- **Começar com a menor lista possível de permissions**: o `default.json`
  do spike **não tem plugin de filesystem** nem de diálogo — o acesso a
  arquivos do desktop é exercido **somente** pelo comando Rust próprio
  (ADR 0018), que valida caminho e conteúdo no backend; o WebView
  permanece sem capability `fs`.
- **Scopes restritos** quando alguma permissão de caminho for
  concedida (ex.: um diretório específico de backup): nunca acesso
  amplo a `$HOME` sem necessidade comprovada; separar permissões de
  leitura e escrita; revisar as capabilities **sempre** que um plugin
  novo for adicionado.
- **O backend é a fronteira de segurança**: a UI nunca é fronteira de
  segurança suficiente — caminhos e conteúdo vindos do diálogo são
  validados no Rust; nome de arquivo, extensão ou MIME type não
  servem de validação de conteúdo; dados importados nunca são
  executados como código.
- **CSP restritiva e operação offline**: sem scripts de CDN/código
  remoto; o essencial financeiro funciona sem conexão e nenhum recurso
  externo pode impedir a abertura, consulta ou edição dos dados locais
  (Proposta §10.4).

## Alternativas consideradas

1. **Plugin `fs` com scope amplo (`$HOME` ou disco inteiro)** —
  descartada: superfície de ataque desnecessariamente grande; um
  comando Rust específico de backup atende o caso de uso com validação
  nativa.
2. **Plugin `fs` com scope "apenas backups" já no spike** —
  descartada: o próprio mecanismo de backup (ADR 0018) elimina a
  necessidade; o spike registra a decisão **sem implementá-la**, e a
  permissão só entra na Fase 2 com o caso de uso concreto.
3. **Delegar a validação de arquivos à UI** — descartada: a UI é
  fronteira de apresentação; validar no Rust mantém a confiança mesmo
  se a UI regredir.

## Consequências / riscos

- O WebView do spike tem a menor superfície de permissões possível:
  janela + IPC mínimo; o teste-guarda de fronteira (ADR 0016/Seam 2 da
  spec #185) cobre o lado TypeScript; as capabilities cobrem o lado
  WebView.
- Toda nova permissão exige **justificativa registrada** (caso de uso)
  e revisão da lista completa — a política é verificável no
  `default.json` e revisável em PR.
- Risco: fluxos futuros (ex.: exportação CSV direta para pasta do
  usuário) podem tentar puxar uma capability `fs` — a resposta
  padrão é avaliar primeiro se um comando Rust atende, antes de
  ampliar a superfície do WebView.

## Condição de reavaliação

Reabre a cada **plugin novo** (revisão obrigatória das capabilities)
e quando um caso de uso concreto exigir permissão de filesystem no
WebView — a revisão compara sempre "comando Rust + validação nativa"
com "capability `fs` com scope" e exige justificativa registrada. A
política de **mínimo** só muda por ADR novo; até então, `default.json`
permanece sem permissão de filesystem.
