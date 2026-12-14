# Phase 5 Design Spec — Shop App (`/shop*`, F Design System)

**Date:** 2026-12-15  
**Status:** Draft for user review  
**References:**
- [`2026-12-10-f-screens.md`](2026-12-10-f-screens.md) (§2, §3, §4.2–4.3, §7, §8, §9)
- [`2026-12-10-f-system-design.md`](2026-12-10-f-system-design.md) (§3, §4, §6–§9, §12)
- [`2026-12-10-f-frontend-architecture.md`](2026-12-10-f-frontend-architecture.md) (§4–§14 Step 5)
- Canvas boards: `design/canvas/project/F-ShopPhone.dc.html`, `design/canvas/project/F-ShopDesk.dc.html`
- [`AGENTS.md`](../../../AGENTS.md) — Mandatory Canvas Look Check (`390x844` phone & `1440x900` desk, light & dark)

---

## 1. Goal & Scope

Migrate the entire **Shop App (`/shop*`)** for shop owners (`owner`) and technicians (`technician`) from `<OldLook>` (legacy CSS `.ph` / `ShopShell`) into the **F Design System** (`<ShopF>`), implement all missing Phase 5 screens & workflows, wire Phase 4 interoperability (`shop_info` hours/after-hours + per-pond `tech`), and preserve safe separation between shop operations and customer permissions.

### Included in Phase 5
1. **`<ShopF>` Shell & Lazy Routing (`routes.tsx`, `src/app/shells/ShopF.tsx`, `src/app/shells/shopChrome.tsx`):**
   - Route-level lazy chunk splitting for `/shop*` (keeping customer initial bundle under the 250 KB gzip budget).
   - `AppShell kind="shop"` using `SHOP_TABS` (`บ่อ`, `ลูกค้า`, `แจ้งเตือน`, `ร้าน`), desktop shop header/sidebar (`งานของร้าน`: `อัปเดตบอร์ด`, `เพิ่มบ่อ`, `การแจ้งเตือนของฉัน`), global `Ctrl+K` search (`ponds`, `customers`, `boards`, `alerts`), and bell `Popover` ("ยังไม่มีใครรับทราบ").
2. **Shop Screens in F (all 7 groups from `f-screens.md` §7):**
   - Ponds Overview (`/shop`, `/shop/ponds` alias) with FilterTiles, `DataTable` + alert/recent side panels (desk), and priority list (phone).
   - Shop Pond Detail (`/shop/pond/:deviceId`) with 4 tabs (`ภาพรวม`, `ตั้งค่าช่าง`, `บอร์ด`, `ประวัติ`), per-pond `tech` (`ช่างประจำบ่อ`) assignment, read-only customer preview (`/pond/:deviceId?preview=1`), and technician edit flows (`guard`, `cooling`, `rules`, `rules/new`, `rules/:ruleId`) as phone routes & desktop `Drawer` panels via `useShopSave` (`applyViaShop`).
   - Customers (`/shop/customers`, `/shop/customers/:userId`) with `DataTable` + `Inspector` (desk), add customer, and **Invite family (`เชิญคนในบ้าน`, role `family`)** with LAN-safe copy activation link.
   - Shop Alerts (`/shop/alerts`, `/shop/alerts/:alarmId`) with `เรื่องแจ้ง` (`shop_ack` via `POST /api/alarm` merging `details.shop_ack` without acknowledging customer/board alarms) and `ตั้งค่าแจ้งของฉัน` (`useNotify` Telegram & preferences).
   - Shop Settings Hub & Admin (`/shop/settings` + `firmware`, `techs`, `info`, `roles`, `notify`, `display`, `password`): multi-board OTA updater (`/shop/firmware` & `/shop/settings/firmware`), owner-only lock/toast gating for technicians, editing `shop_info` (`hours`, `after_hours`) + propagating to customers alongside `name`/`phone`.
   - Add Pond Wizard (`/shop/add`): 4-step F wizard (`ชื่อบ่อและลูกค้า` → `ผูกบอร์ด` → `ช่วงปลอดภัย` → `ตรวจและเปิดใช้`) with inline new-customer sheet & `useUnsavedGuard`.
