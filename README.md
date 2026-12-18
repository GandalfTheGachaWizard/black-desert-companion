# Black Desert Companion

A desktop companion for Black Desert Online (Tauri 2 + React + TypeScript). Runs on Linux and Windows.

## Features
- **Dashboard**: main character, gear score/worth, next world boss and war, grind picks, best life-skill crafts, market watchlist, daily routines.
- **Character Planner** and **Gear & Enhancing**: Garmoth-accurate gear ring, brackets, enhancement simulator, failstack / caphras / cron planning.
- **Grind Spots**: every Garmoth combat spot with community silver/hour and drops/hour at the drop buffs you run (loot scrolls, Agris, ecology, drop-rate buffs), gear fit for your AP/DP, zone cheat sheets, session tracker.
- **World Boss Timer**: Garmoth schedule in local time, alerts, Discord reminders, your guild's war schedule.
- **Marketplace Tracker**: prices, history, watchlist, profit calculator, alerts (arsha.io, read-only).
- **Life Skills**: best silver/hour for cooking, alchemy and processing at your level and mastery, crafting planner (buy vs craft), gathering rotations, Royal Workshop. Recipes from BDO Workshop, prices from the Marketplace Tracker.
- **Class Guides** and **Guides**: class combos and tier lists; 345 pre-condensed cheat sheets of Garmoth and Black Desert Foundry guides (bosses, zones, systems), merged per topic, with the full guides one click away.

## Bundled data (offline snapshots, refreshed live where possible)
`src/data/*.json`, each with its source and date (see `src/data/SOURCES.md`): grind spots and buffs, guide cheat sheets,
life-skill recipes / gathering / royal workshop, boss schedule, enhancing tables, character brackets, a market price seed.
No personal data is bundled: characters, watchlists, alerts and settings are stored locally per user (Settings → Export / Import).

## Develop
```sh
pnpm install
pnpm tauri dev            # desktop app
pnpm exec vitest run      # tests
pnpm exec tsc -p tsconfig.json --noEmit
```

## Build
```sh
pnpm tauri build --bundles appimage                                                   # Linux AppImage
./scripts/build-windows.sh                                                            # Windows .exe from Linux (needs cargo-xwin, clang, lld)
```
The Windows exe needs the Microsoft Edge WebView2 runtime (preinstalled on Windows 10/11).

## Refresh data snapshots
```sh
node scripts/extract-grind.mjs          # Garmoth grind spots, collectives, buffs
node scripts/precondense-guides.mjs     # Garmoth + BD Foundry guides → cheat sheets (needs a local Ollama model)
node scripts/extract-lifeskill.mjs      # BDO Workshop recipes / gathering / royal workshop (~1.5 h, cached in .cache/bdw)
```

## Credits
Data from [Garmoth](https://garmoth.com), [Black Desert Foundry](https://www.blackdesertfoundry.com), [BDO Workshop](https://bdoworkshop.com),
[BDO Class Hub](https://bdoclasshub.com) and [arsha.io](https://arsha.io). Unofficial fan project, not affiliated with Pearl Abyss.
