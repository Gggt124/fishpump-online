# สเปกออกแบบ: หน้าตั้งค่าเวอร์ชั่นคอมแบบ Hub Grid + Focused 2-Column Edit (Option B)

วันที่: 2026-12-22  
ขอบเขต: ฝั่งลูกค้า (`/settings`, `/settings/*`) และฝั่งร้าน (`/shop/settings`, `/shop/settings/*`) บนเลย์เอาต์ `narrow` และ `desk` (`.f.fd`)  
สถานะ: ร่างเพื่อทบทวนก่อนเขียนแผนลงมือ (`writing-plans`)  
ไฟล์อ้างอิงดีไซน์: [`design/opendesign/settings-desk-drafts.html`](../../../design/opendesign/settings-desk-drafts.html) (Default: `mode=B`, ใช้ชุดไอคอน Solar จริงจาก `src/ui/icons.gen.ts` + โลโก้ `Magic drum Filter` จริง)

---

## 1. เป้าหมายและปัญหาที่แก้

หน้าตั้งค่าเวอร์ชั่นคอมปัจจุบัน (`SettingsShell.tsx` และ `ShopSettingsScreen.tsx`) ใช้ `SettingsLayout` ที่วาง `SettingsNav` (`220px`, sticky) ซ้อนข้าง `SideNav` หลัก (`244px`) ทำให้:
- เสียพื้นที่แนวนอนเกือบ `500px` ไปกับเมนูแนวตั้งซ้อนกัน 2 ชั้น
- การ์ดเนื้อหาถูกบีบเหลือความกว้างสูงสุด `680px` ชิดขวาและเหลือพื้นที่ว่างด้านขวาจำนวนมาก
- มีตัวเลือกสลับบ่อซ้ำซ้อนระหว่างรายการบ่อใน `SideNav` กับปุ่ม dropdown ภายใน `SettingsNav`

**เป้าหมายของดีไซน์ใหม่ (Option B):**
1. **ตัด sidebar ซ้อนออกทั้งหมด** บนทั้ง `/settings` และ `/shop/settings` เหลือ `SideNav` / `SideRail` หลักเพียงชั้นเดียวเหมือนหน้า `/pond`, `/graph`, และ `/alerts`
2. หน้าแรก **`/settings` และ `/shop/settings` บนคอม** เป็น **Hub Grid** รวมการ์ดทุกหมวดพร้อมแสดงค่าปัจจุบันสดจากบอร์ด/บัญชี (พอดีจอ `1440×900` ทั้ง 3 กลุ่ม)
3. เมื่อคลิกการ์ด (หรือเปิด deep link เดิมโดยตรง) จะแสดง **หน้าแก้ไขโฟกัสแบบ 2 คอลัมน์** (ซ้าย: ไอคอน + หัวข้อ + คำอธิบาย + ค่าปัจจุบัน, ขวา: การ์ดฟอร์ม/ข้อมูล) พร้อมปุ่ม `← กลับไปหน้าตั้งค่า` / `← กลับไปหน้าร้าน` และ breadcrumb บน `TopBar`
4. **คงหน้าจอมือถือ (`layout === 'phone'`) และ URL เดิมทั้งหมดไว้ 100%** รวมถึงฟีเจอร์ที่ปิดด้วย archive flag (`powerCost`, `shopStaff`, `shopExtendedInfo`)

---

## 2. ข้อจำกัดและหลักการที่ต้องรักษา

- **Design System First:** ใช้เฉพาะ tokens จาก `src/styles/tokens.ts` → `src/styles/f/tokens.css`, `<Icon />` จาก `src/ui/icons.gen.ts` (`style="duo"` พร้อม `tone` และปล่อยให้ `Icon.tsx` สลับเป็น `line` สำหรับ `NEUTRAL_ICONS` เช่น `lock`, `phone`), และคลาส CSS ภายใต้ `.f` เท่านั้น (ไม่ใช้ `#hex`/`rgb`/`rgba`/`hsl` literal, ไม่ใช้ `!important`, ไม่ใช้ width media query ใน `shell.css`)
- **ความซื่อสัตย์ของข้อมูล:** ค่าที่ขาดจากบอร์ดแสดง `ยังไม่ได้ค่าจากบอร์ด` ห้ามแต่งค่าเริ่มต้นเทียม (คงกฎเดิมจาก `SettingsScreen.tsx`)
- **ขอบเขตไฟล์:** แก้เฉพาะใต้ `frontend-app/` และเอกสารใน `docs/` (ไม่แตะ `firmware/`, `thingsboard/`, `notify/`)
- **Backward Compatibility ของ `src/ui/SettingsLayout.tsx`:** คง `SettingsLayout`, `SettingsNav`, และ `SettingsCard` เดิมไว้เพื่อไม่กระทบ `SettingsFrame` (`src/app/frames.tsx`), `src/app/devUi.sections.tsx`, และเทสต์ `src/ui/shell.test.tsx` / `src/app/frames.test.tsx`