3. **Read-Only Customer Preview Mode (`/pond/:pondId?preview=1`):**
   - Shop staff opening `"ดูแบบที่ลูกค้าเห็น"` from `/shop/pond/:deviceId` sees the customer pond page in a non-destructive read-only mode with a top banner (`"กำลังดูแบบที่ลูกค้าเห็น · ดูอย่างเดียว"` + `"กลับหน้าบ่อร้าน"`) while keeping `SHOP_TABS`.
4. **`mock-tb` & `docs/backlog/after-frontend.md`:**
   - Extend `e2e/mock-tb/server.mjs` for `POST /api/alarm` (`details.shop_ack`), `alarms.rules.set/delete` in shop rule range `1000..64999` through `apply_request`, `shop_info` (`hours`, `after_hours`) on shop profile & customer attributes, device `SERVER_SCOPE` `tech` writes, and `family` user invites.
   - Record real-server (`192.168.1.51` + ThingsBoard CE 4.3.1 + Rule Chain) verification items in `docs/backlog/after-frontend.md`.

### Deferred / Out of Scope
- Deleting legacy CSS (`fp.css`, `shop.css`, `app.css`), `ui/legacy/*`, and `<OldLook>` (`/login*` remains in `<OldLook>` until **Phase 6** cleanup per `2026-12-10-f-frontend-architecture.md` §14 Step 6).
- Backend changes to `thingsboard/` rule chains or `notify/` on `192.168.1.51` (recorded in `docs/backlog/after-frontend.md`).

---

## 2. Routing & Shell Architecture

### 2.1 Lazy `<ShopF>` Shell & Route Tree
Move all routes under `<RequireShop />` out of `<OldLook>` into `<ShopF theme={theme} />` (rendered via React Router `lazy` route wrapper inside `routes.tsx`):

- **`/shop`**: `ShopPondsScreen` (index; `/shop/ponds` redirects to `/shop` cleanly or renders `ShopPondsScreen` so existing bookmarks/E2E links keep working).
- **`/shop/pond/:deviceId`**: `ShopPondScreen` with nested routes:
  - `guard` → `ShopGuardPanel` (full route on `phone`, `Drawer` on `narrow`/`desk` overlaid cleanly over the pond screen)
  - `cooling` → `ShopCoolingPanel` (full route on `phone`, `Drawer` on `narrow`/`desk`)
  - `rules` → `ShopRulesPanel` (list of shop rules `1000–64999` + link/button to create/edit)
    - `rules/new` → `ShopRuleEditPanel`
    - `rules/:ruleId` → `ShopRuleEditPanel`
- **`/shop/customers`**: `ShopCustomersScreen`
  - `:userId` → `ShopCustomerDetailPanel` (`Inspector` on `desk`, full page on `phone`/`narrow`)
- **`/shop/alerts`**: `ShopAlertsScreen` (tabs: `feed` = `เรื่องแจ้ง`, `channels` = `ตั้งค่าแจ้งของฉัน`)
  - `:alarmId` → `ShopAlertDetailPanel` (`Inspector` on `desk`, full page on `phone`/`narrow`)
- **`/shop/add`**: `AddPondScreen` (4-step wizard, `form` AppShell hiding `BottomNav`, guarded by `useUnsavedGuard`)
- **`/shop/settings`**: `ShopSettingsShell` (Phone Hub at index; `SettingsLayout` 2-column nav at index defaulting to `firmware` on `narrow`/`desk`):
  - `firmware` → `FirmwareScreen`
  - `techs` → `TechsScreen` (wrapped by `<RequireShop ownerOnly />` / permission guard)
  - `info` → `ShopInfoEditScreen` (wrapped by `<RequireShop ownerOnly />` / permission guard)
  - `roles` → `RolesScreen`
  - `notify` → shared notification channels & Telegram setup panel
  - `display` → shared `DisplayScreen`
  - `password` → shared `PasswordPanel` / Sheet on mobile
- **Legacy path aliases:** Preserve `/shop/firmware` redirecting cleanly to `/shop/settings/firmware` (matching existing URLs & `f-screens.md` §7.6).

