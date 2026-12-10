/* Braza v0.1.1 — frontend (Tauri + fallback navegador).
   Mesma interface da prévia aprovada. Quando roda no Tauri, chama o
   backend Rust via invoke. Quando aberto no navegador (sem Tauri),
   cai no modo de demonstração: busca local + prévia de 30s e
   histórico no localStorage. A música inteira, via stream direto
   do YouTube, só existe com o backend Rust (.exe).

   Correções da v0.1.1 (o .exe v0.1.0 ficava só na tela inicial):
   - Detecção Tauri robusta: window.__TAURI__.core.invoke OU
     window.__TAURI_INTERNALS__.invoke (Tauri v2 só expõe
     window.__TAURI__ quando app.withGlobalTauri é true, e o
     tauri.conf.json da v0.1.0 não tinha isso — por isso o invoke
     nunca acontecia no .exe e o app caía no modo de demonstração).
   - As faixas do catálogo local não têm videoId: antes de tocar,
     o videoId real é buscado por título/artista (search_music) e
     só então resolve_audio é chamado — nunca outra música no lugar.
   - Render inicial síncrono antes de qualquer await: as listas
     sempre aparecem do catálogo local, mesmo se o estado salvo
     ou a busca falharem. Nenhum elemento ausente trava o script. */

/* Não deixa um erro solto travar a tela inteira. */
window.addEventListener("error", (e) => { try { console.error("[Braza]", e.message); } catch (_) {} });
window.addEventListener("unhandledrejection", (e) => { try { console.error("[Braza]", e.reason); } catch (_) {} });

/* ---- Helpers seguros: elemento ausente nunca trava o script ---- */
function el(id) { try { return document.getElementById(id); } catch (_) { return null; } }
function on(id, ev, fn) { const n = el(id); if (n) n.addEventListener(ev, fn); }
function setText(id, txt) { const n = el(id); if (n) n.textContent = txt; }
function setSrc(id, src) { const n = el(id); if (n) n.src = src; }
function setMax(id, v) { const n = el(id); if (n) n.max = v; }
function setVal(id, v) { const n = el(id); if (n) n.value = v; }

/* ---- Detecção Tauri (robusta, reavaliada a cada chamada) ---- */
function tauriInvokeFn() {
  try {
    if (window.__TAURI__ && window.__TAURI__.core && typeof window.__TAURI__.core.invoke === "function")
      return (cmd, args) => window.__TAURI__.core.invoke(cmd, args);
    if (window.__TAURI_INTERNALS__ && typeof window.__TAURI_INTERNALS__.invoke === "function")
      return (cmd, args) => window.__TAURI_INTERNALS__.invoke(cmd, args);
    if (window.__TAURI__ && typeof window.__TAURI__.invoke === "function")
      return (cmd, args) => window.__TAURI__.invoke(cmd, args);
  } catch (_) {}
  return null;
}
function isTauriNow() { return !!tauriInvokeFn(); }
const isTauri = isTauriNow();
async function invoke(cmd, args) {
  const fn = tauriInvokeFn();
  if (!fn) throw new Error("sem Tauri");
  return fn(cmd, args || {});
}

