# F Phase 2 (กราฟ · กราฟเต็ม · แถบเครื่องทำงาน · ค่าไฟ 30 วัน) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking progress.

**Goal:** Move `/graph` and `/graph/full` to F design with `?k=temp|ph|power&r=24h|7d|30d`, upgrade `PondDesk` chart widget with value/range pickers, add `domain/energy.ts` (today & month-to-date kWh + power comparison), show machine runs for 24h/7d/30d, read voltage band from `alarm_rules`, add row collapse to `LineChart`, and seed 30-day data in `mock-tb` `simulate` mode.

**Architecture:** Extract pure math into `domain/energy.ts`, `domain/history.ts` (`24h | 7d | 30d`), `domain/runs.ts` (`dailyRunHours`), and `domain/rules.ts` (`findVoltageRange`), then share one TanStack Query hook (`pond/useGraphData.ts`) across `PondDesk`, phone/desk `/graph`, and lazy-loaded `/graph/full`, keeping `ui/` pure and compliant with `src/arch.test.ts`.

**Tech Stack:** React 19, TypeScript, React Router, TanStack Query v5, custom F SVG charts (`LineChart`, `BarChart`), Vitest + Testing Library, Playwright + custom `mock-tb` server.

**Spec Reference:** [2026-12-13-f-phase2-graph-design.md](../specs/2026-12-13-f-phase2-graph-design.md)

**Repo Guardrails:**
- Stay on branch `feature/frontend-app-3a`. **Do NOT push, merge, or open a PR.**
- Never commit forbidden files (`firmware/.vscode/settings.json`, `docs/bench-test-alarms.md`, `.claude/`, `.superpowers/`, `design/`, `frontend-app/e2e/zz-shots.spec.ts`, `docs/superpowers/handoff-2026-12-12-f-phase1.md`, `dist/`). Always `git add` explicit files.
- Never write `'power.reset_energy'` or other dangerous RPC strings literally in `frontend-app/src/` (`arch.test.ts` forbids it).
- `src/ui/` must NEVER import from `@/tb`, `@/pond`, `@/alerts`, `@/settings` (except `useDisplay`), `@/shop`, `@/notify`, or `@/app` (except `useLayout`), and no hex colors `#...` in `ui/` or `screens/`.

---

### Task 1: Domain History Ranges (`24h | 7d | 30d`), Runs Daily Hours, and Voltage Rule Helper

**Files:**
- Modify: `frontend-app/src/domain/history.ts`
- Modify: `frontend-app/src/domain/runs.ts`
- Modify: `frontend-app/src/domain/rules.ts`
- Modify: `frontend-app/src/domain/history.test.ts`
- Modify: `frontend-app/src/domain/runs.test.ts`
- Modify: `frontend-app/src/domain/rules.test.ts`

- [ ] **Step 1: Inspect existing domain test files (`history.test.ts`, `runs.test.ts`, `rules.test.ts`)**
  Read each file to confirm existing test setup and assertions before editing.

- [ ] **Step 2: Write failing tests first (TDD)**
  - In `history.test.ts`: test `RANGES['24h']` (bucket 5 min, gap 15 min), `RANGES['7d']` (bucket 1 hr, gap 3 hr), `RANGES['30d']` (bucket 1 day, gap 2 days) and `rangeWindow('30d', now)`.
  - In `runs.test.ts`: test `dailyRunHours(avgBuckets, days, now)` converting `AVG` fractions (`0..1`) into hours per day (`0..24`, capped on current partial day using elapsed hours since local midnight, returning `null` for days with zero samples).
  - In `rules.test.ts`: test `findVoltageRange(rules)` preferring enabled `pump_voltage_v` or `chiller_voltage_v` rule (`outside`), falling back to disabled rule or `[200, 245]` when none exists.

- [ ] **Step 3: Run focused tests to confirm failure**
  Run `npm test -- src/domain/history.test.ts src/domain/runs.test.ts src/domain/rules.test.ts` inside `frontend-app/` (`BypassSandbox: true` if Windows sandbox hits `EPERM`).