---

## 3. โครงสร้างหน้าจอและ UX (Option B)

### 3.1 หน้า Hub Overview (`/settings` และ `/shop/settings` บนคอม)

ใช้ `PageFrame` เหมือนแท็บหลักอื่นๆ โดยมีคอนเทนเนอร์เนื้อหากว้าง `max-width: 70rem` (`1120px`, จัดกึ่งกลางใน `.shmain`)

#### ฝั่งลูกค้า (`/settings`)
- **TopBar breadcrumb:** `ตั้งค่า`
- **PageHeader:**
  - หัวข้อ: `ตั้งค่า`
  - คำอธิบาย: `{ชื่อบ่อ} · กดการ์ดเพื่อแก้ไขค่า` (หรือ `ตั้งค่าบัญชีและแอป` กรณีไม่มีบ่อ)
  - `actions`: ปุ่ม **สลับบ่อ** (`.st-pondpick`: จุดสถานะ + ชื่อบ่อ + ไอคอน `down`) แสดงเฉพาะเมื่อ `ponds.length > 1` กดแล้วเปิด `Sheet` เลือกบ่อตัวเดิม
- **กลุ่มที่ 1 — `บ่อ · {ชื่อบ่อ}` (Grid 3 คอลัมน์บน `desk`, 2 คอลัมน์เมื่อพื้นที่แคบ/narrow):**
  1. `ช่วงปกติของน้ำ` — `temp` (`duo`, `tone="temp"`) — ค่าสด: `24–28° · pH 7.0–8.2` → `/settings/:deviceId/safe`
  2. `ตั้งเวลาปั๊ม` — `pump` (`duo`, `tone="pump"`) — ค่าสด: `เปิด 30 นาที · พัก 30 นาที` → `/settings/:deviceId/pump`
  3. `ตั้งเวลาล้างกรอง` — `wash` (`duo`, `tone="wash"`) — ค่าสด: `ล้าง 2 นาที · เว้น 4 ชม.` → `/settings/:deviceId/wash`
  4. `กันปั๊มเดินแห้ง` — `guard` (`duo`, `tone="guard"`) + `<Badge level="lock">ร้านตั้งไว้</Badge>` — ค่าสด: `เปิดอยู่ · ร้านตั้งไว้` → `/settings/:deviceId/guard`
  5. `Wi‑Fi ของบอร์ด` — `wifi` (`duo`, `tone="blue"`) — ค่าสด: `{SSID} · {คุณภาพสัญญาณ}` → `/settings/:deviceId/wifi`
  6. `คนที่ดูบ่อนี้ได้` — `users` (`duo`, `tone="blue"`) — ค่าสด: `{N} คน` → `/settings/:deviceId/people`
- **กลุ่มที่ 2 — `ทั่วไป` (Grid 3 คอลัมน์; 4 การ์ดเมื่อ `!archived('powerCost')`):**
  1. `ช่องทางติดต่อ` — `shop` (`duo`, `tone="power"`) — ค่าสด: `{ชื่อร้าน} · {เบอร์โทร}` → `/settings/contact`
  2. `เบอร์โทร` — `phone` (`line`, `tone="blue"`) — ค่าสด: เบอร์ผู้ใช้ หรือ `ยังไม่ได้ใส่เบอร์โทร` → `/settings/phone`
  3. *(ซ่อนเมื่อ `archived('powerCost')`)* `ค่าไฟต่อหน่วย` — `power` (`duo`, `tone="power"`) → `/settings/unit-price`
  4. `หน้าตาแอป` — `sun` (`duo`, `tone="cool"`) — ค่าสด: `ธีม{สว่าง|มืด|ตามมือถือ} · ตัวอักษร{ปกติ|ใหญ่|ใหญ่มาก}` → `/settings/display`
