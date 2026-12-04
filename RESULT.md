# RESULT: Byeoldang Rush: Haunted Bunsik

STATUS: **PARTIAL**. Engine, agents, policy, export, UI views and the static server are built and tested (76/76 pass). The browser runtime (`main.mjs`, `patch.mjs`, CSS look, audio) was **not run in a real browser** in this session.

## Test result

`npm test` (`node --test "tests/*.test.mjs"`): **76 tests, 76 pass, 0 fail**, about 1 s.

| File | Tests | Covers |
|---|---|---|
| `tests/grid.test.mjs` | 9 | BFS pathfinding, unreachable target, layout validity/editing, route shortening, rng, real menu names/prices vs `data/lunch-rush.json`, stage data |
| `tests/engine.test.mjs` | 25 | walk time = route length, recipe station flow, FIFO consumption, sold-out, night reserve, patience/leave, tourist explain, phone ring/miss/pickup, delivery on-time/late/commission, stage clear/fail and unlock progression, night ghost shift, sunset, clock/dusk, determinism, market buy/cap/refund, expiry waste, hire/rearrange, cursed station, SNS boost/cap/cost, reputation carry-over, report fields |
| `tests/agents.test.mjs` | 21 | policy schema/validation/clamping/round trip/determinism; Order agent (priority, phone, explain, rebalance, disabled); Market agent (forecast, budget, cap, hire, layout); Inventory agent (reserve, expiry/sold-out alerts, FIFO); Promo agent (rules, budget, low cash, locked); SNS demand effect; manual-vs-agent shadow comparison; agents clear all 5 stages; demo campaign; autopilot switch; Tomorrow's Plan |
| `tests/ui.test.mjs` | 21 | i18n EN/KO key and placeholder parity, every used key exists, all screens render in both languages with no missing keys/NaN/undefined, horror-with-function markup, escaping, 390 px/reduced-motion/print CSS rules, button-to-handler wiring, no dead-end screens, onboarding tips, guide cards, save/load, no network/no external URLs/pure engine scan, static server allow-list and module reachability |

## What is verified

- Deterministic engine: same seed and actions give identical results. Engine files contain no DOM, clock or `Math.random` (scan test).
- Balance: agents clear stages 1-5 from a new game. The weak baseline policy fails the stage 2 night and stages 4-5. Doing nothing fails every stage. A scripted "naive human" (assign tickets FIFO, answer phones) clears stages 1-3 manually. At stage 4 a bad layout fails with or without a second cook, a good layout clears it (checked by script, not pinned by a test).
- Every `data-act` in the views has a handler in `main.mjs`. Every module reachable from `main.mjs` is on the server allow-list. The server test serves assets over a real loopback socket and refuses traversal, other files and non-GET.
- Demo campaign: agents clear stage 3, play the night and produce a report (test).

## What is unverified

- **No real browser run.** Browser tooling and background servers were blocked in this non-interactive session, so these are untested: `src/main.mjs` event loop, `src/ui/patch.mjs` (DOM patcher), focus handling, layout of the board at 390 px and desktop, CSS appearance (day/night/dusk themes, glow, dimming), WebAudio sounds, `localStorage` in a real browser, file download and print, the Demo mode timing and scrolling. The views that feed them are tested as HTML strings only.
- Keyboard play is wired and the handlers are reviewed, but not exercised in a browser.
- The Kiro hook did not fire (headless session). `npm test` was run by hand after each task.
- Balance is tuned with scripts (`npm run balance`, `scripts/demo-seed.mjs`), not by human play. Manual difficulty of stages 4-5 is untested with a person.
- Screenshots, demo video, and a `LICENSE` file are not included (README has placeholders and the MIT note).

## Polish pass (2026-12-04)

Triggered by a real-browser check (`docs/img/demo1.png`, `demo2.png`, `night.png`): the game ran end to end with no console errors but looked like a prototype.

**Not verified:** the shell was blocked in this session, so `npm test` was **not run** and nothing was viewed in a browser. 8 new tests were written against the markup and CSS but have not been executed. Run `npm test` first, then look at the screens.

