# ออกแบบการเข้าถึงและตั้งค่าบ่อฝั่งร้านเมื่อยังไม่ได้ผูก/เปิดใช้งานบัญชีลูกค้า

วันที่: 2026-12-25
สถานะ: รอผู้ใช้อนุมัติ spec ก่อนวางแผนลงมือแก้
ขอบเขต: เฉพาะ `frontend-app/` และเอกสารติดตามใต้ `docs/` (ไม่แก้ `firmware/`, `thingsboard/`, `notify/`)

---

## 1. ปัญหาปัจจุบัน

เมื่อบ่อในฝั่งร้าน (`/shop/pond/:deviceId`) **ยังไม่ได้ผูกกับลูกค้า** (`pond.customerId === null`) หรือผูกกับลูกค้าแล้วแต่ **ลูกค้ายังไม่เปิดลิงก์เชิญตั้งรหัสผ่าน** (`!picked?.activated`):

1. ปุ่มหลักบน `ShopPondScreen` (ทั้งหัวหน้า Desk และแถวล่าง Phone) เปลี่ยนจาก `เข้าใช้งานในนามลูกค้า` เป็น `ดูแบบที่ลูกค้าเห็น` (`/pond/:deviceId?preview=1`) ซึ่งบังคับ `readOnly = true` ใน `PondRoute.tsx` และ redirect กลับ `/shop` ใน `CustomerF.tsx` เมื่อกดเข้าเส้นทางอื่นของลูกค้า
2. แท็บ `ตั้งค่าจากร้าน` (`?tab=tech`) แสดงกลุ่ม **ลูกค้าตั้งเอง** (`ช่วงปกติของน้ำ`, `ตั้งเวลาปั๊ม`, `ล้างกรอง`, `กฎของลูกค้า`) เป็น `KeyValueRow` แบบดูอย่างเดียว และไม่มีเมนู `Wi‑Fi ของบอร์ด`
3. ร้านซึ่งเป็น `TENANT_ADMIN` มีสิทธิ์ตั้งค่าบอร์ดใน ThingsBoard อยู่แล้ว แต่กลับตั้งค่าบ่อก่อนส่งมอบหรือระหว่างรอเปิดบัญชีลูกค้าไม่ได้ (ยกเว้น `ช่วงปลอดภัย` เฉพาะตอนอยู่ใน wizard `/shop/add/safe/:deviceId`)

---

## 2. เป้าหมายและขอบเขต

### อยู่ในขอบเขต (Approach 1)
1. **แยกทางเข้าฝั่งลูกค้าใน `ShopPondScreen` เป็น 3 สถานะชัดเจน ไม่ให้เจอทางตัน:**
   - มีลูกค้า + มีบัญชีที่เปิดใช้งานแล้ว (`targetUser !== null`) → คงปุ่มหลัก `เข้าใช้งานในนามลูกค้า` เหมือนเดิม
   - บ่อยังไม่มีลูกค้า (`!pond.customerId`) → ปุ่มหลัก `มอบบ่อให้ลูกค้า` (เปิด `PondAccessOverlay` เดิม) + ปุ่มรอง `ดูแบบที่ลูกค้าเห็น`
   - มีลูกค้าแล้ว แต่ยังไม่มีบัญชีที่เปิดใช้งาน (`pond.customerId && !targetUser && !usersLoading`) →
     - กรณีมีบัญชีรอเปิดลิงก์เชิญ (`waitingUser`) → ปุ่มหลัก `คัดลอกลิงก์เชิญ` (ใช้ `useInviteRecovery` + `InviteRecoveryView` เดิม) + ปุ่มรอง `ดูแบบที่ลูกค้าเห็น`
     - กรณีลูกค้ายังไม่มีบัญชีเลย → ปุ่มหลัก `เปิดหน้าลูกค้า` (ไป `/shop/customers/:customerId` เพื่อเชิญบัญชี) + ปุ่มรอง `ดูแบบที่ลูกค้าเห็น`