- **กลุ่มที่ 3 — `บัญชี` (Grid 2 คอลัมน์):**
  1. `เปลี่ยนรหัสผ่าน` — `lock` (`line`, `tone="blue"`) — คำอธิบาย: `เปลี่ยนได้ทุกเมื่อ` → `/settings/password`
  2. `ออกจากระบบ` — `logout` (`duo`, `tone="bad"`, สไตล์ hover `danger`) — คำอธิบาย: `{ชื่อ} · {อีเมล}` → เปิด `Dialog` ยืนยันออกจากระบบ
- **Footer:** ข้อความเวอร์ชัน `แอป 1.0 · บอร์ด {fw ?? '–'}` (ใช้ `BoardVersionFoot` เดิม)

#### ฝั่งร้าน (`/shop/settings`)
- **TopBar breadcrumb:** `ร้าน`
- **PageHeader:**
  - หัวข้อ: `ร้าน`
  - คำอธิบาย: `{who} · เจ้าของธุรกิจ · {shopName}`
- **กลุ่มที่ 1 — `งานของร้าน` (Grid 2 คอลัมน์):**
  1. `อัปเดตบอร์ด` — `dl` (`duo`, `tone="blue"`) — แสดง `<Badge level="warn">รุ่นเก่า {N}</Badge>` เมื่อ `outdated > 0` และ subline `ยังเป็นรุ่นเก่า {N} บ่อ` / `รุ่นล่าสุด {fw}` → `/shop/settings/firmware`
  2. `ข้อมูลร้าน` — `shop` (`duo`, `tone="power"`) — subline `{shopName} · {phone}` → `/shop/settings/info`
  3. *(ซ่อนเมื่อ `archived('shopStaff')`)* `ช่างในร้าน` → `/shop/settings/techs` และ `ใครทำอะไรได้บ้าง` → `/shop/settings/roles` (คง logic `ownerGate` / `lock` เดิมไว้หลัง flag)
- **กลุ่มที่ 2 — `แอป` (Grid 2 คอลัมน์):**
  1. `การแจ้งเตือนของฉัน` — `bell` (`duo`, `tone="blue"`) — `Telegram, อีเมล, ช่วงเงียบ` → `/shop/settings/notify`
  2. `หน้าตาแอป` — `sun` (`duo`, `tone="cool"`) — `ธีม{สว่าง|มืด|ตามมือถือ} · ตัวอักษร{ปกติ|ใหญ่|ใหญ่มาก}` → `/shop/settings/display`
- **กลุ่มที่ 3 — `บัญชี` (Grid 2 คอลัมน์):**
  1. `เปลี่ยนรหัสผ่าน` — `lock` (`line`, `tone="blue"`) → `/shop/settings/password`
  2. `ออกจากระบบ` — `logout` (`duo`, `tone="bad"`, สไตล์ hover `danger`) → เปิด `Dialog` ยืนยันออกจากระบบ

> **หมายเหตุเรื่อง Empty / Error State:** บน `/settings` หากโหลดรายชื่อบ่อไม่สำเร็จ (`error`) ให้แสดง `Empty` พร้อมปุ่ม `ลองใหม่`; หากยังไม่มีบ่อ (`!loading && ponds.length === 0`) ยังแสดงกลุ่ม `ทั่วไป` และ `บัญชี` ได้ตามปกติ ส่วนกลุ่ม `บ่อ` แสดง `Empty` สั้นๆ `ยังไม่มีบ่อในบัญชีนี้` แทนการซ่อนทั้งหน้า

---

### 3.2 หน้าแก้ไขโฟกัส 2 คอลัมน์ (ทุก route ย่อยบนคอม)

ทุก route ย่อยภายใต้ `/settings/*` (ยกเว้น index) และ `/shop/settings/*` (ยกเว้น index) จะห่อด้วย `SettingsPane` โหมด `split`:

