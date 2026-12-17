# แผนลงมือ: Archive ระบบช่าง/หลายบทบาท และย่อข้อมูลติดต่อลูกค้า

วันที่: 2026-12-17
อิงสเปก: `docs/superpowers/specs/2026-12-17-archive-shop-staff-design.md` (commit `728e881`)
ขอบเขต: `frontend-app/` + `docs/` เท่านั้น · อยู่บน branch ปัจจุบัน · ห้าม push/merge/PR

> หลักการ: ทุกงานเขียนเทสต์ก่อนแก้โค้ด (TDD) · คอมโพเนนต์/โมดูลเดิมเก็บไว้ในไฟล์เดิม ไม่ลบ · ทุกจุดที่ซ่อน/บล็อกเช็ก flag จาก `@/app/features` ที่เดียว · หลังจบแต่ละ task รัน targeted Vitest ของ task นั้น แล้ว commit แยก

---

## Task 0: ตรวจสถานะงานก่อนเริ่ม

**Files:** ไม่แก้ไฟล์

- [ ] รัน `git status --short` เพื่อยืนยันว่าไม่มีไฟล์ของงานอื่นปน (ห้าม stage `frontend-app/e2e/zz-shots.spec.ts`, `design/`, `firmware/.vscode/settings.json`, `docs/superpowers/handoff-2026-12-12-f-phase1.md`, plans เก่าที่ยัง untracked)
- [ ] อ่าน `frontend-app/src/arch.test.ts` และ `frontend-app/src/styles/css.test.ts` อีกรอบก่อนแตะ UI
- [ ] รัน baseline ที่เกี่ยวข้อง: `cd frontend-app && npx vitest run src/domain/permissions.test.ts src/app/routes.test.tsx src/app/shells/ShopF.test.tsx` (ถ้าไฟล์เทสต์ permissions ยังไม่มี ให้ข้ามชื่อนั้น)

---

## Task 1: สร้าง flag กลาง `src/app/features.ts`

**Files:**
- Create: `frontend-app/src/app/features.ts`
- Create: `frontend-app/src/app/features.test.ts`

**Step 1 — เขียนเทสต์ก่อน** `features.test.ts`:

```ts
import { ARCHIVED_FEATURES, archived } from './features'

test('archived features are all off by default', () => {
  expect(ARCHIVED_FEATURES).toEqual({
    shopStaff: true,
    familyRole: true,
    shopExtendedInfo: true,
    shopChromeBox: true,
  })
  expect(archived('shopStaff')).toBe(true)
  expect(archived('familyRole')).toBe(true)
  expect(archived('shopExtendedInfo')).toBe(true)
  expect(archived('shopChromeBox')).toBe(true)
})
```

**Step 2 — รันเทสต์ให้ fail:** `npx vitest run src/app/features.test.ts`

**Step 3 — สร้าง `src/app/features.ts`:**

```ts
/** ฟีเจอร์ที่พักไว้ก่อน (archive) — true = ปิด/ซ่อน, false = เปิดคืน */
export const ARCHIVED_FEATURES = {
  shopStaff: true,
  familyRole: true,
  shopExtendedInfo: true,
  shopChromeBox: true,
} as const

export type ArchivedFeature = keyof typeof ARCHIVED_FEATURES
export const archived = (k: ArchivedFeature): boolean => ARCHIVED_FEATURES[k]
```

**Step 4 — รันเทสต์ผ่าน + typecheck:** `npx vitest run src/app/features.test.ts && npm run typecheck`

**Step 5 — commit:** `git add frontend-app/src/app/features.ts frontend-app/src/app/features.test.ts && git commit -m "feat(frontend): add central archive flags"`

---

## Task 2: ยุบ `family` เป็น `customer` + รู้จักบัญชี `technician` ที่ถูกบล็อก

**Files:**
- Modify: `frontend-app/src/domain/permissions.ts`
- Modify: `frontend-app/src/domain/permissions.test.ts` (ถ้าไม่มีให้สร้าง)
- Modify: `frontend-app/src/app/session.tsx`
- Modify: `frontend-app/src/app/AppStatus.tsx`
- Modify: `frontend-app/src/app/routes.tsx` (เฉพาะ `RequireSession`)

**Step 1 — เขียนเทสต์ `permissions.test.ts`:**
- `roleOf({ ...CUSTOMER, fishpumpRole: 'family' })` คืน `'customer'` (เมื่อ `familyRole` archived)
- `roleOf` ของ `TENANT_ADMIN` + `fishpumpRole: 'technician'` ยังคืน `'technician'`
- `isBlockedRole('technician')` เป็น `true`, `isBlockedRole('owner')`/`'customer'` เป็น `false`
- `canChange('customer', ...)` ทำงานเหมือนเดิม; `PERMISSIONS` ยังครบทุก role (ไม่ลบแถว)

**Step 2 — แก้ `domain/permissions.ts`:**

