# Iso fix 1 — parent's browser review of the iso-sprites pass

Verified: 140 tests pass, 0 console errors, sprite direction files are correct (se/sw = front views facing down-right/down-left, ne/nw = back views up-right/up-left — checked visually). Scores: day 7/6, night 6/5, mobile 6/5.

Fix in priority order:
1. BUG: served guests never leave. At night the DOM still had 9 day guests stuck in `chars/*/emote-yes_sw` lined up in front of the counter (no ghosts visible). Served guest: play emote-yes once (~0.8s), then walk strip toward the door (face from faceToward to DOOR), fade out at the door, remove from DOM. Same in portrait (no "landscape only"). Never more than the active queue on screen.
2. Night must show ghost guests in the queue using `assets/iso/ghosts/*` strips with back view toward the counter (ne/nw) + ghost CSS (float, leg fade, glow). Verify that night orders render as ghosts, not chars.
3. Room too big for the furniture (Kenney furniture footprints are ~0.5–1 tile): shrink the room grid so the shop feels like a small cozy bunsik shop (≈ 6×5 tiles), stations clustered along the back side of the counter 1 tile apart, guests' queue on the front strip, door front-left. Scale the whole scene up with --u so it fills the stage.
4. Counter: kitchenBarEnd at BOTH ends with correct orientation, no lone post; cat must not cover the counter end.
5. Remove the cat emoji (🐱/😴) — style clash. No cat on stage (credits can keep the cat asset unused) unless an iso cat exists (it doesn't).
6. Station tags: anchor each tag to the station sprite's own anchor point (just above the sprite top), not to the tile; tags must sit on their object. "Fryer" walking-destination tag above the cook should be a small icon only (no duplicate station name).
7. Menu board: render as a front-facing chalkboard UI sign (not skewed), font ≥ 13px at 1280×800, placed on the back wall area where it does not hide stations; in portrait it must not be covered by tags.
8. Mobile 390×844: "OPEN 영업중" sign clipped at the left edge — keep inside the safe area; rider timer text "rider in 27" → "rider in 27s" (KO "배달기사 27초"); reduce the empty gap between the queue band and the bottom controls by enlarging the scene.

Keep npm test green (add a test for #1: served guests leave/are removed and the night queue uses ghost strips). RESULT.md in Korean with STATUS. No git/installs/network; don't modify assets/ or src/game/.