2. **เปิดแก้ค่าฝั่งลูกค้าได้โดยตรงใน `/shop/pond/:deviceId?tab=tech`:**
   - เปลี่ยนหัวข้อส่วน `ลูกค้าตั้งเอง (ดูอย่างเดียว)` เป็น **`ค่าฝั่งลูกค้า (ร้านแก้ได้)`** พร้อม note *"ลูกค้าแก้ส่วนนี้เองได้ด้วย · บันทึกแล้วบอร์ดใช้ทันที"*
   - เปิดให้กดเข้า 4 หน้าตั้งค่าเดิมผ่าน `<DetailHost>` (มือถือเปิดเต็มหน้า / คอมเปิด `Drawer` ข้าง) โดย reuse component จาก `src/screens/settings/`:
     - `ช่วงปกติของน้ำ` → `/shop/pond/:deviceId/safe` (`SafeRangeBody`)
     - `ตั้งเวลาปั๊ม` → `/shop/pond/:deviceId/pump` (`PumpTimerBody`)
     - `ล้างกรอง` → `/shop/pond/:deviceId/wash` (`WashTimerBody`)
     - `Wi‑Fi ของบอร์ด` → `/shop/pond/:deviceId/wifi` (`WifiBody`)
   - คง `กฎของลูกค้า` เป็น `KeyValueRow` แสดงจำนวนกฎในรอบนี้

### อยู่นอกขอบเขต (YAGNI)
- ไม่เปิดแก้ไข `กฎของลูกค้า` (`1..999`) จากฝั่งร้านในรอบนี้
- ไม่เพิ่มปุ่มทดสอบสั่งงานหน้างาน (เปิด/ปิดปั๊ม, ชิลเลอร์, ล้างกรอง) นอกเหนือจาก `ปลดล็อกและเปิดปั๊ม` เดิมเมื่อ `dryRunLocked`
- ไม่เปลี่ยนพฤติกรรม `?preview=1`, `PondRoute.tsx`, `CustomerF.tsx`, หรือ `ImpersonationBar`
- ไม่เปลี่ยน `firmware/`, `thingsboard/`, หรือ `notify/`

---

## 3. รายละเอียดการออกแบบ

### 3.1 การแก้ `src/screens/settings/` (reuse แบบ minimal change)
- [`SafeRangeScreen.tsx`](../../../frontend-app/src/screens/settings/SafeRangeScreen.tsx): `SafeRangeBody` export อยู่แล้วและรองรับ `{ deviceId, pondTitle?, backTo?, returnTo? }` ไม่ต้องแก้พฤติกรรมเดิม (`role === 'owner'` มีสิทธิ์ `rules.editRange: true` ใน `src/domain/permissions.ts` แล้ว)
- [`PumpTimerScreen.tsx`](../../../frontend-app/src/screens/settings/PumpTimerScreen.tsx): export `PumpTimerBody` และเพิ่ม prop `backTo?: string` (ค่าเริ่มต้น `'/settings'`) ส่งต่อให้ `FormFrame`
- [`WashTimerScreen.tsx`](../../../frontend-app/src/screens/settings/WashTimerScreen.tsx): export `WashTimerBody` และเพิ่ม prop `backTo?: string` (ค่าเริ่มต้น `'/settings'`) ส่งต่อให้ `FormFrame`
- [`WifiScreen.tsx`](../../../frontend-app/src/screens/settings/WifiScreen.tsx): export `WifiBody` และเพิ่ม prop `backTo?: string` (ค่าเริ่มต้น `'/settings'`) ส่งต่อให้ `DetailFrame`

ทุก Body ใช้ `usePond(deviceId)` ซึ่งใช้ ref-counted WebSocket + snapshot cache (`pondStore.ts`) ร่วมกับ `PondLiveProvider` ของ `ShopPondScreen` จึงไม่เปิด socket ซ้ำ และยังส่งคำสั่งผ่าน `useBoardSave` / `useWifiScan` ตามกฎใน `src/arch.test.ts`