```ts
import { archived } from '@/app/features'

export function roleOf(user: TbUser): Role {
  if (user.authority !== 'TENANT_ADMIN') {
    return user.fishpumpRole === 'family' && !archived('familyRole') ? 'family' : 'customer'
  }
  return user.fishpumpRole === 'technician' ? 'technician' : 'owner'
}

/** บัญชีช่างเดิมถูกปิดใช้งานเมื่อระบบช่างถูก archive */
export function isBlockedRole(role: Role | null): boolean {
  return !!role && role === 'technician' && archived('shopStaff')
}
```

**Step 3 — `app/session.tsx`:** เพิ่ม `blocked: boolean` ใน `Session` (คำนวณ `isBlockedRole(role)` ใน `useMemo`; `role` ยังคืน `'technician'` ตามเดิม)

**Step 4 — `app/AppStatus.tsx`:** เพิ่ม `BlockedScreen({ onSignOut, theme })` ใช้ `AppStatus` + `Empty`:

```tsx
export function BlockedScreen({ onSignOut, theme }: { onSignOut(): void; theme?: ThemeChoice }) {
  return (
    <AppStatus theme={theme}>
      <Empty
        icon="lock"
        tone="bad"
        title="บัญชีช่างถูกปิดใช้งานชั่วคราว"
        detail="ตอนนี้ระบบรองรับเฉพาะบัญชีเจ้าของธุรกิจและลูกค้า กรุณาออกจากระบบหรือติดต่อเจ้าของธุรกิจ"
        action={{ label: 'ออกจากระบบ', onClick: onSignOut }}
      />
    </AppStatus>
  )
}
```

**Step 5 — `app/routes.tsx` `RequireSession`:** หลังตรวจ `signedOut`/`error` และก่อน `<DisplayProvider>` ให้เช็ก:

```tsx
const { status, retry, blocked, signOut } = useSession()
if (blocked) return <BlockedScreen onSignOut={signOut} theme={theme} />
```

**Step 6 — เขียนเทสต์ `src/app/routes.test.tsx`:**
- technician login (`createFakeTb({ user: { ...OWNER, fishpumpRole: 'technician' } })`) เปิด `/shop` และ `/pond` เห็น `บัญชีช่างถูกปิดใช้งานชั่วคราว` + ปุ่ม `ออกจากระบบ`
- family user เปิด `/pond` ได้และ `SettingsScreen`/`PeopleScreen` เห็นบทบาท `ลูกค้า`

**Step 7 — รัน:** `npx vitest run src/domain/permissions.test.ts src/app/routes.test.tsx src/app/shells/ShopF.test.tsx` และ `npm run typecheck`

**Step 8 — commit:** `git add ... && git commit -m "feat(frontend): block archived technician accounts and fold family into customer"`

---

## Task 3: Guard `/shop*` และ redirect route ที่ archive

**Files:**
- Modify: `frontend-app/src/app/shells/ShopF.tsx`
- Modify: `frontend-app/src/app/routes.tsx`
- Modify: `frontend-app/src/app/routes.test.tsx`
- Modify: `frontend-app/src/app/shells/ShopF.test.tsx`

**Step 1 — แก้ `ShopF.tsx`:** `staff` คำนวณผ่าน helper:

```ts
const staff = role === 'owner' || (!archived('shopStaff') && role === 'technician')
```

ใช้ทั้ง `RequireShop` และ `ShopF` (import `archived`)

**Step 2 — `routes.tsx`:** เมื่อ `archived('shopStaff')`:
- route `/shop/settings/techs` → `<Navigate to="/shop/settings" replace />`
- route `/shop/settings/roles` → `<Navigate to="/shop/settings" replace />`
- คง lazy imports และ component เดิมไว้ (ไม่ลบ) — ทำ helper `if (archived('shopStaff')) return <Navigate .../>` ใน element หรือประกาศ route แยกตาม flag
- `homeOf`: owner → `/shop`, อื่นๆ → `/pond` (technician ถูกบล็อกก่อนหน้าแล้ว จึงไม่ต้องคำนึง)

**Step 3 — อัปเดตเทสต์:**
- บัญชี owner เข้า `/shop/settings/techs` ตรงๆ → อยู่ที่ `/shop/settings` (ไม่เห็น `ช่างในร้าน`)
- `/shop/settings/roles` → redirect `/shop/settings`
- customer เข้า `/shop` → `/pond`
- technician ยังถูกบล็อก (จาก Task 2)
- เทสต์เดิมใน `ShopF.test.tsx` ที่ถือว่า technician เป็น staff ให้ปรับเป็นกรณี owner + ตรวจว่า technician ถูกบล็อกแทน

**Step 4 — รัน:** `npx vitest run src/app/shells/ShopF.test.tsx src/app/routes.test.tsx src/app/deepLink.test.tsx`

**Step 5 — commit:** `git commit -am "feat(frontend): close archived shop staff routes"`

---

## Task 4: `/shop` chrome — ซ่อนกล่องร้าน + ยุบ label

**Files:**
- Modify: `frontend-app/src/app/shells/shopChrome.tsx`
- Modify: `frontend-app/src/screens/shop/shell.test.tsx`
- Modify: `frontend-app/src/screens/shop/overview.test.tsx`

