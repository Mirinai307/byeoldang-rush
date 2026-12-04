# Tasks — cozy-ui

Asset facts (measured):
- `assets/tiles/floor.png` 96x96 isometric floor atlas (32x32-ish diamonds: wood, terracotta checker, stone, etc.). `assets/tiles/Walls.png` 704x520 isometric wall atlas (brick, wood, pale panels, colored). Use CSS background-position sprites or a canvas pre-render; scale with integer factors + `image-rendering: pixelated`.
- `assets/cats/Cat-1-*.png`, `Cat-3-*.png`: horizontal strips of 50x50 frames (Idle 500x50 = 10 frames; Sitting 50x50 single).
- `assets/ghosts/ghost_cute.png`, `ghost_creepy.png`: 640x360 transparent canvas, single ghost character in it — crop with object-fit/background-position or draw scaled; `ghost.gif` animated.
- `assets/halloween/*.png`: 16x16 sprites (Candles, Candle flames frames, Bat frames, Cobb Web, Candy Bowl, Window, Black Cat, Skull, Spider, Shelf, Table). `SpriteSheet.png` combined.
- `assets/audio/ui/a.mp3 … w.mp3` (Nomagician; listen-free mapping: pick short ones for click), `assets/audio/halloween/halloween_*.ogg`, `assets/audio/bgm/lily-paddling-down-the-stream.ogg`.

- [x] 1. Inspect current `src/ui/views.mjs` play()/hud()/board()/shopfront()/tickets()/calls(), `src/styles.css`, `src/ui/art.mjs`, `src/ui/audio.mjs`, `tests/ui.test.mjs`.
- [x] 2. Write failing tests in `tests/ui.test.mjs` (or new `tests/cozy-ui.test.mjs`) for requirements 1,3,7,8.
- [x] 3. New module `src/ui/scene.mjs`: isometric diorama HTML (floor, walls, counter, stations at fixed iso slots, queue, entrance, props, cat, lighting overlay by phase). Reuse existing station/order data and data-act handlers.
- [x] 4. Rewrite play layout in views.mjs: HUD sign / scene / order rail / bottom drawer. Remove duplicated panels from default view.
- [x] 5. styles.css: cozy palette (cream #f6ecd6, pistachio bg #dfe8c4, wood #8a4b2a, terracotta #c8643c, chalkboard #2f3b33 with cream text, dark-brown outlines #3b2418), pixelated images, responsive 1280x800 and 390x844, reduced-motion.
- [x] 6. audio.mjs: asset-based BGM/SFX with existing mute default.
- [x] 7. Credits on title + README License & Credits section.
- [x] 8. `npm test` green; record results in RESULT.md (STATUS: DONE|PARTIAL|FAILED, commands + exit codes, what was not browser-verified).
