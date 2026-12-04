# Design: Byeoldang Rush: Haunted Bunsik

## Modules
| Module | Role | Requirements |
|---|---|---|
| `src/game/rng.mjs` | mulberry32 seeded RNG | R2.1 |
| `src/game/grid.mjs` | 11x7 tile grid, BFS, route length, layout validation, layout suggestion | R2.2, R1.2 |
| `src/game/data.mjs` | real menu (3), demo ingredients, recipes, stages, channel constants | R1.2, R9.2 |
| `src/game/engine.mjs` | campaign, run creation, schedule, tick, orders, inventory, staff, stats, results | R1-R4, R6.2 |
| `src/game/sns.mjs` | Bunstagram post types, boost calc | R4 |
| `src/game/policy/schema.mjs` | policy JSON schema, defaults, validation, baseline policy | R5.2 |
| `src/game/agents.mjs` | Order, Market, Inventory, Promo agents + decision log | R5 |
| `src/game/runner.mjs` | `step`, headless auto-run, shadow comparison | R5.4 |
| `src/game/plan.mjs` | Tomorrow's Plan builder + text | R8.1 |
| `src/i18n.mjs` | EN/KO dictionary + `t()` | R9.1 |
| `src/ui/*.mjs`, `src/main.mjs` | DOM screens, patching renderer, audio, save | R7, R9 |

## Time
1 tick = 1 game minute. Day = 360 ticks (12:00-18:00, sunset at 18:00). Night = 180 ticks. Real-time speed 1x = 200 ms per tick. Light overlay darkness = `t / DAY_TICKS`.

## Order state machine
`new -> queued -> working <-> cooking -> ready -> done`; side exits `left`, `late`, `soldout`, `closed`.
A staff member holds an order queue. When idle he picks the first queued order whose next station has a free slot, reserves the slot, walks the BFS path to a tile next to the station, works `work` ticks (ingredients consumed on the first work tick), then the order either cooks unattended (`cook` ticks, slot held) or moves on.
Bottleneck: `pressure[station]` = decaying count of queued orders whose next station is full; the highest above threshold glows as cursed.

## Channels
- walk: patience ticks; served at pack completion.
- phone: call rings `RING_LIMIT` ticks; answering sends a staff member to the phone tile for 2 ticks; order gets `pickupAt = now + promise`; ready on time = 5 stars, late within grace = lower, beyond grace = leaves.
- delivery: `riderAt` fixed; ready by then ships (commission 15%, demo); otherwise late, cancelled, 1 star.

## Reputation and Bunstagram
`demandMult = clamp(1 + 0.2*(rep-3), .6, 1.4) * (1 + boost.demand)`. Posts are queued in the report/market; they cost cash and staff minutes at the next opening and give boost for that day. Caps and diminishing returns for repeats.

## Agents and policy
Policy `{version, order, market, inventory, promo}`; each agent has `enabled` plus numbers. Agents are pure functions of `(run, policy)` and append `{t, agent, key, params}` to `run.log`. Baseline policy = same agents with weak numbers (arrival-order routing, no safety stock, no night cover, no promo). Comparison runs the same seed headless with the other policy.

## Persistence
`localStorage["byeoldang-rush-v1"] = {campaign, settings, policy}`. Mid-run state is not saved.

## UI rendering
String-render + DOM patch (keeps focus and avoids click loss on 5 Hz updates). Event delegation via `data-act`. Hotkeys documented in the help panel.

## Test plan
Pathfinding, inventory/sold-out, recipe station flow, patience, channels, stage clear/fail, night, determinism, SNS effect, each agent rule, policy validation, unlock progression, i18n parity, static server allow-list.
