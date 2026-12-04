# Game-mode pass (owner direction, overrides any "web page" layout)

Owner: "Don't make the interface like a web page. Make it a game that moves inside one screen. You move things by touch — you touch objects inside the game screen to make them act."

## Rules
1. ONE full-viewport game stage (100vw × 100dvh, `overflow:hidden`, no page scroll, no document-style header/nav/sections/footer/long text blocks, no visible scrollbars). The stage is a fixed-size logical canvas (e.g. 960×600 landscape, 600×960 portrait) scaled to fit with letterboxing (pistachio background). Everything lives inside it.
2. All interaction is by tapping/clicking OBJECTS in the scene (pointer events, touch-friendly, ≥40px hit areas after scaling):
   - Tap a customer/ghost → select its order (highlight + bounce). Then tap a cooking station → that order is cooked there (existing assign logic). Tap a staff member → select staff; tap a station/spot → staff walks there (CSS transition/animated translate over ~400ms) and is reassigned (existing layout/assignment actions).
   - Tap the phone on the wall → incoming calls. Tap the fridge/shelf → stock. Tap the notice board → log/agents. Tap the cat → short hint (existing tipFor) in a speech bubble. Tap the door/"OPEN" sign → start the shift. Tap the Bunstagram phone/poster → promo.
   - These open small in-scene popups (wooden/paper cards anchored near the object, closable by tapping outside or ✕), NOT page panels or drawers.
3. Orders appear as speech bubbles above each customer/ghost (menu icon + short name), with a shrinking ring/bar as the patience timer. No separate order list on screen. A tiny counter "orders: N" in the HUD is fine.
4. HUD = small floating pixel badges in corners only: top-left clock/phase, top-right coins + reputation, a pause/menu gear, sound toggle, language toggle. No text paragraphs during play.
5. Other screens (title, stage select, market/shopping, day report, agent comparison, tomorrow plan, guide) become in-game overlays over the same scene: title = shop exterior with sign and a big "Tap to open" door; stage select = chalkboard; market = market stall card with tappable item icons (+/-); report = receipt paper sliding up. Keep their existing data/logic and data-act actions; only presentation changes. Long content inside a card may scroll inside the card only.
6. Feedback: tap ripple, selected outline, coin pop "+₩" floating text on serve, ghost fade-in at dusk, steam on stations while cooking. Respect reduced motion.
7. Keyboard still works: objects are focusable buttons with aria-labels; Enter/Space = tap; Esc closes popups.
8. Keep: demo mode (?demo=1) runs end-to-end without errors, `data-oid` keys on ghosts, EN/KO, sound off by default, assets from `assets/`, credits reachable from title (small "Credits" sign).
9. Update tests: no element outside the stage is visible during play; tapping customer→station dispatches the same action as before; popups open/close; credits present. `npm test` must pass.