- **TopBar breadcrumb:** `ตั้งค่า / {ชื่อหน้า}` หรือ `ร้าน / {ชื่อหน้า}` (คลิก `ตั้งค่า` / `ร้าน` กลับไปหน้า Hub)
- **Back Bar (เหนือเลย์เอาต์ 2 คอลัมน์):**
  - ซ้าย: ปุ่ม `← กลับไปหน้าตั้งค่า` (หรือ `← กลับไปหน้าร้าน`) ใช้ `<Icon name="back" size={18} />`
  - ขวา: ปุ่ม **สลับบ่อ** (`.st-pondpick`) เฉพาะเมื่ออยู่บน route ที่มี `:deviceId` และ `ponds.length > 1` (สลับแล้วเปลี่ยน `:deviceId` ใน URL เดิมทันที เช่น `/settings/pond-a/wash` → `/settings/pond-b/wash`)
- **เลย์เอาต์ `SettingsSplit` (คอนเทนเนอร์ `max-width: 70rem`):**
  - **คอลัมน์ซ้าย (`.set-meta`, กว้าง `17.5rem` / `280px`, sticky):**
    - ไอคอนประจำหมวด (`<Icon size={22} style="duo" tone={...} />`) + หัวข้อ `<h1>` (semantic level 1 สำหรับหน้าแก้ไข)
    - คำอธิบายสั้น (ใช้ `description` / `subtitle` ของหน้า หรือคำอธิบายเฉพาะหมวดจากตารางกลาง)
    - กล่องสรุป `ค่าปัจจุบัน` (ถ้ามี `liveValue` จาก hook ของบ่อ/บัญชี)
  - **คอลัมน์ขวา (`.set-body`, `minmax(0, 1fr)`):**
    - แสดงฟอร์ม/เนื้อหาเดิมของแต่ละหน้าใน `<SettingsCard>` (ไม่ต้องซ้ำหัวข้อใหญ่ `h2` ภายในการ์ดเมื่ออยู่ใน `split` mode เพื่อลดความซ้ำซ้อน) พร้อม `error` และปุ่ม `บันทึกลงบอร์ด` / `บันทึก` ที่ footer ตามเดิม
  - **เฉพาะหน้า `SafeRangeBody` บนคอม:** วางการ์ด `อุณหภูมิน้ำ` และ `ค่า pH` แบบ **2 คอลัมน์ข้างกัน** (`.st-g2`) เมื่ออยู่ในโหมดคอม (`.f.fd`) และใช้หัวข้อการ์ดเป็น `h2` (สอดคล้องกับ `h1` ในคอลัมน์ซ้าย ไม่ข้ามระดับ heading สำหรับ `vitest-axe`) ให้ตรงกับ draft Option B ที่อนุมัติแล้ว

---

## 4. สถาปัตยกรรมโค้ดและการแยกความรับผิดชอบ

