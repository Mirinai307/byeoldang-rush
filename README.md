# Byeoldang Rush: Haunted Bunsik

A restaurant management game set in a tiny Suwon snack shop (bunsik). Serve locals and foreign tourists by day, clear the goal before sunset, then survive a ghost shift at night with what is left in the fridge. Built with Kiro for **Kiroween 2026** (Costume Contest: the horror UI is the game's control panel).

> **Problem.** Small food shops juggle walk-in, phone and delivery orders, shopping, stock and social media with no tools. Byeoldang Rush lets owners rehearse a day, and lets rule-based **Shop Agents** run it.
>
> **Who.** Small-shop owners who want to see where a day loses time and money. Foreigners who want to learn what tteokbokki, eomuk and gimmari are. Anyone who likes a cooking-rush game.

Vanilla JS ES modules, zero dependencies, no build, no network calls. English by default, Korean toggle.

<!-- Screenshots (add before submission): docs/img/title.png, docs/img/day.png, docs/img/night.png, docs/img/report.png, docs/img/agents.png -->

## How to play

Loop: **morning market** (buy ingredients with a budget) → **day** (serve orders) → **sunset check** (day goal) → **night** (ghost customers, leftover stock only) → **end-of-day report** → **Bunstagram post** → next stage.

- **Tickets** appear for three channels. Send each ticket to a cook. Cooks walk the shop floor tile by tile (1 tile = 1 minute) between fridge, pot, fryer and pack counter. Cooking is unattended once started, so a cook can work on another order while a pot simmers.
  - 🚶 **Walk-in**: short patience. At 0 the guest leaves angry.
  - ☎️ **Phone**: a ringing call must be answered in time. A cook walks to the phone. The order then has a promised pickup time.
  - 🛵 **Delivery**: the rider arrives at a fixed time. Not ready = late, bad review. The platform takes a commission.
- **Stock** is used step by step (oldest first). Nothing left = sold out. Unsold fresh food expires.
- **Horror carries function**: the sun bar and light dimming are the clock. Ghost tickets keep numeric timers and icons. A station that makes orders queue glows as the **cursed station** with its queue number. The **souls saved** counter is the night score.
- **Bunsik Guide** cards (📖) teach tteokbokki, eomuk and gimmari: what they are, pronunciation, spice level, how to eat. Tourist tickets have an **Explain** button that opens the card and adds patience.
- **Bunstagram** (unlocks after stage 1): schedule posts on the report screen. They cost cash now and staff time at the next opening, and raise next-day demand and tourist share. Good reviews raise reputation, reputation raises demand. Cash and reputation carry across stages.

| Stage | New |
|---|---|
| 1 First Pot | Tutorial. One cook, original tteokbokki, stock provided, walk-ins only. |
| 2 Market Morning | Buy with a budget. Gimmari (fryer). Phone orders. Bunstagram. |
| 3 Bomb Day | Storage limit and expiry waste. Fishcake bomb tteokbokki (pot + fryer + pack). Tourist groups. Delivery. Shop Agents. |
| 4 Two Cooks | Hire a part-timer. Rearrange stations to shorten routes (route length per dish is shown). |
| 5 Full Rush | Phone takeout storm, big ghost wave. |

### Controls (full keyboard play)

| Key | Action |
|---|---|
| `Tab` / `Enter` | Every button works from the keyboard |
| `Q` | Send the most urgent ticket to the selected cook |
| `A` | Answer the ringing phone with the selected cook |
| `1` / `2` | Select cook |
| `Space` | Pause / resume |
| `F` | Change game speed (1×, 2×, 4×, 8×) |
| `M` | Sound on / off (off by default) |
| `G` | Bunsik Guide |
| `Esc` | Close a window |
| Arrow keys | Move the selected station in the layout editor (stage 4+) |

Accessibility: 390 px mobile layout, `prefers-reduced-motion` plus an in-game "Reduce motion" toggle, color is never the only signal (icons, numbers and line styles repeat every state), sound is muted by default, EN/KO.

## Design

Everything visual is CSS or inline SVG (`src/ui/art.mjs`, `src/styles.css`). No images, fonts or CDNs.

- **Day shop.** Stations are drawn objects: a steaming red tteokbokki pot, a fryer with bubbling oil, a fridge, a pack counter with paper bags and a wall phone that shakes when it rings. Cooks are about 2.3 floor tiles tall with a name tag and a compact task bubble attached to the head. Walk-in customers queue at the door and sit at the tables, the delivery rider waits outside, and the menu board shows the Korean name large, the English name under it and a bold price. The floor and every object scale with the board width (`cqw` units), so the board is never cropped or scrolled sideways.
- **Night.** Blue-black palette, three drifting fog layers, a swaying hanging lamp with a flickering light cone, red paper talismans (符), and a screen-edge vignette. Ghost customers are translucent hanbok gwisin with long hair. They appear at the free tables and along the door side, each with its timer above it ("57m left" / "57분 남음"). The cursed station gets red cracks, a red glow and its queue number. The board shakes briefly when a curse lands. Reduce motion (system setting or in-game toggle) stops fog drift, lamp flicker, sway and shake.
- **Dusk.** When the sun sets, a 3 s cinematic runs: the sky goes red to dark, the OPEN sign flips to AFTER HOURS, a ghost chime plays if sound is on, and a big title appears ("The ghosts are coming…" / "귀신이 온다…", or "The lanterns go out…" when the goal was missed). The sunset card fades in after it. With reduced motion the cinematic is skipped and the card appears at once.
- **HUD.** One top bar: stage, clock with sun bar, cash, rating and goal progress by day (souls saved and curses at night). Controls are in two labelled groups (speed, tools). On phones the controls move to a bottom bar with 44 px buttons.
- **Phones (390 px).** The board comes first, full width. Tickets sit right under it as a compact two-column grid (no sideways swiping, most urgent first). Stock and the agent log are collapsible. Tap targets are at least 44 px, except the tiles of the kitchen layout editor on the market screen.
- **Title.** Key art of the shop front at dusk, half day and half haunted, with the logo over it.

## Shop Agents (autopilot)

Four deterministic, rule-based agents. **No LLM runs at play time.** Each decision is appended to a decision log with the reason.

| Agent | Rules |
|---|---|
| **Order** | Answers ringing calls with the cook who can reach the phone soonest. Routes tickets by channel priority, then deadline, to the cook with the lowest estimated load (queue limit per cook). Explains tourist tickets. Moves a waiting ticket to an idle cook. |
| **Market** | Forecasts demand (reputation, Bunstagram boost, tourist share). Buys forecast + safety margin within a budget share, scaling every item by the same factor when over budget or storage. Hires above a forecast threshold. Rearranges the kitchen to shorten routes. |
| **Inventory** | Oldest stock first. Holds back a night reserve (never more than 40% of a stock) so ghosts still get fed. Warns about expiring lots and sold-out menus. |
| **Promo** | After the day, drafts and schedules Bunstagram posts within a daily budget: expired stock → event post, tourist share under target → English post, else photo/behind-the-scenes. A capacity guard skips posts the next kitchen cannot serve. |

Toggle each agent and tune the numbers on the **Shop Agents** screen (unlocks after stage 2), or edit the **policy JSON** directly. Switch on **Run with Shop Agents** in the market to let the agents run a day. After any report you can run the same day (same seed, same customers) in the other mode and compare: manual vs agents, or agents vs a deliberately weak **baseline policy** (arrival-order routing, no safety stock, no night reserve, no posts).

### Policy format

The policy is plain JSON with a JSON-Schema-style definition in [`src/game/policy/schema.mjs`](src/game/policy/schema.mjs) (`POLICY_SCHEMA`, `validatePolicy`). Unknown keys and wrong types are reported, numbers are clamped.

```json
{
  "version": 1,
  "order":     { "enabled": true, "answerPhone": true, "explainTourists": true, "rebalance": true, "maxQueuePerStaff": 3, "channelPriority": ["delivery", "phone", "walk"] },
  "market":    { "enabled": true, "safetyPct": 15, "budgetPct": 80, "hireAboveOrders": 20, "optimizeLayout": true },
  "inventory": { "enabled": true, "nightCoverPct": 100, "expiryAlertDays": 1 },
  "promo":     { "enabled": true, "dailyBudgetKrw": 8000, "maxPostsPerDay": 2, "minCashKrw": 30000, "touristTargetPct": 30 }
}
```

The agents are pure functions of `(run state, policy)`, so the same policy file could later drive a real shop through the adapters below.

## Tomorrow's Plan (export)

After a stage, **Tomorrow's Plan** builds a shopping list (with estimated cost), prep amounts, Bunstagram post drafts (English and Korean) and staffing from the same forecast the Market agent uses. Download it as `tomorrows-plan.json` or print it (print view hides everything else).

## Real data vs demo data

- **Real**: only the three menu names and printed prices (Suwon Byeoldang printed menu, 2026-11-29, approved for public use): 별당 원조 떡볶이 ₩5,000, 별당 튀김오뎅 폭탄 떡볶이 ₩8,500, 바삭바삭한 김말이 ₩1,000. A test checks them against `data/lunch-rush.json`.
- **Everything else is a demo assumption**: customer counts, timings, ingredient costs and shelf life, capacities, commission (15%), wage, Bunstagram effects, goals. The UI labels them. They are not measured, not from the shop's POS, and not recipe quantities.
- No customer or staff names, no recipe quantities, no POS data, no floor plan. The app makes **no network calls** (a test scans the source).

## Roadmap: real-world adapters (not implemented)

This submission stops at export. The interfaces below are the intended seam between the policy and a real shop. Nothing here is implemented, and the game never calls them.

```ts
// All adapters are read/propose-only first. A human confirms before anything is sent.
interface PhoneAdapter {            // e.g. a cloud phone line
  onIncomingCall(cb: (call: { id: string; at: string }) => void): void;
  answer(callId: string): Promise<void>;                  // staff or voice assistant picks up
  createPickupOrder(callId: string, items: Item[], pickupAt: string): Promise<OrderRef>;
}
interface PosAdapter {              // the shop's POS
  fetchMenu(): Promise<MenuItem[]>;                       // names and prices
  onOrder(cb: (o: Order) => void): void;                  // walk-in orders
  pushOrder(o: Order): Promise<OrderRef>;
  dailySummary(date: string): Promise<{ sales: number; counts: Record<string, number> }>;
}
interface DeliveryAppAdapter {      // delivery platform tablet / API
  onOrder(cb: (o: Order & { riderAt: string }) => void): void;
  accept(orderId: string, prepMinutes: number): Promise<void>;
  markReady(orderId: string): Promise<void>;
  setSoldOut(menuId: string, soldOut: boolean): Promise<void>;
}
interface SnsAdapter {              // Instagram-like feed
  draftPost(p: { type: 'photo' | 'event' | 'behind' | 'english'; caption: string }): Promise<DraftRef>;
  schedulePost(draft: DraftRef, at: string): Promise<void>;   // owner approves first
  fetchReviews(since: string): Promise<Review[]>;
}
```

Mapping: Order agent ↔ Phone + POS + Delivery (incoming orders and routing). Market and Inventory agents ↔ POS history for the forecast, supplier order list as export. Promo agent ↔ SNS (drafts need owner approval). Policy JSON stays the single source of tunable numbers. Real data would need the owner's approval and de-identified summaries first (see `docs/field-calibration.md`).

## How we used Kiro

| Kiro feature | What it did here |
|---|---|
| **Steering** (`.kiro/steering/`) | `product.md` (pitch, scope, privacy), `tech.md` (zero-dependency, pure engine, writable paths), `judging.md` (the five judging criteria condensed). All `inclusion: always`, so every task started from the same constraints. |
| **Spec** (`.kiro/specs/haunted-bunsik/`) | `requirements.md` in EARS style, every requirement tagged with the criterion it serves ([C1]-[C5]). `design.md` maps modules to requirements. `tasks.md` has T1-T9 checkboxes that were ticked one by one after `npm test` passed. |
| **Hook** (`.kiro/hooks/run-tests-on-save.kiro.hook`) | On save of `src/**/*.mjs` or `tests/**/*.mjs`, asks the agent to run `npm test` and fix failures. |
| **Custom agent** (`.kiro/agents/builder.json`) | Write access limited to the project paths, shell limited to `node`, `npm test`, `npm run`; installs, git, curl and deletes denied. |
| **CLI** | Implementation ran headless through the Kiro CLI with that agent. |

Which spec drove which module:

- R2.1/R2.2 → `rng.mjs`, `grid.mjs` (BFS) → `tests/grid.test.mjs`
- R1-R4, R6.2 → `engine.mjs` → `tests/engine.test.mjs`
- R5 → `policy/schema.mjs`, `agents.mjs`, `runner.mjs` → `tests/agents.test.mjs`
- R7, R9 → `ui/views.mjs`, `main.mjs`, `i18n.mjs` → `tests/ui.test.mjs`
- R8 → `plan.mjs`

What the tests caught while building (concrete):

- The first Market agent bought rice cakes until the budget ran out and never bought boxes or oil, so every dish sold out. `scripts/balance-check.mjs` showed it, the fix scales every ingredient by one factor, and `tests/agents.test.mjs` pins the budget rule.
- The agent-only demo day failed its goal for the first demo seed. The test "demo campaign: stage 3 with agents plays day → night → report" failed, which led to the walking-distance fixes (cooks pick nearby work first, a ringing phone interrupts a walk), a compact kitchen layout, and the Promo agent's capacity guard.
- A source scan test failed on a code comment containing "Math.random", so the purity check now strips comments before matching.
- A flow bug found while reviewing against `judging.md`: when the night ended inside the game loop the screen never moved to the report. Fixed in `main.mjs`.

**Note on the hook.** It runs inside the Kiro IDE. This build was produced in a headless session where the hook could not fire, so `npm test` was run by hand after every task.

## Run locally

Node.js 24, no packages to install.

```bash
npm test       # node --test "tests/*.test.mjs"
npm start      # http://127.0.0.1:4173/   (stop: Ctrl+C)
npm run balance   # prints per-stage results for agents, baseline and doing nothing
```

Open `http://127.0.0.1:4173/?demo=1` (or press **Demo mode** on the title screen) to watch an auto-played day → sunset → night → report → manual-vs-agent comparison → Tomorrow's Plan in about two minutes.

### Deploy to GitHub Pages

All asset paths are relative and there is no build. Publish the repository root (`index.html`, `src/`, `data/`) as the Pages site.

## Project layout

```
index.html            entry
src/main.mjs          UI controller (events, loop, demo mode, save)
src/ui/               views (pure HTML strings), DOM patcher, audio, storage
src/i18n.mjs          EN/KO strings
src/game/             pure deterministic engine: rng, grid, data, engine, sns, agents, runner, plan, policy/
data/lunch-rush.json  the only real data (3 menu names and prices)
scripts/serve.mjs     static server (allow-list, loopback only)
tests/                node:test suite
.kiro/                steering, spec, hook, agent
```

## License & Credits

- **Code**: MIT (see `LICENSE`). This covers everything under `src/`, `scripts/`, `tests/`, `index.html` and the docs.
- **Assets**: the isometric sprites and audio under `assets/` are third-party works. They keep their own licenses (CC0 or CC BY 4.0) and are **not** covered by the MIT license. Authors, licenses and source links are in [`assets/CREDITS.md`](assets/CREDITS.md), with the original license texts in `assets/licenses/`. The title screen has a **Credits** link that shows the same list in the game.
- CC BY 4.0 assets (UI sounds, music, Halloween sounds) require attribution, which the Credits window and `assets/CREDITS.md` provide.
- Asset paths are relative (`./assets/...`), so the game also works from a GitHub Pages sub-path such as `/byeoldang-rush/`.

## License

MIT. Add a `LICENSE` file with the MIT text and your name before publishing.
