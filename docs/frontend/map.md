# แผนที่ระบบ Frontend (`frontend-app/`)

บทบาทเอกสาร: **Map** (แหล่งความจริงเดียวสำหรับโครงสร้างโค้ด เส้นทาง Ownership และจุดทดสอบของ `frontend-app/`)
อัปเดตล่าสุด: 2026-12-26 (หลังจบ `feature/frontend-app-3a` commit `84568f2` พร้อม squash-merge เข้า `main` และย้ายทำงานต่อบน cloud)

> เอกสารฉบับนี้อธิบายสถานะโค้ดปัจจุบันหลังตัด legacy (`Phase 6`) ส่วน [`2026-12-10-f-frontend-architecture.md`](../superpowers/specs/2026-12-10-f-frontend-architecture.md) เป็นสเปกออกแบบตั้งต้น · **กฎการอัปเดต:** หากเปลี่ยนโครงสร้างโฟลเดอร์ ย้าย module เพิ่ม route หรือเปลี่ยน ownership ของ data/command ต้องอัปเดตไฟล์นี้ในชุดงานเดียวกัน
>
> **ฟีเจอร์ที่พักไว้ (Archive Flags):** ทั้ง 6 flag — ระบบช่าง/หลายบทบาท (`shopStaff`), บทบาทคนในบ้าน (`familyRole`), ข้อมูลร้านแบบเต็ม (`shopExtendedInfo`), กล่องร้านใน Sidebar `/shop` (`shopChromeBox`), ระบบคำนวณค่าไฟ (`powerCost`) และระบบคนดูบ่อร่วมหลายคน (`pondPeople`) — ถูกเก็บโค้ดไว้ครบแต่ซ่อน/ปิดผ่าน [`frontend-app/src/app/features.ts`](../../frontend-app/src/app/features.ts) ดูรายละเอียด วิธีเปิดคืน และไฟล์ที่เกี่ยวข้องที่ [`archived-features.md`](archived-features.md)

---

## 1. ตารางบทบาทเอกสาร Frontend (Living Docs Roles)

| บทบาท | ไฟล์หลัก (Canonical Owner) | หน้าที่หลัก | ห้ามใช้ทำอะไร |
|---|---|---|---|
| **Constitution** | [`frontend-app/AGENTS.md`](../../frontend-app/AGENTS.md) · [`AGENTS.md`](../../AGENTS.md) | กฎการทำงาน ขอบเขต branch ขั้นตอนตรวจ และข้อห้าม | ไม่เก็บสถานะงานรายวันหรือรายละเอียดโค้ดยาว |
| **Map** | `docs/frontend/map.md` (ไฟล์นี้) | โครงสร้างโมดูล เส้นทาง ตารางหาไฟล์ และคำสั่งตรวจ | ไม่เก็บบันทึก bug รายวันหรือประวัติ commit |
| **Status & Delete-Zone** | [`docs/backlog/remaining-work.md`](../backlog/remaining-work.md) · [`docs/backlog/after-frontend.md`](../backlog/after-frontend.md) | สถานะปัจจุบัน Blocker งานค้าง และตารางของที่ลบทิ้งถาวร | ไม่อธิบายสถาปัตยกรรมซ้ำ |
| **History (ADRs)** | [`docs/frontend/history.md`](history.md) | การตัดสินใจระยะยาว เหตุผลที่ถอดของเก่า และข้อยกเว้นดีไซน์ | ไม่คัดลอก `git log` ทั้งหมด |

---

## 2. สถาปัตยกรรมและการไหลของข้อมูล

```
screens/ (pond, graph, alerts, settings, start, shop, login)
   │  ประกอบหน้าจาก ui/ + app/frames.tsx + app/shells/
   ▼
Feature Hooks (pond/, alerts/, settings/, shop/, notify/)
   │  TanStack Query (keys จาก app/queryKeys.ts) + จัดการฟอร์ม/คำสั่ง
   ├──► domain/        (ฟังก์ชันคำนวณล้วน ไม่มี React / ไม่มี network)
   └──► tb/ & notify/client.ts   (ชั้นเดียวที่เรียก fetch / WebSocket)
          │                 │
          ▼                 ▼
   ThingsBoard CE      fp-notify (/notify/*)
   (REST + WS + RPC)   (Telegram / SMTP / Mutes / Prefs)
```

---

## 3. โครงสร้างโมดูลหลัก (`frontend-app/src/`)