- [ ] **Step 4: Implement `history.ts`, `runs.ts`, `rules.ts`**
  - `history.ts`: update `RangeId = '24h' | '7d' | '30d'` and `RANGES`:
    ```ts
    export type RangeId = '24h' | '7d' | '30d'
    export const RANGES: Record<RangeId, { label: string; windowMs: number; bucketMs: number; gapMs: number; energyBucketMs: number }> = {
      '24h': { label: '24 ชม.', windowMs: 24 * HOUR, bucketMs: 5 * 60_000, gapMs: 15 * 60_000, energyBucketMs: HOUR },
      '7d': { label: '7 วัน', windowMs: 7 * DAY, bucketMs: HOUR, gapMs: 3 * HOUR, energyBucketMs: DAY },
      '30d': { label: '30 วัน', windowMs: 30 * DAY, bucketMs: DAY, gapMs: 2 * DAY, energyBucketMs: DAY },
    }
    ```
  - `runs.ts`: add `DailyRunHours` interface and `dailyRunHours({ pump, chiller, wash }, startMs, endMs, now)` aligning days to local midnight or bucket boundaries cleanly and clamping hours to `0..elapsedHours(dayStart, now)`.
  - `rules.ts`: add `DEFAULT_VOLTAGE_RANGE: Range = [200, 245]` and `findVoltageRange(rules: AlarmRule[]): Range`.

- [ ] **Step 5: Run tests & commit**
  Run `npm test -- src/domain/history.test.ts src/domain/runs.test.ts src/domain/rules.test.ts src/arch.test.ts`.
  Commit: `git add frontend-app/src/domain/history.ts frontend-app/src/domain/runs.ts frontend-app/src/domain/rules.ts frontend-app/src/domain/history.test.ts frontend-app/src/domain/runs.test.ts frontend-app/src/domain/rules.test.ts && git commit -m "feat(domain): support 30d history range, daily run hours, and voltage rule lookup"`.

---

### Task 2: Dedicated Energy Domain (`src/domain/energy.ts`) for Today, Month-to-Date & Power Graph

**Files:**
- Create: `frontend-app/src/domain/energy.ts`
- Create: `frontend-app/src/domain/energy.test.ts`
- Modify: `frontend-app/src/domain/history.ts` (re-export energy types/functions cleanly or import from `energy.ts`)
- Modify: `frontend-app/src/ui/BarChart.tsx` (update import if needed; `EnergyBar` remains compatible)

- [ ] **Step 1: Write failing tests in `frontend-app/src/domain/energy.test.ts`**
  Cover:
  1. `todayEnergy(minBuckets, maxBuckets, opts)`: calculates `(max - min) / 1000` for today's local day, handles meter reset (`max < min` or `partial` flag on `pumpMeterFault`/`chillerMeterFault`), never returns negative kWh.
  2. `monthToDateEnergy(minBuckets, maxBuckets, opts)`: sums daily `(max - min)` across all days from local 1st of month through today; handles missing middle day or single fault meter with `partial: true`, and returns `null` if no meter has any reading.
  3. `energyBars(...)` / `rangeEnergySummary(...)`: generates 24 hourly bars for `24h`, 7 daily bars for `7d`, 30 daily bars for `30d`, computes pump/chiller kWh split, estimated baht (`costBaht`), and `compareText(nowKwh, prevKwh)` (with `incompleteBefore` flag when prior window has zero readings).
  4. `barLabel(ts, bucketMs, rangeId)`: clock time for `24h`, Thai day name (`อา.–ส.`) for `7d`, `d/M` numeric date (e.g., `1/12`, `14/12`) for `30d`.

- [ ] **Step 2: Run test to verify it fails**
  Run `npm test -- src/domain/energy.test.ts`.

- [ ] **Step 3: Implement `frontend-app/src/domain/energy.ts` and re-export from `history.ts`**
  - Move `EnergyBar`, `bucketEnergyWh`, `energyBars`, `totalKwh`, `costBaht`, `compareText`, `barLabel` cleanly into `energy.ts`, adding `startOfLocalDay(ts)`, `startOfLocalMonth(ts)`, `todayEnergy(...)`, and `monthToDateEnergy(...)`.
  - Keep re-exports in `history.ts` for existing callers (`usePower.ts`, `BarChart.tsx`, `devUi.sections.tsx`) or migrate `BarChart.tsx` & `usePower.ts` directly to `@/domain/energy`.
  - Note: in `energy.ts`, clamp any anomalous `max - min < 0` to `0` (or sum monotonic segments if multiple points exist), never fabricating `0` when all meters are missing (`null`).

