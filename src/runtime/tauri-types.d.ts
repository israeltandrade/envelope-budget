// Tipos de módulos Tauri usados no frontend.
//
// Desde o ticket #201, `@tauri-apps/api` e `@tauri-apps/plugin-dialog` são
// dependências reais (node_modules) e seus tipos vêm dos próprios pacotes —
// sem declarações ambient aqui (que sombreariam os tipos oficiais).
//
// `@tauri-apps/plugin-fs` foi REMOVIDO (nunca instalado, nunca usado): o I/O
// de backup é exercido somente pelos comandos Rust próprios
// (`save_backup_file`/`read_backup_file` via `invoke`) — o WebView permanece
// sem capability de filesystem (ADR-0020, ticket #201).