### 3.2 Routes ใหม่ฝั่งร้าน
เพิ่มใต้ `/shop/pond/:deviceId` ใน [`src/app/routes.tsx`](../../../frontend-app/src/app/routes.tsx) และ export wrapper ใน [`src/app/shopRoutes.tsx`](../../../frontend-app/src/app/shopRoutes.tsx) (สร้าง helper `src/screens/shop/ShopPondCustomerSettings.tsx` อ่าน `pondId` และ `name` จาก `usePondLive()` และส่ง `backTo = /shop/pond/${pondId}?tab=tech`):

| Path | Route Export | Body ที่แสดง |
|---|---|---|
| `/shop/pond/:deviceId/safe` | `ShopSafeRangeRoute` | `SafeRangeBody` |
| `/shop/pond/:deviceId/pump` | `ShopPumpTimerRoute` | `PumpTimerBody` |
| `/shop/pond/:deviceId/wash` | `ShopWashTimerRoute` | `WashTimerBody` |
| `/shop/pond/:deviceId/wifi` | `ShopWifiRoute` | `WifiBody` |

เมื่อเปิดจาก `TechTab` ผ่าน `openChild(subRoute)` จะส่ง `state: { pondBackTo: backTo }` ต่อตามมาตรฐานเดิม และเมื่อกด `<` บนมือถือหรือปิด `Drawer` บนคอมจะกลับไปที่ `/shop/pond/:deviceId?tab=tech`

หมายเหตุ: `ShopSafeRangeRoute`, `ShopPumpTimerRoute`, `ShopWashTimerRoute`, และ `ShopWifiRoute` อยู่ใต้ `<DetailHost>` ของ `ShopPondScreen` และจะไม่ใส่ `returnTo` เพื่อให้ผู้ใช้เห็น toast บันทึกสำเร็จและกดปิด/ย้อนกลับเองได้เหมือน `ProtectionPanel` / `CoolingPanel`

> สำหรับ `openChild` ใน `ShopPondScreen.tsx` ใช้ `navigate(\`/shop/pond/${pond.id}/${subRoute}\`, { state: { pondBackTo: backTo } })` และให้ wrapper อ่าน `pondId` / `name` จาก `usePondLive()` (ซึ่งอยู่ใน `PondLiveProvider` ของ `ShopPondScreen`) แล้วส่ง `backTo` เป็น `/shop/pond/${pondId}?tab=tech`

### 3.3 `ShopPondScreen.tsx` — การแสดงผลปุ่มเข้าถึงฝั่งลูกค้า (3 สถานะ)
คำนวณจาก `pond.customerId`, `usersQ.data` (ใช้ `primaryUserOf` เดิม):
- `usersLoading = !!pond.customerId && usersQ.isPending`
- `targetUser = picked?.activated ? picked : null`
- `waitingUser = !targetUser && picked && !picked.activated ? picked : null`

พฤติกรรมทั้งบน **Desk (`PageFrame.actions`)** และ **Phone (`OverviewTab` `<List>`)**:

| สถานะ | ปุ่ม/แถวหลัก | ปุ่ม/แถวรอง |
|---|---|---|
| `targetUser !== null` | `เข้าใช้งานในนามลูกค้า` (impersonate) | — (คงเดิม) |
| `usersLoading` | `เข้าใช้งานในนามลูกค้า` (disabled, `กำลังตรวจสอบบัญชีลูกค้า…`) | — (คงเดิม) |
| `!pond.customerId` | **Desk:** ปุ่มหลัก `มอบบ่อให้ลูกค้า` → เปิด `PondAccessOverlay`<br>**Phone:** ใช้แถว `สิทธิ์เข้าถึงบ่อ` ที่มีอยู่แล้ว (`ยังไม่มีลูกค้า — แตะเพื่อมอบบ่อ`) ไม่เพิ่มแถวซ้ำ | `ดูแบบที่ลูกค้าเห็น` → `/pond/:deviceId?preview=1` |
| `pond.customerId && waitingUser` | `คัดลอกลิงก์เชิญ` → `recovery.copyInvite(waitingUser.id)` | `ดูแบบที่ลูกค้าเห็น` → `/pond/:deviceId?preview=1` |
| `pond.customerId && !waitingUser` | `เปิดหน้าลูกค้า` → `/shop/customers/${pond.customerId}` | `ดูแบบที่ลูกค้าเห็น` → `/pond/:deviceId?preview=1` |

