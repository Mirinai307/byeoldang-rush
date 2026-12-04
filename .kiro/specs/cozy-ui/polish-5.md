# Polish pass 5 — final UI pass before freeze (parent's browser review)

Scores: desktop day 7/6, night 6/4, mobile 7/5. 136 tests pass, 0 errors. Parent changed `.tile.alt` to floor row5col1 (0,-64) to remove speckle texture — keep.
Layering cook-behind-pot is accepted (head visible). Fix only these, smallest safe change:

1. Label collisions: "Cook 1" and "Pot" tags stack on the cook's head; "Fryer" tag covers the menu board on mobile. Rule: station tags are drawn at the station's FRONT-BOTTOM edge (below the object, on the floor/counter front) in a small pill; staff name tag is hidden by default and shown only when that staff is selected or hovered/focused. Phone tag must not be hidden by the Bunstagram poster (move poster or tag).
2. Night: ghost order bubbles and "Soul saved!" toasts pile over the cook and ghosts. Ghost bubbles sit above each ghost's own head (not near the cook), compact (icon + ring, name only on selected ghost); ghosts rendered at ≥ 1.3x current size so the bitmap art is recognizable; "Soul saved!" goes to the single toast slot below the HUD (max 1 visible, replaces previous).
3. Day toast "Served #n +₩…" must not overlap the menu board: use the coin pop at the pack station only, drop the duplicate text toast during play (keep aria-live announcement).
4. Mobile: "Bunstagram" text overflows its poster → shrink font/fit; delivery card in queue band must stay inside the dashed band (no protrusion).
5. Small unclear brown-green pixel prop next to the phone on the counter: remove it.

Keep npm test green; update RESULT.md in Korean with STATUS. No git/installs/network; don't modify assets/ or src/game/.
