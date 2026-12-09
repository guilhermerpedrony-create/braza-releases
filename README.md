# Braza — aplicativo de música para Windows (Rust + Tauri)

Aplicativo de música leve para Windows, com o nome **Braza**.
Recria o aplicativo antigo do Guilherme, no mesmo visual das duas telas
aprovadas na prévia web (`my-wave`): a tela inicial **Braza** e a tela de
letras com fundo que mexe de leve e muda de cor com a capa.

> **O que é esta pasta?** É o projeto-fonte do Braza em Rust/Tauri.
> Não é um `.exe` pronto. O `.exe` para Windows só pode ser gerado
> num PC com Windows (ou no GitHub Actions com `windows-latest`).
> Não gerei nenhum `.exe` Linux fingindo ser Windows aqui.

## Decisões anotadas (2026-12-09)

- **Linguagem:** Rust, por ser leve — não hosting, não Electron pesado.
- **Empacotamento:** Tauri 2 (Rust por dentro, interface web por fora),
  um único `.exe` com todos os arquivos juntos.
- **Música:** igual ao app antigo, gratuito, sem abrir página com
  anúncios: busca no catálogo do YouTube Music, resolve a faixa e
  puxa o **stream direto de áudio do googlevideo**, tocando via
  `HTMLAudioElement`. Sem página, sem player com anúncio.
  Implementação em `src-tauri/src/youtube.rs` (API interna
  InnerTube do YouTube Music, a mesma família do `youtubei.js` do
  app antigo).
- **Letra:** sincronizada, via LRClib (`lrclib.net`), com fallback
  para a letra do YouTube Music quando disponível.
- **Listas dinâmicas:** nada de músicas sempre iguais. `Principais
  álbuns` mostra álbuns em alta conforme o gosto; `Ouvindo agora`
  e `Voltar a ouvir` mudam conforme o que ele ouve. A atualização
  é imediata, igual YouTube Music/Spotify: quanto mais ele escuta
  um artista/estilo, mais álbuns dele sobem em `Principais álbuns`.
  O histórico é salvo no PC (ver `history.rs`), não só na memória,
  para não resetar ao fechar e reabrir.
- **Atualizações:** ao abrir, o app consulta o GitHub Releases
  (igual ao PAPIS67, conta `guilhermerpedrony-create`). Se tiver
  versão nova, aparece **"Nova atualização — Atualizar agora ou
  depois"**. Em "Atualizar agora", baixa, reinicia e já abre
  atualizado. Ver `src-tauri/src/updater.rs`.
- **Onde postar:** GitHub Releases, igual ao PAPIS67. Repositório
  sugerido: `guilhermerpedrony-create/braza-releases` (ainda não
  criado — não publiquei nada sem confirmação).

## Estrutura

```
braza/
├── README.md                      # este arquivo
├── .gitignore
├── .github/workflows/release.yml  # build Windows + publica no GitHub Releases
├── src/                           # frontend (HTML/CSS/JS, sem build)
│   ├── index.html                 # tela inicial + letras + busca + player
│   ├── styles.css                 # visual igual às fotos aprovadas
│   └── app.js                     # busca com sugestões, player, letras,
│                                  # listas dinâmicas; chama o backend Rust
│                                  # via Tauri invoke, com fallback para
│                                  # prévia/localStorage quando aberto no
│                                  # navegador (sem Tauri)
├── src-tauri/
│   ├── Cargo.toml                 # dependências Rust + Tauri
│   ├── tauri.conf.json            # config do app, janela, bundle .exe
│   ├── build.rs
│   ├── capabilities/default.json  # permissões do Tauri 2
│   └── src/
│       ├── main.rs                # comandos Tauri (invoke) + boot
│       ├── youtube.rs             # busca + resolve áudio (InnerTube)
│       ├── lyrics.rs              # letra sincronizada (LRClib)
│       ├── history.rs             # histórico/gosto salvo no PC
│       ├── recommend.rs           # pontuação de álbuns por gosto
│       └── updater.rs             # checa GitHub Releases, baixa, reinicia
└── docs/
    └── ARQUITETURA.md             # como cada parte funciona
```

## Como gerar o .exe no Windows (ponto de partida)

Pré-requisitos no PC Windows:

1. Rust estável: https://rustup.rs — instalar com o toolchain
   `stable-x86_64-pc-windows-msvc`.
2. Visual Studio Build Tools (C++), com o workload
   "Desktop development with C++" — o Tauri precisa do linker MSVC.
