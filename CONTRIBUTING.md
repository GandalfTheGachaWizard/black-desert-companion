# Development workflow

## Branches

| Branch | What it is |
|---|---|
| `main` | Development. All work is committed or merged here. |
| `prod` | Stable. Only ever moves to a `main` commit that passed every test, and always points at the latest release. Never commit to it by hand. |

## What happens on every push to `main`

1. **CI** (`.github/workflows/ci.yml`): typecheck, unit tests (Vitest), end-to-end tests (Playwright).
2. If CI is green, **Release** (`.github/workflows/release.yml`) reads the commit messages since the last tag:
   - nothing releasable (docs, chore, test, ci, refactor) → stops; `prod` stays on the last release;
   - otherwise it bumps the version, commits it to `main`, tags it, moves `prod` to it, builds the Windows `.exe` and
     Linux `.AppImage`, and publishes a GitHub release with notes generated from the commits.

Pull requests run CI only.

## Versioning (from commit messages)

Write commit subjects as [Conventional Commits](https://www.conventionalcommits.org):

| Commit | Bump | Example |
|---|---|---|
| `fix: …`, `perf: …` | bug fix: last digit | 0.4.1 → 0.4.2 |
| `feat: …` | feature: middle digit | 0.4.2 → 0.5.0 |
| `major: …`, `feat!: …`, or `BREAKING CHANGE:` in the body | app lifecycle event: first digit | 0.5.0 → 1.0.0 |
| `docs:`, `chore:`, `test:`, `ci:`, `refactor:`, `style:`, `build:` | no release | |

The biggest bump since the last tag wins. To force a release: **Actions → Release → Run workflow** and pick the bump.
Check what the next release would be: `pnpm version:next`.

The version lives in `package.json` only (Tauri and the UI read it from there; the release script also keeps
`src-tauri/Cargo.toml` in step). Don't edit it by hand.

## Tests

```sh
pnpm test        # unit tests (Vitest): calculators, parsers, versioning
pnpm e2e         # end-to-end (Playwright): the real UI in Chromium
pnpm e2e:report  # open the HTML report of the last e2e run
```

The e2e tests (`e2e/*.spec.ts`) are the functional spec of the app: each test name says what a feature does
(`pnpm exec playwright test --list` prints them, and every CI run lists them in its summary). They run with
`BDC_OFFLINE=1`, so the app uses only the data bundled with it: no network, same results every run, and they
cover what an offline user sees. Add or update a test with every feature or fix.

## Bug reports and diagnostics

- The app keeps a small local log of errors, warnings, failed requests and page crashes (paths and user names
  scrubbed). It is never sent anywhere by itself.
- **Settings → Diagnostics → Report a bug** (also on the crash screen) opens a GitHub issue pre-filled with the
  app version, the OS and the latest log lines; the user reviews it and submits.
- Bug reports without a version and OS are closed automatically by `issue-triage.yml`, which reopens them once
  they are added. Valid reports get `os:*` and `v0.x` labels.
- Debug hooks in the devtools console (`window.bdc`): `version`, `info()`, `logs()`, `entries()`, `clearLogs()`,
  `reportUrl()`, `log(msg)`, `simulateCrash()`.

## Monthly check

`monthly-report.yml` opens a **Monthly report** issue on the 1st: open bugs by version, OS and page, bugs closed that
month, the CI and release status, and whether each live data source (Garmoth, arsha.io, BDO Class Hub, BD Foundry,
BDO Workshop) still answers. That issue is the one thing to look at each month.