| # | Change | Where |
|---|---|---|
| 1 | Toasts: newest 2 only, 2.4 s lifetime. On the play screen they render inside the HUD in reserved space, so they no longer cover the board or log. Other screens: small bottom-right corner. | `views.mjs` (`visibleToasts`, `toastsHtml`), `main.mjs`, CSS |
| 2 | Shop front above the floor: wall with bilingual menu board (real names and prices, EN line under each), window whose light follows `--dusk` (sun to moon), door with OPEN / AFTER HOURS sign, customer queue at the door (tourists with 🧳), rider icon when a delivery is ready or due within 6 min, counter strip. Tables show seated guests while a walk-in order is being made. | `views.mjs` (`shopfront`, `board`), CSS |
| 3 | Cooks: tile-to-tile transition tied to game speed (`--tick`), walk bob, carried dish icon, speech bubble with the current task. A cook with a queued order now shows "Next: ticket #n" instead of "idle". | `views.mjs` (`staffSay`, `nextQueued`), CSS, i18n |
| 4 | Night: **root cause of unreadable HUD text** was `color` resolved at `:root` (dark brown) instead of the theme, so `.app` now sets `color: var(--ink)`. Edge vignette, separate lamp flicker layer, ghost customers floating in over the floor with numeric timers, dark station tiles, cursed glow kept, eerie stinger sound at ghost shift start (only when sound is on). Flicker and float stop under reduce motion. | CSS, `audio.mjs`, `main.mjs` |
| 5 | Larger labels: station labels about 0.62 to 0.82 rem (was 0.4 to 0.66), stock chips with name, count and lock, log text 1 rem with bold time. Ticket punch-hole (`::after`) and dotted/dashed left borders removed. Channel is still shown by icon and word. | CSS, `views.mjs` |
| 6 | 390 px: `.main` grid uses `minmax(0, 1fr)` so panels stack and cannot widen the page, `overflow-x` guard, compact shop front, bubbles show the icon only, toast row full width. | CSS |

New i18n keys (EN/KO): `staff.upNext`, `shop.open`, `shop.closed`, `shop.menu`, `shop.rider`.

New tests in `tests/ui.test.mjs`: toast cap and placement, shop environment markup, staff bubble/carry/idle, night ghosts and CSS hooks, night contrast ratios (AA), ticket decoration removed, label sizes, 390 px layout rules.

**Verification (2026-12-04, later):** `npm test` was run: 84 tests, 84 pass. One polish-pass test failed first: `shop environment ... customers wait at the door` (`tests/ui.test.mjs`). Root cause was the test fixture, not the view. It built a manual stage 3 run (`beginStage(..., null)`) and opened the shop without buying anything. Stage 3 gives no free stock, so every ingredient was 0, every walk-in was sold out and left at once, and the door queue (which only lists walk-ins in state `new`) was correctly empty. The fix buys 2 of each ingredient in the market phase with `buy()` before `openShop`, so the assertion `class="cust` is unchanged. The `views.mjs` queue code was not changed. Test counts in the table above are from before the polish pass.

Known gaps: the README still says line styles repeat the channel signal; channels are now told apart by icon and word only. Screenshots in `docs/img/` show the old look.

## Design pass 2 (2026-12-04)

Trigger: an independent review of real-browser screenshots (`docs/img/p-day.png`, `p-night.png`, `p-mobile.png`) scored day polish 6/10, night horror 3/10, mobile "fits but cramped".

**Not verified.** The shell was blocked in this session (every command was refused), so `npm test` was **not run** and nothing was opened in a browser. Everything below was written against the existing tests by reading them, and the new tests were checked by hand against the markup. Run `npm test` first. Expect to fix small things (a regex, a CSS value) before it is all green. Then look at day, night, dusk, 390 px and the title in a real browser, because none of the visual results are confirmed.

