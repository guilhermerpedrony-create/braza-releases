/* Braza — frontend (Tauri + fallback navegador).
   Mesma interface da prévia aprovada. Quando roda no Tauri, chama o
   backend Rust via `window.__TAURI__.core.invoke`. Quando aberto no
   navegador (sem Tauri), cai no modo de demonstração: busca local +
   prévia de 30s e histórico no localStorage. A música inteira, via
   stream direto do YouTube, só existe com o backend Rust (.exe). */

const isTauri = !!(window.__TAURI__ && window.__TAURI__.core);
async function invoke(cmd, args) {
  if (!isTauri) throw new Error("sem Tauri");
  return window.__TAURI__.core.invoke(cmd, args || {});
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
  if (isTauri) {
    try { const s = await invoke("get_state"); state = { ...state, ...s, favorites: new Set(s.favorites || []) }; return; } catch (_) {}
  }
  loadLocal();
}
function fmt(s) { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }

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

/* ---- Render ---- */
const $ = id => document.getElementById(id);
function renderAlbums() {
  const ranked = [...ALBUMS].sort((a, b) => albumScore(b) - albumScore(a));
  $("albumsGrid").innerHTML = ranked.map(a => {
    const [badge, cls] = badgeFor(a);
    return `<button class="album" data-album="${a.id}">
      <img src="${a.cover}" alt="${a.title}" onerror="this.style.background='#222'">
      <div class="t">${a.title}</div><div class="a">${a.artist}</div>
      <span class="tag ${cls}">${badge}</span></button>`;
  }).join("");
  const top = ranked[0];
  $("albumsHint").textContent = top && (state.artistPlays[top.artist] || 0) > 0
    ? `Em alta agora · pesando ${top.artist}` : "Em alta agora";
  document.querySelectorAll(".album").forEach(el => el.onclick = () => playAlbum(el.dataset.album));
}
function renderNow() {
  const queue = state.nowQueue.length ? state.nowQueue : TRACKS.slice(0, 9).map(t => t.title);
  const list = queue.slice(0, 9).map(key => TRACKS.find(t => t.title === key || t.videoId === key) || TRACKS[0]);
  $("nowList").innerHTML = list.map(t => {
    const playing = current && current.title === t.title;
    return `<button class="track ${playing ? "playing" : ""}" data-track="${t.title}">
      <img src="${t.cover}" alt=""><span style="min-width:0;text-align:left">
      <div class="tt">${t.title}</div><div class="aa">${t.artist}</div></span>
      ${playing ? '<span class="eq"><i></i><i></i><i></i></span>' : ""}
      <span class="dur">${fmt(t.dur)}</span></button>`;
  }).join("");
  document.querySelectorAll(".track").forEach(el => el.onclick = () => {
    const t = TRACKS.find(x => x.title === el.dataset.track); if (t) playTrack(t);
  });
}
function renderBack() {
  const hist = state.history.slice(0, 9);
  const items = hist.length ? hist : TRACKS.slice(0, 9).map(t => ({ title: t.title, cover_url: t.cover }));
  $("backRow").innerHTML = items.map(h => `<button class="back-card" data-title="${h.title}">
    <img src="${h.cover_url || h.cover || 'assets/v1.jpg'}" alt=""><span>${h.title}</span></button>`).join("");
  document.querySelectorAll(".back-card").forEach(el => el.onclick = () => {
    const t = TRACKS.find(x => x.title === el.dataset.title); if (t) playTrack(t);
  });
}
function renderAll() { renderAlbums(); renderNow(); renderBack(); }