/* ---- Catálogo de demonstração (mesmos 9 álbuns da foto) ---- */
const PALETTES = {
  flowerboy: ["#5c2d08", "#e8490f", "#ff8a00", "#a86e00", "#2e1c05"],
  am: ["#1a1d24", "#5a6b7d", "#8fa3b8", "#2c3440", "#0d0f12"],
  currents: ["#2a1a4a", "#7b2fbe", "#c94f9e", "#3a2a6e", "#120a24"],
  whoreally: ["#2a0a2e", "#d63384", "#3a6fd8", "#7a1a5e", "#0d0410"],
};
const ALBUMS = [
  { id: "rebel", title: "Rebel", artist: "EsDeeKid", tags: ["rap", "uk"], trending: 82, cover: "assets/alb-rebel.jpg", palette: ["#101010", "#e8e8e8", "#666", "#333", "#000"] },
  { id: "am", title: "AM", artist: "Arctic Monkeys", tags: ["rock", "indie"], trending: 90, cover: "assets/alb-am.jpg", palette: PALETTES.am },
  { id: "whoreally", title: "Who Really Cares", artist: "TV Girl", tags: ["indie", "pop"], trending: 78, cover: "assets/alb-whoreally.jpg", palette: PALETTES.whoreally },
  { id: "currents", title: "Currents", artist: "Tame Impala", tags: ["psicodélico", "indie"], trending: 88, cover: "assets/alb-currents.jpg", palette: PALETTES.currents },
  { id: "goodbye", title: "Goodbye & Good Riddance", artist: "Juice WRLD", tags: ["rap", "emo"], trending: 86, cover: "assets/alb-goodbye.jpg", palette: ["#3a2a12", "#f2c200", "#8a6d00", "#5c4a12", "#1a1405"] },
  { id: "heroes", title: "HEROES & VILLAINS", artist: "Metro Boomin", tags: ["rap", "trap"], trending: 84, cover: "assets/alb-heroes.jpg", palette: ["#0d0d0d", "#f2a500", "#7a5c00", "#2a2a2a", "#000"] },
  { id: "frenchexit", title: "French Exit", artist: "TV Girl", tags: ["indie", "pop"], trending: 74, cover: "assets/alb-frenchexit.jpg", palette: ["#2a0a0a", "#e8490f", "#ff6b6b", "#5c1a1a", "#0d0505"] },
  { id: "graduation", title: "Graduation", artist: "Kanye West", tags: ["rap", "pop"], trending: 92, cover: "assets/alb-graduation.jpg", palette: ["#4a2a6e", "#ff6bd8", "#f2c200", "#7a3a9e", "#1a0d2a"] },
  { id: "krasivoe", title: "Красивое Зло", artist: "VILLIAN", tags: ["rap", "russo"], trending: 62, cover: "assets/alb-krasivoe.jpg", palette: ["#1a1a1a", "#c9c9c9", "#666", "#333", "#000"] },
];
const TRACKS = [
  { videoId: "", title: "the kill 2", artist: "Lex Amarni", album: "", dur: 122, cover: "assets/trk-0-0.jpg" },
  { videoId: "", title: "worry (Slowed)", artist: "LONOWN, riserayss", album: "", dur: 202, cover: "assets/trk-1-0.jpg" },
  { videoId: "", title: "LEGACY", artist: "PIXY", album: "", dur: 135, cover: "assets/trk-2-0.jpg" },
  { videoId: "", title: "Babydoll", artist: "Dominic Fike", album: "", dur: 98, cover: "assets/trk-0-1.jpg" },
  { videoId: "", title: "Earrings", artist: "Malcolm Todd", album: "", dur: 152, cover: "assets/trk-1-1.jpg" },
  { videoId: "", title: "Fever", artist: "Buckshot", album: "", dur: 145, cover: "assets/trk-2-1.jpg" },
  { videoId: "", title: "nuts", artist: "Lil Peep", album: "", dur: 86, cover: "assets/trk-0-2.jpg" },
  { videoId: "", title: "addiction (Slowed)", artist: "LONOWN", album: "", dur: 234, cover: "assets/trk-1-2.jpg" },
  { videoId: "", title: "poster boy", artist: "2hollis", album: "", dur: 122, cover: "assets/trk-2-2.jpg" },
  { videoId: "", title: "See You Again (feat. Kali Uchis)", artist: "Tyler, The Creator", album: "Flower Boy", dur: 180, cover: "assets/flowerboy.jpg", palette: PALETTES.flowerboy },
];
const LYRICS_SEE_YOU_AGAIN = [
  [0, "You live in my dream state"], [6, "Any time I count sheep"],
  [12, "That's the only time we make up, make up"],
  [18, "You exist behind my eyelids, my eyelids"],
  [23, "Now I don't wanna wake up"], [29, "20/20, 20/20 visions"],
  [35, "Cupid hit me, Cupid hit me with precision, I"],
  [42, "Wonder if you look both ways"],
  [48, "When you cross my mind, I said, I said"],
  [55, "I'm sick of, sick of, sick of, sick of chasing"],
  [62, "You're the one that's always running through my daydream, I"],
];

/* ---- Estado (Tauri -> disco; navegador -> localStorage) ---- */
const LS_KEY = "braza-state-v1";
let state = { history: [], playCounts: {}, artistPlays: {}, tagPlays: {}, albumPlays: {}, favorites: new Set(), nowQueue: [], currentVideoId: null, currentPosition: 0, volume: 0.8 };
let current = TRACKS[9];
let lyricsLines = LYRICS_SEE_YOU_AGAIN.map(([time, text]) => ({ time, text }));
let lyricsPlain = null;
let lyricsTrackKey = current.title;
let lyricsLoadedFor = current.title;
let lyricRequest = 0;
let shuffleOn = false;
let lastVolume = 0.8;
let currentSection = null;

function loadLocal() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return;
    const s = JSON.parse(raw);
    state = { ...state, ...s, favorites: new Set(s.favorites || []) };
  } catch (_) {}
}
function saveLocal() {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify({ ...state, favorites: [...state.favorites] }));
  } catch (_) {}
}
async function loadState() {
  if (isTauriNow()) {
    try { const s = await invoke("get_state"); state = { ...state, ...s, favorites: new Set(s.favorites || []) }; return; } catch (_) {}
  }
  loadLocal();
}
function fmt(s) { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }

/* ---- Normalização de faixa (backend devolve snake_case) ---- */
function normTrack(t) {
  if (!t) return null;
  return {
    videoId: t.videoId || t.video_id || "",
    title: t.title || "",
    artist: t.artist || "",
    album: t.album || "",
    dur: t.dur || t.duration_seconds || t.duration || 180,
    cover: t.cover || t.cover_url || t.coverUrl || "assets/flowerboy.jpg",
    palette: t.palette || null,
  };
}
function normKey(s) {
  return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/\([^)]*\)/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}

/* Resolve o videoId real de uma faixa do catálogo local (videoId "").
   Busca por artista + título e só aceita o resultado cujo título
   bate exatamente (sem parênteses/acentos) — nunca toca outra
   música no lugar. Sem videoId, devolve "" e quem chamou avisa. */
