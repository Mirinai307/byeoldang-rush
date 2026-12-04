---
inclusion: always
---
# Product: Byeoldang Rush: Haunted Bunsik

A stage-based restaurant management game set in a cafe-sized bunsik (Korean snack) shop in Suwon.
Day: serve locals and foreign tourists through three channels (walk-in, phone, delivery) and clear the day goal before sunset.
Night: ghost customers; survive with leftover stock.

- Audience: small food-shop owners (rehearse a day), foreigners (learn tteokbokki, eomuk, gimmari), judges (Kiroween 2026).
- Pitch (shown on the title screen): "Small food shops juggle walk-in, phone and delivery orders, shopping, stock and social media with no tools. Byeoldang Rush lets owners rehearse a day, and lets agents run it."
- Loop: morning market -> day -> sunset check -> night -> end-of-day report -> Bunstagram post -> next stage.
- Shop Agents are transparent, deterministic, rule-based. Policy is plain JSON. No LLM at runtime.
- Real data: only the 3 menu names/prices from `data/lunch-rush.json`. Everything else is labelled "demo assumption".
- Privacy: no real customer/staff names, no recipe quantities, no POS data, no network calls, no real integrations (adapters are roadmap docs only).
- Out of scope: servers, accounts, online ranking, runtime AI, external assets/CDNs.
