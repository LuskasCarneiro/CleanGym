# GitHub Copilot Instructions — CleanGym

Read and follow `AGENTS.md` at the repository root — it is the single canonical guide for CleanGym's vision, licensing, architecture, UX contract, and commands.

## Mandatory Guardrails (Summary)

1. **Product Vision**: CleanGym (`LuskasCarneiro/CleanGym`) is a cleaner, more functional redesign built on a fork of **openGym** (`v1.4.7`). Keep and maintain the self-hosted `api/` backend, `mcp/` server, Android Health Connect, and companion watch apps (Wear OS, Apple Watch, Garmin, Zepp OS).
2. **Always Non-Commercial**: Never add ads, paid features, paywalls, or donation/sponsor links. Required both by project intent and by the Gym visual non-commercial fork terms.
3. **Never Google Play or Apple App Store**: Never add Play Store / App Store publishing configs, store rating links, or store-only workflows. CleanGym does not inherit upstream openGym's AGPL Section 7 store exception. Distribute via GitHub source, GitHub Releases sideload APKs, Web/PWA/Docker, or F-Droid only.
4. **Immutable Legal & Media Files**: Never delete or alter `LICENSE` (AGPL-3.0-or-later), `NOTICE.md`, `catalogue/media/NOTICE.md`, or any 180×180 px exercise media in `catalogue/media/`. Never upscale, redistribute separately, or feed exercise media to AI systems.
5. **Upstream Branding Policy**: Remove non-mandatory `openGym` / `opengym.ch` / `DuarteSantos8` references; retain only mandatory license/copyright/media notices, clear fork attribution to openGym, and documented internal compatibility keys.
6. **Do Not Reintroduce Removed Features**: No seasonal themes (Christmas/Halloween/advent), no AI Coach frontend, no pre-workout check-ups/weigh-in prompts, no `0.5` RIR. Workout location is editable **only** on the Workout Complete screen (`FinishSummary`).
7. **CSS & Changelog**: Keep all custom CSS in `frontend/src/index.css` above the translucency fallback blocks at the bottom of the file, avoid legacy class collisions (`.plan-folder`, `.empty`), and log notable changes in `CleanGym_Changelog.md`.
