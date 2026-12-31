// Shell Tauri 2 (ADR 0015): ciclo de vida da janela + registro de plugins
// e comandos. Nenhuma regra financeira em Rust (ADR 0016): domínio e
// aplicação permanecem 100% em TypeScript; o I/O de backup é feito pelos
// comandos próprios de `backup_io.rs` (Fase 2, ADR 0018), com o plugin de
// diálogo registrado para os diálogos nativos de abrir/salvar.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod backup_io;

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            backup_io::save_backup_file,
            backup_io::read_backup_file
        ])
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o shell Tauri");
}