- [ ] **Step 4: Run tests & commit**
  Run `npm test -- src/domain/energy.test.ts src/domain/history.test.ts src/arch.test.ts`.
  Commit: `git add frontend-app/src/domain/energy.ts frontend-app/src/domain/energy.test.ts frontend-app/src/domain/history.ts && git commit -m "feat(domain): add energy module for today, month-to-date, and 30d power math"`.

---

### Task 3: Chart Primitives (`LineChart` Collapsible Value Table & `BarChart` 24h/7d/30d Polish)

**Files:**
- Modify: `frontend-app/src/ui/LineChart.tsx`
- Modify: `frontend-app/src/ui/BarChart.tsx`
- Modify: `frontend-app/src/styles/f/chart.css`
- Modify: `frontend-app/src/ui/charts.test.tsx`

- [ ] **Step 1: Read remaining lines (`1-60`) of `frontend-app/src/ui/LineChart.tsx` & inspect `ui/charts.test.tsx` around `LineChart` / `BarChart` tests**

- [ ] **Step 2: Write failing tests in `frontend-app/src/ui/charts.test.tsx`**
  - `LineChart` with `25` points shows at most `12` rows initially inside `<details className="lc-tbl">` and displays a button `ดูทั้งหมด (25 แถว)`; clicking it expands all `25` rows and toggles to `ย่อตาราง`.
  - `LineChart` with `table={false}` omits `<details className="lc-tbl">`.
  - `BarChart` with `30` bars renders all 30 columns cleanly without crashing, with sparse X-axis labels (`0, 6, 12, 18` style or every 5th day so labels remain readable).

- [ ] **Step 3: Run `charts.test.tsx` to verify failure**
  Run `npm test -- src/ui/charts.test.tsx`.

- [ ] **Step 4: Update `LineChart.tsx`, `BarChart.tsx`, `chart.css`**
  - `LineChart.tsx`:
    - Add `table?: boolean` prop (default `true`).
    - When `table !== false`, limit rendered rows in `<tbody>` to `showAll ? pts : pts.slice(0, 12)` (keeping newest-first or chronological consistently with existing order; note button `"ดูทั้งหมด (${pts.length} แถว)"` / `"ย่อตาราง"`).
    - Keep `band`, `runs`, hover/touch scrubber, gaps intact.
  - `BarChart.tsx`:
    - When `bars.length > 12`, thin X-axis labels (e.g. show every `step` label + last index cleanly so 24 hourly and 30 daily labels never overlap).
    - Also allow formatting timestamps cleanly (`stampText` / `barLabel`).
  - `chart.css`: add compact styling for `.lc-more` button inside `.lc-tbl` using CSS tokens only (no hex!).

- [ ] **Step 5: Run tests & commit**
  Run `npm test -- src/ui/charts.test.tsx src/arch.test.ts`.
  Commit: `git add frontend-app/src/ui/LineChart.tsx frontend-app/src/ui/BarChart.tsx frontend-app/src/styles/f/chart.css frontend-app/src/ui/charts.test.tsx && git commit -m "feat(ui): collapse LineChart table beyond 12 rows and polish BarChart 24h/30d labels"`.

---

### Task 4: Shared `useGraphData` Hook & `PowerScreen` Monthly kWh + Voltage Rule

**Files:**
- Modify: `frontend-app/src/app/queryKeys.ts`
- Create: `frontend-app/src/pond/useGraphData.ts`
- Create: `frontend-app/src/pond/useGraphData.test.ts`
- Modify: `frontend-app/src/pond/usePower.ts`
- Modify: `frontend-app/src/screens/pond/PowerScreen.tsx`
- Modify: `frontend-app/src/screens/pond/power.test.tsx`