const videoIdCache = new Map();
async function resolveVideoId(t) {
  if (!t) return "";
  if (t.videoId) return t.videoId;
  const key = (t.title || "") + "|" + (t.artist || "");
  if (videoIdCache.has(key)) return videoIdCache.get(key);
  let found = "";
  if (isTauriNow()) {
    try {
      const res = await invoke("search_music", { query: (t.artist ? t.artist + " " : "") + t.title });
      const want = normKey(t.title);
      const wantArtist = normKey(t.artist);
      const list = (res || []).map(normTrack).filter(Boolean);
      const pick = list.find(x => normKey(x.title) === want && wantArtist && normKey(x.artist).includes(wantArtist))
        || list.find(x => normKey(x.title) === want && wantArtist && wantArtist.includes(normKey(x.artist)))
        || list.find(x => normKey(x.title) === want);
      if (pick) found = pick.videoId || "";
    } catch (_) { found = ""; }
  }
  videoIdCache.set(key, found);
  return found;
}

/* ---- Recomendação (espelha recommend.rs) ---- */
function albumScore(a) {
  let s = a.trending || 50;
  s += 10 * (state.artistPlays[a.artist] || 0);
  s += 8 * (state.albumPlays[a.title] || 0);
  (a.tags || []).forEach(t => { s += 5 * (state.tagPlays[t] || 0); });
  return s;
}
function badgeFor(a) {
  if ((state.albumPlays[a.title] || 0) > 0 || (state.artistPlays[a.artist] || 0) >= 2) return ["Pra você", "you"];
  if ((state.artistPlays[a.artist] || 0) > 0) return ["Você ouve", "you"];
  return ["Em alta", ""];
}

/* ---- Render (cada seção se protege sozinha) ---- */
function renderAlbums() {
  try {
    const grid = el("albumsGrid"); if (!grid) return;
    const ranked = [...ALBUMS].sort((a, b) => albumScore(b) - albumScore(a));
    grid.innerHTML = ranked.map(a => {
      const [badge, cls] = badgeFor(a);
      return `<button class="album" data-album="${a.id}">
        <img src="${a.cover}" alt="${a.title}" onerror="this.style.background='#222'">
        <div class="t">${a.title}</div><div class="a">${a.artist}</div>
        <span class="tag ${cls}">${badge}</span></button>`;
    }).join("");
    const top = ranked[0];
    setText("albumsHint", top && (state.artistPlays[top.artist] || 0) > 0
      ? `Em alta agora · pesando ${top.artist}` : "Em alta agora");
    document.querySelectorAll(".album").forEach(elm => { elm.onclick = () => playAlbum(elm.dataset.album); });
  } catch (e) { console.error("[Braza] renderAlbums", e); }
}
function renderNow() {
  try {
    const listEl = el("nowList"); if (!listEl) return;
    const queue = state.nowQueue.length ? state.nowQueue : TRACKS.slice(0, 9).map(t => t.title);
    const list = queue.slice(0, 9).map(key => TRACKS.find(t => t.title === key || t.videoId === key) || TRACKS[0]);
    listEl.innerHTML = list.map(t => {
      const playing = current && current.title === t.title;
      return `<button class="track ${playing ? "playing" : ""}" data-track="${t.title}">
        <img src="${t.cover}" alt=""><span style="min-width:0;text-align:left">
        <div class="tt">${t.title}</div><div class="aa">${t.artist}</div></span>
        ${playing ? '<span class="eq"><i></i><i></i><i></i></span>' : ""}
        <span class="dur">${fmt(t.dur)}</span></button>`;
    }).join("");
    document.querySelectorAll(".track").forEach(elm => { elm.onclick = () => { const t = TRACKS.find(x => x.title === elm.dataset.track); if (t) playTrack(t); }; });
  } catch (e) { console.error("[Braza] renderNow", e); }
}
function renderBack() {
  try {
    const row = el("backRow"); if (!row) return;
    const hist = state.history.slice(0, 9);
    const items = hist.length ? hist : TRACKS.slice(0, 9).map(t => ({ title: t.title, cover_url: t.cover }));
    row.innerHTML = items.map(h => `<button class="back-card" data-title="${(h.title || "").replace(/"/g, "")}">
      <img src="${h.cover_url || h.cover || 'assets/v1.jpg'}" alt=""><span>${h.title}</span></button>`).join("");
    document.querySelectorAll(".back-card").forEach(elm => { elm.onclick = () => { const t = TRACKS.find(x => x.title === elm.dataset.title); if (t) playTrack(t); }; });
  } catch (e) { console.error("[Braza] renderBack", e); }
}
function renderAll() {
  try { renderAlbums(); } catch (e) { console.error("[Braza] renderAll albums", e); }
  try { renderNow(); } catch (e) { console.error("[Braza] renderAll now", e); }
  try { renderBack(); } catch (e) { console.error("[Braza] renderAll back", e); }
}

