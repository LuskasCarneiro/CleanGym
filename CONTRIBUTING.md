# Contributing to CleanGym

Thanks for taking a look. **CleanGym** is a cleaner, more functional, non-commercial open-source fork of [openGym](https://github.com/DuarteSantos8/openGym) (`v1.4.7`), designed to stay fast, focused, dependency-light, and easy to self-host.

Before proposing or making changes, read [AGENTS.md](AGENTS.md) for CleanGym's UX contract, licensing boundaries, and engineering rules.

## Project layout

```text
frontend/     React 19 + Vite app (src/views, src/components, src/store, src/lib).
              android/ (Health Connect + Wear OS in android/wear), ios/ (incl. Apple Watch),
              and garmin/ (Garmin Connect IQ).
api/          Self-hosted backend on plain node:http (openapi.yaml documents every route).
web/          Multi-stage Dockerfile (builds the frontend, serves it with nginx) + nginx template.
mcp/          MCP server (stdio + Streamable HTTP) for reading/logging training data.
watch-zepp/   Zepp OS companion watch app.
catalogue/    Exercise catalogue: one JSON file per exercise, translations in i18n/, and
              unmodified licensed 180 px media in media/ (see catalogue/README.md).
kubernetes/, helm/, contrib/   Self-hosting deployment manifests.
docs/         User and operator guides (index: docs/README.md).
scripts/      Build, catalogue, and validation helpers.
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how the components interact.

## Running for development

```bash
# Live frontend preview with demo data (LAN accessible for phone testing)
cd frontend && npm install && VITE_DEMO=1 npx vite --host

# Local self-hosted stack (api + web on :8080)
cp .env.example .env
docker compose up -d --build

# Frontend dev server (proxies /api to :3000)
cd frontend && npm run dev

# Verification checks
cd frontend && npm run typecheck
cd frontend && npx vite build
cd frontend && npx vitest run src/lib/export-csv.test.js src/lib/finish-workout.test.js src/lib/session-edit.test.js src/lib/sync-stamps-parity.test.js
node scripts/catalogue/check-media.mjs
```

## Non-negotiable project rules

- **Always non-commercial & open source (GNU AGPL v3.0)**: Never add ads, paid tiers, paywalls, or donation/sponsor links.
- **Never Google Play or Apple App Store**: CleanGym will never be published to Google Play or the Apple App Store (upstream openGym's AGPL Section 7 store exception applies only to upstream builds by Duarte Santos). Do not add store badges, store rating links, or store-publishing workflows.
- **Keep legal & media notices intact**: Never modify or remove `LICENSE`, `NOTICE.md`, or `catalogue/media/NOTICE.md`, and never edit, replace, upscale, redistribute separately, or feed any file in `catalogue/media/` into an AI system.
- **Stay faithful to CleanGym's decluttered UX**: Do not reintroduce seasonal themes, the AI Coach frontend, pre-workout check-ups/weigh-in modals, or `0.5` RIR steps (see [AGENTS.md](AGENTS.md)).

## Guidelines

- **Keep it dependency-light.** The frontend uses React, React Router, Zustand, and Capacitor plugins; `api/` stays minimal. Avoid adding dependencies without a clear need.
- **Match the existing style.** Small components, clear names, comments only where the *why* isn't obvious. State lives in Zustand (`src/store`), pure domain helpers in `src/lib`.
- **Log notable changes in `CleanGym_Changelog.md`.**
- **Don't commit `data/`** or local secrets/env files.
- **Exercise text & translations go through `catalogue/`**: never hand-edit generated files (`frontend/src/lib/exercises-data.js`, `instr/`, `exercise-names/`, `exercise-desc/`).
- **Training logic gets unit tests.** Pure helpers in `frontend/src/lib/` (progression, 1RM, session finish/edit, CSV export/import) should have tests beside them.
- **Keep dual-copy files in parity**: `api/` cannot import `frontend/`, so mirrored files (`frontend/src/lib/sync-merge.ts` ↔ `api/sync-stamps.js`, `lib/glyphs.js` ↔ `api/coach/core/glyphs.js`, `lib/nudge.js` ↔ `api/nudge.js`, `lib/queue.js` ↔ `api/queue.js`, `WorkoutCard.java` ↔ `WorkoutActivity.swift`) must be updated together.
- **CSS safety**: In `frontend/src/index.css`, check for legacy class collisions before adding classes (e.g. `.plan-folder`, `.empty`), and keep all custom styles above the translucency fallback blocks at the bottom of the file.

## Using AI coding tools

CleanGym includes canonical agent startup instructions in [`AGENTS.md`](AGENTS.md) (with pointers in [`CLAUDE.md`](CLAUDE.md) and [`.github/copilot-instructions.md`](.github/copilot-instructions.md)) so Antigravity, Claude Code, GitHub Copilot, Codex, and Cursor all share the same rules. You are welcome to use any tools you like for a pull request — the bar is the same either way: the change is clean, verified, tested, and follows CleanGym's UX and licensing rules.

## Where to ask or report

| You have | Goes to |
| --- | --- |
| A question or self-hosting help | [Discussions → Q&A](https://github.com/LuskasCarneiro/CleanGym/discussions/categories/q-a) |
| An idea or UX suggestion | [Discussions → Ideas](https://github.com/LuskasCarneiro/CleanGym/discussions/categories/ideas) |
| A reproducible bug | [Issues](https://github.com/LuskasCarneiro/CleanGym/issues) |
| A change ready for review | [Pull requests](https://github.com/LuskasCarneiro/CleanGym/pulls) |
| A security vulnerability | [Private advisory](https://github.com/LuskasCarneiro/CleanGym/security/advisories/new) (see [SECURITY.md](SECURITY.md)) |

## License

There is **no CLA** for CleanGym. All code contributions are submitted and distributed under the **[GNU AGPL v3.0](LICENSE)** (same license as the repository). Full third-party notices remain in [NOTICE.md](NOTICE.md).
