//! Verificação de atualização via GitHub Releases (igual ao PAPIS67).
//!
//! Fluxo pedido pelo Guilherme:
//!   1. Ao abrir, o app consulta a última release do repositório
//!      `guilhermerpedrony-create/braza-releases`.
//!   2. Se a versão for maior que a instalada, mostra:
//!      "Nova atualização — Atualizar agora ou depois".
//!   3. Em "Atualizar agora": baixa o `.exe` novo, reinicia e já
//!      abre atualizado. Em "Depois": fecha o diálogo e continua.
//!
//! Nada é publicado aqui sem confirmação: este módulo só lê releases
//! e baixa o artefato quando o usuário clica em atualizar.

use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};

pub const RELEASES_REPO: &str = "guilhermerpedrony-create/braza-releases";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateInfo {
    pub available: bool,
    pub current_version: String,
    pub latest_version: String,
    #[serde(default)]
    pub notes: Option<String>,
    #[serde(default)]
    pub download_url: Option<String>,
    #[serde(default)]
    pub asset_name: Option<String>,
}

#[derive(Debug, Deserialize)]
struct GhRelease {
    tag_name: String,
    #[serde(default)]
    body: Option<String>,
    #[serde(default)]
    assets: Vec<GhAsset>,
}

#[derive(Debug, Deserialize)]
struct GhAsset {
    name: String,
    browser_download_url: String,
}

/// Consulta a última release no GitHub. Retorna `available = false`
/// quando não há release, quando a versão é igual/menor, ou quando
/// não há `.exe` anexado.
pub async fn check_update(current_version: &str) -> Result<UpdateInfo> {
    let http = reqwest::Client::builder()
        .user_agent("Braza-Updater/0.1.1 (Windows; Rust/Tauri)")
        .build()
        .context("criar cliente HTTP")?;
    let url = format!("https://api.github.com/repos/{RELEASES_REPO}/releases/latest");
    let resp = http
        .get(url)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .context("consultar GitHub Releases")?;
    if resp.status() == reqwest::StatusCode::NOT_FOUND {
        // Repositório/release ainda não existe: sem atualização.
        return Ok(UpdateInfo {
            available: false,
            current_version: current_version.to_string(),
            latest_version: current_version.to_string(),
            notes: None,
            download_url: None,
            asset_name: None,
        });
    }
    if !resp.status().is_success() {
        anyhow::bail!("GitHub Releases respondeu {}", resp.status());
    }
    let rel: GhRelease = resp.json().await.context("ler release")?;
    let latest = rel.tag_name.trim_start_matches('v').to_string();
    let current = semver::Version::parse(current_version).unwrap_or(semver::Version::new(0, 0, 0));
    let latest_v = semver::Version::parse(&latest).unwrap_or(semver::Version::new(0, 0, 0));
    // A release tem DOIS .exe: o portátil (braza.exe) e o instalador
    // NSIS (Braza_*_x64-setup.exe). A atualização dentro do app tem
    // que baixar o portátil — ele é o arquivo que está rodando e que
    // o .bat troca e relança. Se baixasse o instalador, ao reiniciar
    // abriria o instalador em vez do app atualizado.
    let exe = rel
        .assets
        .iter()
        .find(|a| a.name.eq_ignore_ascii_case("braza.exe"))
        .or_else(|| rel.assets.iter().find(|a| a.name.to_lowercase().ends_with(".exe")));
    Ok(UpdateInfo {
        available: latest_v > current && exe.is_some(),
        current_version: current_version.to_string(),
        latest_version: latest.clone(),
        notes: rel.body,
        download_url: exe.map(|a| a.browser_download_url.clone()),
        asset_name: exe.map(|a| a.name.clone()),
    })
}

/// Baixa o `.exe` da release para a pasta temporária e devolve o
/// caminho. A troca e o reinício são feitos pelo chamador no Windows
/// (ver `apply_update_windows`): o `.exe` em uso não pode ser
/// sobrescrito enquanto o processo está rodando.
pub async fn download_update(download_url: &str) -> Result<std::path::PathBuf> {
    let http = reqwest::Client::builder()
        .user_agent("Braza-Updater/0.1.1 (Windows; Rust/Tauri)")
        .build()
        .context("criar cliente HTTP")?;
    let resp = http
        .get(download_url)
        .send()
        .await
        .context("baixar atualização")?;
    if !resp.status().is_success() {
        anyhow::bail!("download respondeu {}", resp.status());
    }
    let bytes = resp.bytes().await.context("ler download")?;
    let dir = std::env::temp_dir().join("BrazaUpdate");
    std::fs::create_dir_all(&dir).context("criar pasta temporária")?;
    let path = dir.join("Braza-new.exe");
    std::fs::write(&path, &bytes).context("salvar atualização baixada")?;
    Ok(path)
}

#[cfg(target_os = "windows")]
/// No Windows: gera um `.bat` que espera o processo atual sair,
/// troca o `.exe` antigo pelo novo, relança o app e se apaga.
/// Devolve o caminho do `.bat` para o chamador executar e sair.
pub fn apply_update_windows(new_exe: &std::path::Path, current_exe: &std::path::Path) -> Result<std::path::PathBuf> {
    let bat = std::env::temp_dir().join("BrazaUpdate").join("apply-update.bat");
    let script = format!(
        "@echo off\r\n\
         timeout /t 2 /nobreak >nul\r\n\
         move /y \"{}\" \"{}\"\r\n\
         start \"\" \"{}\"\r\n\
         del \"%~f0\"\r\n",
        new_exe.display(),
        current_exe.display(),
        current_exe.display()
    );
    std::fs::write(&bat, script).context("escrever script de atualização")?;
    Ok(bat)
}
