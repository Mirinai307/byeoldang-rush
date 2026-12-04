# Kiroween 2026 judging rubric → what this build must show

Source: https://kiroween.devpost.com/rules (Judging Criteria, 5 × 20%). Same criteria decide overall, category (Costume Contest) and Best Startup Project.

## 1. Potential Impact (20%)
Judge asks: real problem, real audience, would someone use it, intuitive & accessible?
- Pitch in-app (first screen, 1 sentence): "Small food shops juggle walk-in, phone and delivery orders, shopping, stock and social media with no tools. Byeoldang Rush lets owners rehearse a day — and lets agents run it."
- Real shop: Suwon Byeoldang, real menu names/prices (labelled). Everything else labelled 'demo assumption'.
- End-of-day report turns play into a real lesson (wait time, walk distance, waste, profit) + 'Tomorrow's Plan' export an owner could actually print.
- Accessibility: keyboard play, 390px mobile, reduced motion, EN/KO, sound off by default, color never the only signal (ghost tickets keep numbers + icons).

## 2. Technological Implementation — Kiro usage (20%)
Judge asks: thorough/skilful Kiro use, thoughtful AI-dev strategy, variety of Kiro tools, experimentation.
- Steering (product, tech, judging), spec with EARS requirements → design → checkbox tasks actually ticked as built, hook that runs tests on save, custom agent with scoped write paths + allowed commands, CLI headless runs logged.
- Deterministic pure engine + broad node:test suite proves spec-driven quality.
- README 'How we used Kiro' section with concrete examples (which spec drove which module, what the hook caught).

## 3. Design (20%)
Judge asks: complete, coherent product (not a proof of concept), intuitive, polished, intentional.
- Title screen → stage select → market → day → sunset → night → report → next stage: no dead ends, no console errors.
- Consistent visual language (warm daytime bunsik shop ↔ dark haunted night), readable HUD, onboarding tooltips in stage 1, clear win/lose feedback.
- Horror is functional: light dimming = clock, cursed station = bottleneck, ghost tickets = overdue, souls saved = score.

## 4. Innovation / Idea (20%)
Judge asks: creative, novel, different from existing concepts, unusual combination.
- Cooking-rush game × real shop digital twin × transparent rule-based shop agents whose policy JSON can later drive the real shop.
- Teaching foreigners Korean bunsik (Bunsik Guide cards) inside the play loop.

## 5. Presentation (20%)
Judge asks: video shows it working end-to-end, pitch says problem/who/why, easy to follow, memorable.
- Build a 'Demo mode' (?demo=1 or button) that auto-plays a short scripted day with agents on, so a <3 min video can show day→night→report→agents→export reliably.
- README in English: problem, who, how to play, screenshots placeholders, Kiro usage, real vs demo data, roadmap (phone/POS/delivery/SNS adapters), MIT.
