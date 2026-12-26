# AGENTS.md — CleanGym Project Guide & Agent Instructions

This is the single canonical startup instruction file for AI coding agents working in this repository (**Antigravity**, **Claude Code**, **GitHub Copilot / Copilot Fusion**, **Codex**, **Cursor**, etc.). Read and follow these rules before proposing or making any change.

---

## 1. What CleanGym Is

**CleanGym** (`https://github.com/LuskasCarneiro/CleanGym`) is a cleaner, more functional, decluttered redesign built on a fork of **openGym** (`v1.4.7`, Copyright (C) 2026 Duarte Santos).

The goal is a focused, distraction-free gym and body-weight tracker that keeps openGym's strong local-first and self-hosted engineering foundation — including the **self-hosted `api/` backend**, **MCP server (`mcp/`)**, **Android Health Connect**, and **companion watch apps** (Wear OS, Apple Watch, Garmin, Zepp OS) — while stripping visual/feature clutter and refining the training workflow.

---

## 2. Non-Negotiable Legal, Licensing & Distribution Rules

Every agent MUST enforce these constraints unconditionally:

1. **Always Non-Commercial**:
   - CleanGym is and will **always** remain a free, non-commercial, open-source project.
   - Never add monetization, ads, paid tiers, paywalls, or donation/sponsor links (Buy Me a Coffee, Ko-fi, GitHub Sponsors, etc.).
   - This is required both by project intent and by the **Gym visual** non-commercial fork terms.
2. **Never Published to Google Play or the Apple App Store**:
   - CleanGym will **never** have a published release on Google Play or the Apple App Store.
   - openGym's AGPL v3 Section 7 App Store exception in `NOTICE.md` applies exclusively to builds published by Duarte Santos and does **not** extend to forks.
   - Do not add store-listing links, "Rate on App Store / Google Play" rows, Play/App Store review prompts, or store-publishing workflows.
   - Distribution is strictly via **public GitHub source**, **GitHub Releases sideload APKs**, **Web / PWA / self-hosted Docker**, or **F-Droid**.
3. **`LICENSE`, `NOTICE.md`, and `catalogue/media/NOTICE.md` Must Remain Intact Always**:
   - Never delete, weaken, or alter the GNU AGPL v3.0 license (`LICENSE`) or strip upstream copyright and third-party notices from `NOTICE.md` or `catalogue/media/NOTICE.md`.
   - Always preserve attribution for upstream **openGym** (Duarte Santos), **Gym visual**, **MuscleMap** (MIT), **ExerciseDB** (MIT), `lean-qr`, `jsQR`, `@capacitor-mlkit/barcode-scanning`, and the Garmin Connect IQ SDK.
4. **Exercise Media (`catalogue/media/`) Rules**:
   - The exercise stills and animations in `catalogue/media/` are proprietary assets licensed by **Gym visual** (`© Aliaksandr Makatserchyk, gymvisual.com`) and are **not** AGPL.
   - Only unmodified **180×180 px** files may exist in the repository, CI, web builds, demo builds, or self-hosted servers (`scripts/catalogue/check-media.mjs` enforces this).
   - Never edit, replace, upscale, extract, hotlink, redistribute separately, expose via public CDN/API, or feed any media from `catalogue/media/` into an AI system.
   - Keep the mandatory Gym visual attribution accurate to `NOTICE.md` (do not misstate that Gym visual licensed the media directly to CleanGym).
5. **Branding & Upstream Reference Policy**:
   - All user-facing branding must be **CleanGym** (`LuskasCarneiro/CleanGym`).
   - Non-mandatory references to `openGym`, `opengym.ch`, and `DuarteSantos8` (APK auto-updater repo, bug-report URLs, sponsor/store links, PDF footers, share-card watermarks, export filenames, Android `app_name`, etc.) should be removed or pointed to CleanGym.
   - Keep **only**:
     1. Mandatory legal/license/copyright/media notices (`LICENSE`, `NOTICE.md`, `catalogue/media/NOTICE.md`, and the About screen attribution).
     2. A clear, respectful acknowledgment that CleanGym is built on a fork of the original **openGym** project.
     3. Internal storage/protocol compatibility keys where renaming would break persisted user data or watch sync (e.g. `gym_state_v1`, `opengym-health.json`, watch channel paths unless migrated intentionally).

---

## 3. What CleanGym Keeps vs. What Was Removed