**Step 1 — แก้ `useShopChrome`:**
- `navHeader`: `archived('shopChromeBox') ? undefined : (<div className="shop-storebox">…เดิม…</div>)`
- `staff`: `role === 'owner' || (!archived('shopStaff') && role === 'technician')`
- `roleLabel`: `role === 'owner' ? 'เจ้าของธุรกิจ' : role === 'technician' ? 'ช่าง' : 'ลูกค้า'` (สาขา technician เก็บไว้ให้เปิดคืนได้)
- `navSections` คง `งานของร้าน` 3 รายการเดิม

**Step 2 — อัปเดตเทสต์:** assert ว่า sidebar `/shop` ไม่มีข้อความ `ร้านปลาสวย` ในกล่อง `shop-storebox` (หรือ `ร้านของฉัน`), ยังเห็น `อัปเดตบอร์ด`, `เพิ่มบ่อ`, `การแจ้งเตือนของฉัน`, account detail เป็น `เจ้าของธุรกิจ · …`

**Step 3 — รัน:** `npx vitest run src/screens/shop/shell.test.tsx src/screens/shop/overview.test.tsx`

**Step 4 — commit:** `git commit -am "feat(frontend): hide shop sidebar identity box when archived"`

---

## Task 5: ฝั่งลูกค้า — chrome, CallShop, Settings labels/copy

**Files:**
- Modify: `frontend-app/src/app/shells/customerChrome.tsx`
- Modify: `frontend-app/src/screens/pond/CallShop.tsx`
- Modify: `frontend-app/src/screens/settings/SettingsScreen.tsx`
- Modify: `frontend-app/src/screens/settings/GuardScreen.tsx` (copy ที่เกี่ยวกับร้าน)
- Modify: `frontend-app/src/ui/shell.test.tsx`
- Modify: `frontend-app/src/screens/settings/settingsHub.test.tsx`
- Modify: `frontend-app/src/screens/pond/chrome.test.tsx`
- Modify: `frontend-app/src/screens/settings/guardWifi.test.tsx`

**Step 1 — `customerChrome.tsx`:**
- `detail: shop.phone ? `ร้านที่ดูแล · ${shop.phone}` : 'ร้านที่ดูแล'` (ตัดคำว่า `ช่างดูแล`)
- account detail: `ลูกค้า · ${user.email}`
- คง `tel:` และเงื่อนไขไม่มีข้อมูลร้าน

**Step 2 — `CallShop.tsx`:** default `label = 'โทรหาร้าน'`; อัปเดต comment

**Step 3 — `SettingsScreen.tsx`:**
- `ROLE`: `{ customer: 'ลูกค้า', family: 'คนในบ้าน', owner: 'เจ้าของธุรกิจ', technician: 'ช่าง' }` (family/technician คงไว้เพื่อ compile/เปิดคืน)
- `guard`: `เปิดอยู่ · ร้านตั้งไว้` / `ปิดอยู่ · ติดต่อร้าน`
- `shopSub`: fallback `'ดูข้อมูลติดต่อร้าน'` (เมื่อไม่มีทั้งชื่อและเบอร์)
- `peopleSub` / `คนที่ดูบ่อนี้ได้`: copy คงได้ แต่ปรับ note ในหน้าถัดไป

**Step 4 — `GuardScreen.tsx`:** เปลี่ยนคำ `ช่าง` → `ร้าน` ตามสเปก เช่น `ค่าเหล่านี้ร้านตั้งให้เหมาะ… โทรหาร้าน`, `แจ้งร้านให้ตรวจ`, `ร้านยังไม่ได้ตั้งให้เหมาะกับบ่อนี้`, header `ค่าที่ร้านตั้ง`, note `ร้านตั้งไว้ · ดูอย่างเดียว`, ปุ่ม `โทรหาร้าน` (หรือ `โทรหา${shopName}` ถ้ามีชื่อ)

**Step 5 — อัปเดตเทสต์:** `shell.test.tsx` (shop box/account), `settingsHub.test.tsx`, `chrome.test.tsx`, `guardWifi.test.tsx`

**Step 6 — รัน:** `npx vitest run src/ui/shell.test.tsx src/screens/settings/settingsHub.test.tsx src/screens/pond/chrome.test.tsx src/screens/settings/guardWifi.test.tsx`

**Step 7 — commit:** `git commit -am "feat(frontend): simplify customer shop contact labels"`

---

## Task 6: ยุบหน้า `ร้านที่ดูแล` เหลือ ชื่อร้าน + เบอร์ + ปุ่มโทร

**Files:**
- Modify: `frontend-app/src/screens/settings/ShopInfoScreen.tsx`
- Modify: `frontend-app/src/screens/settings/peopleShopPhone.test.tsx`