| โฟลเดอร์ / ไฟล์ | หน้าที่ | จุดสังเกตสำคัญ |
|---|---|---|
| `src/main.tsx`, `src/pwa.ts`, `src/index.css` | จุดเริ่มต้นแอป, PWA service worker, CSS entry | นำเข้า `styles/f/tokens.css` และ `styles/f/*.css` (รวม `f/login.css`) |
| `src/app/` | Router (`routes.tsx`, `shopRoutes.tsx`), `App.tsx`, `session.tsx`, `ImpersonationBar.tsx`, `queryKeys.ts`, `layout.ts`, `FRoot.tsx`, `frames.tsx`, `AppStatus.tsx`, `resolvedTheme.ts`, `guestTheme.ts`, `unsaved.tsx`, `features.ts` (archive flags), `shells/` (`CustomerF`, `ShopF`, `AppShell`, `shopChrome`, `customerChrome`), `devUi*` | ทุก route นอกหน้า pond แรกใช้ `lazyRoute` เพื่อคุม bundle `< 250 KB` gzip · `features.ts` เป็นจุดเดียวที่เก็บ flag ฟีเจอร์ที่พักไว้ (ดู [`archived-features.md`](archived-features.md)) · `guestTheme.ts` จัดการธีม Light/Dark ก่อนล็อกอิน (`fp.guest.theme` → `fp.display.theme` → system) |
| `src/tb/` | `client.ts`, `auth.ts`, `http.ts`, `impersonateStorage.ts`, `live.ts`, `queries.ts`, `rpc.ts`, `shopPath.ts`, `shopAdmin.ts`, `phoneAttr.ts`, `browser.ts`, `context.tsx`, `types.ts` | `live.ts` ตัด WS อัตโนมัติหลังหน้าจอซ่อน > 60 วินาที · `shopPath.ts` คุมเส้นทาง `apply_request` · `impersonateStorage.ts` แยก JWT/cache ลูกค้าไว้ใน `sessionStorage` ต่อแท็บ |
| `src/notify/` | `client.ts`, `context.tsx`, `useNotify.ts`, `useNotifyWrite.ts` | เรียก `/notify/*` ไปยังบริการ `fp-notify` ผ่าน nginx/Vite proxy (`usePondNotifyPrefs` สำหรับ override รายบ่อของร้าน) |
| `src/domain/` | Logic ล้วน (`alerts.ts`, `energy.ts`, `errors.ts`, `freshness.ts`, `history.ts`, `onboarding.ts`, `ota.ts`, `overview.ts`, `permissions.ts`, `pond.ts`, `pondHistory.ts`, `power.ts`, `pumpForm.ts`, `roles.ts`, `rules.ts`, `runs.ts`, `settingsText.ts`, `shopForms.ts`, `tiles.ts`, `today.ts`, `values.ts`, `wash.ts`, `wifi.ts`, `bind.ts`, `format.ts`) | `permissions.ts` อ่าน `thingsboard/rpc_policy.json` และมี `roleOf`/`isBlockedRole` ภายใต้ archive flag (`family` → `customer`, `technician` ถูกบล็อก) · `power.ts` มี `readNumber(v, fault)` กันค่าค้าง |
| `src/pond/`, `src/alerts/`, `src/settings/`, `src/shop/` | Feature hooks (ข้อมูลสด, สั่งงาน, ตั้งค่า, จัดการร้าน) | `pondStore.ts` (shared ref-counted WS + `WS_GRACE_MS` + `snapshotSeq`), `usePumpJobSettle.ts` (รอ `snapshotSeq` ใหม่ก่อน gap check หลัง WS ปิด), `useBoardSave` (ทางตรง), `useShopSave` (ทางร้าน `applyViaShop`), `useRuns`, `useGraphData` |
| `src/screens/pond/` | หน้าบ่อลูกค้า (Phone overview + Desk split + Water, Pump, Cooling, Wash, Power, Working, Picker, StopSheet, `CallShop`) | `PondRoute.tsx` เปิด live stream ร่วมกันผ่าน `PondLive.tsx` (`?preview=1` สำหรับร้านดูแบบอ่านอย่างเดียว; `CallShop` ลิงก์ไป `/settings/contact`) |
| `src/screens/graph/` | `GraphScreen.tsx`, `GraphViews.tsx`, `GraphFullScreen.tsx`, `graphHelpers.ts` | กราฟอุณหภูมิ/pH/ไฟฟ้า (`LineChart` + auto-thinning X-axis ticks + เต็มจอแนวนอน; แสดงเฉพาะ `kWh`/`W` ระหว่าง `powerCost: true`) |
| `src/screens/alerts/` | `AlertsScreen.tsx`, `AlertsFeedTab.tsx`, `AlertDetailScreen.tsx`, `RulesTab.tsx`, `RuleEditScreen.tsx`, `NotifyPrefsSections.tsx`, `ChannelsTab.tsx`, `TelegramLinkScreen.tsx` | แจ้งเตือน กฎลูกค้า (`1..999`) ช่องทางอิสระ (`NotifyPrefsSections` ใช้ร่วมกับฝั่งร้าน) และรับทราบ (มี Dialog ยืนยันเมื่อ impersonate) |
| `src/screens/settings/`, `src/screens/start/` | Hub หน้าตั้งค่า (`settingsMeta.ts`, `SafeRange`, `PumpTimer`, `WashTimer`, `Guard`, `Wifi`, `People`*, `Notify`, `ShopInfo`, `Phone`, `Display`, `PasswordPanel`, `UnitPricePanel`*) และ `/start` wizard (3 ขั้น + พร้อมแล้ว) | บน `narrow`/`desk` ใช้ **Hub Grid + Focused Edit (`SettingsSplit`)** ผ่าน `SettingsPane` (`hideHeading`, เนื้อหาใช้ `h2`); `phone` รองรับ `navStyle` (`bottom`/`top`/`drawer`) · `ShopInfoScreen` คือ `/settings/contact` รวมศูนย์ใช้ร่วมทุกบ่อ · *`People` (`pondPeople: true`) และ `UnitPrice` (`powerCost: true`) redirect กลับ `/settings` |
| `src/screens/shop/` | แอปร้านค้า: `ShopPondsScreen`, `ShopPondScreen`, `ShopPondCustomerSettings`, `ProtectionPanel`, `CoolingPanel`, `CoolingCurveChart`, `ShopRulesPanel`, `ShopAlertsScreen`, `CustomersScreen`, `CustomerDetailPanel`, `InviteDrawer`, `inviteRecovery.tsx`, `impersonateError.ts`, `CustomerAccessOverlays`, `PondAccessOverlay`, `ShopOverlay`, `AddPondScreen`, `FirmwareScreen`, `ShopSettingsScreen`, `RolesScreen`*, `TechnicianAccounts`*, `BoardPanel` | `ShopRulesPanel` ส่งกฎร้าน (`1000..64999`) ผ่าน `useShopSave` เท่านั้น · `InviteDrawer`/`inviteRecovery` ใช้ `sendMail: false` + `activationLinkInfo` คัดลอกลิงก์เชิญตรง (ไม่โชว์ URL ใน DOM) · `ShopPondCustomerSettings` นำ `SafeRangeBody`, `PumpTimerBody`, `WashTimerBody`, `WifiBody` มาแก้ใต้ `/shop/pond/:deviceId/{safe,pump,wash,wifi}` · *`RolesScreen`/`TechnicianAccounts` เก็บไว้หลัง `shopStaff: true` |
| `src/screens/login/` | `LoginScreen.tsx`, `SetPasswordScreen.tsx`, `fields.tsx`, `validate.ts` | Concept B Minimalist Centered Card บน F Design System (`styles/f/login.css`, `AuthShell`, `EnteringOverlay`, `LoginField`), เปิดตรงเข้าฟอร์ม, สลับธีม Light/Dark ผ่าน `guestTheme.ts` |
| `src/ui/` | Component presentation ล้วน (ไม่รู้จัก domain ข้อมูล ThingsBoard) | ใช้ `tokens.css` และ `styles/f/*.css` เท่านั้น (`Button`, `Dialog`, `Drawer`, `LineChart`, `Gauge`, `PumpButton`, `DataTable`, `BrandLogo`, `NavStylePicker`, `TopTabs`, `SettingsHub*`/`SettingsSplit`/`SettingsBackBar`, `TextArea` ฯลฯ) — ทุกตัวต้องปรากฏบน `/_ui` (`devUi.test.tsx`) |
| `src/styles/` | `tokens.ts`, `tokensCss.ts`, `contrast.ts`, `f/*.css` (`base`, `controls`, `status`, `list`, `shell`, `overlay`, `chart`, `pond`, `alerts`, `settings`, `start`, `shop`, `login`, `icon`, `tokens`) | CSS F ทั้งหมดอยู่ใต้ `.f` |
| `e2e/mock-tb/`, `scripts/` | Mock ThingsBoard + Mock Notify (`server.mjs`), `dev-mock.mjs` (รองรับ `preview:mock` + `appUrl`), `size.mjs`, `gen-icons.mjs` | `npm run dev:mock` รัน `server.mjs` ในโหมด `simulate: true` · `npm run preview:mock` บิลด์และเปิดพรีวิวที่พอร์ต `4173` |
| `deploy/` | `nginx.conf` (security headers + `/notify/` proxy), `docker-compose.yml`, `deploy.sh` | Serve static `dist/`, fallback SPA และ reverse-proxy `/notify/` → `http://fp-notify:8787/` |