3. WebView2 Runtime (geralmente já vem no Windows 10/11).
4. Node.js 18+ (só para o Tauri CLI; o frontend não tem build).
5. Tauri CLI: `cargo install tauri-cli --version "^2"`.

Depois, na pasta do projeto:

```powershell
cd braza
cargo tauri build
```

O instalador/`.exe` sai em:

```
src-tauri\target\release\bundle\nsis\Braza_0.1.0_x64-setup.exe
src-tauri\target\release\braza.exe
```

> O `tauri.conf.json` já está configurado para gerar um único
> executável leve. Para publicar a release, basta criar uma tag
> `v0.1.0` e empurrar: o workflow em `.github/workflows/release.yml`
> faz o build no Windows e publica o `.exe` no GitHub Releases.
> **Não publiquei nada no GitHub nem no Firebase** — isso só
> acontece com confirmação do Guilherme.

### Gerar sem instalar nada local (recomendado para o primeiro .exe)

1. Criar o repositório `braza-releases` no GitHub
   (`guilhermerpedrony-create/braza-releases`, público).
2. Empurrar este projeto para lá.
3. Criar a tag `v0.1.0` e empurrar. O GitHub Actions faz o build
   em `windows-latest` e anexa o `.exe` à release.
4. Baixar o `.exe` da release, colocar na Área de Trabalho e testar.

## O que já funciona (nesta pasta)

- [x] Estrutura Tauri 2 completa, pronta para `cargo tauri build`.
- [x] Frontend com as duas telas aprovadas, busca com sugestões
      ao digitar, player embaixo, tela de letras com fundo animado
      que muda de cor com a capa.
- [x] Backend Rust: `search_music` (YouTube Music / InnerTube),
      `resolve_audio` (stream direto googlevideo, só áudio),
      `get_lyrics` (LRClib, letra sincronizada).
- [x] Histórico e recomendação salvos no PC
      (`%APPDATA%\Braza\braza-state.json`), com pontuação por
      artista/estilo e recência — atualização imediata.
- [x] Verificação de atualização via GitHub Releases ao abrir,
      com diálogo "Atualizar agora ou depois", download e reinício.
- [x] Ícones do Windows gerados em `src-tauri/icons/` (`icon.ico`,
      `32x32.png`, `128x128.png`, `128x128@2x.png`) a partir do ícone
      da prévia — o `tauri.conf.json` já apontava para eles e a pasta
      não existia, o que quebraria o `cargo tauri build`.
- [x] Capas copiadas para `src/assets/` (29 `.jpg` da prévia aprovada).
- [x] Fontes Poppins/Inter embutidas em `src/assets/fonts/` com
      `@font-face` — sem depender do Google Fonts.
- [x] Workflow de release para Windows no GitHub Actions.

## O que ainda falta testar no Windows

- [ ] `cargo tauri build` num PC Windows real (nesta VM Linux
      não há toolchain Windows nem WebView2; não tentei fingir
      um `.exe` Linux como Windows).
- [ ] Login/cookies: o InnerTube pode exigir `VISITOR_DATA` ou
      `SAPISIDHASH` em algumas faixas; o código já aceita esses
      valores via variáveis de ambiente, mas não foi testado
      contra o catálogo real a partir do Windows.
- [ ] `signatureCipher`: algumas faixas voltam só com URL cifrada.
      O código retorna o erro explicando o caso em vez de tocar
      cover errado; o decifrador (mesma ideia do `bgutils.js` do
      app antigo) é o próximo passo se aparecer esse caso.
- [ ] Letra: nem toda faixa tem letra sincronizada no LRClib;
      nesses casos o app mostra a letra simples ou avisa.
- [ ] Atualizador: o download + troca do `.exe` em uso no Windows
      precisa de teste real (o código usa um `.bat` auxiliar que
      espera o processo sair, troca o arquivo e relança).
- [ ] `See You Again (Tyler, The Creator)` não constava no índice
      do iTunes usado na prévia web; no backend novo ela deve
      resolver pelo YouTube Music — confirmar no teste no Windows.

## Como testar a interface sem o .exe

Abra `src/index.html` no navegador (ou a prévia web `my-wave`).
Sem Tauri, o frontend cai no modo de demonstração: busca com
sugestões na lista local + prévia de 30 s, e o histórico fica no
`localStorage`. Com Tauri, as mesmas telas chamam o backend Rust
e tocam a música inteira pelo stream direto.

## Licença / aviso

Projeto pessoal do Guilherme. O Braza usa o catálogo do YouTube
Music por baixo, como o app antigo dele. O código aqui é o
mecanismo de busca/resolução de stream; respeite os termos do
serviço e use para uso pessoal.