**Step 1 — `ShopInfoScreen.tsx` เมื่อ `archived('shopExtendedInfo')`:**
- ไม่เรียก `pondTech`/ไม่แสดง `ช่างประจำบ่อ`, `เบอร์ช่าง`, `เปิดร้าน`, `เรื่องอันตรายนอกเวลา`, `ดูแลบ่อนี้ตั้งแต่…`
- **component เดิมของ section เต็มเก็บไว้ในเงื่อนไข `!archived('shopExtendedInfo')`** (คง import `KeyValueRow`, `List`, `pondTech` ไว้)
- การ์ดเดียว: `<section className="st-box st-shophead">` + icon `shop` + `<strong className="st-shopname">{shop.name ?? 'ร้านที่ดูแล'}</strong>` + `<p className="st-hint">{shop.phone ?? 'ยังไม่ได้ใส่เบอร์ร้าน'}</p>` (หรือซ่อน hint ถ้าไม่มีเบอร์) แล้วปุ่ม `<a href={`tel:${tel}`}>โทรหาร้าน</a>` เฉพาะเมื่อ `tel` ไม่ว่าง
- `state` และ loading/error logic เดิมไม่เปลี่ยน

**Step 2 — อัปเดต `peopleShopPhone.test.tsx`:**
- เปิด `/settings/d1/shop`: เห็นชื่อร้าน `ร้านปลาสวย`, เบอร์ `02-123-4567`, ปุ่ม `โทรหาร้าน` ที่ href `tel:021234567`
- ไม่มีข้อความ `ช่าง`, `เปิดร้าน`, `เรื่องอันตรายนอกเวลา`, `ดูแลบ่อนี้ตั้งแต่`
- กรณีไม่มีเบอร์: ไม่มี `a[href^="tel:"]`
- กรณีไม่มีชื่อ: เห็น fallback `ร้านที่ดูแล`
- อัปเดตเทสต์เดิมของ `PeopleScreen`/`ShopInfoScreen` ที่ผูกคำว่า `ช่าง`

**Step 3 — รัน:** `npx vitest run src/screens/settings/peopleShopPhone.test.tsx`

**Step 4 — commit:** `git commit -am "feat(frontend): show only shop name and call button to customers"`

---

## Task 7: ยุบหน้าตั้งค่าร้าน (`/shop/settings`) — ซ่อนช่างในร้าน/บทบาท/กุญแจ

**Files:**
- Modify: `frontend-app/src/screens/shop/ShopSettingsScreen.tsx`
- Modify: `frontend-app/src/screens/shop/shopSettings.test.tsx`
- Modify: `frontend-app/src/screens/shop/roles.test.tsx`

**Step 1 — `ShopSettingsScreen.tsx`:**
- import `archived`
- `sections` (desktop): เมื่อ `archived('shopStaff')` กรอง `ช่างในร้าน` และ `ใครทำอะไรได้บ้าง` ออกจาก `items`; คง `อัปเดตบอร์ด`, `ข้อมูลร้าน`
- ซ่อน `<Note>เมนูที่มีกุญแจ…</Note>` และ `locked`/`ownerGate` toast `เฉพาะเจ้าของร้าน` เมื่อ archived (owner always allowed; ถ้าไม่ใช่ owner guard ที่ route จัดการ)
- Phone hub: ซ่อน `ListRow ช่างในร้าน`, `ListRow ใครทำอะไรได้บ้าง`, และ `Note` กุญแจ; คง `อัปเดตบอร์ด` + `ข้อมูลร้าน` และ sections `แอป`
- `roleLabel`/description: `เจ้าของธุรกิจ` (ไม่แสดง `ช่าง`), subtitle `ข้อมูลร้าน` เปลี่ยน `ชื่อร้าน เบอร์ติดต่อ และที่อยู่เซิร์ฟเวอร์`
- คง import/โค้ดรายการที่ซ่อนไว้ (ไม่ลบ)

**Step 2 — อัปเดตเทสต์:**
- `/shop/settings` phone/desktop ไม่มี `ช่างในร้าน`, `ใครทำอะไรได้บ้าง`, `เมนูที่มีกุญแจ`, `เฉพาะเจ้าของร้าน`; ยังมี `อัปเดตบอร์ด`, `ข้อมูลร้าน`
- `/shop/settings/info` ยังเข้าได้ owner
- route `/shop/settings/techs`/`roles` redirect (ตรวจซ้ำกับ routes)
- `roles.test.tsx`: ปรับให้ทดสอบว่า route roles ถูก redirect และ `RolesScreen` ยัง compile/อยู่ แต่ไม่ถูกเปิดผ่าน navigation

**Step 3 — รัน:** `npx vitest run src/screens/shop/shopSettings.test.tsx src/screens/shop/roles.test.tsx`

**Step 4 — commit:** `git commit -am "feat(frontend): archive staff and role screens in shop settings"`

---

## Task 8: ย่อฟอร์ม `ข้อมูลร้าน` เหลือชื่อร้าน/เบอร์/เซิร์ฟเวอร์ + คัดลอกเฉพาะชื่อกับเบอร์

**Files:**
- Modify: `frontend-app/src/screens/shop/ShopInfoEditPanel.tsx`
- Modify: `frontend-app/src/screens/shop/shopSettings.test.tsx`