/* ---- Player / áudio real ---- */
const audio = $("audio");
function applyPalette(palette) {
  const view = $("lyricsView");
  const [bg, ...blobs] = palette && palette.length >= 5 ? palette : PALETTES.flowerboy;
  view.style.background = bg;
  const els = view.querySelectorAll(".blob");
  blobs.forEach((c, i) => { if (els[i]) els[i].style.background = c; });
}
function setTrackUI(t) {
  current = t;
  $("playerTitle").textContent = t.title;
  $("playerArtist").textContent = t.artist;
  $("lyricsTitle").textContent = t.title;
  $("lyricsArtist").textContent = t.artist;
  $("playerCover").src = t.cover || "assets/flowerboy.jpg";
  $("lyricsCover").src = t.cover || "assets/flowerboy.jpg";
  $("durTime").textContent = fmt(t.dur || 180);
  $("lDur").textContent = fmt(t.dur || 180);
  $("seek").max = t.dur || 180; $("lSeek").max = t.dur || 180;
  applyPalette(t.palette || PALETTES.flowerboy);
  renderLyrics();
}
function renderLyrics() {
  $("lyricsLines").innerHTML = lyricsLines.map(l => `<p data-t="${l.time}">${l.text}</p>`).join("")
    || `<p>Sem letra sincronizada para esta faixa.</p>`;
}
async function playTrack(t) {
  setTrackUI(t);
  // Registra a ouvida (backend salva no PC; navegador salva local).
  const tags = (ALBUMS.find(a => a.title === t.album) || { tags: [] }).tags;
  if (isTauri) {
    try {
      const s = await invoke("record_play", { videoId: t.videoId || t.title, title: t.title, artist: t.artist, album: t.album || "", coverUrl: t.cover || null, tags });
      state = { ...state, ...s, favorites: new Set(s.favorites || []) };
    } catch (_) { recordLocal(t, tags); }
    // Resolve o áudio direto (YouTube) — música inteira.
    try {
      const res = await invoke("resolve_audio", { videoId: t.videoId });
      if (res.needsDecipher || !res.audioUrl) { alert("Essa faixa voltou só com URL cifrada e precisa de decifrador. Não vou tocar outra música no lugar."); return; }
      audio.src = res.audioUrl;
      await audio.play();
    } catch (e) { alert("Não consegui resolver o áudio dessa faixa: " + e); return; }
    try {
      const ly = await invoke("get_lyrics", { artist: t.artist, track: t.title, album: t.album || "" });
      if (ly.lines && ly.lines.length) lyricsLines = ly.lines;
      renderLyrics();
    } catch (_) {}
  } else {
    recordLocal(t, tags);
    // Modo navegador (prévia web): prévia de 30s do iTunes, só para teste.
    try {
      const r = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(t.artist + " " + t.title)}&media=music&limit=1`);
      const j = await r.json();
      if (j.results && j.results[0] && j.results[0].previewUrl) { audio.src = j.results[0].previewUrl; await audio.play(); }
      else { alert("Gravação não encontrada no catálogo de prévia."); return; }
    } catch (_) { alert("Não consegui tocar a prévia agora."); return; }
  }
  $("playBtn").textContent = "⏸"; $("lPlay").textContent = "⏸";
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
  if (audio.paused) { audio.play(); $("playBtn").textContent = "⏸"; $("lPlay").textContent = "⏸"; }
  else { audio.pause(); $("playBtn").textContent = "▶"; $("lPlay").textContent = "▶"; }
}
audio.addEventListener("timeupdate", () => {
  const t = audio.currentTime || 0, d = audio.duration || current.dur || 180;
  $("curTime").textContent = fmt(t); $("lCur").textContent = fmt(t);
  $("seek").value = t; $("lSeek").value = t;
  const idx = [...lyricsLines].reverse().findIndex(l => l.time <= t);
  const active = idx === -1 ? -1 : lyricsLines.length - 1 - idx;
  document.querySelectorAll("#lyricsLines p").forEach((p, i) => {
    p.classList.toggle("active", i === active);
    if (i === active) p.scrollIntoView({ block: "center", behavior: "smooth" });
  });
});
audio.addEventListener("ended", () => { nextTrack(); });
function nextTrack() {
  const i = TRACKS.findIndex(t => t.title === current.title);
  playTrack(TRACKS[(i + 1) % TRACKS.length]);
}
function prevTrack() {
  const i = TRACKS.findIndex(t => t.title === current.title);
  playTrack(TRACKS[(i - 1 + TRACKS.length) % TRACKS.length]);
}
$("playBtn").onclick = togglePlay; $("lPlay").onclick = togglePlay;
$("nextBtn").onclick = nextTrack; $("lNext").onclick = nextTrack;
$("prevBtn").onclick = prevTrack; $("lPrev").onclick = prevTrack;
$("heroPlay").onclick = () => playTrack(TRACKS[9]);
$("seek").oninput = e => { audio.currentTime = +e.target.value; };
$("lSeek").oninput = e => { audio.currentTime = +e.target.value; };
$("vol").oninput = e => { audio.volume = e.target.value / 100; };
$("openLyricsBtn").onclick = () => $("lyricsView").classList.add("open");
$("playerCover").onclick = () => $("lyricsView").classList.add("open");
$("closeLyrics").onclick = () => $("lyricsView").classList.remove("open");
$("favBtn").onclick = async () => {
  if (isTauri) { try { await invoke("toggle_favorite", { videoId: current.videoId || current.title }); } catch (_) {} }
  state.favorites.has(current.title) ? state.favorites.delete(current.title) : state.favorites.add(current.title);
  $("favBtn").textContent = state.favorites.has(current.title) ? "♥" : "♡";
  saveLocal();
};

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
  const box = $("sugBox");
  if (q.trim().length < 2) { box.innerHTML = ""; return; }
  const local = localMatches(q);
  box.innerHTML = `<h3>No Braza</h3>` + (local.map(t => sugItem(t)).join("") || `<p class="search-empty">Nada por aqui ainda.</p>`) + `<h3>Mais resultados</h3><p class="search-empty">Buscando…</p>`;
  bindSug();
  const mySeq = ++searchSeq;
  let online = [];
  if (isTauri) {
    try { online = await invoke("search_music", { query: q }); } catch (_) { online = []; }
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
  box.innerHTML = `<h3>No Braza</h3>` + (local.map(t => sugItem(t)).join("") || `<p class="search-empty">Nada por aqui ainda.</p>`)
    + `<h3>Mais resultados</h3>` + (online.map(t => sugItem(t)).join("") || `<p class="search-empty">Nenhum resultado online. <button onclick="liveSearch(document.getElementById('searchInput').value)">Tentar de novo</button></p>`);
  bindSug();
  window._lastOnline = online;
}
function sugItem(t) {
  return `<button class="sug-item" data-title="${(t.title || "").replace(/"/g, "")}" data-artist="${(t.artist || "").replace(/"/g, "")}">
    <img src="${t.cover || "assets/v1.jpg"}" alt=""><span style="text-align:left;min-width:0">
    <div class="t">${t.title || ""}</div><div class="a">${t.artist || ""}${t.album ? " · " + t.album : ""}</div></span>
    <span style="margin-left:auto;color:var(--muted);font-size:12px">${t.dur ? fmt(t.dur) : ""}</span></button>`;
}
function bindSug() {
  document.querySelectorAll(".sug-item").forEach(el => el.onclick = () => {
    const t = TRACKS.find(x => x.title === el.dataset.title)
      || (window._lastOnline || []).find(x => x.title === el.dataset.title)
      || { title: el.dataset.title, artist: el.dataset.artist, album: "", dur: 180, cover: "assets/v1.jpg", videoId: "" };
    closeSearch();
    playTrack(t);
  });
}
function openSearch() { $("searchView").classList.add("open"); $("searchInput").focus(); }
function closeSearch() { $("searchView").classList.remove("open"); }
$("navSearch").onclick = openSearch;
$("closeSearch").onclick = closeSearch;
$("clearSearch").onclick = () => { $("searchInput").value = ""; $("clearSearch").classList.remove("show"); $("sugBox").innerHTML = ""; $("searchInput").focus(); };
$("searchInput").addEventListener("input", e => {
  $("clearSearch").classList.toggle("show", !!e.target.value);
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => liveSearch(e.target.value), 280);
});
$("doSearch").onclick = () => liveSearch($("searchInput").value);

/* ---- Atualização via GitHub Releases ---- */
let pendingUpdate = null;
async function checkUpdate() {
  if (!isTauri) return;
  try {
    const info = await invoke("check_update");
    if (info && info.available) {
      pendingUpdate = info;
      $("updateText").textContent = `Braza ${info.latestVersion} disponível (você está na ${info.currentVersion}).`;
      $("updateModal").classList.add("open");
    }
  } catch (_) {}
}
$("updateLater").onclick = () => $("updateModal").classList.remove("open");
$("updateNow").onclick = async () => {
  if (!pendingUpdate || !pendingUpdate.downloadUrl) return;
  $("updateNow").textContent = "Baixando…";
  try { await invoke("apply_update", { downloadUrl: pendingUpdate.downloadUrl }); }
  catch (e) { alert("Não consegui baixar a atualização: " + e); $("updateNow").textContent = "Atualizar agora"; }
};

/* ---- Boot ---- */
(async () => {
  await loadState();
  setTrackUI(current);
  renderAll();
  applyPalette(PALETTES.flowerboy);
  checkUpdate();
})();
