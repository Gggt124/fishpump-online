# สถาปัตยกรรม frontend แอป F

**ฉบับที่ 5 จาก 5:** design system → component → รายละเอียดหน้าจอ → system design → **สถาปัตยกรรม frontend**
**สถานะ:** ร่างรอผู้ใช้ตรวจ (2026-12-10)

**อ้างอิง:**
- [ฉบับที่ 1 design system](2026-12-10-f-design-system.md) · [ฉบับที่ 2 component](2026-12-10-f-components.md) · [ฉบับที่ 3 หน้าจอ](2026-12-10-f-screens.md) · [ฉบับที่ 4 system design](2026-12-10-f-system-design.md)
- [ออกแบบแอป 2026-11-24](2026-11-24-frontend-app-design.md) ข้อ 9 (โครงโค้ดเดิม)

## 1. เจตนา

ผู้ใช้เลือก **ต่อยอดจาก `frontend-app/` เดิม** ไม่เริ่มใหม่ เอกสารนี้บอกว่า:

- โค้ดแต่ละชั้นอยู่ที่ไหน และชั้นไหนเรียกชั้นไหนได้
- หน้าจอเรียกข้อมูล เก็บ cache และสั่งบอร์ดอย่างไร
- หน้าเดียวกันแสดงบนมือถือและคอมอย่างไร โดยมี URL เดียว
- ย้ายจากหน้าตาเดิมไป F ทีละกลุ่มอย่างไร และ test อย่างไร

**ของเดิมที่ดีอยู่แล้วและใช้ต่อ:**
- React 19 · TypeScript · Vite 8 · Tailwind 4 · TanStack Query 5 · react-router 8 · vitest + Testing Library · Playwright + `mock-tb` · PWA
- `tb/` เป็นที่เดียวที่เรียกเน็ต (`TbClient`) · หน้าจอรับ client จาก context
- `domain/` เป็นฟังก์ชันล้วน มี test ครบ
- hook สั่งบอร์ด: `useBoardSave` (ทางตรง) และ `useShopSave` (ทางของร้าน) · กดหนึ่งครั้ง ส่งหนึ่งครั้ง ไม่ส่งซ้ำเอง
- `usePond` (ค่าสดผ่าน WebSocket + REST ครั้งแรก + ค่าเก่า)
- กฎใน `arch.test.ts` ทุกข้อ
- deploy: nginx ตัวเดียวหน้า ThingsBoard (`frontend-app/deploy/`)

**ของที่เปลี่ยน:**
- หน้าตาทั้งหมด (ฉบับที่ 1–3) และชิ้นส่วนใน `ui/`
- router เป็นแบบ data router (หัวข้อ 5)
- query key รวมไว้ที่เดียว (หัวข้อ 6)
- เพิ่ม client ของ `fp-notify` (หัวข้อ 8)
- โครงหน้าจอที่ปรับตามขนาดจอ (หัวข้อ 4)

## 2. ชั้นของโค้ด

```
 screens/      หน้าจอ: ประกอบชิ้นจาก ui/ + เรียก hook ของแต่ละเรื่อง
    │
    ▼
 pond/ alerts/ settings/ shop/ notify/ (hook)    ดึงข้อมูลด้วย TanStack Query · สั่งบอร์ด · ถือสถานะของฟอร์ม
    │                     │
    ▼                     ▼
 domain/  (ฟังก์ชันล้วน)   tb/  +  notify/client   ← ชั้นเดียวที่เรียกเน็ต
                          │            │
                          ▼            ▼
                     ThingsBoard    fp-notify
 ui/  ชิ้นส่วนหน้าตา · รับ props อย่างเดียว · ไม่รู้จักข้อมูล
 app/ router · shell · provider
```

| ชั้น | เรียกได้ | ห้าม |
|---|---|---|
| `ui/` | `ui/` อื่น · `lib/` | `tb/`, hook ข้อมูล, `domain/` ที่รู้จัก ThingsBoard, สี hex |
| `screens/` | `ui/` · hook ของเรื่อง · `domain/` · `app/` (layout, nav) | `fetch`, `tb.rpc` ตรง (ยกเว้นผ่าน hook), `applyViaShop`, สี hex |
| hook ของเรื่อง | `tb/` และ `notify/client` ผ่าน context · `domain/` | JSX ที่เป็นหน้าตา |
| `domain/` | `domain/` อื่น · type จาก `tb/types` | React, เน็ต, เวลาจริง (รับ `now` เป็นพารามิเตอร์) |
| `tb/`, `notify/client.ts` | `fetch`, WebSocket, storage ที่ส่งเข้ามา | React |

**กฎใหม่ใน `arch.test.ts`:**
1. `fetch(` และ `new WebSocket(` มีได้เฉพาะใน `tb/` และ `notify/client.ts`
2. `ui/` ห้าม import จาก `tb/`, `pond/`, `alerts/`, `settings/`, `shop/`, `notify/`
3. `ui/` ห้ามใช้ class สีของ Tailwind (`bg-`, `text-` ตามด้วยชื่อสี) ใช้ class ของ `styles/f/` แทน (ฉบับที่ 2 ข้อ 2.2)
4. `screens/` ห้ามสร้าง query key เอง ต้องใช้ `qk.*` จาก `app/queryKeys.ts` (หัวข้อ 6)
5. ห้ามเขียนที่อยู่ `/notify/` นอก `notify/client.ts`