**Step 1 — `ShopInfoEditPanel.tsx`:**
- `CopyState.values` เปลี่ยนเมื่อ archived ให้มีแค่ `{ name, phone }` (หรือทำให้ `info` optional และไม่ส่งเมื่อ archived)
- ซ่อน `<TextField label="เวลาเปิดร้าน">` และ `<TextField label="เรื่องอันตรายนอกเวลา">` เมื่อ `archived('shopExtendedInfo')` (เก็บ state/JSX เดิมไว้ในเงื่อนไข)
- ตอน `press()`: เมื่อ archived ส่ง `shop.save({ name, phone, server })` (ไม่ส่ง `hours`/`afterHours`; ดู `useShopProfile.save` รองรับ optional) และ `copyToCustomers` ส่งเฉพาะ `{ name, phone }`
- `FormFrame subtitle`: `ชื่อร้าน เบอร์ติดต่อ และที่อยู่เซิร์ฟเวอร์`
- Note: `ลูกค้าทุกรายเห็นชื่อร้านและเบอร์นี้ในแอป (ไม่ส่งคำสั่งไปที่บอร์ด)`
- ข้อความ error/progress เดิมใช้ต่อ; คง logic retry/partial failure

**Step 2 — เช็ก `src/shop/useShopProfile.ts`:** ถ้า `save` บังคับฟิลด์ hours/afterHours ให้เปลี่ยน type เป็น optional โดยไม่กระทบ behavior เดิม (ถ้าไม่บังคับ ไม่ต้องแก้)

**Step 3 — อัปเดตเทสต์:**
- หน้า `/shop/settings/info`: มีแค่ `ชื่อร้าน`, `เบอร์ร้าน`, `ที่อยู่เซิร์ฟเวอร์สำหรับบอร์ด`; ไม่มี `เวลาเปิดร้าน`, `เรื่องอันตรายนอกเวลา`
- บันทึกแล้ว `tb.shopProfileValue` มี name/phone/server และ `tb.customerShop[cid]` มีเฉพาะ name/phone (ไม่มี info/hours)
- คงเทสต์ retry บางรายที่คัดลอกไม่สำเร็จ

**Step 4 — รัน:** `npx vitest run src/screens/shop/shopSettings.test.tsx src/shop/useShopProfile.test.tsx` (ถ้าไฟล์หลังไม่มี ให้ข้าม)

**Step 5 — commit:** `git commit -am "feat(frontend): trim shop info form and customer copy"`

---

## Task 9: หน้าบ่อร้าน (`/shop/pond/:id`) — ตัดช่างประจำบ่อ + เปลี่ยนคำ

**Files:**
- Modify: `frontend-app/src/screens/shop/ShopPondScreen.tsx`
- Modify: `frontend-app/src/screens/shop/shopPond.test.tsx`
- Modify: `frontend-app/src/screens/shop/addPond.test.tsx` (copy `มือถือช่าง`)
- Modify: `frontend-app/src/screens/shop/AddPondScreen.tsx` (copy)

**Step 1 — `ShopPondScreen.tsx`:**
- import `archived`
- `TechTab`: ห่อ `<section aria-label="ช่างประจำบ่อ">` ด้วย `{!archived('shopStaff') && (...)}`; ไม่เรียก `usePondTech`? Hook ต้องเรียกตาม React rules — เก็บ hook ไว้ (เรียกเสมอ)แต่ไม่แสดงฟอร์มได้ หรือแยก component `PondTechEditor` ที่มี hook ข้างใน แล้ว render เฉพาะ `!archived('shopStaff')` (แนะนำแยกเพื่อไม่ยิง write/ไม่ initialize)
- Overview desktop: ลบแถว `KeyValueRow label="ช่างประจำบ่อ"` เมื่อ archived (ซ่อนด้วยเงื่อนไข) และ rename `ตั้งค่าช่าง` → `ตั้งค่าจากร้าน`, ปุ่ม `เปิดตั้งค่าช่าง` → `เปิดตั้งค่าจากร้าน`
- Tab label `ตั้งค่าช่าง` → `ตั้งค่าจากร้าน`
- SectionHeader `ช่างตั้ง` → `ตั้งค่าจากร้าน`
- `saveTech` toast เปลี่ยน `บันทึกช่างประจำบ่อแล้ว` → `บันทึกข้อมูลร้านแล้ว`? (เก็บไว้ในส่วน archived — ไม่แสดงเมื่อ archived; ไม่ต้องแก้ถ้าไม่เห็น)
- Overview phone/desktop ไม่มี mention `ช่างประจำบ่อ` เมื่อ archived
- `AddPondScreen.tsx`: copy `มือถือช่าง` → `มือถือร้าน`, `มือถือลูกค้า` คงเดิม; ตรวจ note เรื่องคนในบ้านถ้ามีแล้วปรับ/ซ่อน

**Step 2 — อัปเดตเทสต์ `shopPond.test.tsx`:**
- เปิดแท็บ `ตั้งค่าจากร้าน`: เห็น `กันปั๊มเดินแห้ง`, `กราฟความเย็น`, `กฎจากร้าน`, ไม่มี `ช่างประจำบ่อ`/`ชื่อช่างประจำบ่อ`/`เบอร์ช่างประจำบ่อ`/`บันทึกช่างประจำบ่อ`
- desktop overview ไม่มี `ช่างประจำบ่อ` และไม่มี `ตั้งค่าช่าง`
- `addPond.test.tsx`: `มือถือร้าน` แทน `มือถือช่าง`

