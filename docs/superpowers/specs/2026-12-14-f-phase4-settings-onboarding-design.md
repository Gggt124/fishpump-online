# Phase 4 Design Spec — Customer Settings & Onboarding (F Design System)

**Date:** 2026-12-14
**Status:** Draft for user review
**References:**
- [`2026-12-10-f-screens.md`](2026-12-10-f-screens.md) (§5, §5.1, §6.14, §6.15)
- [`2026-12-10-f-system-design.md`](2026-12-10-f-system-design.md) (§4, §5, §6)
- [`2026-12-10-f-frontend-architecture.md`](2026-12-10-f-frontend-architecture.md) (§4, §7, §8, §14 Step 4)
- Canvas boards: `design/canvas/project/F-CustPhone.dc.html`, `design/canvas/project/F-CustDesk.dc.html`
- [`AGENTS.md`](../../../AGENTS.md) — Mandatory Canvas Look Check (`390x844` phone & `1440x900` desk, light & dark)

---

## 1. Goal & Scope

Migrate all customer settings screens (`/settings*`) from `<OldLook>` (legacy CSS `.ph`) into the **F Design System** (`<CustomerF>`), implement the missing Phase 4 customer settings screens, and build the first-time customer onboarding flow (`/start`).

### Included in Phase 4
1. **Customer Settings (`/settings*`) under `<CustomerF>`:**
   - Settings hub & desktop navigation shell (`/settings`)
   - Migrate existing screens to F components & tokens:
     - Safe range (`/settings/:deviceId/safe`)
     - Pump timers (`/settings/:deviceId/pump`)
     - Dry-run guard read-only view (`/settings/:deviceId/guard`)
     - Board Wi-Fi (`/settings/:deviceId/wifi`)
     - App display (`/settings/display`)
     - Change password & unit electricity price (`/settings/password`, `/settings/unit-price` on desktop; `Sheet` on mobile `/settings`)
   - Add new F settings screens:
     - Filter wash timer (`/settings/:deviceId/wash`)
     - Pond people (`/settings/:deviceId/people`)
     - Shop info & assigned technician (`/settings/:deviceId/shop`)
     - User phone number (`/settings/phone`)
2. **First-time Customer Onboarding (`/start`):**
   - 4-step wizard (`เชื่อม Telegram` → `ส่งข้อความทดสอบ` → `ดูช่วงปกติของน้ำ` → `พร้อมแล้ว`)
   - Account-level `fishpump.onboarded_at` persisted in ThingsBoard `/api/user/settings`
   - Automatic post-login / post-activation routing for `role === 'customer'` when not yet onboarded
3. **`mock-tb` & `tb/` / `domain/` support + Backlog tracking:**
   - Extend `tb/`, `domain/`, `settings/` cleanly with no breaking changes to existing phases
   - Add mock endpoints/fixtures in `e2e/mock-tb` (`/notify/ponds/:deviceId/people`, `shop_info` + `tech` attributes, user `phone` save, `onboarded_at` on `customer@e2e.test`, plus `newcustomer@e2e.test` and `/__mock/onboarding` reset for testing `/start`)
   - Record real-server verification items (`192.168.1.51`) in `docs/backlog/after-frontend.md`

### Deferred / Out of Scope
- Shop app migration (`/shop*`, Phase 5)
- Legacy CSS deletion (Phase 6 — `/login*` and `/shop*` still use `<OldLook>`)
- Backend changes to `notify/` or `thingsboard/` on `192.168.1.51` (recorded in `docs/backlog/after-frontend.md`)

---

## 2. Routing & Multi-Layout Architecture (Approach A)

Move `/settings*` and add `/start` inside `<CustomerF theme={theme} />` in `frontend-app/src/app/routes.tsx`.