/* ---- Player / áudio real ---- */
const audio = el("audio");
function applyPalette(palette) {
  try {
    const view = el("lyricsView"); if (!view) return;
    const [bg, ...blobs] = palette && palette.length >= 5 ? palette : PALETTES.flowerboy;
    view.style.background = bg;
    const els = view.querySelectorAll(".blob");
    blobs.forEach((c, i) => { if (els[i]) els[i].style.background = c; });
  } catch (e) { console.error("[Braza] applyPalette", e); }
}
function setTrackUI(t) {
  try {
    const previousKey = trackKey(current);
    const nextKey = trackKey(t);
    current = t;
    if (nextKey && nextKey !== previousKey) {
      lyricsTrackKey = nextKey;
      lyricsLoadedFor = "";
      lyricsLines = [];
      lyricsPlain = null;
    }
    setText("playerTitle", t.title);
    setText("playerArtist", t.artist);
    setText("lyricsTitle", t.title);
    setText("lyricsArtist", t.artist);
    setSrc("playerCover", t.cover || "assets/flowerboy.jpg");
    setSrc("lyricsCover", t.cover || "assets/flowerboy.jpg");
    setText("durTime", fmt(t.dur || 180));
    setText("lDur", fmt(t.dur || 180));
    setMax("seek", t.dur || 180); setMax("lSeek", t.dur || 180);
    applyPalette(t.palette || PALETTES.flowerboy);
    renderLyrics();
    renderFavoriteState();
  } catch (e) { console.error("[Braza] setTrackUI", e); }
}
function trackKey(t) { return String(t && (t.videoId || t.video_id || t.title) || ""); }
function renderLyrics() {
  try {
    const box = el("lyricsLines"); if (!box) return;
    box.replaceChildren();
    if (lyricsLines.length) {
      lyricsLines.forEach(line => {
        const p = document.createElement("p");
        p.dataset.t = String(Number(line.time) || 0);
        p.textContent = String(line.text || "");
        box.appendChild(p);
      });
    } else if (lyricsPlain) {
      lyricsPlain.split(/\r?\n/).filter(Boolean).forEach(text => {
        const p = document.createElement("p");
        p.textContent = text;
        box.appendChild(p);
      });
    } else {
      const p = document.createElement("p");
      p.textContent = "Sem letra sincronizada para esta faixa.";
      box.appendChild(p);
    }
  } catch (e) { console.error("[Braza] renderLyrics", e); }
}
async function loadLyrics(track) {
  const key = trackKey(track);
  if (!key || lyricsLoadedFor === key) return;
  const request = ++lyricRequest;
  if (!isTauriNow()) { lyricsLoadedFor = key; renderLyrics(); return; }
  try {
    const result = await invoke("get_lyrics", { artist: track.artist || "", track: track.title || "", album: track.album || "" });
    if (request !== lyricRequest || trackKey(current) !== key) return;
    lyricsLines = (result && Array.isArray(result.lines) ? result.lines : [])
      .map(line => ({ time: Number(line.time) || 0, text: String(line.text || "") }))
      .filter(line => line.text);
    lyricsPlain = result && result.plain ? String(result.plain) : null;
    lyricsTrackKey = key;
    lyricsLoadedFor = key;
    renderLyrics();
  } catch (e) {
    if (request === lyricRequest) {
      lyricsLoadedFor = key;
      renderLyrics();
    }
  }
}
function setPlayIcon(playing) {
  ["playBtn", "lPlay"].forEach(id => {
    const button = el(id);
    if (!button) return;
    button.textContent = playing ? "⏸" : "▶";
    button.title = playing ? "Pausar" : "Tocar";
    button.setAttribute("aria-label", button.title);
    button.setAttribute("aria-pressed", String(playing));
  });
}
async function playTrack(raw) {
  const t0 = normTrack(raw);
  if (!t0 || !t0.title) return;
  const tags = (ALBUMS.find(a => a.title === t0.album) || { tags: [] }).tags;
  if (isTauriNow()) {
    // 1) Resolve o videoId real antes de qualquer coisa: sem ele
    //    resolve_audio("") falha e o player ficava parado em 0:23.
    const vid = await resolveVideoId(t0);
    if (!vid) { alert(`Não achei "${t0.title}" no YouTube Music. Tenta buscar pelo nome exato.`); return; }
    const t = { ...t0, videoId: vid };
    setTrackUI(t);
    // 2) Registra a ouvida (backend salva no PC).
    try {
      const s = await invoke("record_play", { videoId: t.videoId, title: t.title, artist: t.artist, album: t.album || "", coverUrl: t.cover || null, tags });
      state = { ...state, ...s, favorites: new Set(s.favorites || []) };
    } catch (_) { recordLocal(t, tags); }
    renderFavoriteState();
    // 3) Resolve o áudio direto (YouTube) — música inteira.
    try {
      const res = await invoke("resolve_audio", { videoId: t.videoId });
      if (!res || res.needsDecipher || !res.audioUrl) { alert("Essa faixa voltou só com URL cifrada e precisa de decifrador. Não vou tocar outra música no lugar."); return; }
      if (!audio) { alert("O player de áudio não carregou. Fecha e abre o app de novo."); return; }
      audio.src = res.audioUrl;
      await audio.play();
    } catch (e) { alert("Não consegui resolver o áudio dessa faixa: " + e); return; }
    // 4) Letra sincronizada.
    await loadLyrics(t);
  } else {
    recordLocal(t0, tags);
    // Modo navegador (prévia web): prévia de 30s do iTunes, só para teste.
    try {
      const r = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(t0.artist + " " + t0.title)}&media=music&limit=1`);
      const j = await r.json();
      if (j.results && j.results[0] && j.results[0].previewUrl) {
        setTrackUI(t0);
        if (!audio) return;
        audio.src = j.results[0].previewUrl; await audio.play();
      } else { alert("Gravação não encontrada no catálogo de prévia."); return; }
    } catch (_) { alert("Não consegui tocar a prévia agora."); return; }
  }
  setPlayIcon(true);
  renderFavoriteState();
  renderAll(); saveLocal();
}
function recordLocal(t, tags) {
  state.playCounts[t.title] = (state.playCounts[t.title] || 0) + 1;
  state.artistPlays[t.artist] = (state.artistPlays[t.artist] || 0) + 1;
  if (t.album) state.albumPlays[t.album] = (state.albumPlays[t.album] || 0) + 1;
  (tags || []).forEach(tag => { state.tagPlays[tag] = (state.tagPlays[tag] || 0) + 1; });
  state.history = [{ video_id: t.videoId || "", title: t.title, artist: t.artist, album: t.album || "", cover_url: t.cover, played_at: new Date().toISOString(), count: state.playCounts[t.title] },
    ...state.history.filter(h => h.title !== t.title)].slice(0, 200);
  state.nowQueue = [t.title, ...state.nowQueue.filter(x => x !== t.title)].slice(0, 50);
}
function playAlbum(albumId) {
  const a = ALBUMS.find(x => x.id === albumId); if (!a) return;
  const t = TRACKS.find(x => x.artist === a.artist) || TRACKS[0];
  playTrack({ ...t, album: a.title, cover: a.cover, palette: a.palette, title: t.title, artist: a.artist });
}
function togglePlay() {
  if (!audio) return;
  if (!audio.src) { playTrack(current); return; }
  if (audio.paused) audio.play().catch(error => { console.warn("[Braza] play", error); setPlayIcon(false); });
  else audio.pause();
}
if (audio) {
  audio.addEventListener("play", () => setPlayIcon(true));
  audio.addEventListener("pause", () => setPlayIcon(false));
  audio.addEventListener("volumechange", syncVolumeUI);
  audio.addEventListener("timeupdate", () => {
    try {
      const t = audio.currentTime || 0;
      setText("curTime", fmt(t)); setText("lCur", fmt(t));
      setVal("seek", t); setVal("lSeek", t);
      const idx = [...lyricsLines].reverse().findIndex(l => l.time <= t);
      const active = idx === -1 ? -1 : lyricsLines.length - 1 - idx;
      document.querySelectorAll("#lyricsLines p[data-t]").forEach((p, i) => {
        p.classList.toggle("active", i === active);
        if (i === active) p.scrollIntoView({ block: "center", behavior: "smooth" });
      });
    } catch (e) { console.error("[Braza] timeupdate", e); }
  });
  audio.addEventListener("loadedmetadata", () => {
    const duration = Number.isFinite(audio.duration) ? audio.duration : current.dur || 180;
    setMax("seek", duration); setMax("lSeek", duration); setText("durTime", fmt(duration)); setText("lDur", fmt(duration));
  });
  audio.addEventListener("ended", () => { if (!audio.loop) nextTrack(); });
  audio.addEventListener("error", () => setPlayIcon(false));
}
function nextTrack() {
  if (!TRACKS.length) return;
  if (shuffleOn) { playTrack(TRACKS[Math.floor(Math.random() * TRACKS.length)]); return; }
  const i = TRACKS.findIndex(t => t.title === current.title);
  playTrack(TRACKS[(Math.max(-1, i) + 1) % TRACKS.length]);
}
function prevTrack() {
  if (!TRACKS.length) return;
  if (audio && audio.currentTime > 3) { audio.currentTime = 0; return; }
  const i = TRACKS.findIndex(t => t.title === current.title);
  playTrack(TRACKS[(Math.max(0, i) - 1 + TRACKS.length) % TRACKS.length]);
}
function toggleShuffle() {
  shuffleOn = !shuffleOn;
  ["shuffleBtn", "lShuffle"].forEach(id => {
    const b = el(id); if (!b) return;
    b.style.color = shuffleOn ? "var(--mint)" : "";
    b.setAttribute("aria-pressed", String(shuffleOn));
  });
}
function toggleRepeat() {
  if (!audio) return;
  audio.loop = !audio.loop;
  ["repeatBtn", "lRepeat"].forEach(id => {
    const b = el(id); if (!b) return;
    b.style.color = audio.loop ? "var(--mint)" : "";
    b.setAttribute("aria-pressed", String(audio.loop));
  });
}
function syncVolumeUI() {
  if (!audio) return;
  const muted = audio.muted || audio.volume <= 0;
  setVal("vol", muted ? 0 : Math.round(audio.volume * 100));
  const button = el("volMuteBtn");
  if (button) {
    button.textContent = muted ? "🔇" : audio.volume < 0.5 ? "🔉" : "🔊";
    button.title = muted ? "Ativar som" : "Silenciar";
    button.setAttribute("aria-label", button.title);
    button.setAttribute("aria-pressed", String(muted));
  }
}
function setVolumeValue(percent, persist = true) {
  if (!audio) return;
  const value = Math.max(0, Math.min(100, Number(percent) || 0)) / 100;
  if (value > 0) lastVolume = value;
  audio.volume = value;
  audio.muted = value === 0;
  state.volume = value;
  syncVolumeUI();
  if (persist) saveLocal();
}
function toggleMute() {
  if (!audio) return;
  if (audio.muted || audio.volume <= 0) {
    audio.muted = false;
    audio.volume = lastVolume || Number(state.volume) || 0.8;
  } else {
    lastVolume = audio.volume;
    audio.muted = true;
  }
  state.volume = audio.muted ? 0 : audio.volume;
  syncVolumeUI(); saveLocal();
}
function trackFavoriteKey(track) { return String(track && (track.videoId || track.video_id || track.title) || ""); }
function isFavorite(track) {
  if (!(state.favorites instanceof Set)) state.favorites = new Set(state.favorites || []);
  return state.favorites.has(trackFavoriteKey(track)) || state.favorites.has(track && track.title);
}
function renderFavoriteState() {
  const favorite = isFavorite(current);
  const button = el("favBtn");
  if (!button) return;
  button.textContent = favorite ? "♥" : "♡";
  button.title = favorite ? "Remover dos favoritos" : "Adicionar aos favoritos";
  button.setAttribute("aria-label", button.title);
  button.setAttribute("aria-pressed", String(favorite));
}
async function toggleFavorite() {
  const key = trackFavoriteKey(current);
  if (!key) return;
  const wasFavorite = isFavorite(current);
  let synced = false;
  if (isTauriNow()) {
    try {
      const result = await invoke("toggle_favorite", { videoId: current.videoId || current.title });
      if (result && Array.isArray(result.favorites)) {
        state = { ...state, ...result, favorites: new Set(result.favorites) };
        synced = true;
      }
    } catch (error) { console.warn("[Braza] favorite", error); }
  }
  if (!synced) {
    if (wasFavorite) state.favorites.delete(key);
    else state.favorites.add(key);
  }
  renderFavoriteState(); saveLocal();
  if (currentSection) renderSection(currentSection);
}
function setActiveNav(activeId) {
  ["navHome", "navSearch", "navSaved", "navSettings", "navFavorites", "navHistory", "navFiles"].forEach(id => {
    const button = el(id); if (button) button.classList.toggle("active", id === activeId);
  });
}
function emptyMessage(message) {
  const p = document.createElement("p"); p.className = "section-empty"; p.textContent = message; return p;
}
function allKnownTracks() {
  const list = [...TRACKS];
  (state.history || []).forEach(record => {
    const track = normTrack(record);
    if (!track || !track.title) return;
    if (!list.some(item => trackFavoriteKey(item) === trackFavoriteKey(track) || item.title === track.title)) list.push(track);
  });
  return list;
}
function collectionButton(track) {
  const button = document.createElement("button");
  button.className = "collection-track";
  const cover = document.createElement("img"); cover.src = track.cover || "assets/v1.jpg"; cover.alt = "";
  const meta = document.createElement("span"); meta.className = "meta";
  const title = document.createElement("span"); title.className = "title"; title.textContent = track.title || "Faixa";
  const artist = document.createElement("span"); artist.className = "artist"; artist.textContent = track.artist || "Artista desconhecido";
  meta.append(title, artist);
  const play = document.createElement("span"); play.className = "play-mark"; play.textContent = "▶";
  button.append(cover, meta, play);
  button.addEventListener("click", () => playTrack(track));
  return button;
}
function renderSection(page) {
  const content = el("sectionContent"); if (!content) return;
  content.replaceChildren();
  if (page === "favorites" || page === "saved") {
    const favorites = allKnownTracks().filter(isFavorite);
    if (!favorites.length) { content.appendChild(emptyMessage("Ainda não há músicas salvas. Use o coração no player para adicionar uma faixa.")); return; }
    const list = document.createElement("div"); list.className = "collection-list";
    favorites.forEach(track => list.appendChild(collectionButton(track)));
    content.appendChild(list); return;
  }
  if (page === "history") {
    const tracksByPlay = (state.history || []).map(normTrack).filter(track => track && track.title);
    if (!tracksByPlay.length) { content.appendChild(emptyMessage("Seu histórico de reprodução aparecerá aqui.")); return; }
    const list = document.createElement("div"); list.className = "collection-list";
    tracksByPlay.forEach(track => list.appendChild(collectionButton(track)));
    content.appendChild(list); return;
  }
  if (page === "settings") {
    const card = document.createElement("div"); card.className = "settings-card";
    const label = document.createElement("label"); label.htmlFor = "sectionVolume"; label.textContent = "Volume";
    const controls = document.createElement("div"); controls.className = "settings-volume";
    const mute = document.createElement("button"); mute.id = "sectionMute"; mute.type = "button"; mute.className = "volume-toggle";
    mute.textContent = audio && (audio.muted || audio.volume === 0) ? "🔇" : "🔊"; mute.title = "Silenciar ou ativar o som";
    mute.addEventListener("click", toggleMute);
    const range = document.createElement("input"); range.id = "sectionVolume"; range.type = "range"; range.min = "0"; range.max = "100"; range.value = String(audio && !audio.muted ? Math.round(audio.volume * 100) : 0);
    range.setAttribute("aria-label", "Volume"); range.addEventListener("input", event => setVolumeValue(event.target.value));
    controls.append(mute, range);
    const updateButton = document.createElement("button");
    updateButton.id = "checkUpdatesBtn"; updateButton.type = "button"; updateButton.className = "check-update";
    updateButton.textContent = "Verificar atualizações";
    updateButton.addEventListener("click", () => checkUpdate(true));
    const status = document.createElement("p"); status.id = "updateStatus"; status.className = "update-status";
    card.append(label, controls, updateButton, status); content.appendChild(card); return;
  }
  content.appendChild(emptyMessage(page === "files"
    ? "A área de arquivos está pronta. Depois você me diz como quer escolher e organizar suas músicas."
    : "Esta seção está pronta para receber o conteúdo que você escolher."));
}
function showSection(page, navId, title) {
  currentSection = page;
  const home = el("homeView"), section = el("sectionView"), lyrics = el("lyricsView");
  if (home) home.hidden = true;
  if (section) section.hidden = false;
  if (lyrics) lyrics.classList.remove("open");
  closeSearch();
  setText("sectionTitle", title);
  setActiveNav(navId);
  renderSection(page);
}
function showHome() {
  currentSection = null;
  const home = el("homeView"), section = el("sectionView"), lyrics = el("lyricsView");
  if (home) { home.hidden = false; home.scrollTo({ top: 0, behavior: "smooth" }); }
  if (section) section.hidden = true;
  if (lyrics) lyrics.classList.remove("open");
  closeSearch(); setActiveNav("navHome");
}
function openLyrics() {
  const view = el("lyricsView"); if (view) view.classList.add("open");
  if (lyricsLoadedFor !== trackKey(current)) loadLyrics(current);
}
function closeLyrics() { const view = el("lyricsView"); if (view) view.classList.remove("open"); }
on("playBtn", "click", togglePlay); on("lPlay", "click", togglePlay);
on("nextBtn", "click", nextTrack); on("lNext", "click", nextTrack);
on("prevBtn", "click", prevTrack); on("lPrev", "click", prevTrack);
on("shuffleBtn", "click", toggleShuffle); on("lShuffle", "click", toggleShuffle);
on("repeatBtn", "click", toggleRepeat); on("lRepeat", "click", toggleRepeat);
on("heroPlay", "click", () => playTrack(TRACKS[9]));
on("seek", "input", e => { if (audio && audio.readyState > 0) { try { audio.currentTime = +e.target.value; } catch (_) {} } });
on("lSeek", "input", e => { if (audio && audio.readyState > 0) { try { audio.currentTime = +e.target.value; } catch (_) {} } });
on("vol", "input", e => setVolumeValue(e.target.value));
on("volMuteBtn", "click", toggleMute);
on("openLyricsBtn", "click", openLyrics); on("playerCover", "click", openLyrics);
on("closeLyrics", "click", closeLyrics); on("sectionBack", "click", showHome); on("navHome", "click", showHome);
on("navSaved", "click", () => showSection("saved", "navSaved", "Salvos"));
on("navFavorites", "click", () => showSection("favorites", "navFavorites", "Favoritos"));
on("navSettings", "click", () => showSection("settings", "navSettings", "Configurações"));
on("heroSettingsBtn", "click", () => showSection("settings", "navSettings", "Configurações"));
on("navHistory", "click", () => showSection("history", "navHistory", "Histórico"));
on("navFiles", "click", () => showSection("files", "navFiles", "Arquivos"));
on("favBtn", "click", toggleFavorite);
on("lyricsLines", "click", event => {
  const line = event.target.closest("p[data-t]");
  if (line && audio && Number.isFinite(Number(line.dataset.t))) {
    try { audio.currentTime = Number(line.dataset.t); } catch (_) {}
  }
});

/* ---- Fechar o app (barra de título própria, sem a branca) ---- */
async function closeApp() {
  try { await invoke("close_app", {}); return; } catch (_) {}
  try { window.close(); } catch (_) {}
}
on("closeAppBtn", "click", closeApp);

/* ---- Busca com sugestões ao digitar (Spotify/YouTube) ---- */
let searchSeq = 0, searchTimer = null;
function localMatches(q) {
  q = q.toLowerCase();
  const seen = new Set(), out = [];
  const push = t => { const k = t.title + "|" + t.artist; if (!seen.has(k) && (t.title.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q))) { seen.add(k); out.push(t); } };
  TRACKS.forEach(push);
  ALBUMS.forEach(a => push({ title: a.title, artist: a.artist, album: a.title, cover: a.cover, dur: 0 }));
  return out.slice(0, 6);
}
async function liveSearch(q) {
  const mySeq = ++searchSeq;
  const box = el("sugBox"); if (!box) return;
  q = String(q || "");
  if (q.trim().length < 2) { box.innerHTML = ""; return; }
  const local = localMatches(q);
  box.innerHTML = `<h3>No Braza</h3>` + (local.map(t => sugItem(t)).join("") || `<p class="search-empty">Nada por aqui ainda.</p>`) + `<h3>Mais resultados</h3><p class="search-empty">Buscando…</p>`;
  bindSug();
  let online = [];
  if (isTauriNow()) {
    try {
      const raw = await invoke("search_music", { query: q });
      online = (raw || []).map(normTrack).filter(Boolean);
    } catch (_) { online = []; }
  } else {
    try {
      const r = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&limit=8`);
      const j = await r.json();
      online = (j.results || []).map(x => ({ videoId: "", title: x.trackName, artist: x.artistName, album: x.collectionName || "", dur: Math.round((x.trackTimeMillis || 0) / 1000), cover: (x.artworkUrl100 || "").replace("100x100", "200x200") }));
    } catch (_) { online = []; }
  }
  if (mySeq !== searchSeq) return; // resposta atrasada, ignora
  const seen = new Set(local.map(t => t.title + "|" + t.artist));
  online = online.filter(t => !seen.has(t.title + "|" + t.artist));
  const input = el("searchInput");
  box.innerHTML = `<h3>No Braza</h3>` + (local.map(t => sugItem(t)).join("") || `<p class="search-empty">Nada por aqui ainda.</p>`)
    + `<h3>Mais resultados</h3>` + (online.map(t => sugItem(t)).join("") || `<p class="search-empty">Nenhum resultado online. <button data-retry="1">Tentar de novo</button></p>`);
  bindSug();
  const retry = box.querySelector("[data-retry]");
  if (retry) retry.onclick = () => liveSearch(input ? input.value : q);
  window._lastOnline = online;
}
function sugItem(t) {
  return `<button class="sug-item" data-title="${(t.title || "").replace(/"/g, "")}" data-artist="${(t.artist || "").replace(/"/g, "")}">
    <img src="${t.cover || "assets/v1.jpg"}" alt=""><span style="text-align:left;min-width:0">
    <div class="t">${t.title || ""}</div><div class="a">${t.artist || ""}${t.album ? " · " + t.album : ""}</div></span>
    <span style="margin-left:auto;color:var(--muted);font-size:12px">${t.dur ? fmt(t.dur) : ""}</span></button>`;
}
function bindSug() {
  document.querySelectorAll(".sug-item").forEach(elm => { elm.onclick = () => {
    const title = elm.dataset.title || "", artist = elm.dataset.artist || "";
    const matches = x => x.title === title && normKey(x.artist) === normKey(artist);
    const found = TRACKS.find(matches)
      || (window._lastOnline || []).find(matches)
      || { title, artist, album: "", dur: 180, cover: "assets/v1.jpg", videoId: "" };
    closeSearch();
    playTrack(normTrack(found));
  }; });
}
function openSearch() {
  const section = el("sectionView"), home = el("homeView"), view = el("searchView");
  if (section) section.hidden = true;
  if (home) home.hidden = false;
  currentSection = null;
  closeLyrics(); setActiveNav("navSearch");
  if (view) view.classList.add("open");
  const input = el("searchInput"); if (input) input.focus();
}
function closeSearch() {
  const view = el("searchView"); if (view) view.classList.remove("open");
  if (!currentSection) setActiveNav("navHome");
}
on("navSearch", "click", openSearch);
on("closeSearch", "click", closeSearch);
on("clearSearch", "click", () => {
  const input = el("searchInput"); if (input) { input.value = ""; input.focus(); }
  searchSeq++;
  const clear = el("clearSearch"); if (clear) clear.classList.remove("show");
  const box = el("sugBox"); if (box) box.innerHTML = "";
});
on("searchInput", "input", event => {
  const clear = el("clearSearch"); if (clear) clear.classList.toggle("show", !!event.target.value);
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => liveSearch(event.target.value), 280);
});
on("searchInput", "keydown", event => {
  if (event.key === "Enter") { event.preventDefault(); liveSearch(event.target.value); }
});
on("doSearch", "click", () => { const input = el("searchInput"); liveSearch(input ? input.value : ""); });
document.addEventListener("keydown", event => {
  if (event.key === "Escape") { closeSearch(); closeLyrics(); }
});

