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
let state = { history: [], playCounts: {}, artistPlays: {}, tagPlays: {}, albumPlays: {}, favorites: new Set(), nowQueue: [], currentVideoId: null, currentPosition: 0 };
let current = TRACKS[9];
let lyricsLines = LYRICS_SEE_YOU_AGAIN.map(([time, text]) => ({ time, text }));
let shuffleOn = false;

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
    current = t;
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
  } catch (e) { console.error("[Braza] setTrackUI", e); }
}
function renderLyrics() {
  try {
    const box = el("lyricsLines"); if (!box) return;
    box.innerHTML = lyricsLines.map(l => `<p data-t="${l.time}">${l.text}</p>`).join("")
      || `<p>Sem letra sincronizada para esta faixa.</p>`;
  } catch (e) { console.error("[Braza] renderLyrics", e); }
}
function setPlayIcon(playing) {
  setText("playBtn", playing ? "⏸" : "▶");
  setText("lPlay", playing ? "⏸" : "▶");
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
    // 3) Resolve o áudio direto (YouTube) — música inteira.
    try {
      const res = await invoke("resolve_audio", { videoId: t.videoId });
      if (!res || res.needsDecipher || !res.audioUrl) { alert("Essa faixa voltou só com URL cifrada e precisa de decifrador. Não vou tocar outra música no lugar."); return; }
      if (!audio) { alert("O player de áudio não carregou. Fecha e abre o app de novo."); return; }
      audio.src = res.audioUrl;
      await audio.play();
    } catch (e) { alert("Não consegui resolver o áudio dessa faixa: " + e); return; }
    // 4) Letra sincronizada.
    try {
      const ly = await invoke("get_lyrics", { artist: t.artist, track: t.title, album: t.album || "" });
      if (ly.lines && ly.lines.length) lyricsLines = ly.lines;
      renderLyrics();
    } catch (_) {}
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
  renderAll(); saveLocal();
}
function recordLocal(t, tags) {
  state.playCounts[t.title] = (state.playCounts[t.title] || 0) + 1;
  state.artistPlays[t.artist] = (state.artistPlays[t.artist] || 0) + 1;
  if (t.album) state.albumPlays[t.album] = (state.albumPlays[t.album] || 0) + 1;
  (tags || []).forEach(tag => { state.tagPlays[tag] = (state.tagPlays[tag] || 0) + 1; });
  state.history = [{ title: t.title, artist: t.artist, album: t.album || "", cover_url: t.cover, played_at: new Date().toISOString(), count: state.playCounts[t.title] },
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
  if (audio.paused) { audio.play().catch(() => {}); setPlayIcon(true); }
  else { audio.pause(); setPlayIcon(false); }
}
if (audio) {
  audio.addEventListener("timeupdate", () => {
    try {
      const t = audio.currentTime || 0, d = audio.duration || current.dur || 180;
      setText("curTime", fmt(t)); setText("lCur", fmt(t));
      setVal("seek", t); setVal("lSeek", t);
      const idx = [...lyricsLines].reverse().findIndex(l => l.time <= t);
      const active = idx === -1 ? -1 : lyricsLines.length - 1 - idx;
      document.querySelectorAll("#lyricsLines p").forEach((p, i) => {
        p.classList.toggle("active", i === active);
        if (i === active) p.scrollIntoView({ block: "center", behavior: "smooth" });
      });
    } catch (e) { console.error("[Braza] timeupdate", e); }
  });
  audio.addEventListener("ended", () => { try { nextTrack(); } catch (_) {} });
}
function nextTrack() {
  if (shuffleOn) { playTrack(TRACKS[Math.floor(Math.random() * TRACKS.length)]); return; }
  const i = TRACKS.findIndex(t => t.title === current.title);
  playTrack(TRACKS[(i + 1) % TRACKS.length]);
}
function prevTrack() {
  const i = TRACKS.findIndex(t => t.title === current.title);
  playTrack(TRACKS[(i - 1 + TRACKS.length) % TRACKS.length]);
}
function toggleShuffle() {
  shuffleOn = !shuffleOn;
  ["shuffleBtn", "lShuffle"].forEach(id => { const b = el(id); if (b) b.style.color = shuffleOn ? "var(--mint)" : ""; });
}
function toggleRepeat() {
  if (!audio) return;
  audio.loop = !audio.loop;
  ["repeatBtn", "lRepeat"].forEach(id => { const b = el(id); if (b) b.style.color = audio.loop ? "var(--mint)" : ""; });
}
on("playBtn", "click", togglePlay); on("lPlay", "click", togglePlay);
on("nextBtn", "click", nextTrack); on("lNext", "click", nextTrack);
on("prevBtn", "click", prevTrack); on("lPrev", "click", prevTrack);
on("shuffleBtn", "click", toggleShuffle); on("lShuffle", "click", toggleShuffle);
on("repeatBtn", "click", toggleRepeat); on("lRepeat", "click", toggleRepeat);
on("heroPlay", "click", () => playTrack(TRACKS[9]));
on("seek", "input", e => { if (audio) audio.currentTime = +e.target.value; });
on("lSeek", "input", e => { if (audio) audio.currentTime = +e.target.value; });
on("vol", "input", e => { if (audio) audio.volume = e.target.value / 100; });
on("openLyricsBtn", "click", () => { const v = el("lyricsView"); if (v) v.classList.add("open"); });
on("playerCover", "click", () => { const v = el("lyricsView"); if (v) v.classList.add("open"); });
on("closeLyrics", "click", () => { const v = el("lyricsView"); if (v) v.classList.remove("open"); });
on("navHome", "click", () => {
  const lv = el("lyricsView"); if (lv) lv.classList.remove("open");
  closeSearch();
  const main = el("homeView"); if (main) main.scrollTo({ top: 0, behavior: "smooth" });
});
on("favBtn", "click", async () => {
  if (isTauriNow()) { try { await invoke("toggle_favorite", { videoId: current.videoId || current.title }); } catch (_) {} }
  if (state.favorites.has(current.title)) state.favorites.delete(current.title);
  else state.favorites.add(current.title);
  setText("favBtn", state.favorites.has(current.title) ? "♥" : "♡");
  saveLocal();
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
  const box = el("sugBox"); if (!box) return;
  if (q.trim().length < 2) { box.innerHTML = ""; return; }
  const local = localMatches(q);
  box.innerHTML = `<h3>No Braza</h3>` + (local.map(t => sugItem(t)).join("") || `<p class="search-empty">Nada por aqui ainda.</p>`) + `<h3>Mais resultados</h3><p class="search-empty">Buscando…</p>`;
  bindSug();
  const mySeq = ++searchSeq;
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
    const found = TRACKS.find(x => x.title === elm.dataset.title)
      || (window._lastOnline || []).find(x => x.title === elm.dataset.title)
      || { title: elm.dataset.title, artist: elm.dataset.artist, album: "", dur: 180, cover: "assets/v1.jpg", videoId: "" };
    closeSearch();
    playTrack(normTrack(found));
  }; });
}
function openSearch() { const v = el("searchView"); if (v) v.classList.add("open"); const i = el("searchInput"); if (i) i.focus(); }
function closeSearch() { const v = el("searchView"); if (v) v.classList.remove("open"); }
on("navSearch", "click", openSearch);
on("closeSearch", "click", closeSearch);
on("clearSearch", "click", () => {
  const i = el("searchInput"); if (i) { i.value = ""; i.focus(); }
  const c = el("clearSearch"); if (c) c.classList.remove("show");
  const box = el("sugBox"); if (box) box.innerHTML = "";
});
on("searchInput", "input", e => {
  const c = el("clearSearch"); if (c) c.classList.toggle("show", !!e.target.value);
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => liveSearch(e.target.value), 280);
});
on("doSearch", "click", () => { const i = el("searchInput"); liveSearch(i ? i.value : ""); });
document.addEventListener("keydown", e => {
  if (e.key === "Escape") { closeSearch(); const lv = el("lyricsView"); if (lv) lv.classList.remove("open"); }
});

