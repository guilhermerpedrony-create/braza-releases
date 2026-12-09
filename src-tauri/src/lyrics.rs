//! Letra sincronizada.
//!
//! Fonte principal: LRClib (https://lrclib.net), API gratuita e aberta,
//! que devolve `syncedLyrics` no formato LRC (`[mm:ss.xx] texto`).
//! O frontend usa esses tempos para destacar a linha atual, igual à
//! tela de letras aprovada. Se não houver letra sincronizada, devolve
//! a letra simples (`plainLyrics`) ou nada — nunca inventa letra.

use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LyricLine {
    /// Tempo em segundos.
    pub time: f64,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Lyrics {
    pub track: String,
    pub artist: String,
    #[serde(default)]
    pub lines: Vec<LyricLine>,
    /// Letra sem tempos, quando não há versão sincronizada.
    #[serde(default)]
    pub plain: Option<String>,
    #[serde(default)]
    pub synced: bool,
}

#[derive(Debug, Deserialize)]
struct LrclibResp {
    #[serde(default)]
    #[allow(dead_code)]
    id: Option<u64>,
    #[serde(default)]
    track_name: Option<String>,
    #[serde(default)]
    artist_name: Option<String>,
    #[serde(default)]
    synced_lyrics: Option<String>,
    #[serde(default)]
    plain_lyrics: Option<String>,
}

/// Busca a letra sincronizada de uma faixa.
pub async fn get_lyrics(artist: &str, track: &str, album: &str) -> Result<Lyrics> {
    let http = reqwest::Client::builder()
        .user_agent("Braza/0.1.0 (Windows; Rust/Tauri)")
        .build()
        .context("criar cliente HTTP")?;
    let url = format!(
        "https://lrclib.net/api/get?artist_name={}&track_name={}&album_name={}",
        urlencoding::encode(artist),
        urlencoding::encode(track),
        urlencoding::encode(album),
    );
    let resp = http.get(url).send().await.context("buscar letra no LRClib")?;
    if resp.status() == reqwest::StatusCode::NOT_FOUND {
        return Ok(Lyrics {
            track: track.to_string(),
            artist: artist.to_string(),
            lines: Vec::new(),
            plain: None,
            synced: false,
        });
    }
    if !resp.status().is_success() {
        anyhow::bail!("LRClib respondeu {}", resp.status());
    }
    let data: LrclibResp = resp.json().await.context("ler letra")?;
    let lines = data
        .synced_lyrics
        .as_deref()
        .map(parse_lrc)
        .unwrap_or_default();
    Ok(Lyrics {
        track: data.track_name.unwrap_or_else(|| track.to_string()),
        artist: data.artist_name.unwrap_or_else(|| artist.to_string()),
        synced: !lines.is_empty(),
        lines,
        plain: data.plain_lyrics,
    })
}

/// `[00:23.45] texto` -> LyricLine { time: 23.45, text }
pub fn parse_lrc(lrc: &str) -> Vec<LyricLine> {
    let mut out = Vec::new();
    for raw in lrc.lines() {
        let line = raw.trim();
        if !line.starts_with('[') {
            continue;
        }
        let Some(end) = line.find(']') else { continue };
        let stamp = &line[1..end];
        let text = line[end + 1..].trim().to_string();
        if text.is_empty() {
            continue;
        }
        // Aceita mm:ss.xx e mm:ss
        let mut parts = stamp.split(':');
        let Some(min) = parts.next().and_then(|m| m.parse::<f64>().ok()) else {
            continue;
        };
        let Some(sec) = parts.next().and_then(|s| s.parse::<f64>().ok()) else {
            continue;
        };
        out.push(LyricLine {
            time: min * 60.0 + sec,
            text,
        });
    }
    out.sort_by(|a, b| a.time.partial_cmp(&b.time).unwrap_or(std::cmp::Ordering::Equal));
    out
}

/// Linha ativa num dado instante (a última linha com time <= t).
pub fn line_at(lines: &[LyricLine], t: f64) -> Option<usize> {
    lines.iter().rposition(|l| l.time <= t)
}
