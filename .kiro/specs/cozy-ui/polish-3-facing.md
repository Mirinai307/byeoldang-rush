# Polish pass 3 — quarter-view (isometric) character facing (owner direction)

Owner: "In quarter view, characters must also face the right direction."

Rules (2 drawings + mirror = 4 iso directions, standard isometric practice):
1. Every character (cook/staff, customers/tourists, rider, ghosts) gets a quarter-view facing: `se` (front 3/4, facing down-right), `sw` (front 3/4, down-left = mirror of se), `ne` (back 3/4, facing up-right, we see the back of the head/body), `nw` (mirror of ne). Implement as data attribute `data-face="se|sw|ne|nw"` and CSS `transform: scaleX(-1)` for the mirrored ones (do NOT mirror text/labels/bubbles — keep them in a non-flipped wrapper).
2. Redraw the SVG people in src/ui/art.mjs in 3/4 view: body/head turned ~45°, feet on the iso floor diamond (shadow ellipse flattened 2:1), one eye/side visible for front-3/4, hair/back of apron for back-3/4. Keep the chunky cute style and palette; keep sizes and DOM keys (`data-oid`) so entrance animations are not restarted.
3. Facing logic (pure function, tested, e.g. `faceToward(from, to)` in src/ui/scene.mjs using iso screen delta):
   - Customers/ghosts waiting in the queue face the counter/cook (back 3/4 toward the counter: `ne` or `nw` depending on side).
   - Cook/staff at a station face the customer side (front 3/4: `se`/`sw`) while idle/serving, and face the station (back 3/4) while cooking at it.
   - While walking (staff move after tap, customers entering/leaving), face the movement direction; flip at the start of the move.
   - Leaving customers face the door.
4. Shop cat (side-view sprite strip) flips with scaleX(-1) to face the nearest customer/cook; ghosts (front art) tilt/flip toward the counter (`scaleX(-1)` when the counter is to their left) — no 3/4 redraw required for the bitmap ghosts.
5. Reduced motion: no walking animation, but facing still applies.
6. Tests: faceToward returns the 4 directions for the 4 quadrant deltas; queued guests render with ne/nw; cooking staff face their station; labels are not inside the flipped element.
Keep npm test green, update RESULT.md in Korean with STATUS. No git/installs/network; don't modify assets/ or src/game/.
