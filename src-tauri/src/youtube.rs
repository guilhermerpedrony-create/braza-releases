//! Busca no YouTube Music e resolução do stream direto de áudio.
//!
//! Mesmo esquema do app antigo do Guilherme (análise REA que ele mandou):
//!   catálogo/API -> resolve a faixa -> fetch -> recebe URL/stream direto
//!   de áudio -> usa Range/chunks quando necessário -> coloca a URL no
//!   HTMLAudioElement -> audio.play()
//!
//! O app não abre uma página com player e anúncios. Ele obtém diretamente
//! o arquivo/stream de áudio do googlevideo e envia para o pipeline de
//! mídia. Por isso não há anúncios inseridos na reprodução.
//!
//! Implementação: API interna InnerTube do YouTube Music (a mesma família
//! do `youtubei.js` / `googlevideo` / `bgutils.js` do bundle antigo).
//! Chave pública do cliente WEB_REMIX, documentada em projetos abertos
//! de clientes YouTube Music. Se o YouTube mudar o InnerTube, este módulo
//! é o primeiro lugar a atualizar — igual ao app antigo, que parou quando
//! parou de atualizar.

use anyhow::{anyhow, Context, Result};
use serde::{Deserialize, Serialize};

const INNERTUBE_KEY: &str = "AIzaSyC9XL3ZjWddXya6zsXUpxgIwccCtasvXr4";
const SEARCH_URL: &str = "https://music.youtube.com/youtubei/v1/search";
const PLAYER_URL: &str = "https://music.youtube.com/youtubei/v1/player";

/// Uma faixa encontrada no catálogo.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Track {
    pub video_id: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    #[serde(default)]
    pub duration_seconds: Option<u64>,
    #[serde(default)]
    pub cover_url: Option<String>,
}

/// Áudio direto resolvido para uma faixa.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResolvedAudio {
    pub video_id: String,
    pub audio_url: String,
    pub mime_type: String,
    pub bitrate: u64,
    /// true quando a URL veio cifrada (signatureCipher) e precisa de
    /// decifrador. Nesse caso `audio_url` fica vazio e o erro é
    /// explícito — nunca tocamos cover/karaokê fingindo ser a faixa.
    pub needs_decipher: bool,
}

fn innertube_context() -> serde_json::Value {
    serde_json::json!({
        "client": {
            "clientName": "WEB_REMIX",
            "clientVersion": "1.20240101.00.00",
            "hl": "pt-BR",
            "gl": "BR",
        },
        "user": {},
        "request": { "useSsl": true },
    })
}

fn client() -> Result<reqwest::Client> {
    reqwest::Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36")
        .build()
        .context("criar cliente HTTP")
}

/// Busca músicas no YouTube Music. `query` é o que o usuário digitou.
pub async fn search_music(query: &str) -> Result<Vec<Track>> {
    let http = client()?;
    let body = serde_json::json!({
        "context": innertube_context(),
        "query": query,
        // EgWKAQIIAWoQEAMQBBAJEAoQEBALoBAhABowEA = só músicas.
        "params": "EgWKAQIIAWoQEAMQBBAJEAoQEBALoBAhABowEA",
    });
    let url = format!("{SEARCH_URL}?key={INNERTUBE_KEY}");
    let resp = http
        .post(url)
        .json(&body)
        .send()
        .await
        .context("buscar no YouTube Music")?;
    if !resp.status().is_success() {
        return Err(anyhow!("YouTube Music respondeu {}", resp.status()));
    }
    let v: serde_json::Value = resp.json().await.context("ler resposta da busca")?;
    Ok(parse_search(&v))
}

/// Percorre a resposta do InnerTube e extrai as faixas.
/// A estrutura varia (musicResponsiveListItemRenderer /
/// musicTwoRowItemRenderer); por isso o parser é tolerante e só
/// aceita itens com videoId + título + artista.
fn parse_search(v: &serde_json::Value) -> Vec<Track> {
    let mut out: Vec<Track> = Vec::new();
    parse_search_walk(v, &mut out);
    // Deduplica por video_id, mantendo a ordem.
    let mut seen = std::collections::HashSet::new();
    out.retain(|t| seen.insert(t.video_id.clone()));
    out.truncate(25);
    out
}

fn parse_search_walk(v: &serde_json::Value, out: &mut Vec<Track>) {
    if let Some(obj) = v.as_object() {
        // Item de lista de músicas.
        if let Some(item) = obj.get("musicResponsiveListItemRenderer") {
            if let Some(t) = track_from_list_item(item) {
                out.push(t);
            }
        }
        if let Some(item) = obj.get("musicTwoRowItemRenderer") {
            if let Some(t) = track_from_two_row(item) {
                out.push(t);
            }
        }
        for child in obj.values() {
            parse_search_walk(child, out);
        }
    } else if let Some(arr) = v.as_array() {
        for child in arr {
            parse_search_walk(child, out);
        }
    }
}

fn text_of(runs: Option<&serde_json::Value>) -> String {
    runs.and_then(|r| r.get("runs"))
        .and_then(|r| r.as_array())
        .map(|runs| {
            runs.iter()
                .filter_map(|r| r.get("text").and_then(|t| t.as_str()))
                .collect::<Vec<_>>()
                .join("")
        })
        .unwrap_or_default()
}

