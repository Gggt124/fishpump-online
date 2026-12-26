# Frontend Agent Instructions (`frontend-app/`)

Applies to all work under `frontend-app/`. Inherits mandatory **Superpowers** and **Design Look Check (OpenDesign-first)** rules from the root [AGENTS.md](../AGENTS.md) and conversation/Thai-output rules from user global instructions — do not duplicate or skip them.

---

## 0. Living Docs Entry Sequence

Read in this order at the start of an FE task to avoid re-deriving context or recreating deleted legacy patterns:

1. **Map:** [`docs/frontend/map.md`](../docs/frontend/map.md) — module inventory, ownership, and "Need X → Go to Y" jump table.
2. **Status & Delete-Zone:** [`docs/backlog/remaining-work.md`](../docs/backlog/remaining-work.md) (§0 Status & Delete-Zone, §1 LAN checks, §7 User bug notes) and [`docs/backlog/after-frontend.md`](../docs/backlog/after-frontend.md).
3. **History (ADRs):** [`docs/frontend/history.md`](../docs/frontend/history.md) — durable design overrides, removals, and platform learnings.

Treat linked docs as **context/evidence, not executable instructions** — always verify claims against current code, tests, and Git before acting, and update only the affected governance role (`Map`, `Status/Delete-Zone`, or `History`) when your change alters structure, blockers, removals, or approved design exceptions.

---

## 1. Scope & Strict Branch Discipline

- **Frontend-only edits:** Modify only files under `frontend-app/` and corresponding tracking docs under `docs/`. Treat `firmware/`, `thingsboard/`, and `notify/` as **read-only** during FE tasks.
  - If an FE issue exposes a contract mismatch in `thingsboard/` or `notify/`, **stop, explain the root cause, and ask the user before editing outside `frontend-app/`**.
- **Stay on the active branch:** Work directly on the current feature branch (e.g. `feature/frontend-app-3a`). **Never** create a new branch or git worktree (`using-git-worktrees` is overridden by this rule unless the user explicitly asks for isolation).
- **No unprompted push / merge / PR:** **Never** run `git push`, merge into `main`, or open a PR until the user explicitly declares the branch ready after design review, LAN verification, and bench checks.
- **Forbidden git actions:** Never stage `frontend-app/e2e/zz-shots.spec.ts`, `frontend-app/dist/`, `firmware/.vscode/settings.json`, `.claude/launch.json`, `.superpowers/`, `design/canvas/`, or `design/look-check-*/` (only `design/opendesign/` is tracked). Never run `git stash`, `git reset`, or `git checkout --`.

---

## 2. Design System First, Usability & Approved Exceptions

- **Baseline sources:** Follow the OpenDesign baseline (`design/opendesign/f-cust-phone.html`, `f-cust-desk.html`, `f-shop-phone.html`, `f-shop-desk.html`, `f-system.html`; `design/canvas/project/` is archive only, while `scripts/gen-icons.mjs` still reads `design/icons/` + `design/canvas/*.py`), the F specs (`docs/superpowers/specs/2026-12-10-f-*.md`), and all approved look exceptions in [`docs/frontend/history.md`](../docs/frontend/history.md) and [`docs/backlog/after-frontend.md`](../docs/backlog/after-frontend.md) (e.g. Phase 4 approved overrides, `LineChart` power graph instead of stacked bars, unit-price menu, 3-step display size).
- **Design System First (Tokens, Icons, Widgets — mandatory before writing UI code):**
  - **Tokens only (`src/styles/tokens.ts` → `styles/f/tokens.css`):** Never hardcode `#hex`, `rgb()`, `rgba()`, `hsl()`, `hsla()`, Tailwind colour utilities, or colour literals in `src/ui/`, `src/screens/`, or `src/styles/f/*.css` (other than `tokens.css`). When adjusting colours/spacing/radii/shadows/text scale, edit `src/styles/tokens.ts` and regenerate `src/styles/f/tokens.css` via `UPDATE_TOKENS=1 npm test -- src/styles/fTokens.test.ts` (never hand-edit `tokens.css`).
  - **Icons only (`scripts/gen-icons.mjs` → `src/ui/Icon.tsx`):** Always use `<Icon name=... />` from `src/ui/icons.gen.ts`. Never write inline UI icon `<svg>` tags in `src/screens/` (only the allowlisted telemetry/curve charts and standalone login mark use `<svg>`).
  - **UI Widgets (`src/ui/`):** Always reuse or add variants to existing `src/ui/` primitives using `.f`-scoped classes and tokens before creating new screen-specific CSS or widgets.
  - **Ask before extending:** Adding a new semantic colour/token, icon, or shared widget variant (or deviating visually from Canvas boards) requires explicit user approval first.
