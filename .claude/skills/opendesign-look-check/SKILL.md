---
name: opendesign-look-check
description: Inspect, edit, and visually verify frontend screens against the OpenDesign-first F baseline (`design/opendesign/`). Works across all harnesses with OpenDesign MCP preferred and local HTML/Playwright fallback.
---

# OpenDesign Look Check (Multi-Harness)

Use this skill whenever a task requires inspecting the F design baseline, running a Design Look Check, or updating design boards across harnesses.

## 1. Source of Truth & Archives

- **Active baseline (Single Source of Truth):** `design/opendesign/` (`index.html`, `f-cust-phone.html`, `f-cust-desk.html`, `f-shop-phone.html`, `f-shop-desk.html`, `f-system.html`, `dcrender.js`, `koi.jpg`).
- **Archive only (do not use as active baseline):** `design/canvas/project/F-*.dc.html`.
- **Verification scripts (Git-tracked):** `scripts/opendesign-verify/` (`serve.mjs`, `shoot.mjs`, `audit.mjs`, `sync.mjs`, `shots_smoke.json`).

## 2. Tool Selection Order (OpenDesign-first + Local Fallback)

1. **When your harness is connected to OpenDesign MCP and the app is running (including user sketches/uploads):**
   - OpenDesign `0.27.4` previews only files inside its managed project folder (`%APPDATA%\Open Design\namespaces\release-stable-win\data\projects\<id>\`; `linkedDirs` does not populate the preview pane).
   - Keep `design/opendesign/` as the Git-tracked copy for other harnesses, Git diffs, and local `shoot.mjs`/`audit.mjs` runs. Sync recursively with `scripts/opendesign-verify/sync.mjs`:
     - **Before editing repo files or running `push`:** run `node scripts/opendesign-verify/sync.mjs status` and `pull` first if OpenDesign has newer edits or new sketches/uploads (`onlyInOd` or `modifiedDetails[].newer === "od"`).
     - **After editing via OpenDesign MCP (and before `shoot.mjs`, `audit.mjs`, or committing):** run `node scripts/opendesign-verify/sync.mjs pull` so `design/opendesign/` reflects the latest OpenDesign state.
     - **After editing `design/opendesign/` directly from a harness:** run `node scripts/opendesign-verify/sync.mjs push` so the OpenDesign preview updates immediately.
     - **Conflict guard:** `sync.mjs` refuses to overwrite a newer or equal-mtime modified file on the target side (`skipped` + exit code `2`). Inspect `modifiedDetails` before deciding; never pass `--force` blindly over unsaved sketches/edits.
   - Use OpenDesign MCP to inspect, search, edit, or commission design runs against the project (`9cfa9fed-ffd6-415b-b0a4-dd41e94ce8b0` by default; override with `--project <id>` or `--od-dir <path>`).
   - Issue MCP calls sequentially (one at a time) rather than large parallel bursts to avoid daemon timeouts.
   - Keep `URLSearchParams` support (`?theme=...&state=...`) intact when modifying F-series boards so `shoot.mjs` and `audit.mjs` can still switch theme/state.
   - In user-facing prose, use only `OpenDesign Cloud` or `Local Codex` as OpenDesign mode names — never expose internal tool names, runtime IDs, or endpoints as product copy.
2. **When your harness has no OpenDesign MCP or the app is closed:**
   - Read and edit files in `design/opendesign/` directly.
3. **For visual verification / layout audits (every harness):**
   - Always run `scripts/opendesign-verify/shoot.mjs` and `scripts/opendesign-verify/audit.mjs` locally (no Claude Canvas or running OpenDesign app required).

## 3. Running Design Look Check (Board vs Live App)

1. **Read Exceptions Ledger FIRST (mandatory before flagging mismatches):**
   - Read recent UI exceptions and product-scope archives in `docs/frontend/history.md` and `docs/backlog/after-frontend.md`.
   - Treat `design/opendesign/` as the baseline plus recorded exceptions (do not revert intentional overrides or archived features back to the old board).
2. **Capture baseline board shots (save outside repo, e.g. scratch/temp dir):**
   ```bash
   node scripts/opendesign-verify/shoot.mjs scripts/opendesign-verify/shots_smoke.json <outDir>/boards
   ```
   Pass `--dir <path>` only if inspecting an alternate board directory. For targeted states/handlers, pass a custom JSON array (`board`, `props`, `w`, `h`, `steps`, `scroll`, `wait`, `audit`, `name`).
3. **Optional layout audit (report-only for layout warnings):**
   ```bash
   node scripts/opendesign-verify/audit.mjs scripts/opendesign-verify/shots_smoke.json <outDir>/audit
   ```
   `index.html` is skipped automatically when `"audit": false`. Runtime errors, same-origin HTTP `>= 400`, missing `window.__c` when `steps` are provided, or missing step handlers exit `1`.
4. **Capture live app shots (stop `npm run dev:mock` first — never share ports `18080`/`5174`):**
   ```bash
   cd frontend-app
   FP_SHOTS=1 SHOTS_DIR=<outDir>/app npx playwright test zz-shots
   ```
5. **Inspect rendered screenshots directly:**
   - Open the board PNG and live app PNG side-by-side (`390x844` phone and `1440x900` desk, light & dark themes).
   - Ignore differences covered by `docs/frontend/history.md` / `docs/backlog/after-frontend.md`.
   - Fix genuine visual/layout/copy mismatches cleanly without breaking spec or test contracts, then re-run required verification after the final edit.

## 4. Safety & Git Rules

- Never leave generated PNGs inside the repo (`<outDir>` must be a scratch/temp/artifact directory).
- Never stage `design/canvas/`, `design/look-check-*/`, or `frontend-app/e2e/zz-shots.spec.ts`.
- Report exact commands run, scope, and results in Thai.