| # | Change | Where |
|---|---|---|
| 1 | Day shop: stations are inline-SVG objects (steaming red pot, fryer with bubbles, fridge, pack counter with bags, wall phone that shakes when ringing). Cook sprite (chef hat, apron) with name tag, about 3x the old emoji. Task bubble sits on the head. Customers are SVG people (tourists with cap and backpack), queue at the door and sit at round tables. Rider is an SVG scooter. Floor is wood planks, aspect 11/6.4 (was 11/7), objects sized in `cqw` of the floor so they scale with the board. Menu board: Korean 1.2 rem, English line, bold price; shown on phones too. Awning, noren curtain on the door. | `src/ui/art.mjs` (new), `views.mjs` (`board`, `shopfront`), CSS |
| 2 | Night: blue-black palette (`#070b16`), 3 fog layers, swaying lamp with flickering cone, 3 red 符 talismans, vignette, ghost customers as translucent hanbok figures at free tables then along the door side with the timer above, cursed station with cracks + red glow + number, board shake when a curse lands (`app.hit`, 600 ms), night demo bar and HUD restyled (no bright blue). | CSS, `views.mjs`, `main.mjs` |
| 3 | Dusk cinematic: 3 s red-to-dark sky, OPEN sign flips to AFTER HOURS, ghost chime (sound on only), title "The ghosts are coming…" or "The lanterns go out…" when the goal was missed. Sunset card fades in at 2.4 s. Skipped under reduced motion. Demo mode now waits 5.6 s on the sunset step. | `views.mjs` (`duskfx`), CSS, `audio.mjs`, `main.mjs`, `i18n.mjs` |
| 4 | HUD: stage, clock + sun bar, cash, rating, goal bar (day) or souls + curses (night). Controls in two groups with visible labels (hidden on phones, tooltips remain). Ghost timers read "57m left" / "57분 남음" on the board and in tickets. | `views.mjs` (`hud`), i18n |
| 5 | 390 px: board first, tickets as a two-column compact grid directly under it (wrapping, not a sideways swipe, so urgent tickets are never off-screen), stock and log are accordions, controls in a fixed bottom bar, 44 px targets. | CSS, `views.mjs` (`collapsible`), `main.mjs` (`togglePanel`) |
| 6 | Title: SVG key art, shop front at dusk split diagonally into a warm half and a haunted half (moon, talismans, ghosts, fog), logo over it. | `art.mjs` (`titleArt`), `views.mjs`, CSS |

New i18n keys (EN/KO): `ticket.minLeft`, `dusk.title`, `dusk.titleFail`, `hud.cash`, `hud.rating`, `hud.goalTitle`, `hud.speed`, `hud.more`, `hud.sound`, `hud.help`, `hud.guide`.

Tests: in `tests/ui.test.mjs`, the two assertions that matched `T-57` now match `57m left`. New tests: art is SVG with no external refs; day scene markup and size rules; night scene (fog, lamp, talismans, cracks, shake, reduce-motion rules); AA contrast for the new colours; dusk cinematic markup, CSS and sound; HUD structure and labels; phone rules and panel order; title key art. 8 tests were added, none executed.

Known risks to check first:
- `container-type: inline-size` and `cqw` on `.floor` need a current browser. Without them, objects lose their size.
- The mobile bottom control bar is `position: fixed` inside the sticky HUD. If it misbehaves in a real browser, move `.hudctl` out of `.hud`.
- Station labels are hidden on phones (art only), except the cursed one.
- Tap targets: the kitchen layout editor cells on the market screen (11 per row) stay below 44 px.
- Fog is drawn over the page at about 0.2 alpha. Contrast pairs are checked by calculation, not by eye.
- Old screenshots in `docs/img/` show the previous look.

## Layout fix 3: shop front regression (2026-12-04)

Reported from a real Chromium at 1280x800 (demo stage 3): `.shopfront` 737x876 px, `.floor` pushed to y=1031, `.menuboard` about 36 px wide with Korean names wrapping per character, `.counter` 703 px wide overflowing the board. On 390x844 the same, and the fixed bottom bar covered the cook.

**Not verified.** The shell was refused again in this session, so `npm test` was **not run** and nothing was measured in a browser. The cause is derived from reading the CSS and markup. Run `npm test`, then re-measure the sizes below.

**Cause.** Design pass 2 set `.scene .shopfront` to `flex-wrap: nowrap` but left `.counter { flex: 1 0 100% }` from the wrapping version. In a nowrap row the counter takes 100% of the width and cannot shrink, so the menu board (`min-width: 0`) shrank to its padding and borders, the text wrapped one character per line, and that made the row about 876 px tall.