## 3. โครงโฟลเดอร์

```
frontend-app/src/
  main.tsx                  สร้าง TbClient + NotifyClient แล้ว render <App>
  app/
    App.tsx                 provider ทั้งหมด (Query, Tb, Notify, Session, Display, Theme)
    routes.tsx              ตารางเส้นทางทั้งแอป (หัวข้อ 5)
    queryKeys.ts            qk.* ทุก key (หัวข้อ 6)
    layout.ts               useLayout(): 'phone' | 'narrow' | 'desk'
    FRoot.tsx               root .f ของหน้าตา F: class fd · data-layout · data-theme · ชั้นของที่ลอยทับ (ฉบับที่ 2 ข้อ 8)
    shells/                 ShellProvider + useShell() (kind, tabs, role และ ToastHost ตัวเดียว) · AppShell (โครงหน้าอย่างเดียว) · nav.ts · NotFound · RequireRole
    frames.tsx              PageFrame, DetailFrame, FormFrame, SettingsFrame, DetailHost (หัวข้อ 4)
    unsaved.tsx             useFormDraft() · useUnsavedGuard() → { dialog, leave }
    devUi.tsx               หน้า /_ui (dev เท่านั้น) ฉบับที่ 2 ข้อ 12
  tb/                       เดิม + ฟังก์ชันใหม่ตามฉบับที่ 4 (หัวข้อ 7)
  notify/
    client.ts               NotifyClient (fetch ไป /notify)
    context.tsx             NotifyProvider, useNotify()
    useNotifyPrefs.ts       ค่าแจ้งต่อคน · Telegram · mutes
    usePondPeople.ts        คนที่ดูบ่อนี้ได้
  domain/                   เดิม + ruleOwner.ts, energy.ts, wash.ts, shopAck.ts, onboarding.ts
  pond/                     เดิม + useWash.ts, usePower.ts
  alerts/                   เดิม + useRules.ts, useShopAck.ts
  settings/                 เดิม (useBoardSave, useDisplay, useWifiScan, useShop)
  shop/                     เดิม (useShopSave, useShopPonds, useShopProfile) + useBatchFirmware.ts
  screens/
    pond/ graph/ alerts/ settings/ login/ start/ shop/     หนึ่งไฟล์ต่อหน้า (ชื่อตามฉบับที่ 3)
  ui/                       ชิ้นส่วนตามฉบับที่ 2
  styles/
    f/                      base, controls, status, list, shell, overlay, chart (ฉบับที่ 2 ข้อ 2.2)
    tokens.ts → tokens.css  token ของ F (สร้างจาก tokens.ts เหมือนเดิม)
  lib/                      ของช่วยทั่วไป (copyText, utils)
  test/                     fakeTb, fakeNotify, renderApp, …
```

**ย้ายที่จากของเดิม:**
- `App.tsx` → `app/App.tsx` + `app/routes.tsx`
- `session.tsx`, `theme.tsx` → `app/`
- `shop/queryKeys.ts` และ key ที่กระจายอยู่ในหน้าจอ → `app/queryKeys.ts`
- `ui/useWide.ts` → แทนด้วย `app/layout.ts`

**ไฟล์หน้าจอ:** ชื่อตามหน้าในฉบับที่ 3 เช่น `screens/pond/WashScreen.tsx`, `screens/alerts/RulesScreen.tsx`, `screens/shop/ShopPondTechScreen.tsx` · หน้าที่ยาวเกิน ~300 บรรทัดให้แยกส่วนย่อยไว้ข้างๆ (`PondScreen.parts.tsx`)

## 4. หน้าเดียว หลายขนาดจอ

ฉบับที่ 3 ข้อ 2 ตัดสินแล้วว่าหนึ่งหน้ามี URL เดียวบนทุกขนาดจอ แต่บนคอมบางหน้าเปิดเป็น Drawer ทับหน้าแม่ บางหน้าอยู่ใน Inspector หรือการ์ดตั้งค่า

### 4.1 ทางที่พิจารณา

| ทาง | ทำอย่างไร | ผล |
|---|---|---|
| **A. route ซ้อน + กรอบตามจอ (เลือก)** | หน้าย่อยเป็น route ลูกของหน้าแม่ บนคอมหน้าแม่ render `<Outlet>` ลงใน Drawer · บนมือถือหน้าแม่ไม่ render ตัวเอง ให้หน้าลูกเต็มจอ | เปิดลิงก์ตรงหรือกด refresh ได้หน้าเดิมทุกขนาดจอ · ปุ่มย้อนของเบราว์เซอร์ปิด Drawer ได้เอง |
| B. modal ตาม `location.state` | เปิด Drawer โดยจำหน้าพื้นหลังไว้ใน state | refresh แล้วพื้นหลังหาย ลิงก์จาก Telegram เปิดแล้วไม่เหมือนกดในแอป · ไม่เลือก |
| C. หน้าแยกสองชุด (มือถือ/คอม) | แต่ละจอมีไฟล์หน้าจอของตัวเอง | โค้ดซ้ำสองเท่า แก้ที่เดียวลืมอีกที่ · ไม่เลือก |

### 4.2 กรอบ (frame) สี่แบบ

