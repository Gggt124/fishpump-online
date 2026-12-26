# Reduce Duplicate Icons Across `/graph` and High/Medium Audit Findings

Date: 2026-12-20
Status: Approved & Implemented
Scope: `frontend-app/` only (`Widget.tsx`, `/graph`, plus 4 High + 7 Medium items from icon redundancy audit; Low items deferred).

## Goal

Reduce visual icon repetition and conflicting icon cues (e.g. green `!` above green `✓`) while preserving:
- `icon + word + colour` on every state (`StatusWord`, `StatusChip`, alert rows).
- Distinct per-device icons (`pump`, `cool`, `wash`) in run summaries and timeline lanes.
- Existing Solar icon set (`src/ui/icons.gen.ts`) — zero new icons added.

## Shared Primitive Change

- `frontend-app/src/ui/Widget.tsx`: Make `icon?: IconName` and `tone?: Tone` optional (default `tone = 'blue'`), matching `Card.tsx`. Callers that pass `icon` are unaffected; `.f .wh` is flex with `gap: .4375rem` and no fixed left inset.

## Screen Changes

### 1. `/graph` (Desktop & Mobile — Approach A)
- `GraphScreen.tsx`:
  - Desktop `temp`/`pH` KPI row: omit `icon` on all 4 cards (`ต่ำสุด`, `เฉลี่ย`, `สูงสุด`, `ออกนอกช่วงปกติ`). Keep `StatusWord` inside each card.
  - Desktop `power` KPI row: omit `icon` on `ใช้ไฟรวม` (duplicates active `ไฟฟ้า` tab). Keep `pump` and `cool` icons.
  - Main chart header (desktop & mobile): omit `meta.icon` (duplicates active `Segmented` tab).
  - `ช่วงที่ออกนอกปกติ` card header (desktop & mobile): omit `icon="warn"`.
- `GraphViews.tsx`:
  - `OutOfRangeContent`: omit repeated `temp`/`ph` `<Icon>` from each event row (single `StatusWord level="warn"` above carries status).
- Unchanged: `Segmented` tab icons, `เครื่องทำงานช่วงนี้` (`timer` + `pump`/`cool`/`wash`), `รายละเอียดมิเตอร์` (`wallet`), `lc-runs` lanes, `/graph/full` header icon.

### 2. High Audit Items (4)
1. `PondDesk.tsx` (`ChartWidget`): omit `meta.icon` from `.ghd-head` beside metric `Segmented`.
2. `StartScreen.tsx` (Step 1): hide `.onb-ico` when `linked === true` (`StatusHero level="ok"` already displays `ok`).
3. `StartScreen.tsx` (Step 2): hide `.onb-ico` when `!linked` (`Empty icon="tg"` already displays `tg`; also removes latent `style="duo" tone="off"`).
4. `ShopPondsScreen.tsx` (`AttentionPanel`): omit `icon` from `ต้องดูตอนนี้ · N` header (prevents duplicating `ok` when 0, or showing hardcoded red `bad` over `warn`/`info` items).

### 3. Medium Audit Items (7)
5. `PondDesk.tsx` (`OtherDevices`): omit `icon="cool"` from mixed-device header `อุปกรณ์อื่น`.
6. `PondScreen.parts.tsx` (`PumpCard`): hide `lock` icon in `.pword` when `view.dryRunLocked` is true (`PumpButton state="locked"` sits beside it with `lock`).
7. `GuardScreen.tsx`: remove color-changing `guard` icon beside `StatusWord` so `StatusWord` is the single status indicator.
8. `WifiScreen.tsx`: keep `wifi`/`cloudx` only on current-network card; change `ค้นหา Wi‑Fi` button icon to `search`; omit `wifi` from saved profile rows and scan result rows.
9. `ShopPondsScreen.tsx` (`RecentEventsPanel`): omit `icon="clock"` from `เหตุการณ์ล่าสุด · ทุกบ่อ` header.
10. `ShopPondScreen.tsx` (`devicesList`): omit `icon="pump"` from mixed-device header `อุปกรณ์`.
11. `shopChrome.tsx`: change `การแจ้งเตือนของฉัน` sidebar item icon from `bell` to `tune` so it does not duplicate `แจ้งเตือน` (`bell`).

## Verification

Run `frontend-app/` Fast Gate:
- `npm run typecheck`
- `npm run lint`
- `npm run guard`
- Targeted Vitest on touched screens & `lists.test.tsx`
- `npm run build` + `npm run size`