**การจัดการ Error & Feedback ของ `คัดลอกลิงก์เชิญ`:**
- ใช้ `useInviteRecovery` เดิม:
  - คัดลอกสำเร็จ → toast ตามข้อความ `inviteCopiedMessage(ttlMs)`
  - เบราว์เซอร์บล็อก clipboard หลัง async fetch / error → แสดง `InviteRecoveryView` ใต้แท็บ `ภาพรวม` บน Phone และด้านบนเนื้อหาใน `ShopPondBody` บน Desk เพื่อให้กด `กดคัดลอกอีกครั้ง` หรือเห็นสาเหตุข้อผิดพลาดได้ทันที
  - บัญชีเปิดใช้งานแล้วระหว่างกด (`isAlreadyActive`) → invalidate `qk.customerUsers(pond.customerId)` และ `qkRoot('customer-users')` เพื่อให้ปุ่มสลับเป็น `เข้าใช้งานในนามลูกค้า` อัตโนมัติ

**ข้อความรองบน Phone List / Desk `title`:**
- กรณี `!pond.customerId`: `"ยังไม่ได้มอบให้ลูกค้า — ตั้งค่าบ่อในหน้าร้านได้ หรือมอบบ่อเพื่อให้ลูกค้าเข้าใช้"`
- กรณี `waitingUser`: `"รอลูกค้าเปิดลิงก์เชิญตั้งรหัสผ่านก่อนจึงจะเข้าใช้งานในนามลูกค้าได้"`
- กรณีไม่มีบัญชีเลย: `"ลูกค้ายังไม่มีบัญชีเข้าใช้งาน — เปิดหน้าลูกค้าเพื่อเชิญบัญชี"`

### 3.4 `ShopPondScreen.tsx` — `TechTab` ส่วน `ค่าฝั่งลูกค้า`
เปลี่ยน section ที่ 2 ใน `TechTab`:
- `aria-label="ค่าฝั่งลูกค้า"`
- `<SectionHeader title="ค่าฝั่งลูกค้า" note="ร้านแก้ได้ · ลูกค้าแก้เองได้ด้วย" />`
- ใช้ `<List>` กับ `<ListRow>` แบบ `trailing="chevron"` (`onClick={() => onOpen(...)}`):
  1. `icon="temp"` `tone="temp"` `title="ช่วงปกติของน้ำ"` `detail={safeRangeText}` → `onOpen('safe')`
  2. `icon="pump"` `tone="pump"` `title="ตั้งเวลาปั๊ม"` `detail={pumpText}` → `onOpen('pump')`
  3. `icon="wash"` `tone="wash"` `title="ล้างกรอง"` `detail={washText}` → `onOpen('wash')`
  4. `icon="wifi"` `tone={wifi?.ssid ? 'guard' : 'off'}` `title="Wi‑Fi ของบอร์ด"` `detail={wifiText}` → `onOpen('wifi')`
  5. `KeyValueRow` `label="กฎของลูกค้า"` `value={`${customerRules.length} กฎ`}` `numeric`

สำหรับ `wifiText`: อ่านจาก `wifiFrom(live.snapshot.client.wifi?.value)` — ถ้าไม่มีค่าแสดง `'ยังไม่ได้ค่าจากบอร์ด'`, ถ้ามี `ssid` แสดง `ต่ออยู่ · ${wifi.ssid}`, ถ้ามีข้อมูลแต่ไม่ได้ต่อแสดง `'ไม่ได้ต่อ Wi‑Fi'`

*(หมายเหตุ icon/tone: ตรวจ rule `no duo icon with tone off` — ใช้ `ListRow` ให้ส่ง `lit={tone !== 'off'}` หรือไม่ใช้ `style="duo"` กับ `tone="off"`)*

