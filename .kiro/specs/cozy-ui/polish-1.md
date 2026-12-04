# Polish pass 1 — parent's browser review (1280x800, real Chromium)

Verified OK: demo runs title→day→dusk→night→report with 0 console errors; no page scroll; all scene objects are buttons.
Parent already fixed in src/styles.css (keep): floor tile now wood (floor.png 32x16 grid; row4col1 = 0,-48; alt = -64,-64); cornerpost now plain cream panel (Walls.png 0,-400; atlas rows are 80px tall, each set = 64px wide joined corner; cream plain set: tall corner (0,400,64,480), low peaked wall (64,452,128,480)).

Fix these (game-feel 4/10, readability 5/10 per review):
1. Central clutter: cook overlaps pot/pack labels; fryer label squeezed. Spread stations along the long counter with fixed iso slots ≥ 1.5 tiles apart; labels go ABOVE objects as small pixel tags, never under characters. Staff stand BEHIND the counter at their station slot.
2. Three small round dining tables are bunched in front of the cook — move them to the front-left seating zone or remove (the shop is takeout-first). Keep a clear walkable path from door to counter where the customer/ghost queue stands.
3. Cat is too tiny/ambiguous: render Cat sprite at 2x scale on the counter end (frame 50x50, integer scale), sleeping frames at night.
4. Door/OPEN sign looks detached and the red mat sticks out of the room: put the door in the front-left wall line, mat inside the floor diamond.
5. Phone floats against counter edge: mount it on the right back wall; notice board and Bunstagram poster on back walls with readable labels (no clipping of "Bunstagram").
6. Empty upper walls/right side: use wall space for menu chalkboard (show 3 menu items with price), window, halloween cobwebs/candles only at dusk/night.
7. Order bubbles: ensure customer/ghost bubbles never overlap each other (stagger queue positions), patience ring visible.
8. Title screen: "Tap to open" frame overlaps a ghost and the tagline bar covers the moon — reposition so nothing overlaps; ghost at far right is cut off by controls.
9. Check mobile portrait 390x844 layout logic: stage portrait variant must place scene top and keep HUD badges from covering objects.
Keep all tests green (npm test), update RESULT.md (Korean, STATUS line). No git/installs/network, don't modify assets/ or src/game/.