**Step 3 — รัน:** `npx vitest run src/screens/shop/shopPond.test.tsx src/screens/shop/addPond.test.tsx`

**Step 4 — commit:** `git commit -am "feat(frontend): archive per-pond technician editor"`

---

## Task 10: ยุบการเชิญ/แสดงรายชื่อลูกค้าใน `/shop` (เลิกแบ่งเจ้าของบ่อ/คนในบ้าน)

**Files:**
- Modify: `frontend-app/src/screens/shop/InviteDrawer.tsx`
- Modify: `frontend-app/src/screens/shop/CustomerDetailPanel.tsx`
- Modify: `frontend-app/src/screens/shop/useAddCustomer.ts` (ถ้ามีการส่ง role/family)
- Modify: `frontend-app/src/screens/shop/customers.test.tsx`
- Modify: `frontend-app/src/screens/shop/shopSettings.test.tsx` (ถ้าเกี่ยวข้อง)
- Modify: `frontend-app/src/screens/people/*`? (เทสต์ PeopleScreen อยู่ที่ `screens/settings/peopleShopPhone.test.tsx`)

**Step 1 — `InviteDrawer.tsx` `MemberInviteForm`:**
- import `archived`
- เมื่อ `archived('familyRole')`: ซ่อน block บทบาท (`Segmented` + `Note roleNote`); ค่า role คง `'owner'` (ส่ง `inviteUser({ email, firstName, customerId, family: false })` หรือไม่ส่ง `family` — ตรวจ type `inviteUser`)
- note ข้อความ link: `สร้างบัญชีแล้ว · ระบบยังส่งอีเมลไม่ได้ ส่งลิงก์นี้ให้ลูกค้าเปิดบัญชีเอง ลิงก์ใช้ได้ 7 วัน` (ไม่มี `คนในบ้าน`/`เจ้าของบ่อ`)
- `AddCustomerBody` ตรวจข้อความ `คนในบ้าน`/role ถ้ามี
- `InviteDrawer` (เพิ่มลูกค้าใหม่) คงเป็นบัญชีลูกค้าเดียว ไม่มี role อยู่แล้ว

**Step 2 — `CustomerDetailPanel.tsx`:**
- `userRoleText`: เมื่อ `archived('familyRole')` คืน `ลูกค้า · ${state}` (ไม่ใช้ `คนในบ้าน`/`เจ้าของบ่อ`)
- Dialog ยืนยันลบ/hide ข้อความ `บัญชีลูกค้าและคนในบ้าน` → `บัญชีลูกค้า` (ค้นหาในไฟล์)
- `activeUser`/`hasOwner` logic: เมื่อ family archived ให้不考虑 `family` (ทุก account เป็น owner/customer อยู่แล้ว) — คง logic เดิมไว้หลัง flag
- `onInviteMember`/prop `hasOwner` ยังส่งได้ (component ภายในอ่าน flag เอง)

**Step 3 — `PeopleScreen.tsx` (ฝั่งลูกค้า):**
- `ROLE_LABEL` เปลี่ยน display เป็น `ลูกค้า` สำหรับ customer/family, `เจ้าของธุรกิจ` สำหรับ owner; `technician` คง `ช่าง` ไว้ (ไม่แสดงเมื่อ archived)
- Note เปลี่ยนเป็น `อยากเพิ่มหรือเอารายชื่อออก ให้ติดต่อร้านที่ดูแลจัดการให้ แต่ละคนตั้งการแจ้งเตือนของตัวเองได้`

**Step 4 — `SettingsScreen`/`SettingsShell` ตรวจคำ `คนในบ้าน`/`เจ้าของบ่อ` ที่เหลือ**

**Step 5 — อัปเดตเทสต์:** `customers.test.tsx` (InviteDrawer ไม่มี `คนในบ้าน`/`เจ้าของบ่อ`, ไม่มี segmented บทบาท, ส่ง `inviteUser` เป็นลูกค้า), `peopleShopPhone.test.tsx` (PeopleScreen label `ลูกค้า`, note ใหม่)

**Step 6 — รัน:** `npx vitest run src/screens/shop/customers.test.tsx src/screens/settings/peopleShopPhone.test.tsx`

**Step 7 — commit:** `git commit -am "feat(frontend): invite and display all customer accounts uniformly"`

---

## Task 11: กวาดคำว่า "ช่าง" / "คนในบ้าน" / "เจ้าของบ่อ" ที่ผู้ใช้เห็นทั่วแอป

