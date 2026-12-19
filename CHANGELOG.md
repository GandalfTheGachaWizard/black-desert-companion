# Changelog

Every release of Black Desert Companion, newest first. Generated from the commit messages when a release is published.

## v0.5.0 (2026-12-19)

### Features
- crystal and consumable presets in the Character Planner (editor with Garmoth's slot rules and limits), saved to your Garmoth account after connecting it in Settings (ead671d)
- grind spots show Garmoth's total AP needed – cap and total DP for every spot (a90f7dd)

### Fixes
- deleting a preset on Garmoth no longer reports an error (Garmoth answers with an empty body) (450a43e)

## v0.4.0 (2026-12-19)

### Features
- clearer market panel: order book shown as a ladder with depth bars (5c54ff9)
- market waiting list: items in the registration queue with a live countdown, and a notification when a watched item is queued (a4e0c68)
- Sailing tab in Life Skills: ship upgrade planner for Carracks, Carrack gear and Panokseon (materials, sources, Crow Coins, quest days) (089a5c7)

### Fixes
- Windows build: sailing planner logic renamed so it no longer clashes with the Sailing page on case-insensitive file systems (20cbeda)

## v0.3.0 (2026-12-18)

### Features
- changelog for every release and a Ko-fi link to support development (f64c794)
- in-game style Central Market view with every category and sub-category (e58eea8)
- market history with price, stock and units sold per day over 24h / 7d / 30d / 3 months (180be9f)
- sortable columns in Life Skills (best silver/h, gathering, Royal Workshop) (a4a4e21)
- reminder when a new version is available (top-bar badge, one notification per version) (17b2190)
- gear worth uses Garmoth's Gear Planner valuation (unsellable endgame gear, caphras, crystals, lightstones, reforge stones) (45301b9)

### Fixes
- Linux app no longer gets HTTP 403 from Garmoth (bundled up-to-date OpenSSL instead of the build machine's 3.0.2) (229be6f)
- Garmoth data loads again when Cloudflare refuses a request (HTTP 403 retries); local AI options removed, cheat sheets ship with each release (ae993f7)

## v0.2.0 (2026-12-18)

### Features
- diagnostics log and Report a bug (pre-filled with app version, OS and logs), window.bdc debug hooks (8690344)

### Fixes
- dialogs and the sidebar are exposed to screen readers (role=dialog, labelled navigation) (a8fb49b)

## v0.1.0 (2026-12-18)

First public release: dashboard, character planner and gear worth, gear & enhancing, grind spots, world boss timer, Marketplace Tracker, life skills, class guides and boss cheat sheets.
