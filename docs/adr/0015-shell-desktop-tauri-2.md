# 15. Shell desktop Tauri 2 (por que não Electron)

## Status

Proposto → **Aprovado** — decisão registrada na Fase 0 (ticket #186);
implementação no spike da Fase 1 (spec #185).

Fonte: observação 002, §2 (ordem de validação de plataformas e escopo do
spike) e tabela §11 (tema ADR-0015, decisão de origem na Proposta §3 —
"Por que Tauri 2").

## Contexto

O Envelope Budget hoje só roda como aba de navegador alimentada por
`npm run dev` ou build servido pelo Vite: o usuário precisa de Node.js,
terminal e uma aba solta — sem janela própria, ícone no lançador ou
identidade de aplicativo (spec #185). O ADR 0001 registrou o "desktop app
via Tauri" como adiado no escopo do MVP web; este ADR formaliza a
transição e congela a escolha do shell.

## Decisão

O shell desktop será **Tauri 2**:

- a UI atual (React + TypeScript + Vite SPA estático) é reaproveitada
  **sem reescrita**; o build web de produção existente é o que o Tauri
  empacota, sem dependência de servidor/SSR;
- o backend Rust é **deliberadamente mínimo**: ciclo de vida da janela,
  registro de plugins e configuração (comando de arquivo e runtime info
  entram na Fase 2, conforme ADRs 0016/0018);
- **primeiro alvo de validação: Linux**, com `.deb` (Debian/MX Linux e
  derivados), validado em KDE Plasma/Wayland e XFCE, com as dependências
  do WebKitGTK documentadas como pré-requisito;
- Windows (MSI/NSIS) e macOS (`.app`/DMG) entram nas Fases 3–4 e
  **não bloqueiam** o spike; AppImage e ampliação de canais ficam para
  depois;
- o usuário final fica **sem Node/npm na máquina** (a cadeia de
  desenvolvimento segue usando Node — a meta é retirá-lo do lado do
  usuário, não da build).

### Por que não Electron

- Electron embute um **Chromium completo em cada cópia** do app:
  binário grande, memória do WebView duplicada e superfície de ataque
  maior; Tauri usa o WebView do sistema (WebKitGTK no Linux) e um núcleo
  Rust compacto.
- Tauri 2 tem **capabilities** como modelo de segurança: a superfície de
  permissões começa mínima e só cresce com caso de uso (ADR 0020); o
  padrão de preload do Electron parte de permissão mais ampla.
- Com a regra de "zero regra financeira em Rust" (ADR 0016), o backend
  nativo do Tauri é menor e mais fácil de auditar que o processo Node +
  Chromium do Electron.

## Alternativas consideradas

1. **Electron** — descartada: Chromium embutido por cópia, artefatos
   grandes e modelo de permissões mais amplo; sem ganho funcional para um
   produto local-first de UI web que já existe e é testado.
2. **Somente PWA** — insuficiente para identidade desktop no Linux
   (janela própria, lançador, pacote instalável/desinstalável limpo); a
   PWA fica como modalidade complementar, não substituta (Proposta §1).
3. **Reescrever a UI em toolkit nativo Rust** — descartada: romperia a
   suíte de testes existente e contradiria a regra do ADR 0016.

## Consequências / riscos

- Divergências do WebKitGTK (tipografia, foco, rolagem, escala) são
  **esperadas** e devem ser **anotadas**, não corrigidas, no spike —
  alimentam a matriz de testes da Fase 4 sem bloquear o spike.
- O `.deb` passa a depender do WebKitGTK na máquina-alvo (pré-requisito
  documentado).
- A instalação desktop tem **base própria**: os dados do navegador não
  são compartilhados com o WebView; a migração é sempre explícita, por
  backup JSON (ADR 0019).

## Condição de reavaliação

A escolha do shell é reaberta com evidência **somente se**: as divergências
de WebView bloquearem a matriz de testes da Fase 4, ou se a distribuição
multiplataforma (Windows/macOS) exigir paridade atingível apenas em
Electron. Reavaliações preservam a regra do ADR 0016 (domínio em
TypeScript) e a suíte de testes existente.