### 2.1 Route Tree
- `/start`: `StartScreen` wrapped in a clean F shell without `BottomNav` (supports `?step=` or returning from `/settings/:deviceId/safe?from=/start`).
- `/settings`: `SettingsShell` layout route containing:
  - `index` (`SettingsHome`):
    - On **`phone`** (`< 768px`): renders the 3-group settings list (`บัญชี`, `บ่อ · {ชื่อบ่อ}`, `แอป`) + app/board version footer (`แอป x · บอร์ด y`) + `Sheet` for password & unit price + logout `Dialog`.
    - On **`narrow` / `desk`** (`>= 768px`): renders the default first panel (`SafeRangeScreen` using the currently selected pond, matching Canvas `F-CustDesk.dc.html`) inside the right pane of `SettingsLayout`.
  - Child routes (full screen on `phone`; rendered inside `SettingsLayout` right pane on `narrow`/`desk`):
    - `:deviceId/safe` → `SafeRangeScreen`
    - `:deviceId/pump` → `PumpTimerScreen`
    - `:deviceId/wash` → `WashTimerScreen`
    - `:deviceId/guard` → `GuardScreen`
    - `:deviceId/wifi` → `WifiScreen`
    - `:deviceId/people` → `PeopleScreen`
    - `:deviceId/shop` → `ShopInfoScreen`
    - `phone` → `PhoneScreen`
    - `display` → `DisplayScreen`
    - `password` → `PasswordScreen` (used by desktop left-nav "เปลี่ยนรหัสผ่าน")
    - `unit-price` → `UnitPriceScreen` (used by desktop left-nav / deep-link "ค่าไฟต่อหน่วย")
  - Preserve legacy device-less redirects: `/settings/pump`, `/settings/safe`, `/settings/guard`, `/settings/wifi`, `/settings/wash`, `/settings/people`, `/settings/shop` → `/settings`.

### 2.2 Desktop `SettingsLayout` Structure
- Uses existing `SettingsLayout` (`220px` sticky left nav + `minmax(0, 680px)` right content) and `SettingsNav` (`src/ui/SettingsLayout.tsx`).
- Left navigation sections (matching Canvas `F-CustDesk.dc.html` and spec §6.14):
  1. **`บ่อ · {pondName}`** (with quick pond switcher trigger when `ponds.length > 1`):
     - ช่วงปกติของน้ำ (`safe`)
     - ตั้งเวลาปั๊ม (`pump`)
     - ตั้งเวลาล้างกรอง (`wash`)
     - กันปั๊มเดินแห้ง (`guard`)
     - Wi‑Fi ของบอร์ด (`wifi`)
     - คนที่ดูบ่อนี้ได้ (`people`)
  2. **`ทั่วไป`**:
     - ร้านที่ดูแล (`shop`)
     - เบอร์โทร (`phone`)
     - ค่าไฟต่อหน่วย (`unit-price`)
     - หน้าตาแอป (`display`)
  3. **`บัญชี`**:
     - เปลี่ยนรหัสผ่าน (`password`)
     - ออกจากระบบ (opens confirm `Dialog` instead of navigating)
- On `phone`: sub-routes render inside `FormFrame` / `DetailFrame` (`AppShell` with back button to `/settings` or `?from=...`, hiding `BottomNav` via `form` on save screens).
- Embedded inside desktop `SettingsLayout`: child screens detect embedded settings context (`InSettingsPaneContext`, analogous to `InDrawerContext` in `frames.tsx`) so `FormFrame` / `DetailFrame` omit duplicate `AppShell` and render cleanly inside `SettingsCard` (or clean settings card layout without nested chrome).

---

## 3. Role & Permission Rules

Using `domain/permissions.ts`:
- **`customer`:** Full edit access to own pond safe range (`can(role, 'rules.editRange') === true`), pump timer, wash timer, Wi-Fi, own phone, display, password, unit price, and `/start`.
- **`family`:**
  - Read-only notice on safe range (`/settings/:deviceId/safe` shows `Note` explaining only the pond owner may change safe ranges; save button disabled/hidden).
  - Bypasses `/start` redirect (only `role === 'customer'` runs first-time onboarding).
  - Can view `guard`, `people`, `shop`, and edit own `display`, `phone`, `password`, `unit-price`.
- **`owner` / `technician`:** Redirected to `/shop` on login (`/start` is customer-only).

---

## 4. Data Contracts & New Helpers

### 4.1 `domain/onboarding.ts`
- `onboardedAtFrom(settings: Record<string, unknown> | undefined): number | null` — reads `fishpump.onboarded_at` when finite positive number.
- `needsOnboarding(role: Role | null, settings: Record<string, unknown> | undefined): boolean` — returns `true` only when `role === 'customer'` and `settings` is loaded with `onboardedAtFrom(settings) === null`.
- `DisplayProvider` (`src/settings/useDisplay.tsx`) already merges `fishpump` keys via `{ ...asObject(base.fishpump), ...patch }`, and adding explicit `onboarding` helpers ensures saving display preferences never erases `onboarded_at` (and vice versa). Expose `markOnboarded(): Promise<void>` in `useDisplay()` or a dedicated `useOnboarding()` hook using the same queued `tb.saveUserSettings` + `qk.userSettings()` cache update so rapid saves cannot race.