- [ ] **Step 1: Write failing tests**
  - In `src/pond/useGraphData.test.ts`: test `temp` (`24h` / `7d` / `30d`), `ph`, and `power` queries:
    - `24h` fetches `AVG/MIN/MAX` water series with `5 min` bucket + `agg=NONE` raw runs (`relay1_on`, `cooling_on`, `wash_phase`).
    - `7d` / `30d` fetches `1h` / `1d` water series + `DAY` `agg=AVG` runs (`relay1_on`, `cooling_on`, `wash_running`) -> `dailyRuns`.
    - `power` fetches `2 * windowMs` of `pump_energy_wh` & `chiller_energy_wh` (`MIN` & `MAX`) + bars + split + compareText + unitPrice cost.
  - In `src/screens/pond/power.test.tsx`: test that `"เดือนนี้ถึงวันนี้"` renders total monthly kWh & cost, and `"ช่วงที่บอร์ดเตือน"` reads custom rule e.g. `195–240 V` from `alarm_rules` (defaulting to `200–245 V` when absent).

- [ ] **Step 2: Run tests to verify failure**
  Run `npm test -- src/pond/useGraphData.test.ts src/screens/pond/power.test.tsx`.

- [ ] **Step 3: Implement `queryKeys.ts`, `useGraphData.ts`, `usePower.ts`, `PowerScreen.tsx`**
  - `queryKeys.ts`: update/add keys if needed (`runsDaily`, `monthEnergy`).
  - `useGraphData.ts`: single hook supporting `'temp' | 'ph' | 'power'` × `'24h' | '7d' | '30d'`, taking `(pondId, kind, range, opts: { tempKey, band, unitPrice, now, enabled })` so `PondDesk`, `/graph`, and `/graph/full` share the same warm query cache.
  - `usePower.ts`: add `monthKwh` / `monthPartial` via daily `MIN`/`MAX` query over `startOfLocalMonth(now) .. now`.
  - `PowerScreen.tsx`: display `"เดือนนี้ถึงวันนี้"` row under `"ค่าไฟโดยประมาณ"` (`kWh` + `ประมาณ X บาท`) and replace `VOLT_LO / VOLT_HI` constants with `findVoltageRange(rulesFrom(live.snapshot.client.alarm_rules?.value) ?? [])`.

- [ ] **Step 4: Run tests & commit**
  Run `npm test -- src/pond/useGraphData.test.ts src/screens/pond/power.test.tsx src/arch.test.ts`.
  Commit: `git add frontend-app/src/app/queryKeys.ts frontend-app/src/pond/useGraphData.ts frontend-app/src/pond/useGraphData.test.ts frontend-app/src/pond/usePower.ts frontend-app/src/screens/pond/PowerScreen.tsx frontend-app/src/screens/pond/power.test.tsx && git commit -m "feat(pond): add shared useGraphData hook, monthly kWh, and voltage rule on PowerScreen"`.

---

### Task 5: Desktop Overview (`PondDesk`) Interactive Chart Pickers

**Files:**
- Modify: `frontend-app/src/screens/pond/PondDesk.tsx`
- Modify: `frontend-app/src/screens/pond/pondDesk.test.tsx`
- Modify: `frontend-app/src/styles/f/pond.css`

- [ ] **Step 1: Write failing tests in `pondDesk.test.tsx`**
  Cover:
  1. Overview graph widget shows `Segmented` pickers for `อุณหภูมิ / pH / ไฟฟ้า` and `24 ชม. / 7 วัน / 30 วัน`, plus link `เปิดแบบเต็ม`.
  2. Switching value to `pH` fetches `water_ph` and updates link to `/graph?k=ph&r=24h`.
  3. Switching value to `ไฟฟ้า` and range to `7 วัน` renders `BarChart` summary and updates link to `/graph?k=power&r=7d`.

- [ ] **Step 2: Run `pondDesk.test.tsx` to verify failure**
  Run `npm test -- src/screens/pond/pondDesk.test.tsx`.

- [ ] **Step 3: Implement `ChartWidget` in `PondDesk.tsx` & styles in `pond.css`**
  - Replace static `TempLine` in `PondDesk.tsx` with `ChartWidget`:
    - Header with title (`อุณหภูมิน้ำ` / `ค่า pH` / `ไฟฟ้า`), `Segmented` (`อุณหภูมิ` / `pH` / `ไฟฟ้า`), `Segmented` (`sm`, `24 ชม.` / `7 วัน` / `30 วัน`), and `เปิดแบบเต็ม` link to `/graph?k=${kind}&r=${range}`.
    - Uses `useGraphData(pondId, kind, range, ...)` — renders `LineChart` (`table={false}`) for `temp` / `ph` (showing 24h `runs` under the line when `range === '24h'`) and `BarChart` + inline kWh/cost line for `power`.
    - Clean loading skeleton / error retry / empty state matching existing `Widget` behavior.