| ไฟล์ | การเปลี่ยนแปลง |
|---|---|
| `src/ui/SettingsLayout.tsx` | คง `SettingsLayout`, `SettingsNav`, `SettingsCard` เดิมไว้ และเพิ่ม component pure presentation: `SettingsHubSection`, `SettingsHubCard`, `SettingsSplit`, `SettingsBackBar` |
| `src/app/frames.tsx` | เพิ่ม context `SettingsPaneConfig` (`mode: 'card' \| 'split'`, `backTo`, `backLabel`, `icon?`, `tone?`, `description?`, `liveValue?`, `actions?`) ใน `SettingsPane` เพื่อให้ `FormFrame` และ `DetailFrame` บนคอมเรนเดอร์เป็นเลย์เอาต์ 2 คอลัมน์ `SettingsSplit` พร้อม `SettingsBackBar` และ `TopBar` breadcrumb โดยไม่ต้องแก้โค้ดฟอร์มทั้ง 17 หน้าทีละไฟล์ |
| `src/screens/settings/settingsMeta.ts` | *(ไฟล์ใหม่)* รวมศูนย์ metadata ของหมวดตั้งค่าลูกค้า (key, icon, tone, title, description) และ hook `usePondSettingsSummary(deviceId)` สำหรับดึงค่าปัจจุบันสดชุดเดียว ใช้ร่วมกันทั้ง **Phone Hub (`SettingsScreen`)**, **Desktop Hub**, และ **Edit Split Left Column (`SettingsShell`)** |
| `src/screens/settings/SettingsScreen.tsx` | มือถือคงโครง `List`/`ListRow` เดิมแต่ดึงข้อความสดจาก `usePondSettingsSummary`; คอมเปลี่ยนจากเรนเดอร์ `SafeRangeBody` มาเรนเดอร์ **Desktop Hub Grid** (`SettingsHubSection` + `SettingsHubCard`) |
| `src/screens/settings/SettingsShell.tsx` | ตัด `SettingsLayout` + `SettingsNav` ออก; หน้า index (`/settings`) ส่งต่อให้ `SettingsScreen` เรนเดอร์ Hub; หน้าย่อยห่อ `<Outlet />` ด้วย `SettingsPane` โหมด `split` พร้อมส่ง `backTo="/settings"`, `backLabel="กลับไปหน้าตั้งค่า"`, `crumbs`, `icon/tone/description/liveValue`, และปุ่มสลับบ่อใน `actions` |
| `src/screens/settings/SafeRangeScreen.tsx` | จัดวางการ์ด `อุณหภูมิน้ำ` และ `ค่า pH` เป็น grid 2 คอลัมน์ (`.st-g2`) และใช้หัวข้อการ์ด `h2` เมื่อ `layout !== 'phone'` |
| `src/screens/shop/ShopSettingsScreen.tsx` | ตัด `SettingsLayout` + `SettingsNav` ออก; หน้า index (`/shop/settings`) บนคอมแสดง **Shop Hub Grid** (`งานของร้าน`, `แอป`, `บัญชี`) โดยคง logic archive flag และ `ownerGate`; หน้าย่อยห่อ `<Outlet />` ด้วย `SettingsPane` โหมด `split` พร้อม `backTo="/shop/settings"`, `backLabel="กลับไปหน้าร้าน"`, และ `crumbs` |
| `src/styles/f/settings.css` | เพิ่มคลาส F-scoped สำหรับ `.set-wrap`, `.set-hub`, `.set-grid`, `.set-hcard`, `.set-hico` (ใช้ `color-mix` หรือ token `--ai-*` / `--primary-soft`), `.set-backbar`, `.set-split`, `.set-meta`, `.set-live`, และ `.st-pondpick` โดยใช้เฉพาะ tokens จาก `tokens.css` (ไม่แก้ `tokens.ts` เว้นแต่จำเป็น) |
| `src/styles/f/shell.css` | คงกฎ `.setl`/`.setn`/`.setc`/`.scard` เดิมไว้สำหรับ `SettingsFrame` และเทสต์เดิม (ไม่ต้องเพิ่ม width media query) |

---

## 5. การจัดการสีและไอคอนใน `.set-hico` (ใช้ Token เท่านั้น)

เพื่อให้กล่องไอคอน `38×38` ของการ์ด Hub ตรงกับ draft Option B และผ่าน `css.test.ts` + `arch.test.ts` (ห้าม hardcoded `#hex`/`rgba`):
- ใช้ `background: color-mix(in srgb, var(--tone-<name>) 12%, transparent)` ร่วมกับ `<Icon name={...} size={22} style="duo" tone={...} />`
- ข้อดี: รองรับทั้งธีม **สว่าง** และ **มืด** โดยอัตโนมัติ, ไม่ต้องเพิ่ม token ใหม่ใน `src/styles/tokens.ts`, และผ่านการตรวจ contrast ของ `vitest-axe` (เพราะตัวไอคอนเป็นกราฟิก `aria-hidden="true"` และตัวหนังสืออยู่บนพื้น `--surface`)
- `phone` และ `lock` ส่ง `style="line"` (และ `Icon.tsx` กันไว้ใน `NEUTRAL_ICONS` อยู่แล้ว)

---

## 6. การทดสอบที่ต้องอัปเดตและเพิ่มใหม่

### Unit / Integration (Vitest)
- `src/screens/settings/settingsHub.test.tsx`:
  - อัปเดตเทสต์ desktop จากเดิมตรวจ `navigation "หมวดตั้งค่า"` → ตรวจ Hub Grid (3 กลุ่ม: `บ่อ · {ชื่อบ่อ}`, `ทั่วไป`, `บัญชี`), ค่าปัจจุบันสด, ปุ่ม `สลับบ่อ`, กดการ์ดเข้าหน้าแก้ไข 2 คอลัมน์, กด `กลับไปหน้าตั้งค่า` กลับมาหน้า Hub, archive flag ซ่อน `ค่าไฟต่อหน่วย` และ redirect `/settings/unit-price` → `/settings`, และ `vitest-axe` ทั้ง `narrow`/`desk` (light + dark) และ `phone`
