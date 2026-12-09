//! Recomendação rápida, igual YouTube Music / Spotify.
//!
//! Regra do Guilherme: quanto mais ele escuta uma música, mais os
//! álbuns daquele artista/estilo aparecem em Principais álbuns.
//! A pontuação é recalculada a cada play e aplicada na hora, sem
//! esperar reiniciar:
//!
//!   score(álbum) = base_em_alta
//!                + 10 * vezes que o artista foi ouvido
//!                +  8 * vezes que o álbum foi ouvido
//!                +  5 * vezes que cada estilo do álbum foi ouvido
//!                +  bônus de recência (ouvido nas últimas 24h)
//!
//! Álbuns nunca ouvidos ficam com a base de tendência, para a
//! primeira abertura continuar igual à versão aprovada.

use crate::history::BrazaState;
use chrono::Utc;
use serde::{Deserialize, Serialize};

/// Um álbum do catálogo, com os metadados usados para pontuar.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Album {
    pub id: String,
    pub title: String,
    pub artist: String,
    /// Estilos/tags do álbum (ex.: ["indie", "rock"]).
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub cover_url: Option<String>,
    /// Tendência inicial (0-100). É a base quando não há histórico.
    #[serde(default = "default_trending")]
    pub trending: f64,
}

fn default_trending() -> f64 {
    50.0
}

/// Pontuação de um álbum para o gosto atual.
pub fn album_score(album: &Album, state: &BrazaState) -> f64 {
    let mut score = album.trending;
    score += 10.0 * *state.artist_plays.get(&album.artist).unwrap_or(&0) as f64;
    score += 8.0 * *state.album_plays.get(&album.title).unwrap_or(&0) as f64;
    for tag in &album.tags {
        score += 5.0 * *state.tag_plays.get(tag).unwrap_or(&0) as f64;
    }
    // Recência: o que foi ouvido nas últimas 24h pesa mais.
    let now = Utc::now();
    for rec in state.history.iter().take(10) {
        if rec.artist == album.artist || rec.album == album.title {
            let hours = (now - rec.played_at).num_hours();
            if hours < 24 {
                score += 15.0;
            } else if hours < 168 {
                score += 5.0;
            }
        }
    }
    score
}

/// Ordena os álbuns por pontuação (maior primeiro). Estável: em
/// empate, mantém a ordem de tendência original.
pub fn rank_albums(mut albums: Vec<Album>, state: &BrazaState) -> Vec<(Album, f64)> {
    let mut scored: Vec<(Album, f64)> = albums
        .drain(..)
        .map(|a| {
            let s = album_score(&a, state);
            (a, s)
        })
        .collect();
    scored.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
    scored
}

/// Selo de um álbum na tela inicial, para o usuário entender por que
/// ele está ali.
pub fn album_badge(album: &Album, state: &BrazaState) -> &'static str {
    if state.album_plays.get(&album.title).copied().unwrap_or(0) > 0
        || state.artist_plays.get(&album.artist).copied().unwrap_or(0) >= 2
    {
        "Pra você"
    } else if state.artist_plays.get(&album.artist).copied().unwrap_or(0) > 0 {
        "Você ouve"
    } else {
        "Em alta"
    }
}