### 2.2 Desktop & Narrow Chrome (`shopChrome.tsx`)
Matches Canvas `F-ShopDesk.dc.html` & `f-screens.md` §4.3:
- **`SHOP_TABS`** (in `src/app/shells/nav.ts`):
  - `บ่อ` (`/shop`)
  - `ลูกค้า` (`/shop/customers`)
  - `แจ้งเตือน` (`/shop/alerts`, `badge`: count of active alarms without `shopAck`)
  - `ร้าน` (`/shop/settings`, `also: ['/shop/firmware']`)
- **Sidebar extras (`navSections` on Desk / `SideRail` on Narrow):**
  - Shop identity card above nav showing `{shopName}`, `{pondCount} บ่อ · {customerCount} ราย`
  - Primary section `เมนู`: 4 `SHOP_TABS`
  - Secondary section `งานของร้าน`:
    - `อัปเดตบอร์ด` (`/shop/settings/firmware`, badge = outdated boards count when `> 0`)
    - `เพิ่มบ่อ` (`/shop/add`)
    - `การแจ้งเตือนของฉัน` (`/shop/alerts?tab=channels`)
- **Bell Popover:** Header `"ยังไม่มีใครรับทราบ"`, shows up to 3 un-`shopAck` alarms (`{pondName} · {title}`, severity badge, time) + `"ดูทั้งหมด"` → `/shop/alerts`; empty state `"ไม่มีเรื่องค้าง · ทุกบ่อเรียบร้อย"`.
- **Global Search (`Ctrl+K`):** Searches across shop ponds (`name`, `deviceName`, `customerTitle`), customers (`title`, `phone`, `email`), and active alerts.

---

## 3. Role & Permission Rules

Using `domain/permissions.ts` (`can(role, action)`):
- **`owner`:** Full access to all `/shop*` routes, including `shop.techs` (`ช่างในร้าน`) and `shop.info` (`ข้อมูลร้าน`).
- **`technician`:**
  - Full access to `/shop`, `/shop/pond/:deviceId/*`, `/shop/customers/*`, `/shop/alerts/*`, `/shop/add`, `/shop/settings/firmware`, `/shop/settings/roles`, personal `notify` / `display` / `password`.
  - In `ShopSettingsScreen` hub & left nav: `ช่างในร้าน` and `ข้อมูลร้าน` show a lock icon (`🔒`). Clicking triggers `toast.show('เฉพาะเจ้าของร้าน')` instead of navigating; direct URL access redirects to `/shop/settings` (or `/shop`) via `RequireShop ownerOnly`.
  - Shows informational `Note`: `"เมนูที่มีกุญแจ เฉพาะเจ้าของร้านเปิดได้"` in shop settings hub.
- **`customer` / `family`:** Blocked from `/shop*` by `<RequireShop />` (redirects to `/pond`).

---

## 4. Read-Only Customer Preview (`/pond/:pondId?preview=1`)

When a shop user (`role === 'owner' || role === 'technician'`) navigates from `/shop/pond/:deviceId` via `"ดูแบบที่ลูกค้าเห็น"` to `/pond/:pondId?preview=1`:
1. **`CustomerF` & `ShellProvider`:** Keep `kind="shop"` and `tabs={SHOP_TABS}` when in preview mode (preventing an abrupt switch to customer 4-tab or legacy 5-tab bar).
2. **`ReadOnlyPreviewContext` (`src/pond/preview.tsx`):** Provided inside `PondRoute` when `searchParams.get('preview') === '1'` and user is shop staff.
3. **Top Banner:** `AlertStrip` / `Note` above pond content: `"กำลังดูหน้าบ่อแบบที่ลูกค้าเห็น (ดูอย่างเดียว)"` + action `"กลับหน้าบ่อร้าน"` navigating to `/shop/pond/${pondId}`.
4. **Controls Disabled:** `PondScreen`, `WaterRoute`, `PumpScreen`, `CoolingScreen`, `WashScreen`, and `PowerScreen` check `usePondReadOnly()` so command buttons (`PumpButton`, cooling mode buttons, wash start/stop, safe range shortcuts) render disabled with accessible `"ดูอย่างเดียว"` hints.

---

## 5. Data Contracts & New Helpers