/* ---- Atualização via GitHub Releases ---- */
let pendingUpdate = null;
async function checkUpdate() {
  if (!isTauriNow()) return;
  try {
    const info = await invoke("check_update");
    if (info && info.available) {
      pendingUpdate = info;
      setText("updateText", `Braza ${info.latestVersion} disponível (você está na ${info.currentVersion}).`);
      const m = el("updateModal"); if (m) m.classList.add("open");
    }
  } catch (_) {}
}
on("updateLater", "click", () => { const m = el("updateModal"); if (m) m.classList.remove("open"); });
on("updateNow", "click", async () => {
  if (!pendingUpdate || !pendingUpdate.downloadUrl) return;
  setText("updateNow", "Baixando…");
  try { await invoke("apply_update", { downloadUrl: pendingUpdate.downloadUrl }); }
  catch (e) { alert("Não consegui baixar a atualização: " + e); setText("updateNow", "Atualizar agora"); }
});

/* ---- Boot: render síncrono primeiro, depois o estado salvo ---- */
try { setTrackUI(current); } catch (e) { console.error("[Braza] boot UI", e); }
try { renderAll(); } catch (e) { console.error("[Braza] boot render", e); }
try { applyPalette(PALETTES.flowerboy); } catch (e) { console.error("[Braza] boot palette", e); }
(async () => {
  try { await loadState(); } catch (_) {}
  try { setTrackUI(current); renderAll(); } catch (e) { console.error("[Braza] boot state", e); }
  try { await checkUpdate(); } catch (_) {}
})();