/* ---- Atualização via GitHub Releases ---- */
let pendingUpdate = null;
async function checkUpdate(showStatus = false) {
  if (!isTauriNow()) {
    if (showStatus) setText("updateStatus", "A verificação está disponível no aplicativo instalado.");
    return;
  }
  try {
    const info = await invoke("check_update");
    const latestVersion = info && (info.latestVersion || info.latest_version) || "";
    const currentVersion = info && (info.currentVersion || info.current_version) || "";
    const downloadUrl = info && (info.downloadUrl || info.download_url) || "";
    pendingUpdate = { ...info, latestVersion, currentVersion, downloadUrl };
    if (info && info.available && downloadUrl) {
      setText("updateText", `Braza ${latestVersion} disponível (você está na ${currentVersion}).`);
      const modal = el("updateModal"); if (modal) modal.classList.add("open");
      setText("updateStatus", `Versão ${latestVersion} disponível.`);
    } else if (showStatus) {
      setText("updateStatus", currentVersion
        ? `Você já está na versão mais recente (${currentVersion}).`
        : "Não encontrei uma atualização disponível.");
    }
  } catch (error) {
    if (showStatus) setText("updateStatus", "Não consegui consultar as atualizações agora.");
    console.warn("[Braza] check update", error);
  }
}
on("updateLater", "click", () => { const m = el("updateModal"); if (m) m.classList.remove("open"); });
on("updateNow", "click", async () => {
  if (!pendingUpdate || !pendingUpdate.downloadUrl) return;
  setText("updateNow", "Baixando…");
  try { await invoke("apply_update", { downloadUrl: pendingUpdate.downloadUrl }); }
  catch (e) { alert("Não consegui baixar a atualização: " + e); setText("updateNow", "Atualizar agora"); }
});
setVolumeValue(Number(state.volume ?? 0.8) * 100, false);

/* ---- Boot: render síncrono primeiro, depois o estado salvo ---- */
try { setTrackUI(current); } catch (e) { console.error("[Braza] boot UI", e); }
try { renderAll(); } catch (e) { console.error("[Braza] boot render", e); }
try { applyPalette(PALETTES.flowerboy); } catch (e) { console.error("[Braza] boot palette", e); }
(async () => {
  try { await loadState(); } catch (_) {}
  try {
    setVolumeValue(Number(state.volume ?? 0.8) * 100, false);
    setTrackUI(current); renderAll(); renderFavoriteState();
  } catch (e) { console.error("[Braza] boot state", e); }
  try { await checkUpdate(); } catch (_) {}
})();
