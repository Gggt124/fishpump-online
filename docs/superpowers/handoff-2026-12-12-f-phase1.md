# Handoff: F phase 1 (customer's pond tab), 2026-12-12

For the next agent. Read this first, then the plan and the ledger it points to. Answer the user in Thai.

## Where the plans are (the work is split into phases)
- Specs, approved 2026-12-10:
  - doc 1, layout: `docs/superpowers/specs/2026-12-10-f-*.md`
  - doc 2, components: `2026-12-10-f-components.md`
  - doc 3, screens: `2026-12-10-f-screens.md`
- Phase 0 (F tokens and parts) is done: commit 4998324.
  - Look check: `docs/backlog/f-phase0-look-check.md`
  - Carry list: `docs/backlog/f-phase0-carry.md`
- **Phase 1 plan (this work):** `docs/superpowers/plans/2026-12-11-f-phase1-customer-pond.md`, 14 tasks. Its Global Constraints list what goes to phase 2 (/graph, the month row) and phase 3 (the alerts page).
- Phases 2 and 3 have no plan file yet. Write each from doc 3 after phase 1 is handed over.
- Design history and the boards: `design/HANDOFF.md`. The boards are `design/canvas/project/F-CustPhone.dc.html`, `F-CustDesk.dc.html`, `F-ShopPhone.dc.html` and `F-ShopDesk.dc.html`.
- **Execution ledger, the most important file:** `.superpowers/sdd/2026-12-11-f-phase1-customer-pond/progress.md`. It is git-ignored. It holds every task's commits, the rulings, the deferred minors and the carry items. The same folder has `task-N-brief.md` and `task-N-report.md`.
- Method: superpowers:subagent-driven-development.
  - Implementers run on **Sonnet**; reviews run on **Opus** (the user's rule).
  - Fix rounds 1–3 resume the same implementer; rounds 4–5 go to a fresh Opus implementer.
  - Scripts live in the skill's `scripts/` folder: `task-brief` and `review-package`.

## State
- Branch `feature/frontend-app-3a`, HEAD **7001cd5**. Nothing is pushed. No PR, and nothing goes into main until the user says the frontend is finished.
- Tasks 1–13 are **complete** and reviewed. Task 13 ends at f7c9ea1.
- **Task 14 (look check) is in progress.**
  - Fix round 1 is done (commits 5c76c51..7001cd5). The checklist `docs/backlog/f-phase1-look-check.md` shows ตรง 14 · ✅ 26 · คงไว้ 12 · ยังไม่ตรง 0.
  - My checks on 7001cd5:
    - vitest: 92 files, 1801 tests pass;
    - tsc, lint (0 errors) and build pass;
    - e2e: 123 passed, 1 failed (shop O3, during a Vite crash), 1 skipped.
  - **Fix round 2 was stopped midway** (the user asked to stop). Its edits are **uncommitted and unreviewed** in:
    - PondDesk.tsx
    - PondScreen.parts.tsx
    - chart.css, list.css, pond.css
    - LineChart.tsx, MiniChart.tsx
    - Widget.tsx

    Read `git diff` first. Then finish the work, or drop it with care. Don't use `git checkout --` (the user forbids it); revert by editing.
  - Shots are in `design/look-check-2026-12-12/pairs/` (77 pairs, board on the left, app on the right) plus `index.md`. The shot specs are in `task-14-report.md`.

## Task 14 fix round 2: what to do (found by looking at the pairs myself)
1. **(Important)** The pond picker (pair 26) and the desk SideNav (pairs 45 and 46) say "ยังไม่มีข้อมูลจากบอร์ด" for every pond, even ones with data on screen. The round 0 shots said "ปกติ · 26.4°". Find out whether it's an app regression or the shot setup. Fix it with a test, or seed both ponds and re-shoot.
2. Danger desk Kpi: the status wraps "สูงกว่าช่วงปกติ 24–" with "28" alone on the next line. The board has the short word "สูงเกิน" plus "ช่วงปกติ 24–28°" on its own line, and the thermometer turns red in danger.
3. Wash bar: the board fills the elapsed part (elapsed / known length); ours fills the remaining part.
4. Danger chart: the board's line turns red outside the range, and the current value shows red. The shot history must end at the current value.
5. Dry-run row on the phone pump card: the board puts it in a bordered inset well.
6. Desk pump Kpi has no control. Check doc 3 §6.2. If it calls for one, put the same Switch there, with the busy/lock rules; otherwise mark it "คงไว้" and quote the line.
7. Power shots: seed a real-shaped `pump_voltage_v` of about 228.

After round 2:
- re-shoot every touched pair;
- **look at the pairs yourself** (the user's rule: passing tests ≠ matching the board);
- update the checklist and re-run the scan;
- run npm test, tsc, lint, build and the full e2e;
- commit with the trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

Then finish Task 14:
- check that `docs/bench-test-f-phase1.md` matches the final UI, including the new desk rows;
- log "Task 14: complete" in the ledger.

## After Task 14
1. **Final whole-branch review** on Opus. Read the skill's `references/final-review.md` first. Pass in the list of deferred minors and carry items from the ledger (grep "minor (deferred" and "carry"). One fix wave.
2. **Hand over to the user in Thai.** Cover:
   - what was done and the look-check result;
   - what moved to phase 2 and phase 3;
   - that nothing is pushed;
   - that the LAN deploy (192.168.1.51) happens only when the user says so.

## Decisions the user still has to make (raise at hand-over)
- The pump card uses a **Switch** as specs doc 2 §4.3 and doc 3 §6.1 say, while the board has a big round power button. The user should confirm.
- The **native Node crash**: exit 0xC0000409 can hit any Node process (Vite, the forwarder, the Playwright worker). The machine runs a Windows 10.0.26300 preview build with Node 24.15.
  - Handling: `frontend-app/e2e/dev-server.mjs` supervises and restarts Vite. Its log is `node_modules/.cache/e2e-dev-server.log`. One crash costs at most one test.
  - Suggestion: try e2e on Node 22 LTS.
- Task 14's first 5 commits (b3a5e2e..a331892) carry a "Claude Sonnet 5.5" trailer. They are unpushed and were left as they are.

## Key technical rules learned in phase 1 (binding)
- **Never show a guess as fact.**
  - A Toast says done only after the board reports it.
  - Waits are kept in module stores: `pond/commandWait.ts` and `pond/jobs.ts`.
  - Rings fill only against a known length.
  - Event reasons show only when the history proves them. "ตามรอบ" also needs the earlier report to be within 35 s.
- **Fault flags:** `domain/power.ts` `readNumber` hides any value older than its fault flag. This is safe because the firmware sends every trusted key in every uplink under one ThingsBoard timestamp.
  - Risk: a ThingsBoard rule chain that throttles values but not flags (the deferred 5-minute retention plan) would blank healthy readings.
- **Old values:** when values are over 90 s old or the phone is offline, detail pages show "ค่าเก่า · ข้อมูลล่าสุดเมื่อ HH:MM" with a clock icon. See `oldLine()`.
- **Real cfg keys:** `wash_on`/`wash_off`; `wash_on_sec` is only an input alias.
- **e2e side-scroll check** must look inside `main.shmain`, because F pages scroll there.
- **Checks** (run in `frontend-app/`):
  - `npm test` (about 3 min)
  - `npx tsc --noEmit -p tsconfig.app.json`
  - `npm run lint`
  - `npm run build`
  - `npx playwright test --grep-invert zz-shots` (about 13 min; mock-tb on 18080, the dev server on 5174)

  Two e2e runs must never overlap: they share those ports.

## Standing rules (from memory)
- Answer in Thai.
- Never stage `firmware/.vscode/settings.json`, `.claude/`, `.superpowers/`, `design/`, `frontend-app/e2e/zz-shots.spec.ts`, `dist/` or `docs/bench-test-alarms.md`. No stash, reset or `checkout --`. Push only when told.
- Never print or store passwords, the provision secret, the OTA key or activation links. The user types every ThingsBoard password.
- `firmware/` is read-only. `thingsboard/` is read-only except README. Ask before touching the real ThingsBoard.
- Design rules:
  - icon + word + colour for every state;
  - no raised-in-raised, no grey fill behind text;
  - text ≥ 12 px, taps ≥ 44 px;
  - CSS under `.f`, no hex, no `!important`;
  - no small slips on first look.
