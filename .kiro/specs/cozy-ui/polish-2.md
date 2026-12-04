# Polish pass 2 — parent's real-browser review after polish-1

Scores now: day 7/5 (feel/readability), night 6/5, mobile 390x844 5/4. 0 console errors, no page scroll. Fix in priority order:

1. Order bubbles: never truncate the dish ("Tteo…") — use a short label (EN: "Tteok", "Gimmari", "Fish cake" etc. via i18n short keys, or icon + 2-line). Customers/ghosts must queue on the CUSTOMER side of the counter (front floor between door and counter), never standing on top of the cook/stations; bubbles must not cover the cook or station labels.
2. Station area clutter: the engine layout coordinates are tight, so spread stations VISUALLY in scene.mjs (map engine cells to scene slots with a larger spacing factor along the counter) without changing src/game/. One small tag per station (above it). Remove or enlarge the small white circular markers near pot/fryer/pack — if they are slot/queue markers make them ≥ 40px effective hit area and visually explained (e.g. plate icon with count), otherwise remove. "Cook 1" tag must not be hidden behind fryer.
3. Demo bar (bottom): message is truncated ("Day: the Order agent routes walk-in, p…") — allow 2 lines, smaller font, put the Stop button in its own spot so it never overlaps other controls; bar must not cover floor objects (reserve space for it in the stage when demo is on).
4. Night announcement card ("Ghost shift: 8 guests…") is too big and covers the scene: make it a compact top banner that auto-dismisses after ~2.5s (keyboard/AT still announced via aria-live). Same for the "Night falls" toast — no double stacking.
5. Menu chalkboard: readable — face the viewer (no steep skew), larger font (≥ 13px at 1280x800), max 3 rows "name ₩price".
6. Mobile portrait 390x844: the scene is too small and there is a large empty beige band below it. Zoom the portrait scene so the counter+stations fill the width (crop the empty back-left floor if needed), move the queue/bubbles into the lower band, keep HUD compact at top, bottom controls (sound/lang/gear/demo stop) in one non-overlapping row. Visible tap targets ≥ 40 CSS px. Left wall/right counter must not be cut off in a way that hides interactive objects.
7. Small ambiguous props (gold shape on right counter, tiny bat, ornament under sign): enlarge to integer 2x/3x or remove.

Keep tests green (npm test), update RESULT.md in Korean with STATUS. No git/installs/network; don't modify assets/ or src/game/.
