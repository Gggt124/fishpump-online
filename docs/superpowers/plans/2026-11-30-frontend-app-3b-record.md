# Plan 3b: build record (rulings and deferred minors)

This is the full execution record of plan 3b (`2026-11-30-frontend-app-3b-graph-alerts-settings.md`), copied from its working ledger when the plan was finished on 2026-12-01. Lines starting `Ruling` are decisions made during the build that the owner may want to change. Lines with `minor (deferred)` are review findings that were not fixed.

# SDD ledger — plan: docs/superpowers/plans/2026-11-30-frontend-app-3b-graph-alerts-settings.md
Spec: docs/superpowers/specs/2026-11-24-frontend-app-design.md. Executor: subagent-driven, implementers + task reviewers Sonnet (user's choice 2026-12-01), final review Opus. Branch feature/frontend-app-3a, start 3d8006c.

## Pre-flight
| tasks | produces -> consumes | finding |
|---|---|---|
| 1->2 | userSettings/saveUserSettings -> DisplayProvider | ok |
| 1->3 | Bucket -> history.ts | ok |
| 1->4 | aggHistory -> graphs | ok |
| 1->5 | clearedAlarms/ackAlarm/TbAlarm fields -> alerts | ok |
| 1->6 | changePassword -> PasswordSheet | ok |
| 2->4,6 | useDisplay().unitPrice, save -> power graph, display screen | ok |
| 2 self | buzz in ข5 stop + unlock: those 3a screens are not in Task 2's Files list | Ruling below |
| 3->4 | RANGES, stats, spans, energy -> screens | ok |
| 4->5..9 | useCurrentPond -> alerts/settings | ok |
| 6 self | ง1 pump row needs on/off of active set, but pumpFormFrom is Task 7 | Ruling below |
| 6->7,9 | durationText, signalWord, Stepper/Switch/Segmented | ok (moved into Task 6 at plan time) |
| 6 self | rows link to /settings/pump,safe,guard,wifi before Tasks 7–9 add them | Ruling below |
| 7->8,9 | useBoardSave -> safe range, wifi | ok |
| 8->4 | rangeOf change alters graph band after Task 4 | ok, sequential; Task 8 updates any graph test that pinned old behaviour |
| 3a->5,9 | alarmCountSince, shopContact, route ข10 | exist in 3a (verify at dispatch) |
| 10 | mock + e2e over all | ok |
| 11 | arch tests, bench doc | ok |
Plan-mandated rubric defects: none seen (test bodies elided as "..." are to be written by implementers with real asserts).

Ruling: Task 2 may modify the ข5 stop sheet and unlock screen files to call buzz — the plan mandates the calls, the Files list just omits them — cost if wrong: none.
Ruling: Task 6 reads the cfg_pump raw keys (water_set<N>_on/off for pump_active_set, default set 1) for the ง1 sub-line itself, without pumpFormFrom — Task 7 may later switch it to pumpFormFrom — cost if wrong: small duplication.
Ruling: Task 6 rows to routes not yet built may land on the app's unknown-route fallback until Tasks 7–9 — transient within the branch — cost: none.

## Tasks
Task 1: Ruling: Http gained put (brief omitted http.ts) — saveUserSettings needs PUT — cost: none
Task 1: complete (commits 3d8006c..03f0828, review clean; minors: deviceId '' fallback when no originator, pre-start ts not skipped, no direct Http.put timeout test)
Task 2: note: implementer wrote code before tests (no RED evidence); final suite 524/524 green, typecheck clean
Task 2: review Approved; controller re-graded 2 reviewer minors to must-fix by effect (shared phone keeps another user's display for good; save stale closure under quick taps on the Task 6 display screen) -> fix round 1 sent to implementer (base a1527ff)
Task 2: minor (deferred): no test that Button stops pulsing / Ticker jumps when motion off; matchMedia addListener fallback for old Safari
Task 2: carry-forward: the 'local_only' copy "ใช้ในเครื่องนี้แล้ว แต่ยังบันทึกลงบัญชีไม่ได้ ลองอีกครั้งภายหลัง" is not rendered yet — Task 6 (display screen) must render it verbatim
Task 2: fix round 1/5 (3 addressed, 0 open — user-scoped display cache, save merges via ref, vibration test race; commits a1527ff..c3ed0f5)
Task 2: complete (commits 03f0828..c3ed0f5, review clean after 1 round; full suite on c3ed0f5 still running at hand-off — Task 3's full run covers it)
Task 2: minor (deferred): cache not cleared if a session ends without onLogout (next user's settings replace it on arrival)
Task 2: full suite on c3ed0f5 confirmed: 34 files / 527 passed
Task 3: review Needs fixes — 1 Important (plan-mandated): bucketEnergyWh max-min on an in-bucket counter reset gives the old counter (e.g. 1000,0,1300 -> 1300 Wh); meter swap to a higher counter billed as a jump.
Task 3: Ruling: bucketEnergyWh(prevMax, min, max, bucketMs): number | null — prevMax known & min>=prevMax -> max-prevMax; prevMax known & max<prevMax -> max-min (all points after the reset, since pre-reset points are >= prevMax); prevMax known & min<prevMax<=max -> null (reset inside the bucket, cannot be split); prevMax null -> max-min; any result above the meter's physical ceiling (PZEM 23 kW x bucket hours) -> null; never negative. energyBars maps null to a missing bar. — spec 4 "text must match reality": a wrong 1300 Wh bar is worse than a missing one — cost if wrong: one missing bar around a reset.
Task 3: carry to Task 4: energyBars matches buckets by exact ts, so the screen must call aggHistory with the same start it passes to energyBars (Task 1 snaps ts to startTs + k*interval).
Task 3: minor (deferred): a bucket both high and low reports only high; find-in-loop O(n*m); no tests for MIN-only/MAX-only meter, mixed null totals, 1% boundary
Task 3: fix round 1/5 (1 addressed, 0 open — energy reset/swap -> null bar; commits 68a9a59..6ed9a4b)
Task 3: complete (commits c3ed0f5..6ed9a4b, review clean after 1 round; suite 544/544)
Task 4: review Needs fixes — Important: 7d "เทียบ 7 วัน ก่อน" compares a partial window (6 days + today) with 7 full days.
Task 4: Ruling: previous window = the same length immediately before: [start - (end - start), start] — brief says "ช่วงก่อนหน้าที่ยาวเท่ากัน" — cost: none.
Task 4: Ruling (controller re-grade of a ⚠️ to must-fix): power 6h/24h energy window starts on the whole hour (floor(now - span) to the hour) so hourly bars read "14:00" like barLabel's spec, not "15:12" — the brief's barLabel example is "14:00" — cost: the first bar covers up to 59 extra minutes.
Task 4: minor (deferred): rangeSet false still says "ปกติตลอด"/"ออกนอกช่วง" against the default range; most/least hidden with <2 bars (unrequested); leading gap undrawn; no 7d span-day-prefix test; no stats-ignore-gap test; tabs lack arrow keys; DAY duplicated in WaterGraph/PowerGraph; useCurrentPond picked lost on remount; reset-nulled bar lowers the total silently
Task 4: fix round 1/5 (3 addressed, 0 open — equal previous window, hourly bars on the hour, DAY/HOUR moved; commits e00a095..e836802)
Task 4: complete (commits 6ed9a4b..e836802, review clean after 1 round; suite 563/563)
Task 4: minor (deferred): last partial bar of the current window vs a full one in the previous gives a slight "less" bias; label says 24 ชม. while the window is up to 24 h 59 min
Task 5: Ruling: keep the added "ดูรายละเอียด" link on warn/info cards (ค4 is otherwise unreachable for them) and "ไม่มีเรื่องใน 30 วันล่าสุด" for an empty history — the plan leaves both open — cost: copy the user may reword.
Task 5: note: implementer wrote code before tests; substituted a mutation check (removed not_found handling -> tests failed).
Task 5: review Needs fixes — Important: ค4 dry-run unlock button not gated like 3a (shown in wait / before snapshot / offline / after the lock cleared).
Task 5: controller re-grade to must-fix: failed clearedAlarms shows "ไม่มีเรื่องใน 30 วันล่าสุด" (3a lesson: load errors never shown as empty).
Task 5: Ruling: ค4 keeps an ack button for a CRITICAL non-dry-run alarm — ค3 bad cards lead to ค4 via "ดูวิธีแก้", so ค4 is where it can be acknowledged — cost: none.
Task 5: minor (deferred): ค4 uses useAlerts (history queries) instead of active only; Date.now() in render; no test that a fresh tap after a failed ack sends again; possible double role="alert" on ค4
Task 5: fix round 1/5 (2 addressed, 0 open — unlock gating, history error; commits 66ca20d..3480a08)
Task 5: complete (commits e836802..3480a08, review clean after 1 round; suite 602/602)
Task 5: minor (deferred): offline note on ค4 unlock reads "…บันทึกไม่ได้" (save wording on an unlock); history error hides ponds that did load; no retry-click test
Task 6: Ruling: shop group with only a phone shows the name 'ร้านที่ติดตั้ง' — plan silent — cost: copy
Task 6: review Needs fixes — Important: safe-range row says "ยังไม่ได้ค่าจากบอร์ด" whenever a range rule is missing (every factory board).
Task 6: Ruling: the row always shows the gauge range; "ยังไม่ได้ค่าจากบอร์ด" only when the board's values have not arrived (no data / no alarm_rules attribute); when either range is unset, append " · ยังไม่ได้ตั้ง" — matches the gauge's own "ยังไม่ได้ตั้ง" label — cost: copy.
Task 6: controller re-grade to must-fix: UnitPriceSheet draft taken once at mount can save the default 5 baht over the user's real price if settings were still loading.
Task 6: minor (deferred): passwordPolicy failure silently -> 6; Escape/backdrop can close a sheet mid-save; Stepper value only as data-value; error/loading paths without BottomNav; dense Row conditional
Task 6: fix round 1/5 (2 addressed, 0 open — range row, price sheet follows saved price; commits 5041f83..0652569)
Task 6: complete (commits 3480a08..0652569, review clean after 1 round; suite 644/644)
Task 6: minor (deferred): alarm_rules present but no telemetry shows the default range instead of the missing text
Task 7: Ruling: ง1 pump row keeps reading raw keys (not pumpFormFrom) — the row only needs the active set's on/off — cost: none
Task 7: complete (commits 0652569..f243a37, review clean; suite 689/689)
Task 7: minor (deferred): stepper ends hard-coded 5/86400 in the screen; one valid wash key drops wash from the form; controls not visibly disabled while saving; no RED for pumpForm/useBoardSave unit tests; no test that a cfg_pump push after save replaces the base
Ruling (Task 8 dispatch): alarms.rules.set codes not in the plan: value_out_of_range -> same entry as the Task 7 'แอปส่งค่าที่บอร์ดไม่รับ แจ้งช่าง' (call_shop; the app's limits should prevent it), out_of_memory -> same as unavailable (retry_later) — device-api.md line 130 lists them — cost: copy
Task 8: Ruling: turning the alert switch on also creates a missing range rule with the range on screen — otherwise the switch says on while temperature never alerts on a factory board — cost: one extra rule on the board.
Task 8: Ruling: pH stepper names read "ลดค่า pH ต่ำสุด" (Stepper's ลด<label> pattern) — cost: none.
Task 8: review Needs fixes — Important: after a partial save, a fresh alarm_rules attribute resets shownAlert, so the unsaved pH rule can no longer be saved.
Task 8: Ruling: decide per rule with no baseline: send a kind when its range changed, or its existing rule's enabled != form.alert, or it has no rule and form.alert is true — also fixes the reviewer minor (turning alerts off created a pointless disabled rule, wasting slots toward rules_full), re-graded to must-fix — cost: none.
Task 8: minor (deferred): reply without rule falls back to the sent id-less rule; a create ending in no_reply can be duplicated by the user's retry (note for bench); invalid preferred rule does not fall through
Task 8: Ruling: mixed enabled flags (one rule on, one off) start with Save enabled — the single switch shows on and saving makes the board match it; a factory board (pH off, no temp) starts clean — cost: none
Task 8: fix round 1/5 (2 addressed, 0 open — per-rule decision; commits dd8d1a6..b82e191)
Task 8: complete (commits f243a37..b82e191, review clean after 1 round; suite 722/722)
Task 8: minor (deferred): a board with pH enabled and no temp rule opens with Save enabled (would create a default temp rule), untested
Ruling (Task 9 dispatch): Wi-Fi connect/forget go through useBoardSave but never show the generic "บันทึกแล้ว บอร์ดใช้ค่าใหม่แล้ว" toast — connect shows the wifiSwitchState card, forget shows "ลบ <ssid> ออกจากบอร์ดแล้ว" — the generic text would be false for a staged connect — cost: copy.
Task 9: Ruling: accept the added copy (เลือก Wi-Fi, กำลังค้นหา…, ไม่ได้ต่อ Wi-Fi, empty-scan note) and h2 card headings for axe heading order — plan silent — cost: copy.
Task 9: review Approved; controller re-graded to must-fix by effect: (1) choosing the network already in use gives a false "joined" on a routine refresh (Review Focus 5); (2) sentAt is the phone clock compared with ThingsBoard timestamps — a slow phone can count pre-request data as new; (3) a stale scan choice can send a network not in the list; (4) the forget sheet's delete ignores offline.
Task 9: Ruling: sentAt = the newest server timestamp the screen holds at send time (max of the wifi attribute ts and active ts), so the comparison never mixes the phone clock with server time; the in-use network is left out of the scan choices — cost: none.
Task 9: minor (deferred): result card lost when leaving the screen mid-switch; 5-min unknown card only domain-tested; no test that the password is never stored
Task 9: fix round 1/5 (4 addressed, 0 open — in-use network hidden, server-time sentAt, stale choice dropped, forget offline; commits 4bf9dcf..16fb646)
Task 9: complete (commits b82e191..16fb646, review clean after 1 round; suite 774/774)
Task 9: minor (deferred): a dropped choice reappears if a later scan lists it again; an unrelated wifi attribute rewrite after the send counts as a report
Ruling (Task 10 dispatch): app bugs that e2e finds are fixed test-first (failing unit test in the owning module first), each listed in the report; anything beyond a small fix is reported, not patched — the plan's Task 10 step 1 says to fix test-first — cost: none.
Task 10: review Needs fixes — spec: B10 skips graph/guard/display screens and display/password saves; Important: layout routes never assert real content; S4/S5 default 30 s timeout (likely flake source).
Task 10: controller re-grade to must-fix: `.nb{overflow-wrap:anywhere}` is global and can split Thai phrases mid-word (the 2026-11-30 bench issue) — scope it to the e-mail element only; S5's last assertion is vacuous — prove the old password is refused.
Task 10: minor (deferred): storageState origins check trivially empty; mock alarms.ack answers acked for any id
Task 10: fix round 1/5 (a9e4354, 5ce6878) — B10 covers every new screen + display/password saves; layout ROUTES assert own content and no load error; S4/S5 60 s; `.mail` scoped overflow-wrap, `.nb` reverted; S5 proves old password refused — re-review: all addressed, no new breakage.
Task 10: minor (deferred): guardWifi.test.tsx "while the board restarts every button is disabled" failed in 2 of 4 full unit runs under load (passes alone, 22–66 s file) — timing flake to look at in final review; S5 once failed after a failed S4 in one file run, cause unknown.
Task 10: complete (commits 16fb646..5ce6878, review clean after fix round 1)
Task 11: review Approved (spec ✅). ⚠️ doc UI labels: controller checked — ตั้งค่า rows / DisplayScreen / UnitPriceSheet exist; reduced motion is covered by bench.spec B8.
Task 11: controller re-grade to final fix wave (the user runs this doc by hand; a wrong wait makes him report a false fail): bench-test-frontend-3b.md:51 invented "รีสตาร์ตราว 20–60 วินาที" → use device-api §7.3 limits (30 s Wi‑Fi up, 180 s TB confirm, then rollback) and tell C7 step 3 to wait up to ~3 min; :53 check the "theme tested in Edge" claim against the e2e and reword if dark theme is not covered; :46 alarm id range 1..65535 is the rule-id range — verify or drop.
Task 11: minor (deferred): arch rpc regex misses a destructured `rpc(` call; only screens/settings is guarded (per brief).
Task 11: complete (commits 5ce6878..500c8a1, review clean; 3 doc fixes carried to the final fix wave)
Final review (Opus, 3d8006c..500c8a1): With fixes. Findings: 1 Critical, 3 Important, 9 Minor.
- Critical: the alerts empty state says "ทุกบ่อปกติดี" while a pond is offline (plan-mandated).
- Important: a pump save overwrites the stored wash_auto_start (plan-mandated).
- Important: settings write to an implicitly chosen pond.
- Important: a display save can overwrite the account copy with defaults.
Final: controller re-grade to the fix wave. These minors move in:
- minor 5: a temp rule is made on pt100 while the gauge reads water_temp_c, so the switch says on and the rule never fires (false safety);
- minor 6: overwrites a technician's delay_sec (sends over a stored value);
- minor 7: the detail says "back to normal" for an unknown id;
- minor 10: power total and comparison are skewed by nulls;
- minor 13: out-of-range copy;
- also: T5 unlock "สั่งไม่ได้", the guardWifi timeout, and all bench-doc items.
Ruling (final): per-pond settings routes carry the device (/settings/:deviceId/pump|safe|guard|wifi); the settings home gets PondSwitch; old paths redirect to /settings. Why: clearest fix for writing to the wrong pond. Cost if wrong: route churn the user may want shaped differently in 3c.
Ruling (final): display settings never PUT until the server copy has loaded (local_only before that); then PUT the server copy merged with the patch, serialised. Why: avoids relying on TB dotted-path PUT semantics. Cost if wrong: a change made by a user who was offline at login stays phone-only until the next save.
Ruling (final): the pump timer sends the stored wash_auto_start unchanged; the auto-start switch controls water_auto_start only. Why: plan :477 tied them together, which silently changes a board value nobody chose. Cost if wrong: the owner wants one switch for both; add a separate wash switch later.
Ruling (final): the alerts empty state says "ทุกบ่อปกติดี" only when every pond is online, fresh and loaded; otherwise "ไม่มีเรื่องค้าง แต่ยังไม่รู้สถานะบางบ่อ". Why: plan :363 copy gave a false safe. Cost if wrong: a copy tweak.
Final: minor (deferred):
- one failed pond alarm query blanks the whole alerts tab (fails closed);
- every screen polls every pond via BottomNav (revisit for shop accounts in 3c);
- the ledger minors the reviewer triaged as "stay deferred".
Final: fix wave 500c8a1..e88a7be (6 commits) — re-review (Opus): all 20 items addressed, deviations acceptable, no new Critical/Important.
Ruling (final residual): fix here, test-first, after the verification run: PumpScreen.tsx:190 "ตั้งเวลาปั๊มน้ำ" link must carry the deviceId (last link outside item 3); useDisplay cancels an in-flight user-settings refetch before each PUT; AlertDetail "ไม่พบ…" screen drops the green ok check — all small and on the safety/wrong-pond theme — cost: none.
Final: minor (deferred): local_only note stays while the value reverts; running-hour gap note in first seconds of an hour; out-of-range note uses wifioff icon; PondSwitch pushes history entries; duplicate "S1c" test ids.
Final: residual fixes 04dc395 (PumpScreen timer link carries deviceId; unknown alert detail drops the green ok look; useDisplay cancels an in-flight refetch before each PUT) — 3 tests RED→GREEN, unit 805/805, typecheck + build pass.
Ruling (final): B6 e2e flake was Chromium resending a POST after a 408 on a reused keep-alive connection (two pump.start 1.0 s apart, message at 2.0 s; no resend code in the app). pump.start/stop are idempotent on the board (device-api.md:232), so the test allows ≤2 starts for the 408 case only (50d28b2) — cost if wrong: a real double-send bug in the 408 path would be masked; on the real TB a 408 comes at 15 s and the resend is still in flight when the app gives up at 20 s, so a start can reach the board after "ยังไม่ได้ทำ" — worth a bench note in 3c.
Final: e2e full runs keep losing Vite mid-run (ERR_CONNECTION_REFUSED, the known Windows 0xC0000409 crash) under heavy load.