### 3.5 การเก็บความสม่ำเสมอของ `ShopPondScreen` และ Safety Invariants
- `ShopPondScreen` และ `ShopPondCustomerSettings.tsx` อยู่ใต้ `src/screens/shop/` ไม่มีการเรียก `.rpc` โดยตรง, ไม่เรียก `applyViaShop` โดยตรง, ไม่ใช้สี hex/inline colour literals, ใช้ `<Icon />` และ token เดิมทั้งหมด
- `src/screens/settings/` ยังคงเรียก board writes ผ่าน `useBoardSave` / `useWifiScan` เท่านั้น
- `docs/frontend/map.md`: อัปเดตรายการ route/ไฟล์ใหม่ใน `src/screens/shop/` เมื่อ implementation เสร็จ
- `docs/frontend/history.md`: บันทึกข้อยกเว้น/การปรับปรุง UX ฝั่งร้านนี้เมื่อเสร็จงาน

---

## 4. การจัดการ Error และ Edge Cases
- **บอร์ดออฟไลน์ / มือถือไม่มีเน็ต:** `SafeRangeBody`, `PumpTimerBody`, `WashTimerBody`, `WifiBody` จัดการ `offline` และปิดปุ่มบันทึกพร้อม note เตือนไว้อยู่แล้ว
- **ยังไม่ได้ค่าจากบอร์ด (`cfg_pump`, `alarm_rules`, `wifi` เป็น `null`):** แสดง `ยังไม่ได้ค่าจากบอร์ด` ทั้งในสรุป `detail` ของ `TechTab` และภายในแต่ละหน้าย่อย
- **มีค่าที่ยังไม่ได้บันทึก:** `useUnsavedGuard` ใน `SafeRangeBody`, `PumpTimerBody`, `WashTimerBody` ถามยืนยันก่อนย้อนกลับหรือปิด `Drawer`
- **ลูกค้ามี `>1` บัญชี (ช่วง transition ก่อน archive `pondPeople`):** ยังคงใช้ `primaryUserOf` ตามเดิม

---

## 5. แผนการทดสอบ (Verification)
1. **Unit / Component tests (`src/screens/shop/shopPond.test.tsx`):**
   - บ่อว่าง (`customerId: null`): บน **desk** แสดง `มอบบ่อให้ลูกค้า` + `ดูแบบที่ลูกค้าเห็น` (กด `มอบบ่อให้ลูกค้า` เปิด `PondAccessOverlay` ได้); บน **phone** แสดงแถว `สิทธิ์เข้าถึงบ่อ` แถวเดียว (ไม่ซ้ำ) + `ดูแบบที่ลูกค้าเห็น`
   - บ่อมีลูกค้า + บัญชีรอเปิดใช้: แสดง `คัดลอกลิงก์เชิญ` (ทดสอบ happy path และกรณี clipboard ถูกบล็อกแสดง `InviteRecoveryView`) + `ดูแบบที่ลูกค้าเห็น`
   - บ่อมีลูกค้า + ไม่มีบัญชีเลย: แสดง `เปิดหน้าลูกค้า` + `ดูแบบที่ลูกค้าเห็น`
   - บ่อมีลูกค้า + บัญชีเปิดใช้แล้ว: คง `เข้าใช้งานในนามลูกค้า` เดิม
   - แท็บ `ตั้งค่าจากร้าน`: แสดง `ค่าฝั่งลูกค้า`, กดแถว `ช่วงปกติของน้ำ` / `ตั้งเวลาปั๊ม` / `ล้างกรอง` / `Wi‑Fi ของบอร์ด` แล้วเปิด route/body ที่ถูกต้องพร้อม `backTo` ไป `?tab=tech`
   - `vitest-axe` ผ่านทั้ง phone และ desk
2. **Regression tests:** `src/screens/settings/safeRange.test.tsx`, `src/screens/settings/guardWifi.test.tsx` (และ test ของ `PumpTimerScreen`/`WashTimerScreen` ถ้ามี)
3. **Architecture & CSS guards:** `npm run guard` (`arch.test.ts`, `fTokens.test.ts`, `css.test.ts`)
4. **Typecheck / Lint / Build / Size:** `npm run typecheck`, `npm run lint`, `npm run build`, `npm run size`
5. **Slow checks (เสนอเป็นตัวเลือกหลังจบงานตาม `frontend-app/AGENTS.md` §6):** Full Vitest, Playwright `e2e/shop.spec.ts`, และ OpenDesign Look Check
