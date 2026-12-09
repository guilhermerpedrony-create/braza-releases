# Assets do Braza (capas)

As capas usadas na prévia aprovada (`my-wave`) já estão copiadas aqui
(28 arquivos `.jpg`):

- `alb-rebel.jpg`, `alb-am.jpg`, `alb-whoreally.jpg`, `alb-currents.jpg`,
  `alb-goodbye.jpg`, `alb-heroes.jpg`, `alb-frenchexit.jpg`,
  `alb-graduation.jpg`, `alb-krasivoe.jpg`
- `flowerboy.jpg`
- `trk-0-0.jpg` … `trk-2-2.jpg`
- `v1.jpg` … `v9.jpg`

Copiadas de `ts-spaces/my-wave/assets/` em 2026-12-09. Se a prévia
mudar de capa, copiar de novo os arquivos `assets/` do artefato
`my-wave` para esta pasta (`src/assets/`).

## Fontes (`fonts/`)

Poppins 500/600/700/800 e Inter (variável, 100–900) em `.woff2`,
ligadas por `@font-face` no `styles.css`. O app não depende mais
do Google Fonts para a fonte.

Sem as capas, o app ainda abre — o frontend tem `onerror` e
fundo de fallback — mas as telas ficam sem as imagens certas.
