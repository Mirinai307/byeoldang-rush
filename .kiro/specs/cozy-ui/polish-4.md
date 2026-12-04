# Polish pass 4 — parent's browser review after facing pass

Scores: desktop day 6/6, mobile 6/4. 136 tests pass, 0 console errors, no page scroll. Fix in priority order:

1. Cook occluded by stations: the pot is drawn across the cook's face/upper body. Staff stand on the BACK side of their station (z-order: staff behind station art, i.e. smaller iso depth), offset so head+hat are fully visible above the station. Same for fryer/pack.
2. The cook still reads as front-on, not 3/4. Make the se/ne drawings more obviously turned: body ellipse skewed, one arm forward, face features shifted to one side (one eye + nose profile hint), hat brim angled. Back view (ne) shows no face at all. Cat strip: check that its flip faces a person.
3. The big gray door-like structure in the back corner is ambiguous/intrusive — remove the `.cornerpost` (Walls.png crop) and instead draw a simple 1-tile-wide dark-brown corner trim line, or a back kitchen door that is clearly a door (brown with knob) if you need one.
4. Reward feedback: "+₩15,000" and "Served #n" toasts overlap the HUD and are washed out. Spawn the coin pop at the served guest/pack station, high-contrast (dark outline text on cream pill), rising 30px and fading in 1.2s; max 2 at a time; never over the HUD badges.
5. Labels: each station tag sits above its own object with a tiny pointer; no tag overlaps another tag or a character head (nudge vertically if needed). "Cook 1" tag above the head.
6. Mobile 390x844: the guest queue band is an empty dashed box when nobody waits → show a small empty-state ("Waiting for guests…" / "손님을 기다리는 중…") and shrink the band to ≤ 120px; give the rest to the scene (scale the scene up). Left shop sign and right Bunstagram poster must not be cut off (pull them inward). Sleep bubble "zZ" must not cover the menu board. Demo banner text: allow 2 lines, no ellipsis.
7. Report (receipt) screen: toasts ("Soul saved!") must be cleared or not shown when the report opens; the report card must start scrolled to top with its heading visible; the demo banner must not cover the report's action buttons (reserve bottom space). Nothing sprite-like may peek above the card.
8. Night: verify ghosts appear in the queue facing the counter with cute/creepy art and that the night lighting keeps text readable.

Keep npm test green, update RESULT.md in Korean with STATUS. No git/installs/network; don't modify assets/ or src/game/.
