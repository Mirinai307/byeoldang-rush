# Requirements: Byeoldang Rush: Haunted Bunsik

Criteria tags: **[C1]** Potential Impact, **[C2]** Technological Implementation (Kiro), **[C3]** Design, **[C4]** Innovation, **[C5]** Presentation. Source: `.kiro/steering/judging.md`.

## R1 Core loop and stages
- R1.1 [C3] WHEN the player opens a stage, THE game SHALL run: morning market -> day -> sunset check -> night -> report, with no dead end (every screen offers a next action).
- R1.2 [C3] THE game SHALL provide 5 stages: (1) tutorial, original tteokbokki, 1 staff, given stock; (2) market and gimmari with fryer; (3) stock limit, expiry waste, fishcake bomb tteokbokki (multi-station), tourist groups; (4) hire a 2nd staff and rearrange stations; (5) full rush with large ghost wave.
- R1.3 [C3] WHEN stage N is cleared, THE game SHALL unlock stage N+1 and persist progress in localStorage.
- R1.4 [C3] IF the day goal (served, revenue, rating) is not met at sunset, THEN THE game SHALL end the stage as failed and offer retry.
- R1.5 [C3] IF the night shift ends with curses at or above the stage limit, THEN THE stage SHALL be failed.

## R2 Kitchen simulation
- R2.1 [C2] THE engine SHALL be pure, seeded and tick-based so the same seed and actions give the same result.
- R2.2 [C1] WHEN a staff member works an order, THE staff SHALL walk tile by tile along a BFS shortest path, and walk time SHALL equal route length in ticks.
- R2.3 [C1] WHEN a recipe step starts, THE engine SHALL consume that step's ingredients, oldest lot first.
- R2.4 [C1] IF an ingredient is missing, THEN THE menu item SHALL be sold out and the order SHALL fail.
- R2.5 [C1] THE recipes SHALL use multiple stations (fridge, heat/pot, fryer, pack/pass); stations SHALL have capacity and cook time that can block other orders.
- R2.6 [C1] WHILE a customer waits, THE patience SHALL drop each tick, and IF it reaches 0 THEN the customer SHALL leave angry.
- R2.7 [C1] WHEN a lot reaches its shelf life, THE engine SHALL discard it and count waste cost.

## R3 Channels
- R3.1 [C1] WHERE the channel is walk-in, THE order SHALL appear at the counter with short patience.
- R3.2 [C1] WHERE the channel is phone, THE call SHALL ring for a time limit; IF not answered in time THEN it SHALL be missed. WHEN answered, THE order SHALL carry a promised pickup tick.
- R3.3 [C1] WHERE the channel is delivery, THE order SHALL have a fixed rider tick and a platform commission; IF it is not ready at the rider tick THEN it SHALL be late and give a bad review.

## R4 Bunstagram and reputation
- R4.1 [C4] THE game SHALL offer post types that cost cash and staff time at the next opening, and raise next-day demand and tourist share (with caps).
- R4.2 [C1] WHEN an order ends, THE game SHALL create a review; reviews SHALL update reputation, and reputation SHALL scale demand.
- R4.3 [C3] Cash and reputation SHALL carry across stages.

## R5 Shop Agents
- R5.1 [C4] THE game SHALL provide four deterministic rule-based agents (Order, Market, Inventory, Promo) with independent on/off toggles.
- R5.2 [C4] THE policy SHALL be plain JSON with a schema and validation; invalid input SHALL be rejected with messages.
- R5.3 [C4] WHEN an agent acts, THE game SHALL write a decision-log entry explaining why.
- R5.4 [C5] THE game SHALL show a manual-vs-agent result comparison on the same seed.

## R6 Teaching and report
- R6.1 [C4] WHEN a menu item unlocks, THE game SHALL show an English Bunsik Guide card (what it is, pronunciation, spice, how to eat).
- R6.2 [C1] THE end-of-day report SHALL show wait times, walk distance per staff, station busy/idle, waste, profit and one real-shop lesson.

## R7 Horror with function
- R7.1 [C3] Light dimming SHALL show the time left to sunset.
- R7.2 [C3] Ghost tickets SHALL keep numeric timers and icons.
- R7.3 [C3] The bottleneck station SHALL glow as cursed and show its queue number.
- R7.4 [C3] A "souls saved" counter SHALL track night success.

## R8 Export and roadmap
- R8.1 [C1] THE game SHALL export Tomorrow's Plan as a JSON download and a printable view (shopping list, prep amounts, post draft, staffing).
- R8.2 [C1] THE README SHALL document phone, POS, delivery-app and SNS adapter interfaces as roadmap only; THE app SHALL make no network calls.

## R9 Accessibility, data, presentation
- R9.1 [C1] THE game SHALL support full keyboard play, 390px width, reduced motion (OS and in-game), EN/KO, sound off by default, and never use color as the only signal.
- R9.2 [C1] Only the three menu names/prices from `data/lunch-rush.json` SHALL be real; all other numbers SHALL be labelled "demo assumption". No real names, recipe quantities or POS data.
- R9.3 [C5] THE game SHALL provide a Demo mode (`?demo=1` or button) that auto-plays day -> night -> report -> agents -> export.
- R9.4 [C2] THE repo SHALL include steering, this spec, a test-on-save hook and a node:test suite covering the engine, agents, policy, i18n parity and progression.