### 4.2 `domain/wash.ts` + Wash Timer Validation
- Existing `washView(t, cfg, now)` reads `wash_on`, `wash_off`, `wash_start_phase`, `wash_auto_start` from `cfg_pump`.
- Add pure form & validation helpers in `domain/wash.ts` (matching `pumpForm.ts` patterns):
  - `WashForm`: `{ onMin: number; offHours: number; startPhase: 'on' | 'off'; autoStart: boolean }` (or seconds/minutes matching firmware contract `pump.config.set` bounds — verify exact firmware limits in `pump_control` / `device-api.md` during planning!).
  - `washFormFrom(cfg)`, `validateWashForm(form)`, `washFormToRpc(form)` sending `pump.config.set` with `wash_on`, `wash_off`, `wash_start_phase`, `wash_auto_start`.

### 4.3 `tb/` Extensions
- **`TbUser.phone` & `tb.savePhone(phone: string | null)` (`src/tb/auth.ts`):**
  - Parse `raw.phone` via `phoneFromAttr` in `toUser(raw)` so current user's phone is available in `useSession().user`.
  - Add `savePhone(phone: string | null)`: fetches `GET /api/auth/user` and submits `POST /api/user` preserving existing user fields with updated `phone: phoneToAttr(phone)` (using `phoneAttr.ts` `"tel:..."` workaround so ThingsBoard never strips leading zeros, or empty string to clear). Updates session user in `SessionProvider` on success.
- **`ShopInfo` & Pond `tech` (`src/tb/queries.ts` & `src/settings/useShop.ts`):**
  - Extend `snapshot(deviceId)` `SERVER_SCOPE` query keys from `active,rule_meta` to `active,rule_meta,tech`.
  - Add `pondTech(snapshot)` selector parsing `tech` `{ name: string | null; phone: string | null }`.
  - Extend `shopContact(customerId)` (or add `shopInfo(customerId)`) to query `shop_name,shop_phone,shop_info` on `CUSTOMER/{customerId}/values/attributes/SERVER_SCOPE`, parsing optional `shop_info` fields `{ since?: string | null; hours?: string | null; after_hours?: string | null }` cleanly without breaking existing callers expecting `{ name, phone }`.

### 4.4 `notify/` Hook (`src/notify/useNotify.ts`)
- Add `usePondPeople(deviceId: string)`: uses `useQuery` with `qk.pondPeople(deviceId)` calling `notify.people(deviceId)` (already defined on `NotifyClient`).
- Treats `isNotifyUnavailable(err)` gracefully (returns `unavailable: true` and renders non-blocking `Note` `"ตั้งค่าแจ้งเตือนไม่ได้ตอนนี้ ลองใหม่ภายหลัง"` instead of breaking the screen).

### 4.5 `e2e/mock-tb/server.mjs` Additions
- Seed `onboarded_at` on `customer@e2e.test` (and `family@e2e.test` if any) so all existing E2E specs go straight to `/pond`.
- Seed `newcustomer@e2e.test` / `e2e-customer-pass` (role `customer`, owns pond, NO `onboarded_at` initially) for testing `/start`, plus `POST /__mock/onboarding` to toggle/reset `onboarded_at` during E2E & local manual testing.
- Seed Customer `shop_info` + Device `tech` attributes (`{ name: 'ช่างเอ', phone: '0891112222' }`), support `POST /api/user` updating `phone`, and implement `GET /notify/ponds/:deviceId/people` returning customer, family, owner, technician records with `telegram` states.

---

## 5. Screen Specifications (Aligned with `2026-12-10-f-screens.md` & Canvas)