**Fix** (`src/styles.css`, block "Layout fix 3" at the end):
- `.scene .shopfront` is a grid: `auto | minmax(40%, 1fr) | auto` on row 1 (window, menu board, door and queue). The counter is on row 2 with `grid-column: 1 / -1`, no flex.
- `max-height: 190px` on desktop and `150px` at 520 px and below. Menu text sizes and paddings were reduced to fit three menu lines inside those caps (menu heading hidden, as already on phones).
- `.menuboard { word-break: keep-all }`. The queue is capped (`max-width`) so it cannot take the menu's 40%.
- Desktop (900 px and up): the HUD is a two-row grid (title row, then stats and controls side by side) and the toasts float under it. This saves about 45 px so the floor top should be near 360 px with the demo bar. This figure is an estimate.
- Phones: `--bar-h` (4.25 rem) sets the fixed bottom bar height. `.play` gets `padding-bottom` of the same height plus the safe-area inset, and `html` gets `scroll-padding-bottom`.

**Test.** New test in `tests/ui.test.mjs`, "CSS: shop front is a compact grid strip...", pins `word-break: keep-all`, the grid and 40% column, both `max-height` values, the counter row, the bar padding, and the desktop HUD rule. If an older test pinned the previous `.counter` or `.shopfront` flex rules, it may need a small update.

Check after running: `.shopfront` height at 1280x800 and 390x844, `.menuboard` width at least 40% of `.shopfront`, `.floor` top at or below 360 px and 390 px-wide fits above 844, `.counter` right edge inside `.boardwrap`, and the last cook row clear of the bottom bar.

## Next steps (before the polish pass)

1. `npm start`, open `http://127.0.0.1:4173/`, play stage 1 by keyboard, then `?demo=1`. Check the console for errors.
2. Check 390 px width and the night theme contrast.
3. Add screenshots to `docs/img/`, add `LICENSE`, record the demo.

## Files

- Kiro: `.kiro/steering/{product,tech,judging}.md`, `.kiro/specs/haunted-bunsik/{requirements,design,tasks}.md` (all T1-T9 ticked), `.kiro/hooks/run-tests-on-save.kiro.hook`.
- Engine: `src/game/{rng,grid,data,engine,sns,agents,runner,plan}.mjs`, `src/game/policy/schema.mjs`.
- UI: `index.html`, `src/main.mjs`, `src/ui/{views,patch,audio,store}.mjs`, `src/i18n.mjs`, `src/styles.css`.
- Tools: `scripts/serve.mjs`, `scripts/balance-check.mjs`, `scripts/demo-seed.mjs`.
- Removed (obsolete A/B version): `src/sim.mjs`, `src/ui.mjs`, `tests/sim.test.mjs`, `tests/app.test.mjs`. The old spec `.kiro/specs/lunch-rush/` is left in place, unused.



## Polish pass 4 (2026-12-04)

**Not verified:** the shell was blocked again in this session (`Permission request failed ... non-interactive mode`). `npm test` was **not run** and nothing was viewed in a browser. 6 new tests were added to `tests/ui.test.mjs` against the markup and CSS. No existing assertion was changed or weakened. Run `npm test` first (baseline was 93/93), then check the screens.

| # | Change | Where |
|---|---|---|
| 1 | Desktop toast row is a static row inside the HUD grid (`position: static`, 1.9 rem reserved, short pill). The absolute overlay that covered the top of the Tickets panel is gone. | `styles.css` (desktop block), pass-4 block |
| 2 | On-board label for the pack station is `Pack` / `포장` (full name stays in the tooltip). Labels may overflow their cell instead of truncating. Cook badge moved beside the head (not above it). Idle cooks show only the 💤 icon, the status text stays in the staff bar. | `views.mjs` (`stationShort`), `i18n.mjs` (`st.pack.short`), CSS |
| 3 | Ghosts: pale body, cyan/white double glow, 1.95 cells wide (was 1.3, 1.5x), gentler float, white-on-black timer with cyan border. Night UI colder: panels, HUD, tickets, stats, stock chips. Vignette edge .6 to .8 plus a blue tint. Lamp blackout flicker (`blackout`, 23 s cycle, stops under reduce motion). Two red handprints on the shop wall. Ghost wail sound when a new ghost customer appears (sound on only, at most one per 1.5 s). | `art.mjs` (`ghostInner`, `handArt`), `views.mjs`, `audio.mjs` (`wail`), `main.mjs`, CSS |
| 4 | Phone: goal bar is now below the `₩0k/₩40k` text (flex column, static bar). HUD top row wraps and the demo bar is no longer sticky on phones (it was covering the HUD top row). Bottom space is reserved on `.app[data-screen="play"]` as well as `.play`. | CSS |
| 5 | Title: key-art ghosts scaled 2x to 2.6x (were 1.15x to 1.5x) with glow. Text under the art is one line (`title.line`). New game and Demo are large and first. Sub line, pitch, data note and footer moved into a collapsed "About this game" `<details>`. | `views.mjs` (`title`), `art.mjs` (`titleArt`), CSS |

