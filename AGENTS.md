# AGENTS.md

Guidance for AI coding agents and contributors. `CLAUDE.md` imports this file, and `.github/copilot-instructions.md` adds the review checklist.

## Language

- All deliverables are written in **English**: commit messages, PR/Issue titles and bodies, review comments, code comments and docstrings, and documentation (`README.md`, `AGENTS.md`, etc.).
- PR titles and bodies must be English; `.github/workflows/check-pr-language.yml` (`scripts/check-pr-language.mjs`) fails a PR whose title or body is mostly Japanese.
- Exceptions (keep as is): quotations, technical identifiers, generated files, and external source text.
- Runtime messages (logs, errors, `entrypoint.sh` output) are English, without emoji.
- Do not rewrite Git history to change the language of past commits.

## Overview

A Docker-based tool that records YouTube live streams and notifies Discord when a recording finishes. `docker-compose.yml` runs two services.

- `recorder` (root `Dockerfile`, `entrypoint.sh`): Bash on `python:3-slim` with `yt-dlp`, `ffmpeg` and Deno (the JavaScript runtime used by `yt-dlp`).
- `watch-new-movie` (`watch-new-movie/`, Node.js/TypeScript): scans `/data/` for finished MP4 files and notifies Discord directly through `@book000/node-utils`.

## Commands

Run Node.js commands from `watch-new-movie/` (pnpm 12).

```bash
pnpm install        # install dependencies
pnpm dev            # run src/main.ts with auto-reload (ts-node-dev)
pnpm compile        # tsc -p . (outputs to dist/; run at image build time)
pnpm compile:test   # tsc --noEmit
pnpm start          # node ./dist/main.js (what the container runs hourly)
pnpm test           # tsc (non-incremental), node:test on dist/**/*.test.js, then bats ../tests
pnpm lint           # prettier --check, eslint and tsc in parallel
pnpm fix            # prettier --write and eslint --fix
```

Run Docker commands from the repository root (the Compose file uses published images and does not build locally): `docker compose up -d`, `docker compose logs -f`, `docker compose down`.

Before opening a PR, `pnpm lint`, `pnpm compile:test` and `pnpm test` must pass in `watch-new-movie/`. `pnpm test`, which the Node CI workflow also runs, covers the `node:test` unit tests (`src/*.test.ts`) and the bats tests of the recorder script (`tests/entrypoint.bats`, with stub `yt-dlp` and `sleep` commands; `bats` is a devDependency). `node --test scripts/check-pr-language.test.mjs` runs the self-check of the PR language script, and the `check-pr-language.yml` workflow runs it too.

## Structure

- `entrypoint.sh`: the recorder loop. It requires `TARGET` and one of `CHANNEL` or `PLAYLIST` (`PLAYLIST` wins if both are set) and exits with an error otherwise. If the download archive `/data/recorded/<TARGET>` does not exist, it first adds the video IDs listed for the target URL to it without downloading (for `CHANNEL` the URL is the `/live` page, so this is normally only the current live stream, and nothing when the channel is not live). It then loops every 5 seconds: `yt-dlp` writes into `/data/<TARGET>/part/`, and finished `*.mp4` files (excluding intermediates with numeric format IDs such as `*.f137.mp4`) are moved to `/data/<TARGET>/`. It runs `yt-dlp -U` every 10 minutes. Optional `TITLE_FILTER` (passed to `--match-title`; passed as a single argument, so it may contain whitespace) and `OUTPUT_FILENAME_PATTERN` (yt-dlp output template, default `%(title)s.%(ext)s`). The data root is `DATA_DIR` (default `/data`), a seam for `tests/entrypoint.bats` only.
- `watch-new-movie/src/main.ts`: the application entry point, run once per hour by `watch-new-movie/entrypoint.sh` as the compiled `dist/main.js` via `pnpm start`. It holds the configuration, the wiring and the top-level error handler.
- `watch-new-movie/src/notify.ts`: `notifyNewMovies(dataDirectory, send)`, which owns the scan, `notified.json` and the green Embed; `watch-new-movie/src/notify.test.ts` holds its `node:test` unit tests.
- `watch-new-movie/src/discord-config.ts`: `resolveDiscordOptions(env)`, which selects the Discord delivery mode from environment variables; `watch-new-movie/src/discord-config.test.ts` holds its `node:test` unit tests.
- `scripts/check-pr-language.mjs`: dependency-free CI helper for the PR language check.
- `.github/workflows/`: `nodejs-ci.yml` (the pnpm reusable workflow from `book000/templates` for `watch-new-movie`), `docker.yml` (builds/publishes `book000/youtube-live-recorder` and `book000/youtube-live-recorder-watch-new-movie`), `shell-ci.yml` (ShellCheck), `hadolint-ci.yml`, `check-pr-language.yml`, `add-reviewer.yml`.
- Settings files `recorder.env` and `discord.env` are `.gitignore`d (`*.env`); never commit real values.