**Files (ตรวจด้วย `grep` ก่อนแก้ทุกไฟล์):**
- `frontend-app/src/screens/pond/CoolingScreen.tsx`
- `frontend-app/src/screens/pond/PumpScreen.tsx` / `WashScreen.tsx` / `PowerScreen.tsx` (ถ้ามีข้อความ)
- `frontend-app/src/screens/alerts/AlertDetailScreen.tsx`, `ChannelsTab.tsx`, `RuleEditScreen.tsx`, `RulesTab.tsx`
- `frontend-app/src/screens/settings/SafeRangeScreen.tsx`, `PumpTimerScreen.tsx`, `WashTimerScreen.tsx`, `WifiScreen.tsx`
- `frontend-app/src/screens/start/StartScreen.tsx`
- `frontend-app/src/domain/*` ข้อความ error/hint ที่มีคำว่า `ช่าง`
- `frontend-app/src/screens/shop/*` ข้อความที่เหลือ
- `frontend-app/src/app/devUi.sections.tsx` (dev gallery — อัปเดตเพื่อไม่ให้สับสน)
- เทสต์ที่ assert ข้อความเดิมทั้งหมด (ค้นหา `ช่าง` ใน `*.test.ts(x)`)

**Step 1 — กวาดด้วย:**
`grep -rn "ช่าง\|คนในบ้าน\|เจ้าของบ่อ" frontend-app/src --include="*.ts" --include="*.tsx"`

**Step 2 — เปลี่ยนคำผู้ใช้เห็นตามสเปก §4.3:**
- `โทรหาช่าง` → `โทรหาร้าน`, `โทรหาช่างประจำบ่อ` → `โทรหาร้าน`
- `ช่างตั้งไว้` → `ร้านตั้งไว้`, `ช่างกำลังทดสอบ` → `ร้านกำลังทดสอบ`
- `แจ้งช่าง` → `แจ้งร้าน`, `ติดต่อช่าง` → `ติดต่อร้าน`
- `มือถือช่าง` → `มือถือร้าน`, `ตั้งค่าช่าง` → `ตั้งค่าจากร้าน`
- `ช่างยังไม่ได้ตั้ง` → `ร้านยังไม่ได้ตั้ง`
- `เจ้าของบ่อ`/`คนในบ้าน` ที่เป็นป้ายบทบาทของฝั่งลูกค้า → `ลูกค้า` (คงคำอธิบาย generic ที่ไม่ใช่ role เช่น `เจ้าของบ่อ` ในบริบทลูกค้าเจ้าของบ่อ? ตามสเปกให้ใช้ `ลูกค้า`)

**Step 3 — อัปเดตเทสต์ทุกไฟล์ที่ assert ข้อความเดิม** ให้ assert ข้อความใหม่ (อย่าใช้ `.not` แบบหลวมเกินไป; assert flow ยังทำงาน)

**Step 4 — รัน targeted tests ของไฟล์ที่แก้ทั้งหมด + `npm run guard`**

**Step 5 — commit:** `git commit -am "chore(frontend): replace technician wording with shop wording"`

---

## Task 12: เอกสารสถานะสำหรับมนุษย์ + อัปเดต living docs

**Files:**
- Create: `docs/frontend/archived-features.md`
- Modify: `docs/frontend/map.md`
- Modify: `docs/backlog/remaining-work.md`
- Modify: `docs/frontend/history.md`

**Step 1 — เขียน `docs/frontend/archived-features.md` (ภาษาไทย):**
- ส่วนบน: "ตอนนี้พัก/ปิดฟีเจอร์อะไรอยู่" + flag file `frontend-app/src/app/features.ts` ค่าปัจจุบันทั้ง 4 = `true`
- ตารางต่อฟีเจอร์: ชื่อฟีเจอร์ · flag · ผู้ใช้เห็นอะไรตอนปิด · ไฟล์/route ที่เก็บโค้ดไว้ (ไม่ใช่โค้ดตกค้าง) · วิธีเปิดคืน · วันที่ตัดสินใจ/เงื่อนไขทบทวน
  - `shopStaff`: technician ถูกบล็อก, `/shop/settings/techs|roles` redirect, ซ่อน `ช่างในร้าน`/`ใครทำอะไรได้บ้าง`/`ช่างประจำบ่อ`, เปิดคืนโดยตั้ง `shopStaff: false` + ตรวจ `permissions`, `ShopF`, `routes`, `ShopSettingsScreen`, `ShopPondScreen`
  - `familyRole`: `family` ยุบเป็น `customer`, ไม่แบ่ง role ใน `InviteDrawer`/`CustomerDetailPanel`, เปิดคืนโดย `familyRole: false` (ต้องตรวจ `roleOf`, `PERMISSIONS`, UI)
  - `shopExtendedInfo`: ซ่อน `เวลาเปิดร้าน`/`เรื่องอันตรายนอกเวลา`/ข้อมูลช่างในหน้า `ร้านที่ดูแล` และไม่คัดลอก `info` ไปลูกค้า; เปิดคืนโดย `shopExtendedInfo: false`
  - `shopChromeBox`: ซ่อนกล่องร้านใน Sidebar `/shop`; เปิดคืนโดย `shopChromeBox: false`
- ขั้นตอนเปิดคืน: แก้ flag → `npm run typecheck` → `npm run lint` → `npm run guard` → targeted Vitest → `npm run build && npm run size` → ตรวจ route/หน้าจอที่คืน
- ข้อควรระวัง: ต่างจาก Delete-Zone (`remaining-work.md`) — ห้ามลบไฟล์ที่ระบุ; ข้อมูล ThingsBoard เดิมไม่ migrate; บัญชี technician เดิมจะเข้าได้เมื่อเปิด `shopStaff: false`; family กลับมาเป็น family เมื่อ `familyRole: false`
- วันที่/ผู้ตัดสินใจ: 2026-12-17 ตามสเปก `docs/superpowers/specs/2026-12-17-archive-shop-staff-design.md`