Assumptions to check in the browser:
- The mobile bottom-bar overlap: I could not reproduce it without a browser. The existing `.play` padding already matched the bar height, so the likely cause was the sticky demo bar or the scrolling container. I added padding on `.app` as well. If the last card is still covered, inspect which element scrolls.
- Larger ghosts at the tables will overlap neighbouring stations. Check that it reads as intended.
- The reserved toast row adds about 30 px to the desktop HUD. Floor top was 295 px before.


## Ghost visibility fix 5 (2026-12-04)

Trigger: a real Chromium screenshot (1280x800, demo stage 3 night) showed `.ghostsvg` at 78x116 px and opacity 0.96, yet the reviewer saw "translucent blue-gray bodies and dark faces blend into the dim floor". Horror score 3/10.

**Not verified.** The shell was refused again (`Permission request failed ... non-interactive mode`). `npm test` was **not run** and nothing was viewed in a browser. I checked the new test and the 3 updated assertions by hand against the markup and CSS.

**Cause.** `.scene .floor` has `container-type: inline-size`. That applies layout containment, which makes the floor its own stacking context at z-level 0. The ghosts' `z-index: 7` only counted inside the floor, so the whole floor, ghosts included, painted under `.dim` (z 5: the vignette, a blue tint and the blackout flicker at up to .9 black) and `.fogwrap` (z 4). The `.scene.hit` shake had a second version of the same problem: a transform on `.scene` would also form a stacking context.

| # | Change | Where |
|---|---|---|
| 1 | Ghosts render in `.ghostlayer`, a sibling of `.floor` inside a new `.floorwrap` (no z-index). The layer has `z-index: 9`, which puts it above `.dim` (5), the fog (4), the lamp (4) and the talismans (3), and below the HUD (12) and dialogs (40). It sets `filter: none`, `mix-blend-mode: normal` and `isolation: isolate`, and is inset by the floor border so ghost positions are unchanged. Ghost spans carry `data-oid`, so the DOM patcher keeps each ghost and its entry animation plays once. | `views.mjs` (`board`), CSS block "Ghost visibility fix 5" |
| 2 | Ghost art: opaque near-white body `#eef8ff` with a `#7ff3ff` outline, white hanbok top with a small red ribbon, long black hair behind the body and black strands in front of the face, dark hollow eyes in grey sockets. Only the hem is translucent (`fill-opacity .55`). SVG opacity is 1, glow is `drop-shadow(0 0 3px #fff) drop-shadow(0 0 14px rgba(127,243,255,.85))`. | `art.mjs` (`ghostInner`, `GHOST_BODY`, `GHOST_LINE`), CSS pass-4 `.gh svg` |
| 3 | Arrival: scale from .35 to 1.15 to 1 with a fade-in, plus a 0.45 s pale-cyan screen flash (`.ghflash`, at most once per 1.5 s, together with the wail). | `main.mjs` (`app.flash`), `views.mjs` (`renderApp`), CSS |
| 4 | Curse: when a ghost's timer runs out, it stays 5 game minutes with glowing red eyes, a red glow and a "💀 Cursed!" / "💀 저주!" pill. The board shakes (existing `app.hit`). The shake now runs on `.shopfront`, `.floor` and `.ghostlayer` instead of `.scene`. | `views.mjs`, `art.mjs`, CSS, `i18n.mjs` (`ghost.cursed`) |
| 5 | Reduce motion: the flash is not rendered (`app.reduce`) and is also hidden by CSS for `.reduce` and `prefers-reduced-motion`. Shake and scale-in stop through the existing blanket rules. | `views.mjs`, CSS |
| 6 | Night floor is darker: `#0a1027` to `#050816` (was `#141c3a` to `#0b1229`). Station label pills are now opaque `#0a1028`, so `#e9eeff` text stays AA (checked by calculation) no matter what is under them. | CSS |

