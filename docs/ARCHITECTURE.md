# Black Desert Companion — architecture & conventions

Read this before touching code. Owner of shared files (`src/app`, `src/components`, `src/services`, `src/store`,
`src/lib`, `scripts/shots.mjs`, `scripts/dev-proxy.ts`, `src-tauri`) is the lead; feature work stays inside
`src/features/<feature>/`, `src/data/<feature>*` and `scripts/extract-<feature>*.mjs`.

## Stack
Tauri 2 (Rust: `src-tauri/src/lib.rs`) + React 19 + TypeScript (strict, TS 7) + Vite 8 + Tailwind 4 + Zustand 5 + recharts 3 + lucide-react.
No other runtime dependencies without a strong reason.

## Commands (run from the project root)
- Typecheck: `pnpm exec tsc -p tsconfig.json --noEmit` (whole project; other modules may be mid-edit by teammates — only fix errors in YOUR files).
- Unit tests: `pnpm exec vitest run src/features/<feature>` (pure math helpers live in `*.ts` next to the view, tests in `*.test.ts`).
- Screenshot + console check: `node scripts/shots.mjs --pages=<page> --out=shots/<feature> --wait=6000 [--size=1280x800] [--seed=<fixture.json>]`
  Prints WARN lines for console errors/warnings and exits 1 on errors. Page ids: dashboard character gear market bosses lifeskill grind classes mechanics settings.
  Inspect the PNGs with vision. Also check 1280x800 (laptop) and 1480x940.
- `--seed` takes a JSON `{ "bdc:<store>": <persisted state> }` (or an Export file) to preload localStorage for testing.

## Network & data rules (IMPORTANT)
- Never call `fetch` on remote hosts directly (CORS). Use `src/services/http.ts`: `getText/getJson/getJsonMeta(url, {ttl, force})`
  (disk-cached; returns the cached copy with `stale: true` when offline), and `imgSrc(url)` / `<RemoteImg src>` for remote images.
  Allowed hosts: garmoth.com (+ api./assets.), arsha.io, bdoclasshub.com, bdocodex.com, pearlcdn.com, blackdesertfoundry.com, bdoworkshop.com (extractor only) (WordPress REST /wp-json/wp/v2), 127.0.0.1:11434. Need another host? Say so in your report.
- Garmoth helpers: `src/services/garmoth/core.ts` (`nuxtState`, `garmothPage(path)`, `trpc(proc, input)`, `balanced`, `jsLiteral`, `bossName/bossImage/classIcon/garmothItemImage`).
- Market: `src/services/marketService.ts` (`getQuotes`, `quoteFor`, `getHistory`, `getOrders`, `getHotList`, `searchItems`, `itemDb`, `itemName`, `netAfterTax`, `change`, `average`, `itemIcon`, `GRADE_COLORS`).
- NO INVENTED GAME DATA. Every number shown (rates, costs, recipes, AP values, schedules, locations, loot) must come from a real source:
  either live (via the services) or a dated snapshot produced by `scripts/extract-<name>.mjs` → `src/data/<name>.json` with
  `{ "source": "<url>", "takenAt": "<iso>", ... }`. Add a line per dataset to `src/data/SOURCES.md` (append only).
  If no source exists for something in the spec, make it user-entered (persisted) instead, and say so in the report.
- Personal account data (gear, silver, energy, CP, buffs, guild roster) is manual input or JSON import. Never ask for credentials, never scrape logins, never automate the market.
  One owner-approved exception (2026-12-19): the user may paste their Garmoth login token (`garmoth_token` cookie) in Settings so the
  Character Planner can save crystal and consumable presets to their Garmoth account (`src/services/garmoth/account.ts`,
  `src/features/character/sync.ts`). The token lives under localStorage `garmoth-token` (no `bdc:` prefix: never exported, imported,
  reset or put in bug reports), is masked by `scrub()` in diagnostics, and is only sent to api.garmoth.com through `sendGarmoth`
  (Rust `http_send` / dev proxy `/__send`, uncached, no Origin header).
- Data-source notes (endpoints, formulas, quirks) live in `src/data/SOURCES.md` and the extractor headers in `scripts/extract-*.mjs`.

## State
- Global stores (lead-owned): `useSettings` (region, familyName, guildName, pushNotifications, soundAlerts, warn15m, bossWarnMinutes, marketRefreshMin, valuePack, merchantRing, familyFame), `useProfile` (energy, cp, buffs, lifeskills{grade,level,mastery}, routines, netWorthExtra), `useAlerts`.
- Feature state: `src/features/<f>/store.ts` using `create<T>()(persisted<T>("<f>")((set,get)=>({...})))` from `@/store/persist` — key becomes `bdc:<f>`, included in Export/Import automatically. Everything the user sets (filters, toggles, selections, inputs) persists.
- Alerts: `notify(title, body, {kind, dedupeKey})` from `@/services/notificationService` (OS notification + chime + Black Spirit drawer). `copyText(text)` for clipboard.
- Background work that must run on every page: export a module `src/features/<f>/background.ts` calling `registerBackground(name, everyMs, fn)` (from `@/app/background`); bosses and market already have a slot.
- Router: `navigate(page, params)`, `useRoute()`, `setParams()` from `@/app/router` (hash, e.g. `#/market?item=721003`).

## UI kit (`@/components/ui`)
Card(title, actions, hero), PageHeader, Pill/PillGroup, SubTabs, Toggle, Checkbox, Stepper, NumberField (accepts 2.5b/850m), SearchInput, Select,
Modal, Stat, Bar, Chip(tone), RemoteImg, Loading, ErrorBox, Empty, SourceNote, cx. Formatting: `@/lib/format` (silver, int, pct, duration, ago, timeFmt, dayTimeFmt, dateFmt).
Hooks: `@/lib/hooks` (useNow, useAsync, useDebounced). CSS classes in `src/styles/index.css`: card, card-hero, title-display, section-label, field, btn, btn-gold, btn-ghost, pill, pill-on, tbl.
Theme tokens: bg-frame/panel/elevated, border-line, text-gold/gold-hi/ink/ink-2/ink-3, good/bad/warn/info/epic.
Cinzel (`title-display`) only for page titles and hero numbers; Inter elsewhere; numbers tabular (`num`).
recharts: dark styling — gold #C8A256 lines, grid #2A2F3B, axis text #646C7B, tooltip bg #1D212B border #2A2F3B.

## Quality bar
- No dead controls: every button/toggle/filter/stepper does something and persists. No lorem ipsum, no fake names (no "ENGLIAM", "HeidelVanguard").
- Empty states explain how to fill them. Errors show ErrorBox with Retry; offline shows SourceNote stale.
- English dates/times always (`en-GB` formatters in `@/lib/format`).
- Layout fits 1280x800 and 1440+ without horizontal scroll; dense but readable.
- Zero TypeScript errors and zero console errors on your page(s).