### 5.1 `/start` — `StartScreen.tsx`
- Guarded under `<CustomerF>`: if not customer or already onboarded (unless `?replay=1` / explicitly opened), redirects appropriately; never shows `BottomNav`.
- Top progress indicator (`3` numbered steps) + `"ข้ามไปก่อน"` secondary/link action on steps 1–3:
  1. **รับแจ้งเตือนทาง Telegram:** Reuses Telegram link steps (`1–3`) + `"เชื่อม Telegram"` button + `3s` polling of `notify.telegram()`. On linked → shows `"เชื่อมแล้ว · ส่งเข้า @{username}"` and `"ต่อไป"`. Clicking `"ข้ามไปก่อน"` warns `"ถ้ายังไม่เชื่อม เรื่องอันตรายจะส่งทาง email อย่างเดียว"` and advances to step 2 (or step 3 cleanly with skip state).
  2. **ลองส่งข้อความทดสอบ:** Shows Telegram message preview bubble + `"ส่งข้อความทดสอบ"` calling `notify.testTelegram()`. Asks `"ได้รับข้อความแล้วไหม?"` (`ได้รับแล้ว` / `ยังไม่ได้รับ` with FishPump bot chat troubleshooting tip). If step 1 was skipped or Telegram is unlinked/broken, shows a `"ยังไม่ได้เชื่อม Telegram"` note and `"ข้ามไปก่อน"` / `"กลับไปเชื่อม"`.
  3. **ดูช่วงปกติของน้ำ:** Displays board's current temperature & pH safe ranges alongside live readings (`usePond`), with `"ใช้ช่วงนี้"` (primary) and `"แก้ช่วง"` (navigates to `/settings/${pond.id}/safe?from=/start`, returning smoothly to step 3 or step 4 after save).
  4. **พร้อมแล้ว:** Summary of completed items (Telegram status + safe ranges active) + primary `"ไปหน้าบ่อ"` button which writes `onboarded_at` via `saveUserSettings` and navigates to `/pond`.

### 5.2 `/settings` & Sub-screens
All screens migrate from `@/ui/legacy/*` to F primitives (`List`, `ListRow`, `KeyValueRow`, `SectionHeader`, `Card`, `Button`, `Stepper`, `Segmented`, `Switch`, `TextField`, `PasswordField`, `Note`, `AlertStrip`, `Badge`, `StatusHero`, `Sheet`, `Dialog`, `SettingsLayout`, `SettingsCard`, `FormFrame`, `DetailFrame`), using CSS under `frontend-app/src/styles/f/settings.css` and `frontend-app/src/styles/f/start.css` (plus semantic tokens only — zero Tailwind color classes or inline hex colors per `arch.test.ts`).

1. **`SettingsScreen.tsx` (Phone Hub + Desktop Shell):**
   - Phone: pond switcher chip/button when `ponds.length > 1`, 3 `List` groups (`บัญชี`, `บ่อ · {pondName}`, `แอป`), live sublines (`ช่วงปกติ`, `ตั้งเวลาปั๊ม`, `ล้างกรอง`, `กันเดินแห้ง`, `Wi‑Fi`, `คนที่ดูบ่อนี้ได้`, `ร้านที่ดูแล`, `ค่าไฟต่อหน่วย`, `หน้าตาแอป`), version footer (`แอป ... · บอร์ด ...`), `PasswordSheet` + `UnitPriceSheet` (`Sheet`), logout confirm `Dialog`.
   - Desktop/Narrow: `SettingsLayout` with 3-section `SettingsNav` and `<Outlet />` (or default `SafeRangeScreen` on `/settings`).
