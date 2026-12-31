//! Comandos de I/O de arquivo de backup (F2-T4, ticket #201 — ADR-0018).
//!
//! Zero regra financeira em Rust (ADR-0016): este módulo só faz I/O de
//! texto — a validação de conteúdo de backup de verdade (parser estrito v2)
//! vive em TypeScript, e dados importados nunca são executados como código.
//!
//! Responsabilidades do backend (fronteira de segurança, ADR-0020):
//! - Escrita ATÔMICA: temporário no MESMO diretório + rename — uma
//!   interrupção nunca deixa arquivo parcial/corrompido no destino.
//! - Leitura com TETO DE TAMANHO: erro operacional honesto quando o
//!   arquivo não couber (user story 27 da spec #197).
//! - NÃO confia em nome/extensão/MIME como validação de conteúdo: a
//!   validação estrutural mínima do payload acontece no lado TypeScript
//!   antes da invocação; aqui só se garante I/O honesto (UTF-8, caminho).
//!
//! Sem capability de filesystem no WebView (ADR-0020): o I/O é exercido
//! somente por estes comandos, cujo acesso não é aberto por ACL de plugin.

use std::fs;
use std::io::Write;
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

/// Teto de tamanho para leitura — espelhado em TypeScript
/// (`BACKUP_READ_SIZE_LIMIT_BYTES` em `tauri-backup-file-adapter.ts`).
const MAX_BACKUP_FILE_BYTES: u64 = 16 * 1024 * 1024; // 16 MiB

fn mensagem_erro(contexto: &str, origem: impl std::fmt::Display) -> String {
    format!("backup: {contexto}: {origem}")
}

/// Nome único de temporário no MESMO diretório do destino (requisito do
/// rename atômico: mesmo filesystem). PID + nanos evitam colisão.
fn caminho_temporario(destino: &Path) -> Result<std::path::PathBuf, String> {
    let diretorio = destino
        .parent()
        .filter(|d| !d.as_os_str().is_empty())
        .ok_or_else(|| "backup: caminho de destino sem diretório pai".to_string())?;
    let nome = destino
        .file_name()
        .ok_or_else(|| "backup: caminho de destino sem nome de arquivo".to_string())?;
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| mensagem_erro("relógio do sistema indisponível", e))?
        .as_nanos();
    Ok(diretorio.join(format!(
        ".{}.{}.{}.tmp",
        nome.to_string_lossy(),
        std::process::id(),
        nanos
    )))
}

/// Grava `content` em `path` de forma atômica: escreve em um temporário no
/// mesmo diretório, sincroniza e renomeia por cima do destino. Se qualquer
/// etapa falhar, o destino permanece como estava (ou inexistente) e o
/// temporário é removido — nunca sobra arquivo parcial no destino.
#[tauri::command]
pub fn save_backup_file(path: String, content: String) -> Result<(), String> {
    if content.is_empty() {
        return Err("backup: conteúdo vazio: nada a gravar".to_string());
    }
    let destino = Path::new(&path);
    if !destino.is_absolute() {
        return Err("backup: caminho de destino não é absoluto".to_string());
    }
    if let Some(pai) = destino.parent() {
        if !pai.as_os_str().is_empty() && !pai.is_dir() {
            return Err(mensagem_erro(
                "diretório de destino não existe",
                pai.display(),
            ));
        }
    }

    let temporario = caminho_temporario(destino)?;
    let limpar_temporario = |t: &Path| {
        let _ = fs::remove_file(t);
    };

    // Cria exclusivo: se o temporário já existir (colisão improvável), falha
    // sem sobrescrever nada.
    let mut arquivo = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&temporario)
        .map_err(|e| {
            limpar_temporario(&temporario);
            mensagem_erro("falha ao criar arquivo temporário", e)
        })?;

    if let Err(e) = arquivo.write_all(content.as_bytes()) {
        limpar_temporario(&temporario);
        return Err(mensagem_erro("falha ao escrever conteúdo", e));
    }
    if let Err(e) = arquivo.flush() {
        limpar_temporario(&temporario);
        return Err(mensagem_erro("falha ao esvaziar buffer", e));
    }
    if let Err(e) = arquivo.sync_all() {
        limpar_temporario(&temporario);
        return Err(mensagem_erro("falha ao sincronizar arquivo", e));
    }
    drop(arquivo);

    // Rename no mesmo diretório: atômico no mesmo filesystem — o destino
    // jamais é visto em estado parcial.
    if let Err(e) = fs::rename(&temporario, destino) {
        limpar_temporario(&temporario);
        return Err(mensagem_erro("falha ao concluir gravação (rename)", e));
    }
    Ok(())
}

/// Lê o arquivo de backup em `path` como texto UTF-8, com teto de tamanho:
/// acima de `MAX_BACKUP_FILE_BYTES`, erro operacional honesto (nunca leitura
/// silenciosamente truncada). Não valida estrutura de backup — isso é do
/// parser estrito em TypeScript (ADR-0016); nem executa conteúdo.
#[tauri::command]
pub fn read_backup_file(path: String) -> Result<String, String> {
    let arquivo = Path::new(&path);
    if !arquivo.is_absolute() {
        return Err("backup: caminho de origem não é absoluto".to_string());
    }
    let metadados = fs::metadata(arquivo)
        .map_err(|e| mensagem_erro("arquivo inacessível", e))?;
    if !metadados.is_file() {
        return Err("backup: caminho não é um arquivo".to_string());
    }
    if metadados.len() > MAX_BACKUP_FILE_BYTES {
        return Err(format!(
            "backup: arquivo maior que o teto de leitura ({} bytes > {} MiB)",
            metadados.len(),
            MAX_BACKUP_FILE_BYTES / (1024 * 1024)
        ));
    }
    let bytes = fs::read(arquivo).map_err(|e| mensagem_erro("falha ao ler arquivo", e))?;
    String::from_utf8(bytes)
        .map_err(|_| "backup: arquivo não é texto UTF-8 válido".to_string())
}
