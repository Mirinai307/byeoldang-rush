# Tasks: Haunted Bunsik

Priority order from owner: core loop + channels + market/inventory, then Bunstagram, then agents, then stages 4-5, then export. The app stays playable after each task. After each task run `npm test`, then tick the box.

- [x] T1 Foundation: rng, grid + BFS, data (menu, ingredients, recipes, stages), remove old A/B sim and tests (R2.1, R2.2, R9.2). Tests: `tests/grid.test.mjs`.
- [x] T2 Engine core: run, schedule, inventory FIFO/sold-out, staff walking, stations, patience, 3 channels, reviews, goals, night, results (R1, R2, R3). Tests: `tests/engine.test.mjs`.
- [x] T3 i18n (EN/KO) + UI shell: title, stage select, market, day/night play screen, sunset, report, guide cards, save (R1, R6, R7). Tests: `tests/ui.test.mjs`.
- [x] T4 Bunstagram + reputation: post types, boost, composer in report, feed (R4). Tests: SNS and reputation cases in `engine.test.mjs`, `agents.test.mjs`.
- [x] T5 Shop Agents: policy schema/validation, four agents, decision log, runner, shadow comparison, agents screen (R5). Tests: `tests/agents.test.mjs`.
- [x] T6 Stages 4-5: hire, layout editor with route lengths and suggestion, big ghost wave (R1.2). Tests: hiring/rearranging, market-agent layout case, five-stage agent run.
- [x] T7 Tomorrow's Plan: JSON download + printable view; README adapter roadmap (R8). Tests: plan builder, plan view, no-network scan.
- [x] T8 Polish: demo mode, sound, reduced motion, onboarding tooltips, mobile layout, static server allow-list (R9). Tests: CSS rules, server allow-list, module reachability.
- [x] T9 Self-review against judging.md, README, RESULT (R9.4). Walked title -> stages -> brief -> market -> day -> sunset -> night -> report -> agents -> plan in code; fixed: night end did not leave the play screen, explain card left the game paused.