2. **`SafeRangeScreen.tsx`:** Visual temp (`20°–34°`) & pH (`6.0–9.0`) range bars matching Canvas `c-13` / settings board, 4 `Stepper` controls, `FormFrame` + `useUnsavedGuard`, `Note` when `family` role (read-only).
3. **`PumpTimerScreen.tsx`:** Note `"บอร์ดสลับชุดเวลาเองตามลูกลอยในบ่อ"`, 2 pump timer set cards (`ชุดเวลา 1` / `ชุดเวลา 2` with `"ใช้อยู่ตอนนี้"` badge), steppers, start-phase `Segmented`, auto-resume `Switch`, `FormFrame` + `useUnsavedGuard`.
4. **`WashTimerScreen.tsx`:** Description note, `wash_on` & `wash_off` steppers, start-phase `Segmented` (`ล้างก่อน` / `เว้นก่อน`), live summary sentence (`washStartText` / `washCycleText`), `wash_auto_start` `Switch`, `FormFrame` (`pump.config.set`) + `useUnsavedGuard`.
5. **`GuardScreen.tsx`:** Read-only `KeyValueRow` list (`ตัดปั๊มเมื่อไม่มีน้ำนาน`, `รอน้ำขึ้น`, `รอแล้วลองใหม่`, `เว้นนานขึ้น`, `ลองใหม่สูงสุด`, `ล็อกปั๊มใน 30 วัน`), explanatory `Note`, `"โทรหา{ร้าน}"` `Button` (`tel:` link), keeps bottom nav visible on phone (`DetailFrame`).
6. **`WifiScreen.tsx`:** Current SSID + RSSI signal quality, saved SSIDs with delete action, scanned SSID picker + `PasswordField` + note about board fallback on failed connect, `AlertStrip` while board switches Wi-Fi (`1–3 นาที`).
7. **`PeopleScreen.tsx`:** `usePondPeople(pondId)` listing household + shop users with role badges & Telegram linked/broken indicator, graceful fallback `Note` when `fp-notify` is unavailable, explanatory `Note` + `"โทรหา{ร้าน}"` button (`DetailFrame`).
8. **`ShopInfoScreen.tsx`:** Shop header card (`name`, `since`), `KeyValueRow` list (`ช่างประจำบ่อ`, `เบอร์โทร`, `เวลาเปิด`, `เรื่องอันตรายนอกเวลา`) reading `shop_info` + `tech` attributes, `"โทรหาร้าน"` button (`DetailFrame`).
9. **`PhoneScreen.tsx`:** Phone `TextField` (`inputMode="tel"`) with Thai mobile validation (`0xxxxxxxxx`), helper note (`"ร้านใช้เบอร์นี้โทรหาคุณตอนบ่อมีเรื่องอันตราย"`), `FormFrame` saving via `tb.savePhone()` (not board RPC) + `useUnsavedGuard`.
10. **`DisplayScreen.tsx`:** Theme `Segmented` (`สว่าง` / `มืด` / `ตามมือถือ`), Text size `Segmented` (`ปกติ` / `ใหญ่` / `ใหญ่มาก`) + live `StatusHero` pond preview card, `List` switches (`ให้ภาพขยับ`, `สั่นเมื่อกดปุ่มสำคัญ`), `Note`, instant save via `useDisplay()`.
11. **`PasswordPanel.tsx` & `UnitPricePanel.tsx`:** Shared panels used inside `Sheet` on mobile `/settings` and inside `SettingsCard` on desktop `/settings/password` & `/settings/unit-price`.

---

## 6. Verification & Canvas Look Check Criteria

1. **Automated Unit & Integration Tests (Vitest + Testing Library + axe):**
   - Pure domain tests for `onboarding.ts` and `wash.ts` form helpers
   - `tb/auth.test.ts` (`savePhone`, `phone` on `toUser`) & `tb/queries.test.ts` (`shop_info`, `tech`)
   - Screen tests under `src/screens/settings/` & `src/screens/start/` covering all 3 layouts (`phone`, `narrow`, `desk`), role gating (`customer` vs `family`), unsaved guard, `fp-notify` unavailable fallback, and zero `axe` violations
   - `arch.test.ts` passing with all new files
2. **Playwright E2E (`mock-tb`):**
   - Settings flows (safe range, pump/wash timers, phone, display, people, shop, password, unit price) across `390`, `768`, `1440`
   - Onboarding `/start` flow (`newcustomer@e2e.test` → Telegram link + test + range check → `/pond` persisted on reload)
   - Existing `e2e/pond.spec.ts`, `e2e/alerts.spec.ts`, `e2e/layout.spec.ts` passing with zero regressions
3. **Mandatory Canvas Look Check (per `AGENTS.md`):**
   - Compare every Settings screen (`SettingsScreen` hub & desktop `SettingsLayout` + all 10 panels) and `/start` against `F-CustPhone.dc.html` (`390x844`) and `F-CustDesk.dc.html` (`1440x900`) in both **light and dark themes**
   - Inspect rendered screenshots directly and fix any genuine visual, layout, component, or copy mismatches before final full verification
4. **Full Final Verification:** `typecheck`, `lint`, `build`, full `vitest`, Playwright E2E, and look-check confirmation after the last edit.
