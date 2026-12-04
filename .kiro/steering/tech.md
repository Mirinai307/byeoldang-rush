---
inclusion: always
---
# Tech rules

- Vanilla JS ES modules + HTML/CSS. Zero dependencies, no build step, no network. Works from static hosting (relative paths) and `npm start` (`scripts/serve.mjs`, http://127.0.0.1:4173/).
- Engine is pure and deterministic: `src/game/*.mjs`, seeded RNG, tick-based, no DOM, no `Date`, no `Math.random`. The same seed and the same actions give the same result.
- UI lives in `src/ui/*.mjs` and `src/main.mjs`. UI never owns game rules.
- Agent policy: plain JSON validated by `src/game/policy/schema.mjs`.
- Strings: `src/i18n.mjs`, English default, Korean toggle. Every key must exist in both languages (a test enforces parity).
- Art: CSS/SVG/emoji only. Sound: WebAudio synthesis, muted by default.
- Accessibility: full keyboard play, 390px width, `prefers-reduced-motion` plus in-game toggle, color never the only signal.
- Tests: `node:test`, `npm test` runs `node --test "tests/*.test.mjs"` (keep the quoted glob for Windows).
- Write only inside: package.json, index.html, src/**, scripts/**, tests/**, data/**, README.md, RESULT.md, .kiro/specs/**, .kiro/steering/**, .kiro/hooks/**.
- No package installs, no git, no network.