### Keep & Maintain
- **Frontend (`frontend/`)**: React 19 + Vite PWA and Capacitor shells.
- **Backend (`api/`) & Docker (`web/`, `docker-compose.yml`)**: Self-hosted plain `node:http` sync server, passkeys/WebAuthn, JSON data directory (`DATA_DIR`).
- **MCP Server (`mcp/`)**: Stdio and Streamable HTTP MCP bridge for reading/logging training data.
- **Health Connect**: Native Android Health Connect integration (`HealthConnectPlugin.java`, `HealthRead.java`, `HealthWrite.java`).
- **Companion Watches**: Wear OS (`frontend/android/wear`), Apple Watch (`frontend/ios`), Garmin Connect IQ (`frontend/garmin`), and Zepp OS (`watch-zepp/`).
- **Exercise Catalogue (`catalogue/`)**: JSON definitions, translations, and unmodified 180×180 px media.

### Intentionally Removed (Do Not Reintroduce)
- **Seasonal themes**: Christmas, Halloween, snow/decorations, advent calendar, seasonal prizes, seasonal app icons.
- **AI Coach frontend**: Coach chat, intake, setup, admin coach UI, coach consent sheets.
- **Pre-workout check-ups**: Daily readiness check-in, pre-workout weigh-in modal, leftover-exercise modal, and pre-start preview sheet — workouts must start **instantly**.
- **Navigation clutter**: Center Start button and standalone Exercises tab (exercise picker lives inside active workouts and routine/workout editing).
- **Home screen analytics clutter**: Streaks, challenges, recaps, recovery hints, body-weight widgets, and Settings gear on Home (all stats & personalization live under **Profile**).
- **`0.5` RIR precision**: RIR uses whole integers only (`0, 1, 2, 3, 4+`).

---

## 4. CleanGym UX & Design Contract

1. **Navigation**: 3 bottom tabs — **Home**, **Plan**, **Profile** — plus a floating **Resume workout** bar when a workout is active.
2. **Home (`frontend/src/views/Home.jsx`)**:
   - Persistent sticky `CleanGym` top bar (solid `--bg`, scrolling content hides cleanly beneath it); no plan strip or date subtitle above the card.
   - Unified hero card (`card.home-hero`) with:
     - Top header: selected-date eyebrow (always the formatted date), title (`Rest day` on rest days, or workout/routine name), and `MiniBodyMap` (shaded for active/completed/scheduled days, empty silhouette on rest days).
     - Embedded interactive `WorkoutCalendar` directly below a hairline divider (no legend).
     - No action buttons and no exercise list inside the hero card.
   - Standalone action button stack below the hero card: primary action button (`Start Workout` / `Choose a workout` / `View workout` / `Resume workout`) + **Start Empty Workout** button.
   - **Past workouts** preview section: shows **2 full cards + 1 fading card** with **See more (+N)** pill; each card shows name, date, duration/sets/volume, location (read-only), and `MiniBodyMap` (no avg pace and no exercise list text).
3. **Plan (`frontend/src/views/Plan.jsx`, `frontend/src/lib/plans.js`)**:
   - **Loose workouts** section at top + folder-based **Plans** section below; both show 2 full items with the 3rd fading out behind a **See more (+N)** pill.
   - Per-plan settings (Fixed week vs. Rotation, duration in weeks, deload weeks) and **Set active**, which drives Home's calendar.
4. **Active Workout (`frontend/src/views/Workout.jsx`)**:
   - Single continuous vertical workout sheet (no per-exercise pagination).
   - Compact Exercise Cards with minimized thumbnail, swipe-left delete (with Undo), and 2-second long-press drag reorder (keeping superset pairs grouped).
   - 5 set classifications via set badge: **Warm-up** (`W`), **Regular** (default, RIR hidden), **Failure** (`F`, stored as `failure: true, rir: 0`, RIR hidden), **RIR set** (`rirSet: true`, shows inline integer RIR slot), and **Drop set** (`isDrop: true`, visually tucked under its parent set, disallowed on set 1).
   - Card footer: 2-column `+ Add set` and `+ Add superset` (fuses paired exercises visually).
   - Automatic rest timer on set completion; per-exercise rest times editable while building a workout (`RoutineEdit.jsx`).
   - Completed sets record timestamp `at`; average time between sets (`lib/set-pace.js`) is shown on **Workout Complete** and **Workout Detail**.
5. **Workout Location (`frontend/src/lib/location.js`)**:
   - Persisted as `w.location` on workout JSON and exported/imported in CSV (`location` column at the end of `WORKOUT_COLUMNS`).
   - **Editable ONLY on the Workout Complete (`FinishSummary`) screen** (via `locationSheet`). Read-only everywhere else (Home past cards, History rows, Workout Detail).
6. **Profile (`frontend/src/views/Stats.jsx`, route `/profile`)**:
   - Houses user header, **Personalization & settings** quick-access grid, Settings gear, and all training statistics/charts/history.