**Tests** (`tests/ui.test.mjs`):
- New test "fix 5". It checks that `.ghostlayer` z-index is above `.dim`, `.fogwrap`, `.lamp` and `.talisman` and below `.overlay`. It checks that `.floorwrap` and `.scene` set no z-index, filter, transform, opacity or blend, that no ghost is inside `.floor` in the night markup, that the ghost body fill is light (luminance above 0.85) with a cyan outline and that only the hem is translucent. It also checks the red-eyed "Cursed!" ghost after a real `tick`, the flash (night only, never with reduce), the scale-in, the darker floor and the label contrast.
- Updated because the values changed on purpose: `fill="#eaffff"` became `#eef8ff`, the glow regex now expects `14px rgba(127, 243, 255, .85)`, and the shake rule selector is `.scene.hit .shopfront, .scene.hit .floor, .scene.hit .ghostlayer`.

Check in a browser: ghosts are white and glowing over the dark floor at 1280x800 and 390x844, including during the blackout flicker. Confirm that the lamp cone and fog no longer tint them and that the flash is not too strong at 8x demo speed.



## Ghost animation fix 6: DOM patcher replaced subtrees (2026-12-04)

Trigger: a real Chromium showed `.gh` stuck at the first `ghin` keyframe (opacity 0, scale .35); `getAnimations()` listed `ghin` and `ghfloat` at `currentTime` 0.

**Not verified.** The shell was refused again (`Permission request failed ... non-interactive mode`). `npm test` was **not run** and nothing was opened in a browser. Run `npm test` first. I could not confirm in a browser that this is the only reason the animation stalled.

**Cause** (`src/ui/patch.mjs`). The patcher matched children by position and only honoured `data-oid` for nodes that already had a key. When the child list changed shape, every later sibling looked like a different element and `replaceChild(clone)` rebuilt its whole subtree. `renderApp` has conditional children before `<main>` (`.fogwrap`, `.ghflash`, `.demobar`, `.topbar`). Each ghost arrival toggles `.ghflash` on and then off 450 ms later, so `<main>`, the ghost layer and every ghost were re-created twice per arrival. A re-created node restarts its CSS animations. The same happened inside `.play` (`.nightbanner`, `.duskfx`, sunset card) and to toasts. Reordering a keyed node with `insertBefore` also restarts animations.

**Fix.**
- Keyed reconcile: key is `data-oid`, else tag plus first class token (same-key siblings match in order). Matching scans forward, so the usual case needs no DOM move. Unmatched old nodes are removed and unmatched new nodes inserted. `replaceChild` is gone.
- A node that must change position moves with `Node.moveBefore` when the browser has it (keeps animations), else `insertBefore`.
- Toasts are keyed by their text, so a new toast gets a fresh node and plays `toastin`, and an unchanged toast is not touched.
- Ghost markup is unchanged (`data-oid="g<id>"`). Timer text, `--gx/--gy` and the `cursed` class now update in place, so `ghin` runs once (0.9 s) and `ghfloat` continues.
- Other entrance animations covered by the same change: staff, tickets, toasts, `.ghflash`, `.duskfx`, `.dusk-in` sunset card, `.nightbanner`.

**Tests.**
- New `tests/patch.test.mjs` (7 tests, small DOM shim with an attach counter): same `data-oid` with changed text keeps node identity and is never re-inserted; class/style change in place; adding or removing `.ghflash` before `<main>` keeps `<main>` and the ghost; removing a ghost does not touch the others; reorder keeps identity and ends in the new order; toast keyed by text; no `replaceChild` in `patch.mjs`.
- `tests/ui.test.mjs` "fix 5": the fixture runs with agents, so the Order agent had already queued or started every ghost and `find(... 'new' | 'queued')` returned `undefined`. It now takes a ghost whose timer is still running (preferring new, queued, cooking, then working; a cooking one gets `cook = 99` so it cannot finish in the same tick). Assertions after that line are unchanged.