- [ ] **Step 4: Run tests & commit**
  Run `npm test -- src/screens/pond/pondDesk.test.tsx src/arch.test.ts`.
  Commit: `git add frontend-app/src/screens/pond/PondDesk.tsx frontend-app/src/screens/pond/pondDesk.test.tsx frontend-app/src/styles/f/pond.css && git commit -m "feat(pond): add metric and range pickers to PondDesk overview chart"`.

---

### Task 6: F Customer `/graph` & Lazy `/graph/full` Screens + Routes

**Files:**
- Modify: `frontend-app/src/app/routes.tsx`
- Modify: `frontend-app/src/screens/graph/GraphScreen.tsx`
- Create: `frontend-app/src/screens/graph/GraphFullScreen.tsx`
- Create: `frontend-app/src/screens/graph/GraphViews.tsx` (shared presentational parts between `/graph` and `/graph/full` — kept cohesive, no duplication)
- Remove: `frontend-app/src/screens/graph/WaterGraph.tsx`, `frontend-app/src/screens/graph/PowerGraph.tsx` (once replaced)
- Modify: `frontend-app/src/styles/f/chart.css`
- Modify: `frontend-app/src/screens/graph/graph.test.tsx`

- [ ] **Step 1: Inspect `frontend-app/src/screens/graph/graph.test.tsx` first to understand existing test coverage**

- [ ] **Step 2: Write failing tests in `frontend-app/src/screens/graph/graph.test.tsx`**
  Cover:
  1. `/graph?k=temp&r=24h` renders F `PageFrame` with `Segmented` (`อุณหภูมิ / pH / ไฟฟ้า`) & (`24 ชม. / 7 วัน / 30 วัน`), `LineChart`, min/avg/max summary, out-of-range events, and 24h `"เครื่องทำงานช่วงนี้"`.
  2. Switching to `pH` or `ไฟฟ้า` updates URL query `?k=ph` / `?k=power` and displays respective units/stats/BarChart + cost estimate + comparison.
  3. Switching to `7 วัน` and `30 วัน` updates `?r=7d` / `?r=30d` and shows daily run hours per machine (`ปั๊มน้ำ / ชิลเลอร์ / ล้างกรอง`).
  4. `/graph/power` redirects cleanly to `/graph?k=power`.
  5. `/graph/full?k=temp&r=24h` renders full-screen chart without value table and has close link returning to `/graph?k=temp&r=24h`.
  6. Desktop layout (`width >= 1024`) renders `PageHeader` with metric/range `Segmented` pickers, `Kpi` summary strip, 8-col chart widget, and 4-col runs + events/meter side widgets.
  7. Empty sensor / missing meter data renders `Empty` message and NEVER renders `0.0`, `บาท`, or `kWh`.
  8. Remembering chosen pond (`lastPond()`) and supporting pond switcher (`PondSwitch` or `PondItem` list) on phone/desk cleanly.

- [ ] **Step 3: Run `graph.test.tsx` to verify failure**
  Run `npm test -- src/screens/graph/graph.test.tsx`.

- [ ] **Step 4: Implement `GraphViews.tsx`, `GraphScreen.tsx`, `GraphFullScreen.tsx`, CSS, and `routes.tsx`**
  - `routes.tsx`:
    - Move `/graph` inside `<Route element={<CustomerF theme={theme} />}>`.
    - Add `<Route path="/graph/full" element={<Suspense fallback={...}><GraphFullScreen /></Suspense>} />` using `React.lazy`.
    - Add `<Route path="/graph/power" element={<Navigate to="/graph?k=power" replace />} />`.
  - `GraphScreen.tsx`:
    - Uses `useSearchParams()` reading `k` (`'temp' | 'ph' | 'power'`, default `'temp'`) and `r` (`'24h' | '7d' | '30d'`, remembering per-tab last choice via `sessionStorage` when `?r=` is omitted, with URL param taking precedence).
    - Resolves active pond via `lastPond()` / `choosePond(ponds, lastPond())` + loads snapshot & unit price (`pondSummary` / `tb.snapshot`, `userSettings`) and calls `useGraphData`.
    - Renders phone F layout vs desktop F bento/grid layout using F primitives (`PageFrame`, `Kpi`, `Widget`, `Card`, `Segmented`, `LineChart`, `BarChart`, `Empty`, `Button`, `StatusWord`).
  - `GraphFullScreen.tsx`:
    - Minimal full-screen layout with close button back to `/graph?k=...&r=...`, `Segmented` range picker, and `LineChart` (`table={false}`) or `BarChart`.
  - Remove legacy `WaterGraph.tsx` and `PowerGraph.tsx` cleanly after moving/migrating.