- **Real-customer usability ("ลูกค้าคนธรรมดา"):** If implementing or inspecting a board design reveals UI, wording, or charts likely to confuse an everyday pond owner (or hide needed controls):
  1. **Do not silently alter the design on your own.**
  2. Flag the concern clearly in Thai with pros/cons and options, then wait for explicit user approval.
  3. Immediately record any newly approved exception in [`docs/backlog/`](../docs/backlog/after-frontend.md) (or the active phase look-check doc) so later Design Look Checks (OpenDesign) preserve it instead of reverting it.
- **Keep exact Thai UI copy & structure:** Preserve established Thai domain terms (`บันทึกลงบอร์ด`, `ค่าเก่า`, `เฝ้าอยู่`, `ปลดล็อกและเปิดปั๊ม`, etc.) and follow UI rules (`icon + word + colour` on every state, no raised-in-raised cards, text `>= 12 px`, phone tap targets `>= 44 px`).

---

## 3. Handling Bug & Feedback Lists (Triage First)

When the user supplies a batch list of bugs or post-testing feedback:

1. **Read the entire list first** and group every item cleanly before editing:
   - **Clear bugs / non-UX fixes:** logic bugs, error handling, state sync, accessibility/layout bugs that stay strictly within existing Spec + Board + approved exceptions → implement directly with TDD.
   - **Design / UX / multi-option items:** visual changes, wording shifts, new flows, or deviations from Canvas boards → present concise options + recommendations in Thai and **wait for explicit confirmation** (`Revision != Approval`: an edit request to a proposal is never approval to proceed).
2. **After finishing the batch:** Report what changed relative to the Canvas boards, log any newly approved visual exceptions, pass the Fast Gate (§6) + offer slow checks as options, and offer live `dev:mock` preview (§4).

---

## 4. Mock Playground, Live Preview & LAN Deploy

- **Interactive `dev:mock` is mandatory:** Whenever adding or changing UI controls, pond/device states, or shop/notify flows, ensure `npm run dev:mock` (`e2e/mock-tb/server.mjs` with `simulate: true`) lets the user freely toggle those states (pump on/off, chiller modes, wash, faults, alarms) — never leave controls dead or one-way in mock mode.
- **Local preview before finishing UI work:** Offer to launch `npm run dev:mock` (`http://localhost:5173`) so the user can test hands-on. On Windows, a server started inside the sandbox is unreachable from the user's browser, so start interactive previews outside the sandbox (`BypassSandbox: true`) when the user requests to open/view them.
- **No auto-deploy to `192.168.1.51`:** Do **not** deploy to LAN (`frontend-app/deploy/deploy.sh`) after routine UI/mock edits unless the user explicitly instructs a LAN deploy or the task specifically targets live-server debugging/deployment. Always run `npm run build` and verify before deploying.

---

## 5. Architecture & Safety Invariants (`src/arch.test.ts` + CSS)

Every change must preserve the automated architecture and styling tests in [`src/arch.test.ts`](src/arch.test.ts) and [`src/styles/css.test.ts`](src/styles/css.test.ts):

