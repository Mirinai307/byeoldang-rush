# Iso fix 2 — parent's browser review (145 tests pass, 0 errors)
Parent fixed rider label to game minutes ('rider in {n} min' / '배달기사 {n}분 뒤') and its test — keep.

1. NIGHT BUG: ghost guests are drawn BEHIND the counter — only the tops of their heads peek over it (readability 2/10). Guests stand on the customer (front) side, closer to the viewer, so they must be depth-sorted IN FRONT of the counter (higher z). Verify the depth sort for all guests (day and night) vs counter/stations.
2. Ghost visibility at night: brighter pale-cyan glow (drop-shadow 0 0 6px #9fe8ff, opacity ≥ .85), exclude ghosts from the dim night overlay (overlay below characters in z), slow float. Back view (ne/nw) toward the counter.
3. Day queue overlap at the left: guests overlap heavily and their patience/fire/rider bubbles stack. Spread queue spots along the whole front strip (use the empty right half of the floor too), ≥ 0.8 tile apart; one compact bubble per guest, no stacking.
4. Cook facing: when idle, face the guests (front view toward the counter side); when working, use interact strip facing the station. Make sure the cook isn't hidden behind the station.
5. "Phone is ringing" toast is drawn behind the back wall at top center — toasts must be in the UI layer above the scene (z-index), below HUD badges.
6. Mobile: the queue band is mostly empty — shrink it to content height (min 96px) and give the space to the scene; menu board must not be cut by the wall in portrait.
7. Night: "AFTER HOURS" sign is covered by a red hanging talisman — move the talisman.
Keep npm test green, RESULT.md in Korean with STATUS. No git/installs/network; don't modify assets/ or src/game/.
