// Shell Tauri 2 mínimo (ADR 0015): apenas ciclo de vida da janela.
// Nenhuma regra financeira em Rust (ADR 0016): domínio e aplicação
// permanecem 100% em TypeScript; comandos nativos (ex.: backup) só
// entram na Fase 2 (ADR 0018).

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o shell Tauri");
}