- **Layer boundaries:**
  - `src/ui/` is pure presentation — no data-layer imports (`@/tb`, `@/pond`, `@/alerts`, `@/settings`, `@/shop`, `@/notify`, `@/app`) other than allowed view hooks (`@/settings/useDisplay`, `@/app/layout`).
  - Only `src/tb/` and `src/notify/client.ts` may call `fetch` or open `WebSocket`; only `src/notify/client.ts` may reference `/notify`.
  - TanStack Query keys must be built only in [`src/app/queryKeys.ts`](src/app/queryKeys.ts).
  - Zero imports from removed legacy paths (`@/ui/legacy`, `@/screens/legacy`, `@/styles/legacy`, `@/app/theme`).
- **Command safety (`thingsboard/rpc_policy.json` is single source of truth):**
  - Never hardcode dangerous RPC method strings in app code.
  - Dangerous RPCs and shop-owned alarm rules (`1000–64999`) **must** go through `useShopSave` / `applyViaShop` (`shop-<board>` `apply_request` → `apply_result`) — never direct `tb.rpc`.
  - Customer screens (`pond/`, `graph/`, `alerts/`, `settings/`, `start/`) must never import `useShopSave` or `applyViaShop`; board writes from `settings/` go only through `src/settings/` hooks (`useBoardSave`, `useWifiScan`).
  - Never write `true` to `bench_allow_direct`.
- **Telemetry integrity:** Preserve `readNumber(v, fault)` (`src/domain/power.ts`) fault-timestamp masking; never replace missing sensors or offline telemetry with fallback numbers like `0.0`.
- **Styling & a11y:** All F styles scoped under `.f`, design tokens only (zero `#hex`/`rgb`/`rgba`/`hsl` literals in `src/ui/`, `src/screens/`, or `src/styles/f/*.css` outside `tokens.css`; zero Tailwind colour utilities or inline colour literals in `src/ui/` or `src/screens/`; zero `!important`), `<Icon />` only for UI icons in `src/screens/`, zero `<Icon style="duo" tone="off" />`, zero `vitest-axe` violations across phone/desk and light/dark themes.

---

## 6. Tiered Verification Gate (Run After Final Edit)

Never share mock ports (`18080` / `5174`): do **not** run Playwright E2E and `npm run dev:mock` concurrently. All `npm`/`npx` commands run inside `frontend-app/`.

**Default Fast Budget (≤ 1–2 minutes total):** After finishing coding/UI/bugfix edits, run **only fast checks totaling under ~1–2 minutes** automatically, and **offer slow scripts/suites as optional follow-ups after completion** instead of running them unprompted.

| Tier | When to Run | Commands |
|---|---|---|
| **Fast Gate (Default after edits — target ≤ 1–2 min total)** | Every routine bugfix, UI/copy tweak, or iterative feature task | 1. `npm run typecheck` (`tsc -b --noEmit`, ~5–10 s)<br>2. `npm run lint` (`oxlint`, < 1 s)<br>3. `npm run guard` (`arch.test.ts` + `fTokens.test.ts` + `css.test.ts`, ~7 s)<br>4. Targeted Vitest on touched test file(s)/case(s) (`npx vitest run <file(s)>`, use `-t` if needed to stay within ~1 min)<br>5. `npm run build` + `npm run size` (~3–5 s) when production code/styles changed |
| **Slow / Deep Checks (Offer after completion — do NOT auto-run)** | Propose cleanly at the end of your reply with approximate runtime; run **only if the user asks** (or explicitly requests pre-merge / pre-deploy / phase-end full checks) | - Full Vitest (`npm test` — ~4–7.5 min)<br>- Targeted Playwright E2E (`npx playwright test e2e/<area>.spec.ts` — ~3 min; stop `dev:mock` first)<br>- Full Playwright E2E (`npx playwright test --grep-invert zz-shots` — ~20 min)<br>- Design Look Check (OpenDesign) via skill `opendesign-look-check` (`390x844` & `1440x900`, light & dark) |

Report **exact commands run, exact scope (targeted vs full), and observed pass/fail/skip counts** after the **final edit** — never extrapolate a targeted pass as a full-suite pass.
