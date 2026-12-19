<p align="center">
  <img src="docs/banner.png" alt="Black Desert Companion" width="100%">
</p>

<p align="center">
  <a href="https://github.com/GandalfTheGachaWizard/black-desert-companion/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/GandalfTheGachaWizard/black-desert-companion?style=flat-square&color=C8A256&labelColor=161920"></a>
  <a href="https://github.com/GandalfTheGachaWizard/black-desert-companion/releases/latest"><img alt="Downloads" src="https://img.shields.io/github/downloads/GandalfTheGachaWizard/black-desert-companion/total?style=flat-square&color=C8A256&labelColor=161920"></a>
  <a href="https://github.com/GandalfTheGachaWizard/black-desert-companion/actions/workflows/ci.yml"><img alt="Tests" src="https://img.shields.io/github/actions/workflow/status/GandalfTheGachaWizard/black-desert-companion/ci.yml?branch=main&style=flat-square&label=tests&labelColor=161920"></a>
  <img alt="Platforms" src="https://img.shields.io/badge/platform-Windows%20%7C%20Linux-C8A256?style=flat-square&labelColor=161920">
  <img alt="Built with Tauri" src="https://img.shields.io/badge/built%20with-Tauri%202-C8A256?style=flat-square&labelColor=161920">
  <a href="https://ko-fi.com/brando_da"><img alt="Support on Ko-fi" src="https://img.shields.io/badge/support-Ko--fi-C8A256?style=flat-square&logo=kofi&logoColor=white&labelColor=161920"></a>
</p>

<p align="center">
  <b>A free desktop companion for Black Desert Online.</b><br>
  Grind spots with real drop buffs, life-skill profit, boss cheat sheets, the world boss timer and the market, in one fast app that keeps working offline.
</p>

<p align="center">
  <a href="https://github.com/GandalfTheGachaWizard/black-desert-companion/releases/latest/download/Black-Desert-Companion.exe"><b>⬇ Download for Windows</b></a>
  &nbsp;·&nbsp;
  <a href="https://gandalfthegachawizard.github.io/black-desert-companion/">Website</a>
  &nbsp;·&nbsp;
  <a href="#build-from-source">Build from source</a>
  &nbsp;·&nbsp;
  <a href="CHANGELOG.md">Changelog</a>
  &nbsp;·&nbsp;
  <a href="https://ko-fi.com/brando_da">☕ Support on Ko-fi</a>
</p>

<p align="center">
  <img src="docs/screenshots/dashboard.png" alt="Dashboard" width="100%">
</p>

## What's inside

### Grind Spots
Every Garmoth grind spot with community silver/hour and drops/hour **at the buffs you actually run**: loot scroll Lv.1/Lv.2, Agris, Golden Blessing of Agris, ecology knowledge and every drop-rate buff. Spots are ranked for your AP/DP, each with expected mechanics, a loot profile, drops per hour (base and buffed, "every 12 min") and the zone's cheat sheet. A session tracker compares your own runs with the community average.

<img src="docs/screenshots/grind.png" alt="Grind Spots" width="100%">

### Life Skills
Best silver per hour for **2,016 cooking, alchemy and processing recipes** at your level and mastery, priced live on the market after your tax. A crafting planner works out what to buy and what to craft yourself, plus 20 community gathering rotations and the Royal Workshop.

<img src="docs/screenshots/lifeskill.png" alt="Life Skills" width="100%">

### Guides
**345 one-screen cheat sheets** of Garmoth and Black Desert Foundry guides: bosses, zones and systems. Guides about the same content (e.g. three Black Shrine guides) are merged into one sheet, and the full originals are one click away. They ship with the app, so you don't need to run any AI yourself.

<img src="docs/screenshots/guides.png" alt="Guides" width="100%">

### And the rest