### 5.1 Shop Alert Ack (`src/tb/queries.ts` & `src/alerts/ack.ts`)
- Extend `TbAlarm` (`src/tb/queries.ts`):
  - `shopAck: { by: string; name: string; at: number } | null` parsed from `details.shop_ack` (`typeof by === 'string'`, `typeof name === 'string'`, finite `at`).
- Extend `TbClient`:
  - `ackShopAlarm(alarm: TbAlarm, by: { id: string; name: string }): Promise<void>`: writes `POST /api/alarm` preserving existing alarm fields (`id`, `type`, `originator`, `severity`, `startTs`, `endTs`, `status`, `details`) while setting `details.shop_ack = { by: by.id, name: by.name, at: Date.now() }` — **never calls `/api/alarm/{id}/ack` and never acknowledges on the board**.
- Extend `src/domain/alerts.ts`:
  - `AlertView.shopAck: { by: string; name: string; at: number } | null`
  - Keep `AlertDetailSections` + shop guidance note: `"ร้านรับทราบแล้ว ลูกค้ายังเห็นเรื่องนี้เป็นเรื่องใหม่จนกว่าจะกดเอง"`.

### 5.2 Shop Rules (`src/domain/rules.ts` & `src/screens/shop/ShopRules.tsx`)
- `ruleOwner(rule, rules, meta)` already distinguishes `shop` (`id >= 1000 || id <= 12`).
- Add `SHOP_RULE_MIN_ID = 1000`, `SHOP_RULE_MAX_ID = 64_999`, and `nextShopRuleId(rules: AlarmRule[]): number | null`: picks `Math.max(999, ...ids in 1000..64999) + 1`, returning `null` if exhausted or board rule slots are full.
- All shop rule mutations (`alarms.rules.set`, `alarms.rules.delete`) go **only** through `useShopSave(deviceId)` (`applyViaShop`), updating `rule_meta` with `{ name, by: 'shop', owner: 'shop' }` after board acknowledgement so Phase 3/4 customer screens display `"ร้านตั้งไว้"` accurately.

### 5.3 `shop_info` & Device `tech` (`src/tb/shopAdmin.ts`, `src/tb/queries.ts`, `src/shop/`)
- **Device `tech` attribute:**
  - Add `tb.setPondTech(deviceId: string, tech: { name: string | null; phone: string | null }): Promise<void>` writing Device `SERVER_SCOPE` key `tech: { name: tech.name?.trim() || '', phone: phoneToAttr(tech.phone) }`.
  - Exposed via `usePondTech(deviceId)` invalidating `qk.snapshot(deviceId)` and readable by `ShopPondScreen` (`ตั้งค่าช่าง`) and Phase 4 `ShopInfoScreen` / `PeopleScreen`.