ไฟล์หน้าจอเขียนแค่ **เนื้อหา** แล้วห่อด้วยกรอบที่บอกชนิดของหน้า กรอบเลือกเองตาม `useLayout()`

| กรอบ | ใช้กับ | มือถือ | คอม (และ 768–1023) |
|---|---|---|---|
| `PageFrame` | หน้าหลักของแท็บ | AppBar + เนื้อหา + BottomNav | TopBar + PageHeader + เนื้อหา ในแถบซ้าย |
| `DetailFrame` | หน้ารายละเอียดอุปกรณ์ ดูอย่างเดียว | หน้าลึก (AppBar มีปุ่มย้อน) + BottomNav | Drawer ทับหน้าแม่ (คอม) · Drawer เต็มสูง (narrow) |
| `FormFrame` | หน้าฟอร์มที่จบด้วยปุ่มบันทึก | หน้าลึก ไม่มี BottomNav + SaveBar ปักล่าง | Drawer หรือ SettingsCard กว้าง ~640 ตามฉบับที่ 3 ข้อ 2 · SaveBar อยู่ท้ายการ์ด |
| `SettingsFrame` | หมวดตั้งค่า | หน้าลึก | SettingsLayout: SettingsNav ซ้าย + การ์ดขวา |

**ตัวอย่าง:**

```tsx
// screens/pond/WashScreen.tsx
export function WashScreen() {
  const { pondId } = useParams()
  const wash = useWash(pondId!)
  return (
    <DetailFrame title="ล้างกรอง" state={wash.state}>
      <WashHero view={wash.view} onStop={wash.stop} onStart={wash.start} busy={wash.busy} />
      …
    </DetailFrame>
  )
}
```

- `state` ของกรอบคือสถานะหน้าตามฉบับที่ 3 ข้อ 3.1 (`loading` / `loadError` / `phoneOffline` / `boardOffline` / `ready`) กรอบแสดง Skeleton, Note หรือ AlertStrip ให้เอง หน้าจอไม่ต้องเขียนซ้ำ
- สถานะที่เหลือของข้อ 3.1 ไม่ได้อยู่ในกรอบ: **หลุดจากระบบ** เป็น Dialog ของ shell ทับทุกหน้า (ฟอร์มไม่หาย) · **ไม่มีสิทธิ์** และ **ไม่พบ** ส่งกลับหน้าหลักของแท็บพร้อม Toast (หัวข้อ 5)
- **หน้าแม่บนคอม:** `PondScreen` render ภาพรวมแล้ววาง `<Outlet />` ใน `Drawer` ของ `app/shells` · พอ URL กลับมาที่ `/pond/:id` Drawer ก็ปิด
- **`useLayout()`** ใช้ `matchMedia` ตามจุดตัดของฉบับที่ 1 (<768 phone · 768–1023 narrow · ≥1024 desk) · test ตั้งค่าได้ผ่าน `renderApp(…, {layout})` (มีแล้ว: ตั้งความกว้างจอ 390 / 900 / 1280 และคืนค่าหลัง test)

## 5. เส้นทาง (router)

**เปลี่ยนเป็น data router** (`createBrowserRouter` + `RouterProvider`) เพราะ:
- `useBlocker` ใช้ถามก่อนออกจากฟอร์มที่ยังไม่บันทึก (ฉบับที่ 3 ข้อ 3.3) และ react-router 8.5.3 ให้ใช้เฉพาะใน data router (ตรวจแล้ว)
- route แบบ `lazy` แยกไฟล์ของแอปร้านออกจากแอปลูกค้า (หัวข้อ 12)

**ไม่ใช้ loader/action ของ router ดึงข้อมูล** ให้ TanStack Query ทำเหมือนเดิม เพื่อให้ cache และค่าสดอยู่ที่เดียว

**ตาราง (`app/routes.tsx`):**
- เส้นทางทั้งหมดตามฉบับที่ 3 ข้อ 4.1–4.2 **ยืนยันตามนั้น** มีแก้หนึ่งจุด: ชื่อพารามิเตอร์ใช้ `:pondId` แทน `:id` เพื่ออ่านง่ายในโค้ด (URL จริงเหมือนเดิม)
- โครงซ้อน:

```
/login, /login/createPassword, /login/resetPassword        (ไม่ต้อง login)
<RequireSession>
  /start                                                    เริ่มใช้ครั้งแรก (ไม่มีแถบเมนู)
  <FRoot> <ShellProvider kind="customer">                   แถบเมนูลูกค้า 4 แท็บ (แทน CustomerShell)
    /pond → /pond/:pondId
      /pond/:pondId                    PageFrame
        water/:kind, pump, cooling, wash, power             DetailFrame (ลูก)
        working/:job                                        DetailFrame (ลูก)
    /graph, /graph/full
    /alerts, /alerts/rules, /alerts/channels                PageFrame (ส่วนของแท็บ = Tabs ผูก URL)
      /alerts/:alarmId, /alerts/rules/:ruleId               DetailFrame
      /alerts/rules/new, /alerts/telegram                   FormFrame
    /settings → หมวดแรก
      /settings/:pondId/{safe,pump,wash,wifi,people}       SettingsFrame / FormFrame
      /settings/:pondId/guard                               SettingsFrame (ดูอย่างเดียว)
      /settings/{shop,phone,display}
  <RequireRole shop> <FRoot> <ShellProvider kind="shop">   แถบเมนูร้าน 4 แท็บ (lazy · แทน ShopShell)
    /shop · /shop/pond/:pondId/{tech,board,history,…} · /shop/customers/… · /shop/alerts/… · /shop/settings · …
    <RequireRole owner> /shop/techs, /shop/info
/_ui                                                        dev เท่านั้น (import.meta.env.DEV)
*                                                           ส่งกลับหน้าหลัก + Toast "ไม่พบหน้านี้"
```

