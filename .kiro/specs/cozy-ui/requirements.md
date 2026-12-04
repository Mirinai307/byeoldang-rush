# Cozy Isometric UI Redesign (v4 UI) — requirements

## Problem
Playtest feedback (owner): "the overall game flow is dizzying, hard to focus." The play screen shows too many panels at once.

## Goal
Redesign the PLAY screen (src/ui/views.mjs `play()`, `hud()`, `board()`, `shopfront()`, `tickets()`, `calls()`, stock/log panels) into ONE calm cozy isometric diorama screen, using the licensed pixel assets in `assets/`. Keep the game engine, data, agents, scoring and all other screens' logic unchanged (title/stages/market/report/agents/plan may get only style updates).

## Visual direction (from docs/ui-refs, layout reference only — do not copy)
- ref1 animal café: fixed elevated isometric cutaway room, two back walls meet at a corner, front walls/ceiling removed (dollhouse). Warm wood floor, pale pistachio page background, dark-brown outlines, chalkboard menu boards with cream lettering, "Today" sidewalk chalkboard near entrance.
- ref3 ACNH service center: one LONG SERVICE COUNTER running diagonally across the room, separating customers (front) from the staff/kitchen zone (back). Warm beige canvas, terracotta checker floor, cream walls above red-brown wainscoting, arched window. Cool accents (blue/green/yellow) only on interactive things. Paper notices / framed panels as UI cards.
- ref2 pixel apartment: crisp pixel-art, image-rendering: pixelated.

## Requirements
1. Screen hierarchy (desktop 1280x800, no page scroll needed for core play):
   - CENTER (≥60% width): isometric shop diorama — floor tiles + 2 back walls from `assets/tiles/`, the long counter with cooking stations on it/behind it, staff, customers/ghosts queued in front, entrance at front. Stations remain clickable/keyboard-focusable with their existing actions.
   - TOP: slim HUD strip as a wooden sign: clock/phase (day/dusk/night), money, reputation, and ONE "next action" hint (existing tipFor). Nothing else.
   - RIGHT: "Order rail" of paper tickets — only the currently actionable orders (existing tickets/calls data), max ~5 visible, timer bar per ticket.
   - Stock, log, staff details, Bunstagram, agent log: collapsed into a bottom drawer/tab bar (closed by default; existing `collapsible` state is fine).
2. Mobile 390x844: diorama on top (scaled to fit width), order rail becomes a horizontal strip below, drawer at bottom. No horizontal page scroll. Tap targets ≥ 40px.
3. Day/dusk/night: same room, different lighting overlay (warm day, orange dusk, blue-violet night). At night the ghosts use `assets/ghosts/ghost_cute.png` (normal) and `ghost_creepy.png` (cursed/angry/timeout-near). Halloween props from `assets/halloween/` (candles with flame frames, cobwebs, bat frames, candy bowl, window) fade in at dusk/night only. Keep `data-oid` keys on ghost DOM so re-render does not restart entrance animation.
4. Shop cat mascot from `assets/cats/` (sprite strips, 50x50 frames; Idle is 10 frames 500x50) sitting on the counter / sleeping at night, CSS steps() animation. Pure decoration.
5. Audio (sound stays OFF by default, existing toggle): BGM `assets/audio/bgm/lily-paddling-down-the-stream.ogg` loop at low volume in day; UI clicks/serve/success from `assets/audio/ui/*.mp3`; night/curse/jump moments from `assets/audio/halloween/*.ogg` (no jump-scare unless an event really happens; respect reduced motion). Fall back silently if audio fails.
6. Accessibility kept: keyboard play, focus rings, EN default/KO toggle, reduced-motion disables sprite animation and flicker, text contrast ≥ 4.5:1 on panels.
7. Credits: title screen footer link "Credits" showing `assets/CREDITS.md` contents (or a short inline list); README gets a "License & Credits" section separating MIT code from assets.
8. Existing tests must still pass (`npm test`); add tests for the new view structure (order rail shows only actionable orders, drawer collapsed by default, ghost img uses cute/creepy by state, credits present).
9. Zero new npm dependencies, vanilla JS/CSS, relative asset paths (works on GitHub Pages subpath `/byeoldang-rush/`).