- [ ] **Step 5: Run tests & commit**
  Run `npm test -- src/screens/graph/graph.test.tsx src/arch.test.ts`.
  Commit: `git add -A` (Wait: NEVER `git add -A` due to forbidden untracked files! Explicitly stage only touched `frontend-app/src/` paths) and commit:
  `git commit -m "feat(graph): migrate /graph to F design and add lazy /graph/full"`

---

### Task 7: `mock-tb` 30-Day Interactive Seed, `e2e/graph.spec.ts`, & Full Verification

**Files:**
- Modify: `frontend-app/e2e/mock-tb/server.mjs`
- Modify: `frontend-app/src/test/mockSimulate.test.ts`
- Modify: `frontend-app/e2e/graph.spec.ts`

- [ ] **Step 1: Add 30-day synthetic history + voltage rule seed in `mock-tb/server.mjs` (`if (simulate)`)**
  - Seed default `pond-a` & `pond-b` `dev.history` only when `simulate === true` and `dev.history` is empty (so Playwright `simulate=false` and explicit `/__mock/history` remain 100% deterministic):
    - `pt100_temp_c` & `water_ph`: 31 days of points (dense 5m points for last 48h, hourly points for days 3..31) including a realistic brief out-of-range excursion.
    - `pump_energy_wh` & `chiller_energy_wh`: hourly cumulative Wh increasing over 31 days (matching `182 W` pump / `640 W` chiller behavior so `วันนี้`, `เดือนนี้ถึงวันนี้`, `24h`, `7d`, `30d`, and prior-period comparison all have realistic numbers).
    - `relay1_on`, `cooling_on`, `wash_running`, `wash_phase`: realistic boolean & phase spans over 24h + 30d.
    - Seed voltage rule (`pump_voltage_v`, `outside`, `lo: 200, hi: 245`) in `alarm_rules` if absent in `simulate === true`.

- [ ] **Step 2: Update `mockSimulate.test.ts` and `e2e/graph.spec.ts`**
  - `mockSimulate.test.ts`: verify `startMock({ simulate: true })` serves non-empty 30d aggregated `pt100_temp_c`, `water_ph`, `pump_energy_wh`, `chiller_energy_wh`, `relay1_on` series AND contains a `pump_voltage_v` rule in `alarm_rules`, while `startMock({ simulate: false })` stays unchanged.
  - `e2e/graph.spec.ts`: update tests `G1..G3b` and add coverage for:
    - `?k=temp` / `?k=ph` / `?k=power` + `24 ชม. / 7 วัน / 30 วัน` (including tab reload keeping range/URL).
    - `/graph/power` redirect -> `/graph?k=power`.
    - `/graph/full` opening & closing back to `/graph`.
    - `BARE_BOARD` empty states without `0.0` / `บาท` / `kWh`.
    - Desktop `/graph` & `PondDesk` overview chart pickers (`1280x800`).

- [ ] **Step 3: Check port `18080` before Playwright & run full verification suite**
  1. `Get-NetTCPConnection -LocalPort 18080,5173 -ErrorAction SilentlyContinue` (if user's `dev:mock` is running on 18080, inform/pause Playwright or use different mock port? No — `playwright.config.ts` hardcodes or reads env; check before running `e2e`!).
  2. `npm test` (full Vitest suite, `BypassSandbox: true` if EPERM).
  3. `npm run typecheck`.
  4. `npm run lint`.
  5. `npm run build` (confirm `dist/assets/` chunks include separate lazy `/graph/full` chunk and main entry < 250KB gzip).
  6. `npx playwright test e2e/graph.spec.ts` (and full `playwright test` if ports are free).

- [ ] **Step 4: Commit final task & run Final Review / Summary**
  Stage explicitly and commit: `feat(e2e): add 30d simulate seed data and update graph Playwright specs`.