---

## 4. ตารางค้นหาเร็ว ("ต้องการทำ X → ไปไฟล์ไหน → ตรวจด้วยอะไร")

| ต้องการแก้ / ตรวจสอบ | ไปที่ไฟล์ | ตรวจยืนยันด้วย |
|---|---|---|
| Login, JWT refresh, Session expired | `src/app/session.tsx`, `src/tb/auth.ts`, `src/screens/login/*` | `e2e/login.spec.ts`, `src/tb/auth.test.ts` |
| เจ้าของเข้าใช้งานในนามลูกค้า (Impersonation) และจัดการบ่อที่ยังไม่ผูก/รอเปิดบัญชี | `src/tb/impersonateStorage.ts`, `src/app/session.tsx`, `src/app/ImpersonationBar.tsx`, `src/screens/shop/impersonateError.ts`, `CustomerDetailPanel.tsx`, `ShopPondScreen.tsx`, `ShopPondCustomerSettings.tsx` (`/shop/pond/:deviceId/{safe,pump,wash,wifi}`) | `src/tb/impersonateStorage.test.ts`, `src/app/session.test.tsx`, `src/app/ImpersonationBar.test.tsx`, `src/screens/shop/customers.test.tsx`, `src/screens/shop/shopPond.test.tsx` |
| การเชื่อมต่อสด WebSocket / Auto-close 60s / `snapshotSeq` / Old values | `src/tb/live.ts`, `src/pond/pondStore.ts`, `src/pond/usePond.ts`, `src/pond/usePumpJobSettle.ts`, `src/domain/freshness.ts` | `src/tb/live.test.ts`, `src/pond/pondStore.test.ts`, `src/screens/pond/commands.test.tsx`, `e2e/bench.spec.ts` |
| สั่งปั๊ม / ล้างกรอง / ชิลเลอร์ฝั่งลูกค้า | `src/pond/usePumpCommands.ts`, `src/pond/commands.ts`, `src/screens/pond/*` | `src/pond/commands.test.ts`, `e2e/pump.spec.ts` |
| ป้องกันคำสั่งอันตราย & ทางของร้าน (`apply_request`) | `thingsboard/rpc_policy.json` (read-only reference), `src/domain/permissions.ts`, `src/tb/shopPath.ts`, `src/shop/useShopSave.ts` | `src/domain/permissions.test.ts`, `src/arch.test.ts`, `e2e/bench.spec.ts` (B10/B10b) |
| แจ้งเตือน / กฎร้าน `1000..64999` / `shop_ack` | `src/domain/alerts.ts`, `src/domain/rules.ts`, `src/screens/alerts/*`, `src/screens/shop/ShopRulesPanel.tsx`, `ShopAlertsScreen.tsx` | `src/screens/alerts/alerts.test.tsx`, `src/screens/shop/shopRules.test.tsx`, `e2e/alerts.spec.ts`, `e2e/shop.spec.ts` |
| ช่องทาง Telegram / Notify / Mutes / People | `src/notify/client.ts`, `src/notify/useNotify.ts`, `src/screens/alerts/ChannelsTab.tsx`, `TelegramLinkScreen.tsx` | `src/notify/client.test.ts`, `e2e/alerts.spec.ts` (N7), `e2e/start.spec.ts` |
| กราฟอุณหภูมิ / pH / ไฟฟ้า & ราคาค่าไฟ | `src/pond/useGraphData.ts`, `src/domain/power.ts`, `src/domain/energy.ts`, `src/screens/graph/*`, `src/ui/LineChart.tsx` | `src/domain/power.test.ts`, `e2e/graph.spec.ts` |
| ตั้งค่าบ่อ (10 หน้า) & `/start` Onboarding | `src/screens/settings/*`, `src/screens/start/StartScreen.tsx`, `src/domain/onboarding.ts` | `e2e/settings.spec.ts`, `e2e/start.spec.ts` |
| Design Tokens, CSS `.f`, Contrast, Tap targets, Bundle Size | `src/styles/tokens.ts`, `src/styles/f/*.css`, `scripts/size.mjs` | `src/arch.test.ts`, `src/styles/*.test.ts`, `npm run size`, `e2e/ui-gallery.spec.ts` |
| จำลองสถานะใน `dev:mock` และข้อมูลจำลอง | `e2e/mock-tb/server.mjs`, `scripts/dev-mock.mjs` | `node --test e2e/mock-tb/server.test.mjs` |
| เทียบดีไซน์ / Look Check (OpenDesign-first) | `design/opendesign/` (`index.html`, `f-*.html`, `dcrender.js`, `koi.jpg`; `design/canvas/project/` เป็น archive) | `node scripts/opendesign-verify/shoot.mjs`, `audit.mjs`, `sync.mjs`, skill `opendesign-look-check` |