| | |
|---|---|
| <img src="docs/screenshots/bosses.png" alt="World Boss Timer"><br>**World Boss Timer**: Garmoth's schedule in your local time, alerts, Discord reminders and your guild's war times. | <img src="docs/screenshots/market.png" alt="Marketplace Tracker"><br>**Marketplace Tracker**: prices, history, depth, watchlist, alerts and a profit calculator (read-only). |
| <img src="docs/screenshots/character.png" alt="Character Planner"><br>**Character Planner**: Garmoth-accurate gear ring, stats, brackets and builds; import from Garmoth. | <img src="docs/screenshots/gear.png" alt="Gear & Enhancing"><br>**Gear & Enhancing**: enhancement simulator, failstack planner, caphras and cron estimates. |
| <img src="docs/screenshots/classes.png" alt="Class Guides"><br>**Class Guides**: combos from BDO Class Hub with Garmoth tier lists and popularity. | **Dashboard**: your character, gear worth, next boss and war, best grind spots and crafts, watchlist and daily routines at a glance. |

## Install

**Windows 10 / 11**: download [`Black-Desert-Companion.exe`](https://github.com/GandalfTheGachaWizard/black-desert-companion/releases/latest/download/Black-Desert-Companion.exe) and run it. It's a single file with no installer. It uses Microsoft Edge WebView2, which is built into Windows 10 and 11.

**Linux**: download `Black-Desert-Companion.AppImage` from the [latest release](https://github.com/GandalfTheGachaWizard/black-desert-companion/releases/latest), `chmod +x` it and run it, or build from source (see below).

Your characters, watchlist, alerts and settings stay on your PC. Move them between machines with **Settings → Export / Import**.

## Found a bug?

In the app: **Settings → Diagnostics → Report a bug**. It opens a GitHub issue already filled in with the app version, your OS and the error log, which you can check before sending. Reports without a version and OS are closed automatically.

## Data

Everything shown comes from a real source, either live or a dated snapshot bundled with the app, so it works offline. See [`src/data/SOURCES.md`](src/data/SOURCES.md).

| Data | Source | Updates |
|---|---|---|
| Grind spots, drop rates, buffs | [Garmoth](https://garmoth.com) grind tracker | live (12 h), snapshot bundled |
| Guide cheat sheets | [Garmoth](https://garmoth.com/guides) + [Black Desert Foundry](https://www.blackdesertfoundry.com) | bundled, refreshed with each release |
| Life-skill recipes, gathering, Royal Workshop | [BDO Workshop](https://bdoworkshop.com) | bundled snapshot |
| Market prices | [arsha.io](https://arsha.io) (Pearl Abyss market API mirror) | live |
| Boss schedule, gear, enhancing | [Garmoth](https://garmoth.com) | live + snapshot |
| Class combos | [BDO Class Hub](https://bdoclasshub.com) | live |

## Build from source

Requires Node 26, pnpm 12 and Rust (the versions CI uses).

```sh
pnpm install
pnpm tauri dev                          # run the desktop app
pnpm test                               # unit tests
pnpm e2e                                # end-to-end tests (Playwright, offline)
pnpm tauri build --bundles appimage     # Linux AppImage
./scripts/build-windows.sh              # Windows .exe from Linux (cargo-xwin, clang, lld)
```

Refresh the bundled snapshots:

```sh
node scripts/extract-grind.mjs          # Garmoth grind spots, collectives, buffs
pnpm condense                           # dev only: Garmoth + BD Foundry guides → cheat sheets (local Ollama model), shipped with the next release
node scripts/extract-lifeskill.mjs      # BDO Workshop recipes / gathering / royal workshop (~1.5 h, cached)
node scripts/extract-sailing.mjs        # BDO Workshop ship upgrade materials (Carrack / Panokseon routes)
```

Architecture and conventions: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). Branches, versioning, CI and releases: [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Support

The app is free and always will be. If it saves you time, you can support development on Ko-fi: **[ko-fi.com/brando_da](https://ko-fi.com/brando_da)**.

## Credits

Data from [Garmoth](https://garmoth.com), [Black Desert Foundry](https://www.blackdesertfoundry.com), [BDO Workshop](https://bdoworkshop.com), [BDO Class Hub](https://bdoclasshub.com) and [arsha.io](https://arsha.io). Thank you to the people behind them.

<sub>Unofficial fan project. Not affiliated with or endorsed by Pearl Abyss. Black Desert is a trademark of Pearl Abyss Corp.</sub>