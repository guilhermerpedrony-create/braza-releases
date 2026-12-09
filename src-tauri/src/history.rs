//! Histórico e gosto salvos no PC.
//!
//! Correção do problema da prévia web: lá o histórico vivia só na
//! memória e, ao fechar e reabrir, tudo voltava às mesmas músicas.
//! Aqui o estado é salvo em disco a cada ouvida e restaurado ao abrir:
//!   Windows: %APPDATA%\Braza\braza-state.json
//!   (via `dirs::data_dir()`; em desenvolvimento, cai para a pasta do app)
//!
//! O que é salvo: histórico de ouvidas, contagens por álbum/artista/
//! estilo, favoritos, fila do Ouvindo agora e a música atual com a
//! posição. Nada é enviado para servidor nenhum.

use anyhow::{Context, Result};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlayRecord {
    pub video_id: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    #[serde(default)]
    pub cover_url: Option<String>,
    pub played_at: DateTime<Utc>,
    #[serde(default)]
    pub count: u64,
}

/// Todo o estado persistente do Braza.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct BrazaState {
    #[serde(default)]
    pub history: Vec<PlayRecord>,
    /// video_id -> vezes tocadas.
    #[serde(default)]
    pub play_counts: HashMap<String, u64>,
    /// artista -> vezes tocadas.
    #[serde(default)]
    pub artist_plays: HashMap<String, u64>,
    /// estilo/tag -> vezes tocadas.
    #[serde(default)]
    pub tag_plays: HashMap<String, u64>,
    /// álbum -> vezes tocadas.
    #[serde(default)]
    pub album_plays: HashMap<String, u64>,
    #[serde(default)]
    pub favorites: HashSet<String>,
    /// Fila viva do Ouvindo agora (video_ids, o topo é o atual).
    #[serde(default)]
    pub now_queue: Vec<String>,
    #[serde(default)]
    pub current_video_id: Option<String>,
    #[serde(default)]
    pub current_position: f64,
    #[serde(default)]
    pub version: u32,
}

impl BrazaState {
    pub fn state_path() -> PathBuf {
        if let Some(dir) = dirs::data_dir() {
            dir.join("Braza").join("braza-state.json")
        } else {
            PathBuf::from("braza-state.json")
        }
    }

    pub fn load() -> Self {
        let path = Self::state_path();
        match std::fs::read_to_string(&path) {
            Ok(text) => serde_json::from_str(&text).unwrap_or_default(),
            Err(_) => Self::default(),
        }
    }

    pub fn save(&self) -> Result<()> {
        let path = Self::state_path();
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).context("criar pasta de dados do Braza")?;
        }
        let text = serde_json::to_string_pretty(self).context("serializar estado")?;
        std::fs::write(&path, text).context("salvar estado do Braza")?;
        Ok(())
    }

    /// Registra uma ouvida e atualiza todas as contagens. Chamado a
    /// cada play — a atualização das listas é imediata, não espera
    /// fechar o app.
    pub fn record_play(
        &mut self,
        video_id: &str,
        title: &str,
        artist: &str,
        album: &str,
        cover_url: Option<String>,
        tags: &[String],
    ) {
        let now = Utc::now();
        *self.play_counts.entry(video_id.to_string()).or_insert(0) += 1;
        *self.artist_plays.entry(artist.to_string()).or_insert(0) += 1;
        if !album.is_empty() {
            *self.album_plays.entry(album.to_string()).or_insert(0) += 1;
        }
        for tag in tags {
            *self.tag_plays.entry(tag.clone()).or_insert(0) += 1;
        }
        let count = self.play_counts[video_id];
        if let Some(rec) = self.history.iter_mut().find(|r| r.video_id == video_id) {
            rec.played_at = now;
            rec.count = count;
        } else {
            self.history.push(PlayRecord {
                video_id: video_id.to_string(),
                title: title.to_string(),
                artist: artist.to_string(),
                album: album.to_string(),
                cover_url,
                played_at: now,
                count,
            });
        }
        // Mais recente primeiro.
        self.history
            .sort_by(|a, b| b.played_at.cmp(&a.played_at));
        self.history.truncate(200);
        // Fila viva: o que tocou vai para o topo.
        self.now_queue.retain(|v| v != video_id);
        self.now_queue.insert(0, video_id.to_string());
        self.now_queue.truncate(50);
        self.current_video_id = Some(video_id.to_string());
        self.current_position = 0.0;
    }
}