fn best_thumb(thumbs: Option<&serde_json::Value>) -> Option<String> {
    thumbs
        .and_then(|t| t.get("thumbnails"))
        .and_then(|t| t.as_array())
        .and_then(|arr| arr.last())
        .and_then(|t| t.get("url"))
        .and_then(|u| u.as_str())
        .map(|s| s.to_string())
}

fn track_from_list_item(item: &serde_json::Value) -> Option<Track> {
    let video_id = item
        .get("playlistItemData")?
        .get("videoId")?
        .as_str()?
        .to_string();
    let flex = item.get("flexColumns")?.as_array()?;
    let title = flex
        .first()
        .and_then(|c| c.get("musicResponsiveListItemFlexColumnRenderer"))
        .and_then(|c| c.get("text"))
        .map(|t| text_of(Some(t)))
        .unwrap_or_default();
    let artist = flex
        .get(1)
        .and_then(|c| c.get("musicResponsiveListItemFlexColumnRenderer"))
        .and_then(|c| c.get("text"))
        .map(|t| text_of(Some(t)))
        .unwrap_or_default();
    if title.is_empty() {
        return None;
    }
    Some(Track {
        video_id,
        title,
        artist,
        album: String::new(),
        duration_seconds: None,
        cover_url: best_thumb(item.get("thumbnail").and_then(|t| t.get("musicThumbnailRenderer")).and_then(|t| t.get("thumbnail"))),
    })
}

fn track_from_two_row(item: &serde_json::Value) -> Option<Track> {
    let video_id = item
        .get("navigationEndpoint")?
        .get("watchEndpoint")?
        .get("videoId")?
        .as_str()?
        .to_string();
    let title = text_of(item.get("title"));
    let artist = text_of(item.get("subtitle"));
    if title.is_empty() {
        return None;
    }
    Some(Track {
        video_id,
        title,
        artist,
        album: String::new(),
        duration_seconds: None,
        cover_url: best_thumb(item.get("thumbnailRenderer").and_then(|t| t.get("musicThumbnailRenderer")).and_then(|t| t.get("thumbnail"))),
    })
}

/// Resolve o stream direto de áudio (googlevideo) de uma faixa.
/// Retorna só formatos de áudio (opus / m4a), sem vídeo.
pub async fn resolve_audio(video_id: &str) -> Result<ResolvedAudio> {
    let http = client()?;
    // VISITOR_DATA / SAPISIDHASH podem ser passados por ambiente quando
    // o YouTube passar a exigir; sem eles a maioria das faixas resolve.
    let visitor = std::env::var("BRAZA_VISITOR_DATA").ok();
    let mut context = innertube_context();
    if let Some(v) = visitor {
        if let Some(client) = context.get_mut("client") {
            client["visitorData"] = serde_json::Value::String(v);
        }
    }
    let body = serde_json::json!({
        "context": context,
        "videoId": video_id,
        "playbackContext": { "contentPlaybackContext": {
            "vis": 0, "splay": false, "autoCaptionsDefaultOn": false,
            "autonavState": "STATE_OFF", "html5Preference": "HTML5_PREF_WWW",
            "lactMilliseconds": "-1"
        }},
        "racyCheckOk": true,
        "contentCheckOk": true,
    });
    let url = format!("{PLAYER_URL}?key={INNERTUBE_KEY}");
    let resp = http
        .post(url)
        .json(&body)
        .send()
        .await
        .context("resolver áudio no YouTube Music")?;
    if !resp.status().is_success() {
        return Err(anyhow!("YouTube Music (player) respondeu {}", resp.status()));
    }
    let v: serde_json::Value = resp.json().await.context("ler resposta do player")?;

    // playabilityStatus: se não for OK, não inventa nada.
    let status = v
        .pointer("/playabilityStatus/status")
        .and_then(|s| s.as_str())
        .unwrap_or("");
    if status != "OK" {
        let reason = v
            .pointer("/playabilityStatus/reason")
            .and_then(|s| s.as_str())
            .unwrap_or("faixa indisponível");
        return Err(anyhow!("faixa indisponível no YouTube Music: {reason}"));
    }

    let formats = v
        .pointer("/streamingData/adaptiveFormats")
        .and_then(|f| f.as_array())
        .cloned()
        .unwrap_or_default();

    let mut best: Option<(u64, String, String)> = None;
    let mut saw_cipher = false;
    for f in &formats {
        let mime = f.get("mimeType").and_then(|m| m.as_str()).unwrap_or("");
        if !mime.starts_with("audio/") {
            continue;
        }
        if f.get("url").is_none() && f.get("signatureCipher").is_some() {
            saw_cipher = true;
        }
        if let Some(url) = f.get("url").and_then(|u| u.as_str()) {
            let bitrate = f.get("bitrate").and_then(|b| b.as_u64()).unwrap_or(0);
            let better = match &best {
                None => true,
                Some((b, _, _)) => bitrate > *b,
            };
            if better {
                best = Some((bitrate, url.to_string(), mime.to_string()));
            }
        }
    }

    match best {
        Some((bitrate, audio_url, mime_type)) => Ok(ResolvedAudio {
            video_id: video_id.to_string(),
            audio_url,
            mime_type,
            bitrate,
            needs_decipher: false,
        }),
        None => Ok(ResolvedAudio {
            video_id: video_id.to_string(),
            audio_url: String::new(),
            mime_type: String::new(),
            bitrate: 0,
            // Há formatos, mas só cifrados: precisa de decifrador.
            needs_decipher: saw_cipher,
        }),
    }
}