- `src/screens/shop/shopSettings.test.tsx`:
  - อัปเดตเทสต์ desktop จากเดิมตรวจ `navigation "หมวดตั้งค่า"` → ตรวจ Shop Hub Grid (3 กลุ่ม: `งานของร้าน`, `แอป`, `บัญชี`), แสดงเฉพาะ `อัปเดตบอร์ด` และ `ข้อมูลร้าน` (ไม่มี `ช่างในร้าน`/`ใครทำอะไรได้บ้าง`/`กุญแจ`), กดเข้าหน้าแก้ไขแล้วมีปุ่ม `กลับไปหน้าร้าน`
- `src/screens/shop/shell.test.tsx`:
  - คงการตรวจบัญชี `technician` ถูกบล็อกบน `/shop/settings` (ไม่เห็นการ์ด Hub หรือปุ่มตั้งค่า)
- `src/ui/shell.test.tsx` และ `src/app/frames.test.tsx`:
  - คงเทสต์เดิมของ `SettingsLayout`/`SettingsNav`/`SettingsCard`/`SettingsFrame` ไว้ และเพิ่มเทสต์ของ `SettingsHubCard`, `SettingsSplit`, และ `SettingsPane` โหมด `split` (ไม่มี axe violations)

### E2E (Playwright)
- `e2e/settings.spec.ts`:
  - อัปเดต **S10** (`desktop 1440x900`) ให้ตรวจหน้า Hub Grid `/settings` → กดการ์ด `ตั้งเวลาล้างกรอง` → ตรวจ URL `/settings/pond-a/wash` และปุ่ม `กลับไปหน้าตั้งค่า` → กดปุ่มสลับบ่อ (`.st-pondpick`) เปลี่ยนเป็น `บ่อหลังบ้าน` → ตรวจ URL `/settings/pond-b/wash`
- `e2e/shop.spec.ts`:
  - อัปเดตจุดบรรทัด ~297 ที่คลิก `navigation "หมวดตั้งค่า"` → กดการ์ด `ช่องทางติดต่อ` บนหน้า Hub

### Verification Gate
หลังลงมือแก้ไขครบจะรัน Fast Gate (`typecheck`, `lint`, `guard`, targeted Vitest, `build`, `size`) และเสนอ Slow/Deep Checks (Full Vitest, Playwright `settings.spec.ts` + `shop.spec.ts`, และ OpenDesign Look Check `1440×900` & `390×844` light/dark) ให้ผู้ใช้เลือกครับ

---

## 7. ขอบเขตที่ **ไม่ทำ** ในรอบนี้

- ไม่เปลี่ยนหน้าจอมือถือ (`layout === 'phone'`)
- ไม่ลบ `SettingsLayout` / `SettingsNav` / `SettingsCard` หรือ `SettingsFrame` ออกจาก `src/ui/` และ `src/app/frames.tsx`
- ไม่เปิดคืน archive flags (`powerCost`, `shopStaff`, `shopExtendedInfo`)
- ไม่แก้โค้ดฝั่ง `firmware/`, `thingsboard/`, หรือ `notify/`
- ไม่เปลี่ยนไฟล์ baseline `design/opendesign/f-cust-desk.html` / `f-shop-desk.html` จนกว่าผู้ใช้ตรวจผล live app และสั่งอัปเดตบอร์ดหลัก

---

## 8. บันทึก Living Docs หลังลงมือเสร็จ

- อัปเดต [`docs/frontend/history.md`](../../frontend/history.md) เพิ่มรายการ UI Exception / Architecture decision เรื่องหน้าตั้งค่าบนคอมเปลี่ยนเป็น Hub Grid + Focused 2-Column Edit (Option B) แทน `SettingsNav` ซ้อน
- อัปเดต [`docs/frontend/map.md`](../../frontend/map.md) เพิ่ม `settingsMeta.ts` ในตารางโมดูล `src/screens/settings/`
