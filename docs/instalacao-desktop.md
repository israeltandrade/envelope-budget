# Instalação desktop (.deb) — Envelope Budget

Este guia cobre a instalação, pré-requisitos e desinstalação do pacote `.deb` do Envelope Budget no Linux (Debian, MX Linux e derivados).

---

## 1. Visão geral

O Envelope Budget é um aplicativo **local-first** de finanças pessoais por envelopes. A versão desktop usa **Tauri 2** com **WebKitGTK** como WebView do sistema — não embute Chromium nem Node.js. O usuário final não precisa de Node/npm na máquina.

> Referência arquitetural: [ADR-0015 — Shell desktop Tauri 2](docs/adr/0015-shell-desktop-tauri-2.md) e [docs/arquitetura-tauri-proposta.md](arquitetura-tauri-proposta.md).

---

## 2. Pré-requisitos (máquina-alvo)

O `.deb` depende do **WebKitGTK** estar presente no sistema. No Debian 12 (Bookworm), MX Linux 23 e derivados, o pacote runtime é:

```bash
sudo apt update && sudo apt install libwebkit2gtk-4.1-0
```

### Dependências gráficas adicionais
Alguns ambientes (especialmente Wayland/KDE Plasma, XFCE) podem exigir bibliotecas de integração de bandeja/ícone e temas:

```bash
sudo apt install libgtk-4-1 libayatana-appindicator3-1 librsvg2-2
```

> Se o aplicativo não iniciar (janela abre e fecha sem mensagem), a causa mais comum é WebKitGTK ausente ou versão incompatível. Verifique com `ldd` no binário ou rode a partir do terminal para ver o erro.

---

## 3. Pré-requisitos de build (apenas para gerar o `.deb`)

Se você for **empacotar** o `.deb` (não apenas instalar), a máquina de build precisa da toolchain Rust + dependências de desenvolvimento do WebKitGTK/GTK:

```bash
# Rust (via rustup)
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source "$HOME/.cargo/env"

# Dependências de build (Debian/MX/Ubuntu)
sudo apt update && sudo apt install \
  build-essential pkg-config libssl-dev \
  libwebkit2gtk-4.1-dev libgtk-4-dev \
  libayatana-appindicator3-dev librsvg2-dev \
  curl wget
```

> A build usa `npm run build:tauri` (Vite → build web → `cargo tauri build`). O artefato final cai em `src-tauri/target/release/bundle/deb/`.

---

## 4. Instalação do `.deb`

Baixe o arquivo `envelope-budget_1.0.0_amd64.deb` (nome do pacote: **`envelope-budget`**, conforme `src-tauri/Cargo.toml` → `name = "envelope-budget"`) e instale:

```bash
# Via apt (resolve dependências automaticamente)
sudo apt install ./envelope-budget_1.0.0_amd64.deb

# Ou via dpkg + apt fix (se apt não estiver disponível)
sudo dpkg -i envelope-budget_1.0.0_amd64.deb
sudo apt -f install
```

Após a instalação, o ícone **"Envelope Budget"** aparece no lançador de aplicativos. O app abre em janela própria, maximizada por padrão (1280×800).

### Alertas de "aplicativo não verificado"
O MVP **não tem assinatura formal** nem updater automático (ver [ADR-0021](docs/adr/0021-release-e-assinatura-sem-updater-no-mvp.md)). O sistema pode exibir avisos de "aplicativo não verificado" — isso é esperado na instalação manual local. A confiança vem do canal de entrega (`.deb` empacotado pelo mantenedor).

---

## 5. Desinstalação

```bash
sudo apt remove envelope-budget
# Ou para remover também configs de usuário (opcional):
sudo apt purge envelope-budget
```

> Os dados do usuário (IndexedDB do WebView) ficam em `~/.local/share/envelope-budget/` e **não são removidos** pela desinstalação do pacote. Para apagar os dados, remova esse diretório manualmente.

---

## 6. Atualizações (MVP)

Não há updater automático. Para atualizar:
1. Baixe o novo `.deb`
2. `sudo apt install ./envelope-budget_<nova-versao>_amd64.deb`
3. O backup JSON versionado ([ADR-0019](docs/adr/0019-migracao-navegador-desktop-por-backup-versionado.md)) é a via de escape em qualquer atualização — exporte antes de reinstalar.

---

## 7. Validação rápida pós-instalação

1. Abra o app pelo lançador.
2. Verifique se a janela abre, carrega a UI (3 abas: **Fontes e planejamento**, **Movimentações**, **Dashboard**).
3. Crie uma Fonte de Saldo e uma Movimentação — confirme que persiste ao fechar/reabrir.
4. Abra o modal de **Backup** (botão na toolbar) e teste **Exportar JSON** — o diálogo nativo de arquivo deve abrir.

---

## 8. Solução de problemas comuns

| Sintoma | Causa provável | Ação |
|---|---|---|
| Janela abre e fecha imediatamente | `libwebkit2gtk-4.1-0` ausente | `sudo apt install libwebkit2gtk-4.1-0` |
| Ícone não aparece no lançador | Cache de desktop desatualizado | `update-desktop-database ~/.local/share/applications` ou relogin |
| Diálogos de arquivo não abrem | `xdg-desktop-portal` ausente (Wayland) | `sudo apt install xdg-desktop-portal xdg-desktop-portal-gtk` |
| Erro de GL/EGL no terminal | Driver gráfico / Mesa | Atualize `mesa` e reinicie a sessão gráfica |

---

## 9. Referências

- [ADR-0015: Shell desktop Tauri 2](docs/adr/0015-shell-desktop-tauri-2.md) — decisão do shell e dependência WebKitGTK.
- [ADR-0019: Migração navegador → desktop por backup JSON](docs/adr/0019-migracao-navegador-desktop-por-backup-versionado.md) — contrato universal de backup.
- [ADR-0021: Release sem assinatura/updater no MVP](docs/adr/0021-release-e-assinatura-sem-updater-no-mvp.md) — política de distribuição.
- [docs/arquitetura-tauri-proposta.md](arquitetura-tauri-proposta.md) — proposta arquitetural completa (seções 3.1, 13, matriz de validação).
- [Checklist de validação humana T8/#212](../.github/ISSUE_TEMPLATE/t8-checklist-validacao-desktop.md) — (quando existir) checklist para validação em máquina limpa.

---

> **Nota:** Windows (MSI/NSIS) e macOS (`.app`/DMG) entram nas Fases 3–4 e não bloqueiam o MVP Linux. AppImage e ampliação de canais ficam para depois.