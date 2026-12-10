// Prevents additional console window on Windows in release.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod history;
mod lyrics;
mod recommend;
mod updater;
mod youtube;

use history::BrazaState;
use std::sync::Mutex;
use tauri::Manager;

struct AppState {
    state: Mutex<BrazaState>,
}

fn current_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

// ---- Comandos chamados pelo frontend via `invoke` ----

/// Busca músicas no YouTube Music (InnerTube). Devolve faixas reais;
/// se não achar, devolve lista vazia — nunca cover/karaokê.
#[tauri::command]
async fn search_music(query: String) -> Result<Vec<youtube::Track>, String> {
    youtube::search_music(&query).await.map_err(|e| e.to_string())
}

/// Resolve o stream direto de áudio (googlevideo) de uma faixa.
/// O frontend coloca a URL no <audio> e toca — música inteira,
/// sem abrir página com anúncios.
#[tauri::command]
async fn resolve_audio(video_id: String) -> Result<youtube::ResolvedAudio, String> {
    youtube::resolve_audio(&video_id)
        .await
        .map_err(|e| e.to_string())
}

/// Letra sincronizada (LRClib). `lines` tem tempo + texto.
#[tauri::command]
async fn get_lyrics(artist: String, track: String, album: String) -> Result<lyrics::Lyrics, String> {
    lyrics::get_lyrics(&artist, &track, &album)
        .await
        .map_err(|e| e.to_string())
}

/// Registra uma ouvida: atualiza histórico, contagens, fila e salva
/// no PC na hora. Devolve o estado atualizado para o frontend
/// re-renderizar as listas imediatamente.
#[tauri::command]
fn record_play(
    app: tauri::AppHandle,
    video_id: String,
    title: String,
    artist: String,
    album: String,
    cover_url: Option<String>,
    tags: Vec<String>,
) -> Result<BrazaState, String> {
    let state = app.state::<AppState>();
    let mut s = state.state.lock().map_err(|e| e.to_string())?;
    s.record_play(&video_id, &title, &artist, &album, cover_url, &tags);
    let _ = s.save();
    Ok(s.clone())
}

/// Estado salvo (histórico, gosto, fila, favoritos, posição).
#[tauri::command]
fn get_state(app: tauri::AppHandle) -> BrazaState {
    app.state::<AppState>().state.lock().unwrap().clone()
}

/// Favoritar / desfavoritar uma faixa (por video_id).
#[tauri::command]
fn toggle_favorite(app: tauri::AppHandle, video_id: String) -> Result<BrazaState, String> {
    let state = app.state::<AppState>();
    let mut s = state.state.lock().map_err(|e| e.to_string())?;
    if !s.favorites.remove(&video_id) {
        s.favorites.insert(video_id);
    }
    let _ = s.save();
    Ok(s.clone())
}

/// Salva a posição atual (para retomar ao reabrir).
#[tauri::command]
fn save_position(app: tauri::AppHandle, position: f64) -> Result<(), String> {
    let state = app.state::<AppState>();
    let mut s = state.state.lock().map_err(|e| e.to_string())?;
    s.current_position = position;
    let _ = s.save();
    Ok(())
}

/// Ordena álbuns por gosto (recomendação rápida). O frontend manda
/// o catálogo de álbuns; o backend devolve na ordem pontuada, com o selo.
#[tauri::command]
fn rank_albums(
    app: tauri::AppHandle,
    albums: Vec<recommend::Album>,
) -> Vec<(recommend::Album, f64, String)> {
    let state = app.state::<AppState>();
    let s = state.state.lock().unwrap();
    recommend::rank_albums(albums, &s)
        .into_iter()
        .map(|(a, score)| {
            let badge = recommend::album_badge(&a, &s).to_string();
            (a, score, badge)
        })
        .collect()
}

/// Fecha o app (botão X da barra de título própria, sem a barra
/// branca do Windows — decorations false). Usa app.exit, sem
/// precisar de permissão extra de janela no frontend.
#[tauri::command]
fn close_app(app: tauri::AppHandle) {
    app.exit(0);
}

/// Verifica atualização no GitHub Releases ao abrir.
#[tauri::command]
async fn check_update() -> Result<updater::UpdateInfo, String> {
    updater::check_update(&current_version())
        .await
        .map_err(|e| e.to_string())
}

/// Baixa a atualização e, no Windows, agenda a troca + reinício.
/// No "Atualizar agora" o frontend chama este comando e depois sai;
/// o `.bat` auxiliar troca o `.exe` e relança o app atualizado.
#[tauri::command]
async fn apply_update(app: tauri::AppHandle, download_url: String) -> Result<String, String> {
    let path = updater::download_update(&download_url)
        .await
        .map_err(|e| e.to_string())?;
    #[cfg(target_os = "windows")]
    {
        let current = std::env::current_exe().map_err(|e| e.to_string())?;
        let bat = updater::apply_update_windows(&path, &current).map_err(|e| e.to_string())?;
        // Lança o .bat em segundo plano e encerra o app; o .bat espera
        // o processo sair, troca o .exe e relança.
        let _ = std::process::Command::new("cmd")
            .args(["/C", "start", "", &bat.to_string_lossy()])
            .spawn();
        app.exit(0);
        return Ok(bat.to_string_lossy().to_string());
    }
    #[cfg(not(target_os = "windows"))]
    {
        Ok(format!(
            "Atualização baixada em {}. A troca do executável só acontece no Windows.",
            path.display()
        ))
    }
}

fn main() {
    env_logger::init();
    let state = BrazaState::load();
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(AppState {
            state: Mutex::new(state),
        })
        .invoke_handler(tauri::generate_handler![
            search_music,
            resolve_audio,
            get_lyrics,
            record_play,
            get_state,
            toggle_favorite,
            save_position,
            rank_albums,
            check_update,
            apply_update,
            close_app,
        ])
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o Braza");
}