## watch-new-movie behavior

- Scans each directory directly under `/data/` for `.mp4` files, skipping names containing `.f140`, `.f248` or `.f299` (yt-dlp intermediate formats).
- Tracks notified keys (`dirname/filename`) in `/data/notified.json`. Do not remove this idempotency check; it prevents duplicate notifications on every scan.
- A key is stored only after its notification succeeded; a movie whose notification failed is retried on the next run. The file is rewritten atomically (temporary file plus rename).
- While `notified.json` is missing (the first run) nothing is notified: the scan records the files it finds as already notified and writes the file, even when it finds none (the bootstrap). An existing empty list is not a first run. This is intentional bootstrap behavior, not a bug.
- Notifications are sent directly to Discord with `Discord` from `@book000/node-utils` (`sendMessage({ embeds: [...] })`), configured by environment variables (`discord.env` via `env_file` in Compose): Webhook mode with `DISCORD_WEBHOOK_URL`, or Bot mode with `DISCORD_TOKEN` and `DISCORD_CHANNEL_ID`. Webhook mode wins when both are configured. Missing, empty or whitespace-only values count as unset. When neither mode is configured, or only one of the Bot pair is set, `main()` fails with an error message that names the variables only (never their values); this is checked at the start of `main()`, including on the first-run bootstrap.
- A green (`0x00ff00`) Embed is sent per new movie, and a red (`0xff0000`) Embed from the top-level handler for any error from `main()` (best effort; skipped silently when the Discord configuration is invalid). When any movie's notification fails, the remaining movies are still processed, then `notifyNewMovies()` throws out of `main()`, the red Embed is sent, and the process exits with code 1.
- When changing the Embed fields or the `notified.json` schema, update this section and the relevant parts of `README.md` in the same change.

## Conventions

- TypeScript strict mode. Do not enable `skipLibCheck` or suppress type errors to get past them.
- Functions and interfaces have English JSDoc. Keep configuration in environment variables, not hardcoded values.
- Formatting and linting follow `watch-new-movie/.prettierrc.yml` and `watch-new-movie/eslint.config.mjs` (`@book000/eslint-config`).
- Shell scripts must pass ShellCheck and the Dockerfiles must pass hadolint. The `# shellcheck disable` comments in `entrypoint.sh` are deliberate.
- Version pins: Node.js in `watch-new-movie/.node-version`; `yt-dlp` (`YT_DLP_VERSION`) and Deno (`DENO_VERSION`) in the root `Dockerfile`; pnpm in `packageManager` of `watch-new-movie/package.json` and in the pnpm image tag of `watch-new-movie/Dockerfile`. Renovate manages them.
- Update the relevant documentation (`README.md`, this file) when behavior, configuration or services change.

## Git

- Commits follow [Conventional Commits](https://www.conventionalcommits.org/) with an English description; branches follow [Conventional Branch](https://conventional-branch.github.io) short form (`feat/...`, `fix/...`).
- Do not commit to Renovate PRs. Never commit secrets, tokens or internal URLs, and never log credential values.
