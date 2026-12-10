# Arquitetura do Braza

## Visão geral

```
┌─────────────────────────────┐
│  Frontend (src/)            │  HTML/CSS/JS, sem build.
│  Telas: inicial, letras,    │  Chama o backend via Tauri
│  busca, player, atualização  │  `invoke`. Sem Tauri, cai no
└──────────────┬──────────────┘  modo de demonstração.
               │ invoke
┌──────────────▼──────────────┐
│  Backend Rust (src-tauri/)  │
│  main.rs: comandos Tauri    │
│  youtube.rs: InnerTube      │──► music.youtube.com
│  lyrics.rs: LRClib          │──► lrclib.net
│  history.rs: estado em disco│──► %APPDATA%\Braza\braza-state.json
│  recommend.rs: pontuação    │
│  updater.rs: GitHub Releases│──► api.github.com/repos/.../braza-releases
└─────────────────────────────┘
```

## Música inteira (não só prévia)

1. O usuário digita na busca. O frontend sugere ao digitar
   (local primeiro, depois online) e chama `search_music`.
2. `youtube.rs::search_music` faz POST no InnerTube do YouTube
   Music (`WEB_REMIX`) e devolve faixas reais com `video_id`.
3. Ao tocar, o frontend chama `resolve_audio(video_id)`.
   `youtube.rs::resolve_audio` faz POST no endpoint `player` e
   escolhe o melhor formato só de áudio em
   `streamingData.adaptiveFormats` (opus/m4a, maior bitrate).
4. A URL do googlevideo vai para o `<audio>` e toca a música
   inteira. O `timeupdate` do áudio move a barra, o tempo e a
   letra sincronizada. Sem página, sem anúncio.
5. Se a faixa voltar só com `signatureCipher`, o backend devolve
   `needs_decipher = true` e o frontend avisa — nunca toca cover
   ou karaokê fingindo ser a faixa pedida.

Limite conhecido: se o YouTube passar a exigir decifrador em
todas as faixas, é preciso implementar o decifrador (mesma ideia
do `bgutils.js` do app antigo). Isso está anotado no README como
próximo passo, não como algo já feito.

## Listas dinâmicas e recomendação

- Cada play chama `record_play`, que atualiza `play_counts`,
  `artist_plays`, `tag_plays`, `album_plays`, o histórico e a
  fila do Ouvindo agora, e salva em disco na hora.
- `recommend::album_score` soma tendência + artista + álbum +
  estilo + recência. `rank_albums` reordena Principais álbuns
  imediatamente, com selo "Em alta" / "Você ouve" / "Pra você".
- Ao abrir, `BrazaState::load()` restaura tudo — nada de voltar
  às mesmas músicas ao fechar e reabrir.

## Atualização

- Ao abrir, `check_update` consulta
  `GET /repos/guilhermerpedrony-create/braza-releases/releases/latest`.
- Se `latest > instalada` e houver `.exe` anexado, o frontend
  mostra "Nova atualização — Atualizar agora ou depois".
- "Atualizar agora" baixa para `%TEMP%\BrazaUpdate\Braza-new.exe`
  e, no Windows, gera um `.bat` que espera o processo sair, troca
  o `.exe` e relança o app. "Depois" só fecha o diálogo.
- O repositório `braza-releases` ainda não foi criado. Criar só
  com confirmação do Guilherme.

## v0.1.1 — o que quebrou na v0.1.0 e foi corrigido

O .exe v0.1.0 abria na tela inicial e ficava só nela: nenhum botão
funcionava e as listas apareciam vazias.

- **Detecção Tauri:** em Tauri v2, `window.__TAURI__` só existe com
  `app.withGlobalTauri: true` — o `tauri.conf.json` da v0.1.0 não
  tinha isso, então `isTauri` era sempre `false` no .exe, o `invoke`
  nunca acontecia e o app caía no modo de demonstração do navegador.
  Corrigido com `withGlobalTauri: true` e fallback para
  `window.__TAURI_INTERNALS__.invoke` no `app.js`.
- **Faixas sem videoId:** todas as faixas do catálogo local têm
  `videoId: ""`. O play chamava `resolve_audio("")` e falhava, e o
  player ficava parado em 0:23. Agora o play busca o `videoId` real
  por título/artista (`search_music`) antes de resolver o áudio,
  só aceitando o resultado cujo título bate — nunca outra música.
- **Render travado:** o boot esperava `loadState()` (await) antes
  de renderizar. Agora o render inicial é síncrono, antes de
  qualquer await, e cada seção tem try/catch próprio; elemento
  ausente não trava o script (`window.onerror` só registra).
- **Barra branca:** `decorations: false` no `tauri.conf.json`;
  barra de título própria na página preta, com X no canto superior
  direito (`close_app` no Rust, via `app.exit`) e área de arrastar
  (`data-tauri-drag-region`), sem que o X seja arrastável.
- **Selo "New! Click to configure"** removido (não fazia nada).

## Visual

Tokens exatos da prévia aprovada (inspeção do artefato my-wave):
fundo `#0a0a0a`, texto `#f4f4f2`, menta `#d9f2c2`, Poppins nos
títulos, Inter no corpo, sidebar 52px, hero Braza 92px, grids de
9 álbuns / 3 colunas de faixas / 9 cartões de Voltar a ouvir,
player fixo inferior, tela de letras com 4 blobs animados e
paleta por álbum (ex.: Flower Boy `#5c2d08 / #e8490f / #ff8a00 /
#a86e00 / #2e1c05`), breakpoints 1250px e 760px.
Fontes já embutidas localmente em `src/assets/fonts/` com
`@font-face` no `styles.css` (2026-12-09) — o app não depende
mais do Google Fonts. Ícones do Windows em `src-tauri/icons/`
e capas em `src/assets/` também já estão no lugar.