**Step 2 — `docs/frontend/map.md`:** เพิ่มบรรทัดใต้ส่วนต้น/สารบัญ "ฟีเจอร์ที่พักไว้ (Archive Flags) → `docs/frontend/archived-features.md`" + หมายเหตุในตารางโมดูลที่ `app/features.ts`, `screens/shop/*`, `app/shells/shopChrome.tsx`, `domain/permissions.ts`, `screens/settings/ShopInfoScreen.tsx` ว่าอยู่ในสถานะ archive

**Step 3 — `docs/backlog/remaining-work.md` §0:** เพิ่มหัวข้อย่อย `### Archive-Zone (ฟีเจอร์ที่พักไว้ชั่วคราวด้วย Flag)` ชี้ไป `../frontend/archived-features.md` และระบุว่าต่างจาก Delete-Zone (ห้ามลบไฟล์)

**Step 4 — `docs/frontend/history.md`:** เพิ่ม ADR วันที่ `2026-12-17`: "Archive ระบบช่าง/หลายบทบาท + ย่อข้อมูลติดต่อลูกค้า" — context (แอปวุ่นวาย ลูกค้าเห็นข้อมูลช่าง เวลาเปิดร้าน เรื่องนอกเวลามากเกินไป), decision (2 roles: owner 1 บัญชี + customer, flag กลาง 4 ตัว, เก็บโค้ดไม่ลบ), consequences (technician ถูกบล็อก, family → customer, route เก่า redirect, เอกสาร `archived-features.md`), link spec

**Step 5 — commit:** `git add docs/... && git commit -m "docs(frontend): document archived features and update living docs"`

---

## Task 13: ตรวจสอบสุดท้าย (Fast Gate) + Look Check

**Files:** ไม่แก้เพิ่ม (ถ้าเจอ bug ให้กลับไป task ที่เกี่ยวข้อง + เพิ่มเทสต์)

- [ ] `cd frontend-app`
- [ ] `npm run typecheck`
- [ ] `npm run lint`
- [ ] `npm run guard`
- [ ] targeted Vitest รวมไฟล์ที่แตะทั้งหมด: `npx vitest run src/app/features.test.ts src/domain/permissions.test.ts src/app/routes.test.tsx src/app/shells/ShopF.test.tsx src/app/shells/AppShell.test.tsx src/screens/shop/shell.test.tsx src/screens/shop/shopSettings.test.tsx src/screens/shop/shopPond.test.tsx src/screens/shop/customers.test.tsx src/screens/shop/roles.test.tsx src/screens/shop/addPond.test.tsx src/screens/settings/peopleShopPhone.test.tsx src/screens/settings/settingsHub.test.tsx src/screens/settings/guardWifi.test.tsx src/screens/pond/chrome.test.tsx src/ui/shell.test.tsx`
- [ ] `npm run build`
- [ ] `npm run size` (ต้องไม่เกินงบ 250 KB gzip)
- [ ] ตรวจ `git status --short` ว่าไม่มีไฟล์ต้องห้ามถูก stage/แก้
- [ ] **Canvas Look Check (ตาม AGENTS.md):** เปิด `dev:mock` (ห้ามรันพร้อม Playwright) ตรวจหน้าที่ได้รับผลกระทบ: `ร้านที่ดูแล`, `/settings`, `/shop` sidebar, `/shop/settings` (phone+desk), `/shop/pond/:id` เทียบ Canvas boards (`F-CustPhone.dc.html`, `F-CustDesk.dc.html`, `F-ShopPhone.dc.html`, `F-ShopDesk.dc.html`) ที่ `390x844` และ `1440x900` ทั้ง light/dark — ถ้าไม่ต้องแก้ visual เพิ่ม ให้รายงานผล; ถ้าเจอ mismatch ให้แก้ + rerun Fast Gate
- [ ] รายงานผลตามจริง: คำสั่งที่รัน, scope, จำนวน pass/fail, ข้อที่ยังไม่ได้รัน (Full Vitest/Playwright) เสนอเป็น slow checks
- [ ] commit สุดท้ายถ้ามีการแก้จาก Look Check

---

## Self-review ของแผน

- [ ] ทุก requirement ในสเปกมี task รองรับ (flag, 2 roles + block technician, family collapse, customer contact, `/shop` chrome/settings/info/pond/customers, global wording, docs, tests)
- [ ] ทุก task มีเทสต์ก่อนแก้ + คำสั่งรัน + commit แยก
- [ ] ไม่มี task ใดลบโค้ด/ไฟล์ที่ archive — เก็บในเงื่อนไข flag
- [ ] ไม่แตะ `firmware/`, `thingsboard/`, `notify/`
- [ ] route เก่า redirect และ deep link ครอบคลุม
- [ ] เอกสารมนุษย์-readable อัปเดตครบ 4 ไฟล์