**ส่งต่อ URL เดิม:**
- `/graph/power` → `/graph?k=power`
- `/shop/ponds` → `/shop`
- `/settings/{pump,safe,guard,wifi}` (ไม่มีบ่อ) → `/settings` (เดิม)
- URL ที่ไม่รู้จัก หรือ id ที่ไม่มีหรือไม่ใช่ของเรา: ส่งกลับหน้าหลักของแท็บ พร้อม Toast "ไม่พบหน้านี้" (ฉบับที่ 3 ข้อ 3.1) · เดิมส่งกลับเงียบๆ ไม่มี Toast
- ช่างเปิด URL ของเจ้าของร้านตรงๆ: ส่งกลับ `/shop/settings` พร้อม Toast "เฉพาะเจ้าของร้าน"

**กลับหลัง login:** `RequireSession` จำ `location` ที่ตั้งใจไปไว้ใน state ของ `/login` แล้ว `LoginScreen` พากลับหลัง login สำเร็จ (ลิงก์ Telegram ฉบับที่ 4 ข้อ 11 #14) · ปลายทางต้องเป็น path ในแอปเท่านั้น (ขึ้นต้นด้วย `/` ไม่ใช่ `//`)

**ครั้งแรก:** หลัง login ถ้า user settings ไม่มี `fishpump.onboarded_at` และเป็นลูกค้า ให้ไป `/start` ก่อน

**แท็บที่เป็นส่วนของหน้า** (แจ้งเตือน 3 ส่วน, หน้าบ่อร้าน 4 ส่วน): ใช้ `Tabs` ที่ผูกกับ URL ไม่ใช่ state ในหน้า กดย้อนจึงกลับส่วนเดิม

## 6. ข้อมูล: TanStack Query

### 6.1 query key ที่เดียว

```ts
// app/queryKeys.ts (ตามโค้ดตอนจบเฟส 0: array เดิมทุกตัว)
export const qk = {
  ponds: (userId: string | undefined) => ['ponds', userId],
  pondSummary: (pondId: string) => ['pond-summary', pondId],
  alarms: (pondId: string) => ['alarms', pondId],
  alarmsCleared: (pondId: string) => ['alarms-cleared', pondId],
  graph: (pondId: string, range: string, kind: string) => ['graph', pondId, range, kind],
  today: (pondId: string, what: string, midnight: number) => ['today', pondId, what, midnight],
  history: (pondId: string, key: string) => ['history', pondId, key, 'day'],
  alarmCount: (pondId: string, type: string, since: number) => ['alarmCount', pondId, type, since],
  shopContact: (customerId: string | null | undefined) => ['shop', customerId],
  pondHistory: (pondId: string, since: number) => ['pond-history', pondId, since],
  customers: () => ['shop-customers'],
  customerUsers: (customerId: string) => ['customer-users', customerId],
  shopDevices: (userId?: string) => ['shop-devices', userId],
  shopProfile: () => ['shop-profile'],
  fwPackages: () => ['fw-packages'],
  deviceFw: (pondId: string) => ['device-fw', pondId],
  deviceFirmware: (pondId: string) => ['device-firmware', pondId],
  admins: () => ['tenant-admins'],
  provisionInfo: (userId: string | undefined) => ['provision-info', userId],
  addDevices: () => ['add-devices'],
  addSnap: (deviceId: string | null) => ['add-snap', deviceId],
  userSettings: () => ['user-settings'],
}
export const qkRoot = (name: QkRoot) => [name]   // ล้างทั้งกลุ่ม
```

- key ของเฟสถัดไป (`energyMonth`, `ruleMeta`, `notify.me / mutes / people`) เพิ่มพร้อมหน้าที่ใช้ ในรูปเดียวกัน (ชื่อเรื่องขึ้นก่อน)

- key ขึ้นต้นด้วยชื่อเรื่อง จึงล้างทั้งกลุ่มได้ (`['alarms']` ล้างทุกบ่อ)
- ค่าเดิมที่ใช้อยู่ (`'alarms'`, `'ponds'`, `'shop-customers'` …) คงชื่อเดิม test เก่าจึงไม่ต้องแก้
- **ไม่ใส่ค่าสดใน Query:** ค่าสดของบ่อมาจาก `usePond` (WebSocket) ซึ่งเป็น state ของ hook ไม่ใช่ cache

### 6.2 อายุ cache ตามชนิดข้อมูล

ค่าเริ่มต้นใน `QueryClient` คงเดิม: `retry: 1`, `refetchOnWindowFocus: true`, `staleTime: 10 s`, `networkMode: 'always'`

| ข้อมูล | staleTime | ดึงซ้ำเอง | เหตุผล |
|---|---|---|---|
| alarm ที่ยังไม่ ack | 10 s | ทุก 30 s + เมื่อ `dry_run_state` เปลี่ยน (เดิม) | ต้องเห็นเรื่องใหม่เร็ว |
| alarm 90 วัน (รายการ) | 30 s | — | เปิดหน้าแล้วดึง |
| กราฟ 24 ชม. | 60 s | ทุก 5 นาทีถ้าหน้าเปิดอยู่ | ข้อมูลมาทุก 30 s แต่ย่อเป็นช่วง 5 นาที |
| กราฟ 7 / 30 วัน · พลังงานเดือนนี้ | 10 นาที | — | เปลี่ยนช้า |
| วันนี้ (ปั๊มเปิดรวม, kWh วันนี้) | 60 s | ทุก 60 s ถ้าหน้าเปิด | — |
| ข้อมูลร้าน · ช่างประจำบ่อ | 10 นาที | — | แทบไม่เปลี่ยน (เดิมใช้ 10 นาที) |
| ลูกค้า ผู้ใช้ OTA package | 30 s | — | ร้านแก้แล้วล้าง key ทันที |
| `fp-notify` ค่าของฉัน | 60 s | ระหว่างรอเชื่อม Telegram ทุก 3 s | ฉบับที่ 4 ข้อ 5 |
| สถานะอัปเดตบอร์ดหลายตัว | 0 | ทุก 5 s ระหว่างมีบอร์ดกำลังอัปเดต | — |

### 6.3 หลังเขียนแล้วล้างอะไร

ทุก hook ที่เขียนข้อมูลล้าง key ตามตารางนี้ (เขียนไว้ใน hook ไม่ใช่ในหน้าจอ):

| เขียน | ล้าง |
|---|---|
| ack (ลูกค้า) · ร้าน ack | `alarms`, `alarms-cleared` |
| กฎ (`alarms.rules.set/delete`) | ไม่ต้องล้าง: `alarm_rules` เป็น attribute ที่มาทาง WebSocket · ล้าง `rule-meta` |
| ตั้งค่าบอร์ด (`pump.config.set` …) | ไม่ต้องล้าง: ค่าใหม่มาทาง WebSocket |
| ร้านเชิญ/ลบ user | `customer-users`, `tenant-admins` |
| สร้างลูกค้า · เพิ่มบ่อ | `shop-customers`, `ponds`, `shop-devices` |
| กำหนด firmware | `shop-devices`, `device-fw` |
| ข้อมูลร้าน | `shop` (ทุก customer) |
| ค่าแจ้ง · Telegram · mutes | `notify` |
| user settings (หน้าตา, onboarded) | ไม่ใช้ Query: `useDisplay` ถือเอง (เดิม) |

## 7. การเขียนและการสั่ง

ทุกทางเขียนมีกติกาเดียวกัน: **กดหนึ่งครั้ง ส่งหนึ่งครั้ง ไม่ส่งซ้ำเอง กดซ้ำระหว่างรอไม่ส่งเพิ่ม ข้อผิดพลาดแปลไทยผ่าน `explainError`** และห้ามบอกว่าทำแล้วก่อนได้คำตอบ

| hook | ไปที่ | ใช้กับ | สถานะ |
|---|---|---|---|
| `useBoardSave(pondId)` | RPC สองทางตรงถึงบอร์ด | ตั้งค่าบอร์ดของลูกค้า · กฎของลูกค้า · ช่วงปกติ | มีแล้ว ขยายให้หน้าแจ้งเตือนใช้ด้วย |
| `pond/commands` + `runJob` | RPC สองทาง | ปั๊ม ชิลเลอร์ ล้างกรอง (ปุ่มที่ไม่ใช่ฟอร์ม) | มีแล้ว · เพิ่มล้างกรองหยุด/เริ่มรอบ |
| `useShopSave(pondId)` | asset ร้าน `apply_request` | ค่าที่อันตราย · กฎร้าน (ช่วง id ร้าน) | มีแล้ว · เพิ่มกฎร้าน |
| `useTbWrite()` | REST ของ ThingsBoard | ack, `shop_ack`, `rule_meta`, `shop_info`, `tech`, user phone, label | ใหม่ (รวมการเขียน REST ที่ไม่ใช่ RPC) |
| `useNotifyWrite()` | `fp-notify` | ค่าแจ้ง mutes Telegram ทดสอบ | ใหม่ |

**ฟอร์ม:**
- `useFormDraft(saved)` ถือร่างที่แก้ · `dirty` · `reset()` · คิดจากค่าที่บอร์ดส่งมา ถ้าค่าบนบอร์ดเปลี่ยนระหว่างแก้ ให้คงร่างไว้และแสดง Note "ค่าบนบอร์ดเพิ่งเปลี่ยน" (ไม่ทับร่างเงียบๆ)
- `useUnsavedGuard(dirty, save)` ใช้ `useBlocker` แสดง Dialog บันทึก / ทิ้งที่แก้ / แก้ต่อ (ฉบับที่ 3 ข้อ 3.3) และ `beforeunload` ตอนปิดแท็บ · คืน `{ dialog, leave }`: หน้า render `dialog` · หลังหน้าบันทึกเองสำเร็จ (ฉบับที่ 3 ข้อ 3.2: Toast `done` แล้วกลับ) ให้ออกด้วย `leave('..')` หรือ `leave(-1)` ซึ่งไม่ถาม เพราะร่างยัง `dirty` อยู่จนค่าใหม่มาทาง WebSocket
- Toast ของการบันทึกและคำสั่งเรียกจาก `useToast()` ได้ทุกที่ใต้ `ShellProvider` (ซึ่งถือ `ToastHost`) และอยู่ต่อหลังเปลี่ยนหน้า
- SaveBar อ่าน `busy` / `error` / `done` จาก hook เขียน · หมดเวลา 10 วินาทีแสดง Note ตามฉบับที่ 3 ข้อ 3.2

**กฎในโค้ดที่คงไว้:** หน้าใน `screens/settings/` ห้ามเรียก `tb.rpc` ตรง · `applyViaShop` เรียกได้แค่ `useShopSave` · หน้าลูกค้าห้ามมีทางของร้าน · ชื่อคำสั่งอันตรายอ่านจาก `rpc_policy.json` เท่านั้น

## 8. `fp-notify` ในแอป

```ts
// notify/client.ts
export interface NotifyClient {
  me(): Promise<NotifyMe>
  savePrefs(p: { levels: { warning: boolean; info: boolean }; quiet: { on: boolean; from: string; to: string } }): Promise<void>
  linkTelegram(): Promise<{ url: string; expiresAt: number }>
  telegram(): Promise<NotifyMe['telegram']>
  testTelegram(): Promise<{ ok: true } | { ok: false; error: 'not_linked' | 'blocked' | string }>
  unlinkTelegram(): Promise<void>
  mutes(): Promise<{ deviceId: string; ruleId: number }[]>
  setMute(deviceId: string, ruleId: number, muted: boolean): Promise<void>
  people(deviceId: string): Promise<{ name: string; role: 'customer' | 'family' | 'owner' | 'technician' }[]>
}
export function createNotifyClient(env: { fetch: typeof fetch; token: () => Promise<string | null>; base: string }): NotifyClient
```

- **token:** ใช้ JWT ตัวเดียวกับ ThingsBoard ผ่าน `tb.token()` (ต้องเปิด `token()` ใน `TbClient` ซึ่งตอนนี้อยู่ใน `http`) · ได้ 401 ให้ลอง refresh ของ `tb/http` หนึ่งครั้งแล้วค่อยถือว่าหลุด
- **ที่อยู่:** `/notify` บน origin เดียวกัน · dev: Vite proxy `/notify` → `FP_NOTIFY_URL` (ค่าเริ่ม `http://localhost:8787`) · production: nginx `location /notify/` ใน `deploy/nginx.conf`
- **เมื่อ `fp-notify` ล่ม:** หน้าที่ใช้ (ช่องทาง เชื่อม Telegram คนที่ดูบ่อนี้ได้ ป้าย "ไม่เด้ง") แสดง Note "ตั้งค่าแจ้งเตือนไม่ได้ตอนนี้ ลองใหม่ภายหลัง" ส่วนอื่นของแอปทำงานปกติ · ห้ามทำให้หน้าบ่อหรือหน้าแจ้งเตือนทั้งหน้าพัง
- **test:** `test/fakeNotify.ts` แบบเดียวกับ `fakeTb` · e2e เพิ่มเส้นทาง `/notify/*` ใน `e2e/mock-tb/server.mjs`

## 9. ค่าสด

- `usePond(pondId)` คงเดิม: WebSocket 1 เส้นต่อบ่อที่เปิดอยู่ · REST ครั้งแรกเติมหน้าทันที · `now` เดินทุกวินาที · เส้นหลุดเกิน 10 วินาทีถือว่าค่าอาจไม่จริง · ค่าเก่าเกิน 90 วินาที (`domain/freshness`)
- **หน้าบ่อของลูกค้าบนคอม:** หน้าแม่กับ Drawer ใช้ `usePond` ของบ่อเดียวกัน ต้องไม่เปิดเส้นซ้ำ · ทำโดยยก `usePond` ขึ้นไปที่ `PondScreen` แล้วส่งผ่าน context `PondLiveProvider` ให้หน้าลูก
- **แถบซ้ายบนคอม** (รายการบ่อพร้อมสถานะ): ใช้ `pond-summary` ที่ดึงทุก 60 วินาที (เดิม `usePonds`) ไม่เปิด WebSocket ทุกบ่อ
- **ร้าน:** `useShopPonds` ใช้ `pond-summary` ชุดเดียวกัน ดึงทุก 60 วินาที (เดิม) · ฉบับที่ 4 ข้อ 14: เกิน 50 บ่อค่อยเปลี่ยนเป็น WebSocket แบบ entity data query
- **แอปอยู่เบื้องหลัง:** WebSocket ปิดเมื่อหน้าถูกซ่อนเกิน 60 วินาที แล้วเปิดใหม่เมื่อกลับมา (ประหยัดแบตมือถือ) · **ต้องเพิ่ม** ใน `tb/live` เพราะตอนนี้ยังไม่มี

## 10. หน้าตาและธีม

- **token:** `styles/tokens.ts` ของ F แทนของเดิม แล้วสร้าง `tokens.css` (สว่าง + `[data-theme="dark"]`) เหมือนเดิม · test `contrast.test.ts` ตรวจคู่สีตามฉบับที่ 1
- **CSS:** `styles/f/*.css` ตามฉบับที่ 2 ข้อ 2.2 · `fp.css`, `shop.css`, `app.css` ลบเมื่อย้ายกลุ่มสุดท้ายเสร็จ
- **ระหว่างย้าย:** หน้าตาเก่าและ F อยู่ร่วมกันใน branch ได้ เพราะ CSS ของ F ทุกตัวอยู่ใต้ class `.f` ที่ root ของ shell ใหม่ · หน้าที่ยังไม่ย้ายไม่โดน
- **density:** `FRoot` ใส่ `.fd` เมื่อ `useLayout()` เป็น `desk` หรือ `narrow` (ฉบับที่ 2 ข้อ 2.3) พร้อม `data-layout`
- **ธีมและขนาดตัวหนังสือ:** `useDisplay` เดิม (ThingsBoard user settings + สำเนาในเครื่อง) · `ThemeProvider` ตั้ง `data-theme` ของหน้าเดิม ส่วนหน้า F ได้ `data-theme` ที่ root `.f` จาก `FRoot` (ไม่ใช่ `<html>` ฉบับที่ 1 ข้อ 13) · `TEXT_SCALE` ตั้ง font-size ที่ root (เดิม)
- **ไอคอน:** Solar แบบเลือกเฉพาะที่ใช้ (ฉบับที่ 2) รวมเป็นไฟล์ SVG sprite หรือ component ต่อไอคอน · ห้ามโหลดชุดไอคอนทั้งชุด

## 11. สิทธิ์ในแอป

- `domain/permissions.ts` เพิ่ม `family` ใน `Role` · `roleOf()` อ่าน `fishpump_role` ของ customer user ด้วย
- เพิ่ม `can(role, action)` เป็นตารางเดียวตามฉบับที่ 4 ข้อ 10 เช่น `can(role, 'rules.editOwn')` · หน้าจอเรียก `can()` แทนการเทียบ role เอง
- `RequireRole` กันเส้นทาง (`shop`, `owner`) · สิ่งที่ทำไม่ได้แสดงตามฉบับที่ 3 ทีละหน้า: เมนูเฉพาะเจ้าของร้านมีกุญแจ (กดแล้ว Toast) · ปุ่มแก้ที่คนในบ้านทำไม่ได้ซ่อน (ฉบับที่ 4 ข้อ 10) · ป้าย "เปิดเสมอ" ของกฎอันตราย
- test: ตารางสิทธิ์ทั้งตารางใน `permissions.test.ts` (ทุก role × ทุก action)

## 12. ประสิทธิภาพ

- **แยกไฟล์:** แอปร้าน (`/shop/*`) และ `/_ui` โหลดแบบ `lazy` · กราฟเต็มโหลดแบบ `lazy`
- **งบขนาด:** JS แรกของลูกค้า (gzip) ไม่เกิน 250 KB · ใส่ test ตรวจขนาดหลัง `vite build` (สคริปต์ `npm run size`)
- **ตัวเลขที่ต้องผ่านบนมือถือรุ่นกลาง ผ่าน LAN:** เปิดหน้าบ่อจากแอปที่ติดตั้งแล้ว เห็นค่าภายใน 2 วินาที
- **ภาพเคลื่อนไหว:** ใช้ CSS transition ตาม `--m` เป็นหลัก · `motion` ใช้เฉพาะที่ต้องการ (Sheet ลาก, Toast)
- **PWA:** คงเดิม (`pwa.ts`) · ไฟล์ใหม่ของ F อยู่ใน precache อัตโนมัติ

## 13. test

| ชั้น | เครื่องมือ | ตรวจอะไร |
|---|---|---|
| `domain/` | vitest | ทุกฟังก์ชันใหม่ (`ruleOwner`, `energy` รวมกรณีรีเซ็ตกลางวัน, `wash`, `shopAck`, `can`) |
| `tb/`, `notify/client` | vitest + `fakeFetch` / `fakeSocket` | path, body, header, error code, timeout |
| `ui/` | Testing Library + axe | props, สถานะมาตรฐาน (ฉบับที่ 2 ข้อ 2.4), ชื่อสำหรับคนอ่านหน้าจอ, คีย์บอร์ด |
| `screens/` | `renderApp` + `fakeTb` + `fakeNotify` | พฤติกรรมตามฉบับที่ 3: สถานะหน้า, ปุ่ม, คำสั่งที่ส่ง, สิทธิ์ · ทุกหน้าใน 3 layout (`phone`, `narrow`, `desk`) อย่างน้อยหน้าละหนึ่ง test ต่อ layout |
| กฎโค้ด | `arch.test.ts` | หัวข้อ 2 |
| ทั้งแอป | Playwright + `mock-tb` | flow หลัก: login → บ่อ → สั่งปั๊ม · บันทึกตั้งเวลา · ack · เชื่อม Telegram · ร้าน: ตั้งค่าช่าง · เพิ่มบ่อ · ที่ 390, 768, 1440 |
| ภาพ | Playwright screenshot | `/_ui` ที่ 390 และ 1440 สว่างและมืด (ฉบับที่ 2 ข้อ 12) · หน้าจอเทียบกับบอร์ด F ให้ผู้ใช้ดูเอง ไม่ใช้ตัดสินผ่าน/ไม่ผ่านอัตโนมัติ |
| bench จริง | `e2e/bench.spec.ts` + checklist | กับ ThingsBoard และบอร์ดจริง ผู้ใช้เป็นคนรัน |

**test เดิม:** ที่ตรวจพฤติกรรมให้เก็บและแก้ให้ผ่านกับหน้าใหม่ · ที่ตรวจหน้าตาเดิม (class, ข้อความหน้าตาเก่า) ให้เขียนใหม่ (ฉบับที่ 3 ข้อ 9)

## 14. ลำดับย้าย

แต่ละขั้นเป็นแผนงานหนึ่งชุด (writing-plans) และ branch หนึ่งเส้น จบขั้นด้วย test ผ่านทั้งหมด + ผู้ใช้ดูบน LAN

| ขั้น | ทำอะไร | จบเมื่อ |
|---|---|---|
| **0 ฐาน** | data router · `app/` · `queryKeys` · `useLayout` · token F · `styles/f` · ชิ้นส่วนใน `ui/` ทั้งหมด · `/_ui` · AppShell + กรอบ 4 แบบ · `useFormDraft` + `useUnsavedGuard` | `/_ui` ตรงกับบอร์ด F-System ทุกกล่อง (ผู้ใช้ตรวจ) · หน้าเดิมยังทำงาน |
| **1 บ่อของลูกค้า** | หน้าบ่อ · น้ำ · ปั๊ม · สั่งเปิดปั๊ม · ชิลเลอร์ · ล้างกรอง · ไฟฟ้า · เลือกบ่อ | test เดิมของบ่อผ่าน · bench สั่งปั๊มกับบอร์ดจริง |
| **2 กราฟ** | กราฟ · กราฟเต็ม · แถบเครื่องทำงาน · kWh วันนี้/เดือนนี้ | ตัวเลข kWh ตรงกับมิเตอร์บนบอร์ด |
| **3 `fp-notify` + แจ้งเตือน** | บริการ `notify/` (แผนแยกของตัวเอง ฉบับที่ 4 ข้อ 6) · client · แจ้งเตือน 3 ส่วน · กฎ · Telegram · rule chain ส่งเหตุการณ์ · ช่วง id กฎ + ย้ายกฎช่วงปกติ | bench ฉบับที่ 4 ข้อ 12 ข้อ 1, 5–7 ผ่าน |
| **4 ตั้งค่าของลูกค้า + เริ่มใช้ครั้งแรก** | ทุกหมวดตั้งค่า · คนที่ดูบ่อนี้ได้ · ร้านที่ดูแล · เบอร์โทร · `/start` | test เดิมของตั้งค่าผ่าน |
| **5 แอปร้าน** | บ่อ · หน้าบ่อ 4 ส่วน · กฎร้าน · ลูกค้า + คนในบ้าน · แจ้งเตือน + ร้าน ack · อัปเดตบอร์ดหลายตัว · ร้าน ช่าง ข้อมูลร้าน · เพิ่มบ่อ | bench ฉบับที่ 4 ข้อ 12 ข้อ 2–4, 8 ผ่าน |
| **6 เก็บกวาด** | ลบ CSS และชิ้นส่วนเก่า · ลบ test หน้าตาเก่า · เช็กขนาด · deploy LAN | ไม่มีไฟล์เก่าเหลือ · ผู้ใช้ทดสอบบนมือถือจริงรอบเต็ม |

- **ขั้น 3 แยกงานเซิร์ฟเวอร์:** บริการ `fp-notify` อยู่ที่ `notify/` ระดับ repo (ไม่อยู่ใน `frontend-app/`) มีแผนและ test ของตัวเอง ทำคู่กับฝั่งแอปได้เพราะคุยกันผ่าน interface ในหัวข้อ 8 และแอปใช้ `fakeNotify` จนกว่าบริการจะพร้อม
- **หน้า login:** ไม่ย้าย (ฉบับที่ 3 ข้อ 9) แต่ได้ token F ไปด้วยในขั้น 0 · ตรวจว่าไม่พัง
- **ระหว่างย้าย:** deploy บน LAN ได้เฉพาะเมื่อจบขั้น ไม่ deploy กลางขั้น

## 15. ที่ผู้ใช้ควรตรวจ (การตัดสินในเอกสารนี้)

1. **route ซ้อน + กรอบตามจอ** (ทาง A หัวข้อ 4) แทน modal ตาม state หรือหน้าแยกสองชุด
2. **เปลี่ยนเป็น data router** เพื่อใช้ `useBlocker` ถามก่อนออก
3. **query key ที่เดียว** `app/queryKeys.ts` และกฎห้ามหน้าจอตั้ง key เอง
4. **ลำดับย้าย 7 ขั้น** (0–6) โดย `fp-notify` เข้ามาในขั้น 3
5. **ปิด WebSocket เมื่อแอปอยู่เบื้องหลังเกิน 60 วินาที** (ของใหม่ใน `tb/live`)
6. **งบขนาด JS 250 KB** และเป้าเห็นค่าใน 2 วินาที
7. **ชื่อพารามิเตอร์ `:pondId`** ในโค้ด (URL จริงเหมือนฉบับที่ 3)

**หลังผู้ใช้อนุมัติทั้ง 5 ฉบับ:** เริ่มเขียนแผนขั้น 0 ด้วย writing-plans