- **`ShopProfile` + `shop_info` (`src/tb/shopAdmin.ts`):**
  - Extend `ShopProfile` with `hours: string | null` and `afterHours: string | null` (saved alongside `shop_name`, `shop_phone`, `shop_server` on `PROFILE_ASSET`).
  - Extend `writeCustomerShop(customerId, { name, phone, info })`: writes `shop_name`, `shop_phone`, and `shop_info` (`{ since, hours, after_hours }`, preserving any existing `since` date or setting today's date when newly provisioned) onto `CUSTOMER/{customerId}/SERVER_SCOPE`.
  - In `ShopInfoEditScreen` (`/shop/settings/info`): saving updates `PROFILE_ASSET` and propagates to all shop customers via `copyToCustomers`, showing progress and any partial failures cleanly.

### 5.4 Family Invite (`src/tb/shopAdmin.ts`)
- Extend `inviteUser` signature (`u: { email: string; firstName: string | null; customerId?: string; technician?: boolean; family?: boolean }`):
  - When `u.customerId` is set and `u.family === true`, include `additionalInfo: { fishpump_role: 'family' }` on `POST /api/user`.
- Expose `familyUsers` count/badges clearly in `ShopCustomerDetailPanel` (`เจ้าของบ่อ` vs `คนในบ้าน`) using existing `roleOf` logic.

### 5.5 `mock-tb/server.mjs` Additions
- `POST /api/alarm`: when body contains `id` matching an existing alarm, merge `details.shop_ack` cleanly without touching `acknowledged` or board RPC state.
- `apply_request` shop asset handler: handle `alarms.rules.set` & `alarms.rules.delete` when `id` is in `1000..64999`, preserving `id` cleanly (and honoring `shopNoReply` / `rpc` failure hooks in tests).
- Customer & Asset `SERVER_SCOPE` writes: store `shop_info` (`hours`, `after_hours`, `since`), Device `SERVER_SCOPE` writes store `tech`, and `POST /api/user` preserves `additionalInfo.fishpump_role` (`'family'`, `'technician'`, `'owner'`).

---

## 6. Screen Specifications (Aligned with `f-screens.md` §7 & Canvas `F-Shop*`)

All screens live under `src/screens/shop/` using only F UI primitives (`AppShell`, `DataTable`, `Inspector`, `Drawer`, `Sheet`, `Tabs`, `List`, `ListRow`, `KeyValueRow`, `FilterChip`, `Card`, `StatusHero`, `Gauge`, `MiniChart`, `LineChart`, `Stepper`, `Switch`, `TextField`, `SaveBar`, `FormFrame`/`DetailFrame`, `SettingsLayout`, `Note`, `AlertStrip`, `Badge`, `Button`, `Dialog`) and CSS modules/layers under `src/styles/f/shop.css` (plus semantic CSS variables — zero inline hex or Tailwind color utilities per `arch.test.ts`).

1. **Pond List (`/shop`, `ShopPondsScreen.tsx`):**
   - Phone: SearchField (`"ค้นหาบ่อ ลูกค้า หรือบอร์ด"`), 4 `FilterChip` tiles (`อันตราย`, `เตือน`, `ไม่ตอบ`, `ปกติ` — tap toggles filter), upgrade banner when outdated firmware exists, `"ต้องดูก่อน"` sorted by severity, `"ปกติ"` collapsed at 5 rows + `"ดูทุกบ่อ"`, `"เพิ่มบ่อ"` link. Empty/not-found states match `f-screens.md` §7.1.
   - Narrow/Desk: `PageHeader` (`"บ่อทั้งหมด"` + `"เพิ่มบ่อ"`), 4 filter tiles, upgrade banner, `DataTable` (`บ่อ · ลูกค้า / สถานะ / น้ำ / pH / ปั๊มน้ำ / ติดต่อล่าสุด / รุ่นบอร์ด` — `narrow` hides `ติดต่อล่าสุด` and `รุ่นบอร์ด`) + right column (`narrow`: stacked below table): `"ต้องดูตอนนี้ · n"` (with `"เปิดบ่อ"` and `"รับทราบ"`) and `"เหตุการณ์ล่าสุด · ทุกบ่อ"`.

2. **Shop Pond Detail (`/shop/pond/:deviceId`, `ShopPondScreen.tsx` + sub-panels):**
   - Header: `{pondName}` · `{customerTitle}`, actions `"โทรหาลูกค้า"` (`tel:`) and `"ดูแบบที่ลูกค้าเห็น"` (`/pond/:id?preview=1`).
   - Tabs: `ภาพรวม` · `ตั้งค่าช่าง` · `บอร์ด` · `ประวัติ`.
   - **`ภาพรวม`:** `StatusHero`, unlock card (`"ปลดล็อกและเปิดปั๊ม"` when locked, disabled when offline), 3 reading boxes (Temp, pH, Power), 4 `DeviceRow` statuses, 24h `MiniChart`, phone quick links (`โทรหาลูกค้า`, `ดูแบบลูกค้า`). On Desktop arranged as Bento (`12` hero, `3×3` stats, `6+6` equipment/recent, `6+6` tech summary / board summary).
   - **`ตั้งค่าช่าง`:** Read-only warning `Note`, group `"ช่างตั้ง"` (`กันปั๊มเดินแห้ง`, `กราฟความเย็น`, `กฎจากร้าน`, **`ช่างประจำบ่อ`** editor for `tech.name` + `tech.phone`), group `"ลูกค้าตั้งเอง · ดูอย่างเดียว"` (safe range, pump timer, wash timer, customer rule count). Clicking any of guard/cooling/rules opens the phone child route or desktop `Drawer` (width ~480px).
   - **`บอร์ด`:** `BoardPanel` in F (`KeyValueRow`: board name, version + latest status, Wi-Fi, local IP, last seen, OTA key `••••` hint, offline note).
   - **`ประวัติ`:** 7-day timeline (`alarmLines` + `auditLog` for Device & Shop Asset) in F table/list.
   - **Technician Edit Panels (all offline-guarded + `useUnsavedGuard`):**
     - `ShopGuardPanel`: enable `Switch` (turning off opens confirm `Dialog`), 4 `Stepper` controls with board limits, `"วัดเวลาน้ำขึ้นจริง"` live seconds counter + `"ใช้ค่าแนะนำ"`, saves via `useShopSave`.
     - `ShopCoolingPanel`: interactive cooling `LineChart` (`24°–32°` / `0–100%`), point cards (`Stepper` temp + duty %, add/remove within `minPoints..maxPoints`), compressor `minOff` stepper, saves via `useShopSave`.
     - `ShopRulesPanel` & `ShopRuleEditPanel`: lists shop rules (`1000–64999`) + `"เพิ่มกฎ"`, create/edit form (`RuleForm` minus advanced settings) previewing `"แจ้งถึงร้านและลูกค้า"`, delete confirm `Dialog`, saves via `useShopSave`.

3. **Customers (`/shop/customers` & `:userId`, `ShopCustomersScreen.tsx`):**
   - SearchField (`"ค้นหาชื่อ เบอร์ หรืออีเมล"`), count header, `"เพิ่มลูกค้า"` button (`Sheet` on phone / `Drawer` on desk).
   - List (`ListRow` on phone) / `DataTable` + `Inspector` (`CustomerDetailPanel`) on desk: avatar, name, phone, email, last login/invite status, `"โทร"`, `"ส่งลิงก์อีกครั้ง"` / `"ส่งลิงก์ตั้งรหัสใหม่"`, assigned ponds (click to `/shop/pond/:id`), `"คนที่ดูบ่อได้"` list + `"เชิญคนในบ้าน"` (`Sheet`/`Drawer` creating `family` user + LAN-safe `"คัดลอกลิงก์เปิดบัญชี"` without displaying raw link text on screen).

4. **Shop Alerts (`/shop/alerts` & `:alarmId`, `ShopAlertsScreen.tsx`):**
   - Tabs: `เรื่องแจ้ง` & `ตั้งค่าแจ้งของฉัน`.
   - **`เรื่องแจ้ง`:** Group `"ยังไม่มีใครรับทราบ · n"` (`!shopAck`), cleared/other history (90 days), empty & footer copy per `f-screens.md` §7.5. Desktop shows `DataTable` + `Inspector` (`ShopAlertDetailPanel`).
   - **Alert Detail:** Pond + customer header (link to `/shop/pond/:id`), 3-part narrative (`เกิดอะไรขึ้น`, `บอร์ดทำอะไรไปแล้ว`, `ร้านควรทำอะไรต่อ`), `shop_ack` attribution, `"รับทราบ"` button (`ackShopAlarm`), `"โทรหาลูกค้า"` button, plus note `"ร้านรับทราบแล้ว ลูกค้ายังเห็นเรื่องนี้เป็นเรื่องใหม่จนกว่าจะกดเอง"`.
   - **`ตั้งค่าแจ้งของฉัน`:** Reuses `ChannelsTab` / `useNotify` with shop-specific copy (`เตือน = pH ผิดช่วง บอร์ดไม่ตอบ`, `ข้อมูล = อัปเดตบอร์ดเสร็จ ลูกค้าเปิดบัญชีแล้ว`, desktop Telegram message preview, `"ช่างแต่ละคนตั้งของตัวเอง"`).

5. **Shop Settings & Admin (`/shop/settings`, `ShopSettingsScreen.tsx` + sub-screens):**
   - Phone Hub + Desktop `SettingsLayout`:
     - **`FirmwareScreen` (`/shop/settings/firmware`):** Target version summary, `"เลือกทุกบอร์ดที่ยังเก่า"`, board checkbox list (offline disabled), `SaveBar` `"อัปเดต n บอร์ดที่เลือก"` → confirmation `Dialog` (~30s pump stop warning) → live 5s polling per-row status (`ดาวน์โหลด · ตรวจไฟล์ · รีสตาร์ต · เสร็จ / ไม่สำเร็จ`) + `"ยกเลิก"`.
     - **`TechsScreen` (`/shop/settings/techs`, `ownerOnly`):** Owner/technician list, `"เพิ่มช่าง"` `Sheet`/`Drawer`, resend invite, delete technician confirm `Dialog` (never self/owner).
     - **`ShopInfoEditScreen` (`/shop/settings/info`, `ownerOnly`):** `TextField` for `ชื่อร้าน`, `เบอร์ร้าน`, `เซิร์ฟเวอร์`, `เวลาเปิดร้าน` (`hours`), `เรื่องอันตรายนอกเวลา` (`afterHours`) + Save with `copyToCustomers` propagation progress & retry note.
     - **`RolesScreen` (`/shop/settings/roles`):** Read-only capability matrix from `ROLE_ROWS` + account counts per role + `family` note.
     - Shared personal settings (`notify`, `display`, `password`, logout `Dialog`).

6. **Add Pond Wizard (`/shop/add`, `AddPondScreen.tsx`):**
   - 4-step progress header (`ขั้น n จาก 4`) + `useUnsavedGuard` exit dialog:
     - Step 1: Pond name `TextField` + customer selector + inline `"เพิ่มลูกค้าใหม่"` sheet.
     - Step 2: Board provisioning 1–2–3 guide, copyable Server & Port, masked Key & Secret with toggle show/copy, live polling (`"รอบอร์ดติดต่อเข้ามา…"`) → `"เจอบอร์ดแล้ว"` card.
     - Step 3: Safe range form (or `"ข้ามไปก่อน"`).
     - Step 4: Review `KeyValueRow` summary + warnings when skipped range or unassigned customer + `"เปิดใช้บ่อนี้"` (`assignDevice`, `setDeviceLabel`, `ensureShopAsset`) → navigates to `/shop/pond/:deviceId`.

---

## 7. Verification & Canvas Look Check Criteria

1. **Automated Unit & Integration Tests (Vitest + Testing Library + axe):**
   - Domain tests for `shopAck`, `nextShopRuleId` (`rules.test.ts`), `ShopProfile` + `shop_info` & `setPondTech` (`shopAdmin.test.ts`, `queries.test.ts`), `inviteUser({ family: true })`.
   - Screen tests under `src/screens/shop/` covering `phone`, `narrow`, `desk` layouts, `owner` vs `technician` gating, read-only `/pond/:id?preview=1`, `useShopSave` errors/timeouts, `useUnsavedGuard`, and zero `axe` violations.
   - `arch.test.ts` + JS bundle budget check confirming `/shop*` code is lazy-loaded cleanly.
2. **Playwright E2E (`mock-tb`):**
   - Update `e2e/shop.spec.ts` (and add coverage for shop alerts `shop_ack`, shop rules `1000–64999`, family invite, `shop_info` + `tech` propagation to customer view, multi-board firmware update, 4-step add-pond, and read-only customer preview) across `390x844`, `768x1024`, and `1440x900`.
   - Re-verify customer suites (`e2e/pond.spec.ts`, `e2e/alerts.spec.ts`, `e2e/settings.spec.ts`, `e2e/layout.spec.ts`) for zero regressions.
3. **Mandatory Canvas Look Check (`AGENTS.md`):**
   - Compare every `<ShopF>` screen against `F-ShopPhone.dc.html` (`390x844`) and `F-ShopDesk.dc.html` (`1440x900`) in both **light and dark** themes via `design/canvas/shoot.mjs` + live Playwright shots; inspect screenshots directly and fix any genuine layout/visual/copy mismatches.
4. **Full Final Verification:** `typecheck`, `lint`, `build`, full `vitest`, Playwright E2E, and look-check verification after the final edit, plus recording any new `192.168.1.51` backend/rule-chain items in `docs/backlog/after-frontend.md`.
