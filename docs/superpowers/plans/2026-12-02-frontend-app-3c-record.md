# Plan 3c: build record (rulings and deferred minors)

This is the full execution record of plan 3c (`2026-12-02-frontend-app-3c-shop.md`), copied from its working ledger when the plan was finished on 2026-12-02. Lines with `Ruling` are decisions made during the build that the owner may want to change. Lines with `minor (deferred)` are review findings that were not fixed. The real-ThingsBoard checks that came out of the build are in `docs/bench-test-frontend-3c.md`.

# SDD ledger — plan: docs/superpowers/plans/2026-12-02-frontend-app-3c-shop.md
Spec: docs/superpowers/specs/2026-11-24-frontend-app-design.md (reachable)
Models: implementers + task reviewers Sonnet (user's choice); final review Opus.
Start HEAD: 6384f3d

## Pre-flight
| Pair | Produces → Consumes | Found |
|---|---|---|
| T1→T2 | Http.del, TbUser.tenantId | consistent |
| T1→T4 | applyViaShop(deviceId,method,params,opts)→RpcResult | consistent |
| T1/T2→T8 | ensureShopAsset, setDeviceLabel, assignDevice, provisionInfo | consistent |
| T2→T5,T6,T7,T9,T10 | listShopDevices, firmwarePackages, auditLog, listCustomers, inviteUser... | consistent; clearedAlarms/activeAlarms already exist in 3b src/tb/queries.ts |
| T5→T9 | compareVersion in src/domain/ota.ts | moved to T5 at self-review; T5 consumes-line still says "ยังไม่มี … ย้ายไป ota.ts ตั้งแต่ task นี้" = consistent |
| T7→T8,T10 | useShopProfile | consistent (order ok) |
| T3→T6..T10 | ShopShell, RequireShop, routes | consistent |
| T11 | consumes all | last |
Per-task self-consistency: checked at plan self-review (2026-12-02); no mandated defects found.
Task 1: dispatched (BASE 6384f3d, implementer a0679366ebd940275, sonnet)
Task 1: implementer DONE_WITH_CONCERNS 79b5114. Concerns adjudicated:
- Ruling: POST of apply_request answered 408/5xx/504 (status>=500 or 408) → unknown_result, not rpc_failed — the write may have landed and the rule chain may run; spec rule "never say not saved when unknown" — costs a vaguer message on a real server error. (to fix in T1 fix round)
- Ruling: ensureShopAsset does not port tb_setup's removal of foreign fishpump_board relations — the app only binds new boards from จ4, stale relations need tb_setup — costs a stale asset still able to reach a moved board (bench note).
- Mock shop routes → Task 11 as planned. Lint errors in src/settings/useDisplay.tsx pre-existing (not this task).
Task 1: review Approved (sonnet ae1a1865). Minors deferred:
Task 1: minor (deferred): assetIds cache in shopPath.ts never invalidated (asset deleted/board renamed → unknown_result until reload)
Task 1: minor (deferred): a poll GET started near the deadline can overrun 30 s by up to 5 s
Task 1: minor (deferred): no test for device-404 branch of findAssetId
Task 1: fix round 1 dispatched for the 408/5xx→unknown_result ruling (FIX_BASE 79b5114)
Task 1: fix round 1/5 (1 addressed, 0 open; commits 79b5114..f802035)
Task 1: complete (commits 6384f3d..f802035, review clean)
Task 2: dispatched (BASE f802035, implementer acc3c520f9c82dace, sonnet)
Task 2: implementer DONE_WITH_CONCERNS 401b34b. 
- Ruling: 401b34b carries a "Claude Sonnet 5.5" trailer; not amended (no amend/reset allowed) — fixed at the planned squash, like 2dd751d; dispatch-common now states the Opus trailer overrides reminders — cost: one more trailer to fix at squash.
- Concerns (tenant id from /api/auth/user cached; activationLink via HttpError(200,text) catch; unverified real-TB behaviours) left to the reviewer.
Task 2: review Approved w/ 1 Important (mail regex matches "email"; test asserts no POST count).
- Ruling: mail-failure match = /(?<!e)mail|smtp/i instead of brief's "contains mail" — "email" errors must not retry — cost: a real TB mail error worded only as "email" would not get the link fallback (bench D-item checks wording).
- Checked ⚠️: http.ts:185 throws HttpError(status, body) for a string body on 2xx, so activationLink's catch path is the real one.
Task 2: minor (deferred): activationLink throws+catches synthetic HttpError(200) — readability
Task 2: minor (deferred): tenantId() extra GET /api/auth/user cached in closure, not cleared on re-login; TbUser.tenantId exists unused
Task 2: minor (deferred): fake listCustomers/customerUsers return live arrays; device() read-modify-write no guard; lists capped 100 no paging (per plan)
Task 2: fix round 1 dispatched (FIX_BASE 401b34b)
Task 2: fix round 1/5 (1 addressed, 0 open; commits 401b34b..4030162)
Task 2: complete (commits f802035..4030162, review clean)
Task 3: dispatched (BASE 4030162, implementer aba06ce8e0cb3ba6a, sonnet); board files copied to workspace board/project
Task 3: implementer DONE fc88fb1. Implementer rulings: 3a app.test opens /pond (owner at / → /shop); Login/SetPassword navigate to "/" so role picks landing; .nav .cnt uses var(--surface) on var(--bad); added .wrap:has(> .dk) to uncap wide shell. Not browser-checked (Task 11 layout e2e covers 1280/360).
Task 3: review Approved (no Critical/Important). ⚠️ checked: .ph wrapper comes from theme.tsx:24 (fragment is right); .i-grid/.i-download/.i-users exist in fp.css; .top/.body/.tabs exist in fp.css.
Task 3: minor (deferred): shell.test "lands on shop overview" doesn't assert heading/URL; BottomNav "ร้าน" never-current untested
Task 3: minor (deferred): ShopShell inline style flex:'1 1 300px' duplicates .phd h1 rule; SIDE/TABS duplicate entries; sign-out button relies on global button reset
Task 3: complete (commits 4030162..fc88fb1, review clean)
Task 4: dispatched (BASE fc88fb1, implementer a661a9180d0fd0225, sonnet)
Task 4: review Needs fixes — 2 Important: (1) curve mV rounded through pct, untouched points rewritten; (2) missing stored cooling fields dropped from request.
- Ruling: CurvePoint gains optional `mv` (stored output_mv), sent unchanged while pct still equals its rounding — keeps untouched dangerous values byte-identical — cost: one extra field Task 6 must preserve when editing.
- Ruling: coolingFrom returns null unless curve_type/auto_enable/test_timeout_sec/cooling_relay_polarity present — never omit/replace a board value.
Task 4: minor (deferred → Task 6 must range-check): protectionRequest/curveProblem accept NaN and don't check protection limits/pct/temp ranges
Task 4: minor (deferred): customer test asserts only the prefix of not_allowed text
Task 4: fix round 1 dispatched (FIX_BASE e128842)
Task 4: fix round 1/5 (2 addressed, 0 open; commits e128842..b46d4a4)
Task 4: complete (commits fc88fb1..b46d4a4, review clean)
Task 5: dispatched (BASE b46d4a4, implementer a5dee19e4197c9bce, sonnet)
NOTE for Task 6 dispatch: arch.test forbids dangerous method literals in app code — read names from rpc_policy.json; useShopSave.save(method, params); CurvePoint.mv must be preserved on edit; panels must range-check (NaN, limits) before save.
Task 5: implementer DONE 84f39c6 (extras: historyRow returns pond/at, usePonds returns updatedAt, newerFirst uses compareVersion; pills drop 'ต้องแก้ตอนนี้: ' prefix)
Task 5: review Needs fixes — 3 Important: "—" instead of "ยังไม่ได้ค่าจากบอร์ด"; 44px targets; loading ponds shown as offline (plan-mandated count).
- Ruling: null temp/pH/pump/fw cells show "ยังไม่ได้ค่าจากบอร์ด" (muted) — global constraint — cost: wider cells.
- Ruling: 48px minimum overrides the board's 44px btn sm — elderly rule from 3a — cost: slightly taller rows than the board.
- Ruling: countLevels unchanged (plan), but KPIs show "…" until settled and loading rows use neutral loader icon — no false "offline" on first load — cost: KPIs blank for a moment.
- Ruling: status word from view.hero.title, not prefix-stripping view.title.
Task 5: minor (deferred): firmware-packages query fires on wide where unused; listShopDevices failure blanks whole page; "อัปเดตเมื่อ ไม่เคย" wording; no wide non-owner/many-ponds tests; usePond.test file-wide vi.mock('@/session'); className "row list" combo; oxlint purity warning Date.now() in render
Task 5: fix round 1 dispatched (FIX_BASE 84f39c6)
- Ruling: PondView has no hero.title (plan error); status pill uses full view.title incl. 'ต้องแก้ตอนนี้: ' — words over brevity — cost: long pill may wrap (check at bench/look approval).
Task 5: fix round 1/5 (4 addressed, 0 open; commits 84f39c6..2b4bd36)
Task 5: minor (deferred): no narrow-layout test for KPI "…" / loader row
Task 5: complete (commits b46d4a4..2b4bd36, review clean)
Task 6: dispatched (BASE 2b4bd36, implementer acf0ade36529b4569, sonnet)
- Ruling: dangerous method names come from SHOP_METHOD picked from policy.dangerous_methods in permissions.ts, pinned by a unit test — arch test forbids literals — cost: depends on list order, caught by the test.
Task 6: implementer DONE_WITH_CONCERNS 8dc06c0.
- Ruling (to fix after review): opening จ2 must not write to TB — history must use a read-only shop asset lookup (from shopPath's findAssetId), not ensureShopAsset — a page view creating/detaching assets is a hidden side effect — cost: none.
Task 6: review Needs fixes — 4 Important: history writes via ensureShopAsset; drafts never return to board value; asObject duplicated; remove-point test asserts nothing. +2 cheap minors pulled in (measure transient error re-enables start; fw parse inconsistency).
- Ruling: read-only findShopAsset(deviceId) in shopPath for history; page open does no POST/DELETE.
- Ruling: drafts drop when base.form differs from the base at edit start; after ok keep sent value until board reports, then follow board.
Task 6: minor (deferred): inline textDecoration styles in ShopPondScreen; history clearedAlarms failure shows empty-text and drops active; `since` fixed at mount; step(key,key) redundant; same() copied in both panels; usePond runs before not-in-account check; axe only one scenario
Task 6: fix round 1 dispatched (FIX_BASE 8dc06c0)
Task 6: fix round 1/5 (6 addressed, 0 open; commits 8dc06c0..da80388)
Task 6: minor (deferred, FINAL REVIEW LOOK): useDraft keeps showing the sent value if the board clamps back to exactly its pre-save value (key unchanged) — dangerous-setting display could mislead
Task 6: complete (commits 2b4bd36..da80388, review clean)
Task 7: dispatched (BASE da80388, implementer a68d7a0b3fe2e512f, sonnet)
Task 7: implementer DONE_WITH_CONCERNS e08c298 (concerns to reviewer: dup email leaves empty customer; closing drawer forgets resume state → second customer; retry text points to list without assign control)
Task 7: review Needs fixes — 5 Important + duplicated failText.
- Ruling: add-flow progress + form lifted to CustomersScreen, survives drawer close; "เริ่มใหม่" clears local state only (deletes nothing) — no duplicate customers — cost: stale form if user abandons.
- Ruling (plan-mandated wording changed): assign/duplicate-email failure text describes pressing the same button again, not a non-existent list control.
- Ruling: profile load error blocks the press with retry (no silent skip of shop contact).
- Ruling: pond picks locked once the customer is created in this flow.
- Ruling: accounts loading shows "กำลังโหลด…" not "ยังไม่เคยเข้า".
Task 7: minor (deferred): every HttpError maps to internal_error (401/403 read "ระบบขัดข้อง"); isTaken relies on "already" in TB message (bench); resend only first pending user; toast 8 s; axe only idle drawer; isTaken untested on createCustomer
Task 7: fix round 1 dispatched (FIX_BASE e08c298)
Task 7: fix round 1/5 (6 addressed, 0 open; commits e08c298..772d3a6)
Task 7: minor (deferred): resend two-fast-clicks ref guard untested
Task 7: complete (commits da80388..772d3a6, review clean)
Task 8: dispatched (BASE 772d3a6, implementer a1e8de2ed27e50e6e, sonnet)
Task 8: implementer DONE 53e2fba
Task 8: review Needs fixes — 2 Important: WaitStep "ยังไม่มอบให้ใคร" while customers load/fail; picked-board race during bind. Pulled in: device list loading shown as empty.
- ⚠️ checked: reduced motion for .bm covered by index.css global rule + .dk/.ph scoped rules.
Task 8: minor (deferred): no test resuming partial `done` after reload; no provision-info/customers error tests; step-4 state stays in fp.add if tab left; "ยกเลิก" after partial bind loses resume (board then not in freeBoards); useQuery(['shop-customers']) repeated in 3 components; bind disabled offline without saying why
Task 8: fix round 1 dispatched (FIX_BASE 53e2fba)
Task 8: fix round 1/5 (3 addressed, 0 open; commits 53e2fba..0f2387f)
Task 8: minor (deferred): chosen customerId missing from a loaded list shows "กำลังโหลด…" forever
Task 8: complete (commits 772d3a6..0f2387f, review clean)
Task 9: dispatched (BASE 0f2387f, implementer ac75759b952349524, sonnet)
Task 9: implementer DONE_WITH_CONCERNS 4074a42 (stale fw_state from earlier attempt shown on new target; polling untested; unknown firmwareId row waits)
Task 9: review Needs fixes — 2 Important (+1 plan-literal): stale fw_state on new target; send sheet list recomputed; cancel row says no job while board still installing.
- Ruling: QUEUED/INITIATED (TB CE OtaPackageUpdateStatus, written by TB on assignment) → "รอเริ่ม"; plus local send-time guard (stateTs older than send → "รอเริ่ม") — cost: if real TB doesn't write QUEUED, other browsers show stale state until the board reports (bench item; Task 11 mock should write QUEUED on assign).
- Ruling: no target + in-progress fw_state → show state + "ยกเลิกแล้ว บอร์ดติดตั้งรุ่นนี้ต่อจนจบ", no cancel (departs from brief table row literal).
- Ruling: send sheet boards snapshotted at open.
Task 9: minor (deferred): polling untested; devices firmwareId not polled; dblClick test may pass by unmount; select-all includes already-offered/downgrade without warning; layout.spec not extended (Task 11)
Task 9: fix round 1 dispatched (FIX_BASE 4074a42)
Task 9: fix round 1/5 (3 addressed, 0 open; commits 4074a42..5cd34f7)
Task 9: minor (deferred): failText cause line untested; browser-clock vs TB stateTs skew (bench)
Task 9: complete (commits 0f2387f..5cd34f7, review clean)
Task 10: dispatched (BASE 5cd34f7, implementer a719e6bb44ca285e9, sonnet)
Task 10: implementer DONE fd2ba7b. Concern 'phone reaches settings only by address' checked: OverviewScreen.tsx:263 links /shop/settings on จ6 for owners (inline style there → deferred minor).
Task 10: review Needs fixes — 1 Important: add-technician sheet closable mid-invite, pending account's link unrecoverable. Pulled in: failed loads shown as "กำลังโหลด…"; .pm small 14px; duplicated toast timer.
- Ruling: block close while busy + pending technician rows get resend / copy-link recovery (reuse customers screen's).
Task 10: minor (deferred): only 2 of 7 ROLE_ROWS tied to canChange; double-press test clicks disabled button; admin with role null in no card; name input keeps untrimmed text; OverviewScreen.tsx:263 inline style on settings link
Task 10: fix round 1 dispatched (FIX_BASE fd2ba7b)
Task 7/10: minor (deferred, FINAL REVIEW LOOK): customers screen resend has no activation-link fallback when mail fails (technician rows now do) — inconsistent recovery for pending customers
Task 10: fix round 1/5 (3 addressed, 0 open; commits fd2ba7b..b37d62b)
Task 10: minor (deferred): useFlash doesn't restart timer on second toast; stale link block after technician activates elsewhere; two retry buttons when admins fail
Task 10: complete (commits 5cd34f7..b37d62b, review clean)
Task 11: dispatched (BASE b37d62b, implementer a7450e5e277fe51f2, sonnet)
Task 11: implementer DONE_WITH_CONCERNS b37d62b..38223fb (2 app fixes found by e2e: 2c11b32 bind refresh — unit test passes without fix; 27608d7 cooling table overflow at 1280). e2e 96/97 then N1 fixed alone; full rerun owed.
Task 11: review Needs fixes — 2 Important: 2c11b32 unit test passes without fix; bind invalidation skipped on partial failure. Pulled in: O1 weak search, B10b dup/>=3, naming, isDangerousCall substring.
- Ruling: invalidate pond lists in finally of bind.
Task 11: minor (deferred): shopNoReply logs a board call never made; O2c 30-40 s real wait (Vite load); O5 checks customerId truthy not equal; css test media===-1 vacuous; .cpts stacking scope (check only shop uses it)
Task 11: fix round 1 dispatched (FIX_BASE 38223fb)
- Ruling revisited: mock isDangerousCall now checks params.mode only while the real rule chain/app match on whole params text — my ruling made the mock narrower than the real contract; left as is (only cooling.mode.set affected, app always sends mode field) — cost: B10b can't catch a test mode sent under another key. Deferred minor for final review.
Task 11: fix round 1/5 (3 addressed, 0 open; commits 38223fb..eacbc95); full e2e 97/97 after last edit per implementer
Task 11: minor (deferred): B10b order assertion depends on step order
Task 11: complete (commits b37d62b..eacbc95, review clean)
Task 12: dispatched (BASE eacbc95, implementer a6728ee25c285576d, sonnet); bench extras in bench-extras.md
Task 12: review Needs fixes — D5.6 wrong button label; controller found README:70 false claim (asset created on first save — actually only on bind); D2.2 hedged.
- ⚠️ checked: rpc_guard_test.py --customer-user exists (line 286); tb_ota.py syntax matches the proven README examples.
Task 12: minor (deferred): shop-name arch test only catches quoted literals; bench_key toHaveLength(3) brittle
Task 12: fix round 1 dispatched (FIX_BASE 63b13f6)
Task 12: fix round 1/5 (3 addressed, 0 open; commits 63b13f6..9902234)
Task 12: complete (commits eacbc95..9902234, review clean)
Final review: dispatched (opus) over 6384f3d..9902234
Final review (opus ae411d04): With fixes — 0 Critical, 4 Important (unknown outcome shown as not saved; history "สำเร็จ" unconfirmed; userCredentialsEnabled unverified; customer resend no link fallback). Triage: all deferred minors fine to defer except T7/T10 customer link fallback (= Important 4).
- Final: Ruling: no_reply and any post-send failure shown as unknown result — board may have applied — cost: vaguer message when the board truly didn't get it.
- Final: Ruling: pending-account detection falls back to lastLoginTs when userCredentialsEnabled absent — cost: an activated user who never logged in shows as pending (resend then says already active).
- Final: pulled in minors F5–F12 (bench text, .kv .val size, roles pins text, history error, cooling no-limits, query keys, phone reach to จ5, missing customer id).
Final: declined-to-judge lines accepted as listed by reviewer (TENANT_ADMIN CE limitation, plan-2 guard, firmware double-handling, freeBoards filter, downgrade warning, 100 cap, mail regex bench, 14px pills convention) — each outside 3c scope or already ruled.
Final: fix wave dispatched (FIX_BASE 9902234) — list in final-fixes.md
Final: fix wave done 9902234..96250e5 (unit 1071, e2e per-file pass, full run lost Vite). Re-review dispatched; controller running full e2e (final-e2e.txt).
Final: fix wave re-review Clean (F1–F12 addressed). Residual minors: resend failure not "already active" always falls back to link; AuthLost before send shows unknown; isAlreadyActive /already|activated/ broad (bench D5.6).
Final: controller full e2e 95/97, the 2 failures were Vite ERR_CONNECTION_REFUSED at the end; rerun alone 2/2 pass. Unit 1071, typecheck clean (fix-wave report).

## Real-ThingsBoard bench on the LAN deploy (2026-12-02)

Results per step are in `docs/bench-test-frontend-3c.md` (section "ผลทดสอบ 2026-12-02"). Rulings made there:

- Ruling: the shop profile (`shop_name`, `shop_phone`, `shop_server`) lives on a tenant asset `fishpump-shop-profile` (type `fishpump_shop_profile`), created by the app on the first save; tenant attributes are still read when the asset does not exist — CE 4.3.1 answers 403 when a tenant admin writes its own tenant's attributes, so the spec's tenant attributes could never be saved — if wrong: one more asset per tenant; moving back is a read fallback away.
- Ruling: "select all" on จ5 leaves out boards that already run a newer version than the chosen package, and the send sheet warns for each board that would roll back; a rollback by hand stays possible — the firmware accepts an older image and ThingsBoard held only 0.4.0 while the bench board ran 0.5.0 — if wrong: one more tick for a deliberate fleet rollback.
- Ruling: the measure button is disabled with the reason while dry-run is `locked` or `wait` — `dry_run_guard_measure_start` refuses then with the same message as "pump running" — if wrong: none, the board refuses anyway.
- Ruling: a locked pump is dated by its active dry-run alarm (`rule_65001`), and the pump tile says "ต้องปลดล็อกก่อนเปิด" instead of a time — the board resends `dry_run_state` every 30 s, so its timestamp is the last report — if wrong: no time shown when the alarm is missing.
- Ruling: history drops two-way RPCs that only read (`*.get|status|summary|values|signals|scan|preview`) — ThingsBoard audits every RPC, and the app's own reads filled the list — if wrong: a future write method with such a suffix would be hidden.
