<div align="center">

# CleanGym

**A cleaner, more functional, distraction-free gym and body-weight tracker**
*Built on a fork of [openGym](https://github.com/DuarteSantos8/openGym) (`v1.4.7`)*

<p>
  <a href="https://github.com/LuskasCarneiro/CleanGym/stargazers"><img src="https://img.shields.io/github/stars/LuskasCarneiro/CleanGym?logo=github&logoColor=white&label=stars&style=flat-square&labelColor=1f1a17&color=a62c37" alt="Stars"></a>
  <a href="https://github.com/LuskasCarneiro/CleanGym/releases"><img src="https://img.shields.io/github/v/release/LuskasCarneiro/CleanGym?label=release&style=flat-square&labelColor=1f1a17&color=a62c37" alt="Release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-a62c37?style=flat-square&labelColor=1f1a17" alt="AGPL-3.0"></a>
  <a href="NOTICE.md"><img src="https://img.shields.io/badge/non--commercial-open%20source-a62c37?style=flat-square&labelColor=1f1a17" alt="Non-commercial open source"></a>
</p>

[Changelog](CleanGym_Changelog.md) · [Architecture](docs/ARCHITECTURE.md) · [Self-Hosting](docs/SELF_HOSTING.md) · [MCP Server](mcp/README.md) · [Notices](NOTICE.md)

</div>

---

## What CleanGym Is

CleanGym is a free, non-commercial, open-source redesign built on a fork of **openGym** (Copyright (C) 2026 Duarte Santos).

It keeps openGym's local-first and self-hosted engineering foundation — your data stays on your phone or your own server with no ads, no subscriptions, and no telemetry — while decluttering the interface and tightening the day-to-day lifting workflow.

---

## What Changed vs. What Stays

### CleanGym Redesign & Workflow
- **Focused 3-tab navigation**: **Home**, **Plan**, and **Profile**, plus a slim floating **Resume workout** bar when a session is active.
- **Instant workout start**: No pre-workout readiness check-ups, weigh-in modals, leftover prompts, or preview sheets — tap Start and lift.
- **Single continuous workout sheet**: All exercises on one scrollable sheet of compact exercise cards (minimized thumbnail, swipe-left delete with Undo, 2-second long-press drag reorder).
- **5 set classifications**: Tap any set badge to switch between **Warm-up** (`W`), **Regular** (default), **Failure** (`F`, stored as `rir: 0`), **RIR** (whole integers only: `0, 1, 2, 3, 4+`), and **Drop set** (visually tucked under its parent set).
- **Supersets & rest timing**: Side-by-side **`+ Add set`** and **`+ Add superset`** buttons with fused superset card styling, per-exercise rest times editable in the routine builder, automatic rest timer on set completion, and set completion timestamps (`at`) reporting **average time between sets** on Workout Complete and Workout Detail.
- **Workout location**: Track where you trained (stored in workout JSON and exported/imported in CSV), editable directly on the **Workout Complete** screen and displayed read-only in history and past workouts.
- **Folder-based Plans & Loose workouts**: Group routines inside Plan folders (e.g. *Upper / Lower*, *FBEOD*) with per-plan schedule settings (Fixed week vs. Rotation, duration in weeks, deload weeks), alongside a top **Loose workouts** section — both with compact fade-out **See more** previews.
- **Calendar-integrated Home**: Persistent sticky `CleanGym` header, unified hero card pairing the selected day's title & muscle map (shaded on active/past/planned days, empty silhouette on rest days) with an embedded interactive workout calendar, standalone action buttons below, and a 2+1 fading **Past workouts** preview.
- **Profile hub**: All personalization, Settings, charts, muscle maps, body weight, measurements, and history live under **Profile** (`/profile`).
- **Warm light theme by default**: `#faf6e1` cream base, `#fffdf5` cards, and `#a62c37` crimson accent (dark mode remains selectable in Settings).
- **Removed clutter**: Seasonal themes (Christmas/Halloween/advent), AI Coach frontend, pre-workout check-ups, center Start tab, standalone Exercises tab, and `0.5` RIR steps.

### Retained Foundation
- **5,600+ exercise catalogue (`catalogue/`)** with muscle maps, instructions, and translations.
- **Self-hosted backend (`api/`) & Docker stack (`web/`, `docker-compose.yml`)** with passkeys (WebAuthn), JSON storage under `./data`, and field-level 409 conflict-merging sync.
- **MCP server (`mcp/`)** (stdio and Streamable HTTP) for querying training history and logging workouts from MCP-compatible tools.
- **Android Health Connect** native integration (`HealthConnectPlugin`, read/write workouts, weight, and heart rate).
- **Companion watch apps**: Wear OS (`frontend/android/wear`), Apple Watch (`frontend/ios`), Garmin Connect IQ (`frontend/garmin`), and Zepp OS (`watch-zepp/`).
- **Data portability**: Full JSON backup/restore, CSV export/import (including `location`), and imports from Hevy, Strong, FitNotes, and Anneal.

---

## Quick Start

### 1. Live Web / Phone Preview (with demo data)

```bash
cd frontend
npm install
VITE_DEMO=1 npx vite --host
```

Open the printed LAN URL on your phone or browser to preview CleanGym immediately with seeded demo workouts and plans.

### 2. Self-Hosted Docker Stack (`api` + `web`)

```bash
git clone https://github.com/LuskasCarneiro/CleanGym.git
cd CleanGym
cp .env.example .env
docker compose up -d --build
```

Open `http://localhost:8080` and create a profile. All user data is stored in `./data` on the host. See [docs/SELF_HOSTING.md](docs/SELF_HOSTING.md) for HTTPS, reverse proxies, and environment variables.

### 3. Building the Android APK

CleanGym uses the Android application ID `io.github.luskascarneiro.cleangym` (phone & Wear OS) so it installs independently alongside openGym.

```bash
cd frontend
npm install
npm run build:mobile
```

Then build a signed or debug APK from `frontend/android/` with Gradle (see [docs/MOBILE.md](docs/MOBILE.md)).

### 4. Development Checks

```bash
cd frontend
npm run typecheck
npx vite build
npx vitest run src/lib/export-csv.test.js src/lib/finish-workout.test.js src/lib/session-edit.test.js src/lib/sync-stamps-parity.test.js
```

```bash
# Verify 180x180 px media compliance
node scripts/catalogue/check-media.mjs
```

---

## Project Layout

```text
frontend/     React 19 + Vite PWA and Capacitor Android/iOS shells
              android/ (incl. Health Connect & Wear OS in android/wear)
              ios/ (incl. Apple Watch), garmin/ (Garmin Connect IQ)
api/          Plain node:http self-hosted sync server + openapi.yaml
web/          Multi-stage Dockerfile + nginx reverse proxy
catalogue/    Exercise JSON definitions, translations, and licensed 180 px media
mcp/          MCP server (stdio + Streamable HTTP)
watch-zepp/   Zepp OS companion watch app
scripts/      Build, catalogue, and validation helpers
docs/         Architecture, mobile, watch, and self-hosting guides
```

---

## Distribution, Licensing & Notices

- **Source code**: Licensed under the **[GNU AGPL v3.0](LICENSE)** (`Copyright (C) 2026 Duarte Santos` for upstream openGym; modifications for CleanGym documented in git history and [CleanGym_Changelog.md](CleanGym_Changelog.md)).
- **Strictly non-commercial**: CleanGym is and will always remain a free, non-commercial open-source project (no ads, paid tiers, paywalls, or monetization).
- **No Google Play or Apple App Store releases**: CleanGym will **never** be published to Google Play or the Apple App Store. Upstream openGym's AGPL Section 7 App Store exception applies exclusively to builds published by Duarte Santos and does not extend to forks. CleanGym is distributed strictly via public GitHub source, GitHub Releases sideload APKs, Web/PWA/Docker, or F-Droid.

> [!IMPORTANT]
> **Exercise media is not covered by the AGPL.**
> The exercise stills and animations in `catalogue/media/` (`180×180 px`) are © Aliaksandr Makatserchyk, [Gym visual](https://gymvisual.com/), `gymvisual.com`, licensed to openGym and retained in CleanGym unmodified under the non-commercial fork notice in [NOTICE.md](NOTICE.md) and [catalogue/media/NOTICE.md](catalogue/media/NOTICE.md). Do not edit, upscale, hotlink, redistribute separately, use commercially, or feed these media assets to AI systems.

Full third-party licenses and attributions (openGym, Gym visual, MuscleMap MIT, ExerciseDB MIT, `lean-qr`, `jsQR`, `@capacitor-mlkit/barcode-scanning`, Garmin Connect IQ SDK) are preserved verbatim in [NOTICE.md](NOTICE.md).