7. **Theme & Responsive Integrity**:
   - Light theme default: `#faf6e1` base (`--bg`), `#fffdf5` card surface (`--surface`), `#f4eed2` elevated (`--bg-el`), `#f3ecd0` nested (`--surface-2`), `#a62c37` crimson accent (`--acc`), unified `--card-border`. Dark mode remains selectable in Settings.
   - **Layout integrity across 320px–430px+ phones comes first** — consistent borders, radii, and spacing without horizontal overflow.
   - In `frontend/src/index.css`, always check for legacy class-name collisions before naming new classes (e.g. `.plan-folder` and `.empty` are legacy global classes), and keep all custom CSS **above** the two translucency fallback blocks (`@supports not` and `@media (prefers-reduced-transparency: reduce)`) at the bottom of the file.
   - `Button` in `frontend/src/components/ui.jsx` defaults to `variant="plain"` (transparent); always pass explicit `variant="primary" | "secondary" | "tinted"`.

---

## 5. Project Layout & Commands

```
frontend/   React 19 + Vite app (src/views, src/components, src/store, src/lib, src/sheets.jsx).
            android/ (Capacitor Android + Health Connect + Wear OS in android/wear),
            ios/ (Capacitor iOS + Watch), garmin/ (Garmin Connect IQ).
api/        Plain node:http self-hosted sync server + openapi.yaml.
web/        Multi-stage Dockerfile + nginx.conf.template (proxies /api, serves /exercise-media/).
catalogue/  Exercise JSON database, i18n/, and licensed 180 px media/.
mcp/        MCP server (stdio + Streamable HTTP).
watch-zepp/ Zepp OS companion watch app.
scripts/    Build, catalogue validation, and CI helpers.
docs/       Architecture & feature docs.
CleanGym_Changelog.md  Running log of all CleanGym changes since the openGym v1.4.7 fork.
```

### Common Commands

```bash
# Live frontend preview with demo seed (LAN accessible for phone testing)
cd frontend && VITE_DEMO=1 npx vite --host

# Frontend dev server (proxies /api to :3000)
cd frontend && npm run dev

# Typecheck & production build check
cd frontend && npm run typecheck
cd frontend && npx vite build --outDir /tmp/cleangym-check-dist && rm -rf /tmp/cleangym-check-dist

# Tests (Node 22)
cd frontend && npx vitest run <test-file>
cd api && npm test
cd mcp && npm test

# Catalogue & locale checks
node scripts/catalogue/build.mjs --check
node scripts/catalogue/check-media.mjs
```

---

## 6. Architecture & Engineering Rules

- **Git commit discipline**: Commit logically grouped, verified changes as you go using clear conventional-style messages (e.g. `feat:`, `fix:`, `refactor:`, `chore:`, `docs:`). Run `typecheck` / build / relevant tests before committing; keep commits focused and atomic, and never leave large piles of uncommitted work. Only `git push` when asked by the user.
- **Changelog requirement**: Always log meaningful changes in `CleanGym_Changelog.md`.
- **Dependency-light**: Frontend sticks to React + React Router + Zustand + Capacitor plugins; `api/` stays minimal. Do not add new dependencies without a strong reason.
- **Gradual TypeScript**: New data/domain helpers should be typed cleanly (`types/model.ts`); imports carry explicit file extensions (`./x.ts`, `./x.js`); shared files use erasable TypeScript syntax only.
- **Pure domain helpers + unit tests**: Training logic (progression, 1RM, session read-back, CSV export/import, finish/edit reducers) lives in `frontend/src/lib/` with unit tests beside it.
- **Generated catalogue files**: `frontend/src/lib/exercises-data.js`, `instr/`, `exercise-names/`, and `exercise-desc/` are generated from `catalogue/` by `scripts/catalogue/build.mjs` — never edit them by hand.
- **State & Sync**: `frontend/src/store/useStore.js` persists `S` to `localStorage` (`gym_state_v1`) and native file mirror (`nativeSave`). `frontend/src/lib/sync-merge.ts` handles 409 conflict merges. Note that `api/` cannot import `frontend/`, so mirrored files must stay in parity:
  - `frontend/src/lib/sync-merge.ts` ↔ `api/sync-stamps.js`
  - `frontend/src/lib/glyphs.js` ↔ `api/coach/core/glyphs.js`
  - `frontend/src/lib/nudge.js` ↔ `api/nudge.js`
  - `frontend/src/lib/queue.js` ↔ `api/queue.js`
  - `frontend/android/.../WorkoutCard.java` ↔ `frontend/ios/App/App/WorkoutActivity.swift`
- **Never commit `data/`** or any local secrets/environment files.
- **Copy style**: Plain, human, concise UI text; avoid em dashes in UI copy.
