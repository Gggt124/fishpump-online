# Component F · ขาวสะอาด

**ฉบับที่ 2 จาก 5:** design system → **component** → รายละเอียดหน้าจอ → system design → สถาปัตยกรรม frontend
**สถานะ:** ร่างรอผู้ใช้ตรวจ (2026-12-10)
**อ้างอิง:**
- [ฉบับที่ 1 design system](2026-12-10-f-design-system.md): ชื่อ token ทั้งหมดในเอกสารนี้มาจากฉบับที่ 1
- บอร์ด **F ระบบ** ใน canvas (หน้า "F ขาวสะอาด") ทุกชิ้นในเอกสารนี้มีภาพบนบอร์ด และใช้ชื่อเดียวกัน
- ตัวสร้างบอร์ด `design/canvas/build_f_system.py`

## 1. เจตนา

กำหนดชิ้นส่วนทุกชิ้นที่หน้าจอ F ใช้ ให้เขียนโค้ดได้ครั้งเดียวแล้วใช้ซ้ำทุกหน้า ทั้งมือถือและคอม ทั้งแอปลูกค้าและแอปร้าน แต่ละชิ้นบอก:
- ทำอะไร
- ค่าที่รับ (props)
- สถานะที่ต้องมี
- ขนาดบนมือถือและบนคอม
- token ที่ใช้
- การเข้าถึงได้

เอกสารนี้ **ไม่** พูดถึงข้อมูลที่ชิ้นส่วนแสดง (มาจาก hook ใน `pond/`, `alerts/`, `shop/`, `settings/`) และไม่พูดถึงหน้าจอทั้งหน้า (อยู่ในฉบับที่ 3)

**วิธีเทียบแบบภายหลัง:** หลังเขียนชิ้นไหนเสร็จ ให้เปิดหน้า `/_ui` (หัวข้อ 12) วางเทียบกับบอร์ด F ระบบทีละกล่อง ทั้งสว่างและมืด ต้องเหมือนกันทั้งขนาด สี และสถานะ

## 2. กติกาที่ทุกชิ้นใช้ร่วมกัน

### 2.1 ที่อยู่และชื่อ

- ทุกชิ้นอยู่ใน `frontend-app/src/ui/` หนึ่งไฟล์ต่อชิ้น (ชิ้นที่เป็นกลุ่ม เช่น `List`, `ListRow`, `KeyValueRow` อยู่ไฟล์เดียวกันได้)
- ชื่อไฟล์เท่ากับชื่อ component: `Button.tsx`, `DataTable.tsx`
- ชิ้นส่วนในนี้ **ห้ามดึงข้อมูลเอง** ห้ามเรียก `tb/` และห้ามรู้จัก ThingsBoard รับข้อมูลทาง props อย่างเดียว (กฎเดิมใน `arch.test.ts` ยังใช้: มีแต่ `tb/` ที่ fetch ได้)
- ห้ามมีโค้ดสี (hex, rgb) ใน `ui/` และ `screens/` ใช้ token อย่างเดียว (กฎเดิมใน `arch.test.ts`)

### 2.2 หน้าตาเขียนด้วย CSS ธรรมดา

- **ทางที่เลือก:** แอปเดิมเขียนหน้าตาเป็น class ใน `styles/*.css` และใช้ CSS variable จาก `tokens.css` ส่วน F ก็ทำแบบเดียวกัน
  - ไฟล์ใหม่ `styles/f/*.css` แยกตามกลุ่ม: `base.css`, `controls.css`, `status.css`, `list.css`, `shell.css`, `overlay.css`, `chart.css`
  - เลิกใช้ `fp.css`, `shop.css` และ `app.css` ของหน้าตาเก่าเมื่อย้ายครบ
- **ชื่อ class ใช้ตาม canvas** (`.seg`, `.strip`, `.note`, `.tr`, `.wg`) เพื่อให้เทียบกับบอร์ดได้ตรงตัว ส่วนชื่อที่สั้นจนอ่านไม่ออกให้ตั้งใหม่ โดยใส่ชื่อ canvas ไว้ในวงเล็บของแต่ละหัวข้อ
- **Tailwind:** ใช้เฉพาะจัดวางในหน้าจอ เช่น `grid`, `gap-3`, `flex` ห้ามใช้กำหนดสีหรือขนาดของชิ้นส่วน
- **เหตุผล:** canvas เขียนเป็น CSS class อยู่แล้ว การย้ายค่าจึงเป็นการคัดลอก ไม่ใช่แปลง และความผิดพลาดน้อยกว่า

### 2.3 ขนาดตามอุปกรณ์ (density)

ชิ้นเดียวกันสูงไม่เท่ากันบนมือถือและบนคอม เช่น ปุ่มหลักสูง 52 บนมือถือ แต่ 36 บนคอม

- **ห้ามส่ง props เรื่องขนาดตามอุปกรณ์**
- `AppShell` ของคอมใส่ class `fd` ที่ root แล้ว CSS เลือกขนาดเอง (`.fd .btn{height:36px}`) แบบเดียวกับ canvas
- `size="sm"` มีไว้สำหรับปุ่มเล็กที่ตั้งใจให้เล็กเท่านั้น

### 2.4 สถานะมาตรฐาน

ชิ้นที่กดได้ต้องมีครบทุกข้อ

| สถานะ | หน้าตา |
|---|---|
| ปกติ | ตามบอร์ด |
| ชี้ (`:hover`) | คอมเท่านั้น ใช้ `@media (hover:hover)` ไม่ให้ค้างบนมือถือ · ปุ่มหลัก `primary-hover` ส่วนชิ้นอื่นพื้น `hover` |
| กดค้าง (`:active`) | มือถือใช้สีเดียวกับตอนชี้ |
| โฟกัส (`:focus-visible`) | `outline:2px solid accent; outline-offset:2px` · ห้ามเอาออก |
| ปิดใช้ (`disabled`) | ความทึบ .4 กดไม่ได้ อ่านออกเสียงว่าปิดใช้ |
| รอ (`busy`) | วงหมุนแทนไอคอน คำเปลี่ยนตาม `busyText` กดซ้ำไม่ได้ และใส่ `aria-busy="true"` |
| ผิด (`error`) | ขอบ `bad` 1.5px ข้อความใต้ช่องพร้อมไอคอน (ช่องกรอกเท่านั้น) |

### 2.5 พื้นที่กด

- **มือถือ:** อย่างน้อย 44×44 ถ้าหน้าตาเล็กกว่านั้นให้ใช้ `::after` ขยายพื้นที่กด (หน้าตาเท่าเดิม) แบบ canvas
- **คอม:** อย่างน้อย 24×24

### 2.6 การเข้าถึงได้

- **ปุ่มที่มีแต่ไอคอน:** ต้องมี `label` (ใส่เป็น `aria-label`) ถ้าไม่ใส่ให้ TypeScript ฟ้อง
- **สถานะ:** ใช้ไอคอน คำ และสีพร้อมกัน ห้ามสีอย่างเดียว
- **ของที่ลอยทับ** (แผ่นล่าง หน้าต่างถาม drawer และกล่องกระดิ่ง):
  - ล็อกโฟกัสไว้ข้างใน
  - Esc ปิดได้
  - คืนโฟกัสให้ปุ่มที่เปิดเมื่อปิด
  - ใส่ `role="dialog"` พร้อมชื่อ
- **ภาพเคลื่อนไหว:** ทุกชิ้นคูณเวลาด้วย `--m` ซึ่งตั้งเป็น 0 เมื่อปิดภาพขยับ (hook เดิม `useMotionAllowed` และ `useReducedMotion`)
- **ตัวหนังสือใหญ่:** ขนาดทุกตัวต้องคูณ `--fs` ได้ และพอขยายแล้วต้องไม่มีอะไรโดนตัด ให้ขึ้นบรรทัดใหม่แทน

### 2.7 ตัดคำไทย

ข้อความที่ผู้ใช้อ่านและอาจยาวให้ห่อด้วย `Phrases` (ชิ้นเดิม) เพื่อไม่ให้หน่วยหลุดไปอยู่คนละบรรทัดกับตัวเลข

## 3. พื้นฐาน

### 3.1 Icon · แก้ของเดิม

แทนไอคอนเส้นชุดเก่า (mask ใน `fp.css`) ด้วยชุด Solar

```ts
type IconName = 'add' | 'bad' | 'bell' | 'cal' | 'chart' | 'chart2' | 'clock' | 'close' | 'cloudx' | 'cool' | 'cpu'
  | 'dl' | 'eye' | 'fw' | 'gear' | 'graph' | 'guard' | 'help' | 'hour' | 'info' | 'key' | 'link' | 'linkx' | 'list'
  | 'lock' | 'login' | 'logout' | 'mail' | 'moon' | 'off' | 'ok' | 'palette' | 'pause' | 'pen' | 'people' | 'ph'
  | 'phone' | 'phone2' | 'play' | 'plug' | 'pond' | 'power' | 'powerbtn' | 'pump' | 'restart' | 'search' | 'shield'
  | 'shieldx' | 'shop' | 'sound' | 'sun' | 'temp' | 'text' | 'tg' | 'timer' | 'todo' | 'trash' | 'tune' | 'unlock'
  | 'user' | 'userplus' | 'users' | 'vibe' | 'wallet' | 'warn' | 'wash' | 'water' | 'wifi' | 'right' | 'back' | 'down' | 'up' | 'arrow'
type Tone = 'temp' | 'ph' | 'power' | 'pump' | 'blue' | 'cool' | 'wash' | 'guard' | 'warn' | 'bad' | 'off' | 'idle'

<Icon name="pump" size={22} style="duo" tone="pump" />   // Bold Duotone, coloured
<Icon name="pump" size={22} style="line" />              // Linear, takes the text colour
```

- **ค่าที่รับ:** `name`, `size` (16 · 18 · 20 · 22 · 24 · 28 · 34), `style` (`'duo' | 'line'` ค่าเริ่มต้น `'line'`) และ `tone` (ใช้กับ `duo` เท่านั้น)
- **ที่มาของรูป:** รายชื่อชื่อสั้นเทียบกับชื่อ Solar อยู่ที่ `SOL` ใน `design/canvas/build_e_home.py` และ `design/icons/solar3.json` ให้คัดลอกเฉพาะไอคอนที่ใช้มาเป็นไฟล์ในโค้ด ไม่โหลดจากเน็ต
- **กฎสามข้อจากฉบับที่ 1 หัวข้อ 9**
  - `NEUTRAL_ICONS` = lock, pen, cloudx, trash, phone: ถ้าส่ง `style="duo"` มาให้วาดเป็น `line` เสมอ
  - ห้าม `style="duo"` คู่กับ `tone="off"` ในชิ้นที่ปิดอยู่ ให้ใช้ `line` แทน (มี test ตรวจ)
  - ไอคอน `list` ยังไม่มีแบบเส้น ถ้าต้องใช้แบบเส้นให้หาแทนก่อนเขียน
- **ชั้นจางของ duotone:** Solar วาดชั้นจางเป็น path ที่มี opacity .5 อยู่แล้ว สีทั้งสองชั้นมาจาก `currentColor` ดังนั้น `tone` แค่ตั้ง `color` ของไอคอน
- **`aria-hidden="true"` เสมอ:** ชื่อของปุ่มมาจากคำหรือจาก `label`

### 3.2 ชิ้นที่ใช้ต่อ

- `Ticker`: ตัวเลขวิ่งจากค่าเก่าไปค่าใหม่ ใช้ Prompt และ `tabular-nums`
- `Phrases`: ตัดคำ
- `useReducedMotion`

## 4. ปุ่มและตัวควบคุม

### 4.1 Button · แก้ของเดิม (canvas `.btnp .btns .btnd .btnr .btnq .btnsm .lnk` / คอม `.b1 .b2 .b3`)

```ts
interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant: 'primary' | 'secondary' | 'done' | 'danger' | 'quiet' | 'link'
  size?: 'md' | 'sm'          // sm = the small one (เชื่อมใหม่, รับทราบ in a table row)
  icon?: IconName             // drawn before the words, line style unless the variant says duo
  busy?: boolean
  busyText?: string           // default 'กำลังส่ง…'
  pulse?: boolean             // kept: the one button that fixes a danger
  full?: boolean              // phone default true for primary/secondary/danger
}
```

| variant | มือถือ | คอม | ใช้เมื่อ |
|---|---|---|---|
| `primary` | สูง 52 มุม 12 พื้น `primary` ตัวหนังสือขาว 16/600 เต็มกว้าง | สูง 36 มุม 9 ตัวหนังสือ 14/600 กว้างตามคำ | 1 ปุ่มต่อพื้นที่ คือสิ่งที่หน้านั้นมีไว้ทำ |
| `secondary` | พื้น `surface` ขอบ `field-line` ตัวหนังสือ `primary-ink` | ขอบ `hair` ตัวหนังสือ `ink` | ทางเลือกรอง วางนอกการ์ด |
| `done` | พื้น `ok-bg` ตัวหนังสือ `ok` ไม่ใช่ปุ่มกด (`<span role="status">`) | เหมือนกัน | บอกว่าทำแล้ว เช่น รับทราบแล้ว |
| `danger` | พื้น `danger` ตัวหนังสือขาว | เหมือนกัน | ลบหรือตัด ต้องเปิด `Dialog` ถามก่อนเสมอ |
| `quiet` | ไม่มีพื้น ตัวหนังสือ `bad` สูง 48 | ไม่มี | ลบท้ายฟอร์ม |
| `link` | ไม่มีพื้น ตัวหนังสือ `primary-ink` 14/600 สูง 36 พื้นที่กดขยายด้วย `::after` | เหมือนกัน | เพิ่มกฎ ดูทั้งหมด ข้ามไปก่อน |

- `size="sm"` บนมือถือสูง 40 มุม 14 พื้น `primary` ส่วนบนคอม (`.b3`) สูง 30 มุม 8 ขอบ `hair`
- `variant="ghost"` ของเดิมเลิกใช้ ให้ใช้ `link` หรือ `quiet` แทน
- **ปุ่มหลักต่อหน้า:** เกิน 1 ปุ่มในพื้นที่เดียวกันให้ `console.error` ตอนพัฒนา แบบเดียวกับ `pulse` เดิม
- **`busy`:** ไม่ใช่ `disabled` (ปุ่มที่ถูก disable ทำโฟกัสหลุดไปที่ `<body>` กลางการบันทึก) ใช้ `aria-disabled` + `aria-busy` แล้วไม่รับการกด (ไม่ submit ด้วย) แบบ Switch · ปุ่มยังโฟกัสอยู่และไม่มีหน้าตาตอนกดหรือชี้
- **Test:** ทุก variant มีชื่อที่อ่านได้ · `busy` ทำให้กดไม่ได้ มี `aria-busy` และโฟกัสไม่หลุด · `danger` ไม่เรียก `onClick` ตรงๆ ในหน้าที่ใช้ (ตรวจในหน้าจอ)

### 4.2 IconButton · ทำใหม่ (canvas `.abtn` / คอม `.ib .xb`)

```ts
{ icon: IconName; label: string; tone?: Tone; lit?: boolean; dot?: boolean; count?: number; onClick; expanded?: boolean }
```

- **ขนาด:** มือถือ 44×44 วงกลม ตัวหนังสือ `accent` · คอม `.ib` 36×36 มุม 9 สี `ink2` ชี้แล้วพื้น `hover` · ปุ่มปิด `.xb` 34×34
- **`lit`:** ไอคอนเป็น duo พร้อม `tone` ถ้าไม่ใส่เป็นแบบเส้น (กฎไอคอนข้อ 1)
- **`dot`:** จุดแดง `danger` 9–10px มุมขวาบน มีวงตัดสีพื้นรอบจุด 2px
- **`count`:** ป้ายตัวเลข `danger`
- **ปุ่มที่เปิดกล่อง:** ใส่ `aria-expanded`

### 4.3 Switch · แก้ของเดิม (canvas `.tog`)

```ts
{ label: string; checked: boolean; onChange(v: boolean): void; disabled?: boolean; locked?: boolean; busy?: boolean }
```

- **หน้าตา:**
  - ราง 50×30 ตัวกลมสีขาว 24 มีเงา
  - เปิด = พื้น `primary` · ปิด = `#D9DEE6` ซึ่งต้องเพิ่มเป็น token `switch-off` (โหมดมืด `#323C50`)
- **`locked`:**
  - เปิดค้าง สีอ่อนลง และกดไม่ได้
  - ใส่ `aria-disabled` และ `aria-describedby` ชี้ไปที่คำว่า "เปิดเสมอ"
  - ใช้กับกันปั๊มเดินแห้งที่ล็อกไว้
- **ภาพเลื่อน:** 0.22 วินาที × `--m`
- **พื้นที่กด:** ทั้งแถบ 48 รอบสวิตช์ (เดิมทำไว้แล้ว ให้คงไว้) ส่วนบนมือถือขยายเพิ่มด้วย `::after inset:-7px -2px`
- **สั่งบอร์ด (`busy`):** สวิตช์ที่สั่งบอร์ดต้องไม่เปลี่ยนสถานะเองก่อนบอร์ดยืนยัน ระหว่างรอใส่ `busy` ให้ตัวกลมเป็นวงหมุน

### 4.3b PumpButton · ทำใหม่ (canvas .pbtn)

```ts
export type PumpButtonState = 'on' | 'off' | 'busy' | 'locked' | 'dead'
export interface PumpButtonProps { state: PumpButtonState; label: string; onClick(): void }
```

- **ใช้ที่:** การ์ดปั๊มน้ำบนหน้าบ่อของมือถือ (`PumpCard`) และกล่องปั๊มน้ำบนหน้าบ่อของคอม (`PumpWidget`) — `<button type="button" data-card-action className={`pbtn ${state}`}>`
- **ขนาด:** มือถือ 78×78 px (ไอคอน 30 px) · คอม `.fd` 64×64 px (ไอคอน 26 px) ควบคุมด้วย CSS `.f .pbtn` และ `.f.fd .pbtn`
- **5 สถานะ:**
  - `on`: พื้น `primary` เงา `pump-on` ไอคอน `powerbtn` สี `on-primary` + วงคลื่น `.rip` 3 ชั้น (เวลาคูณ `--m`, หยุดเมื่อปิดภาพขยับ) · `aria-pressed="true"`
  - `off`: พื้น `pump-off-bg` เงา `pump-off` ไอคอน `powerbtn` สี `ink3` · `aria-pressed="false"`
  - `busy`: พื้น `pump-off-bg` ไอคอน `powerbtn` สี `primary` + วงแหวนหมุน `.pbtn-spin` รอบปุ่ม (เวลาคูณ `--m`) · ใช้ `aria-busy="true"` และ `aria-disabled="true"` (ไม่ `disabled` เพื่อไม่ให้โฟกัสหลุด และเพิกเฉยต่อการกดซ้ำ)
  - `locked`: พื้น `pump-off-bg` ขอบ 2px `bad` ไอคอน `lock` (แบบเส้นตามกฎ `NEUTRAL_ICONS`) สี `bad` · กดได้ เปิดหน้ารายละเอียด/Drawer ปั๊มเพื่อปลดล็อก
  - `dead`: พื้น `pump-off-bg` ความทึบ .55 `disabled` ใช้เมื่อบอร์ดออฟไลน์ มือถือ/เครื่องไม่มีเน็ต รอข้อมูล หรือรอลองใหม่เอง
- **การวางในการ์ดที่เปิดหน้าลึก (`onOpen`):** ใส่ `data-card-action` ให้อยู่ที่ `z-index: 1` เหนือ `.ocover::after` ของ `Card` / `Widget` เพื่อแยกพื้นที่กดจากการเปิดหน้ารายละเอียด

### 4.4 Checkbox · ทำใหม่ (canvas `.cbx`)

```ts
{ label: string; checked: boolean; onChange; disabled?: boolean }
```

- ช่อง 24×24 มุม 8 ไม่ติ๊ก = พื้น `field` ขอบ `field-line` · ติ๊ก = พื้น `primary` เครื่องหมายถูกสีขาว
- พื้นที่กดบนมือถือขยาย 10px รอบช่อง ใช้ `role="checkbox"` และ `aria-checked`

### 4.5 Segmented · แก้ของเดิม (canvas `.seg` + `.spill`)

```ts
<T extends string>{ label: string; value: T; options: Array<{ value: T; text: string; icon?: IconName; tone?: Tone }>; onChange(v: T): void }
```

- **หน้าตา:**
  - รางขอบบาง พื้น `surface` ระยะใน 3 มุม 12 (คอม 10)
  - ช่องที่เลือก = แผ่น `primary-soft` ขอบ `primary-line` ตัวหนังสือ `primary-ink`/600
  - แผ่นเลื่อนตาม `transform`: 0.26 วินาที × `--m`
- **ความสูงปุ่ม:** มือถือ 44 · คอม 32
- **ไอคอน:** ถ้ามีไอคอน ช่องที่เลือกใช้ duo มี tone ช่องอื่นใช้เส้น
- **การเข้าถึงได้:** `role="radiogroup"` ปุ่มเป็น `role="radio"` ลูกศรซ้าย/ขวาเลื่อนตัวเลือก (เดิมใช้ `aria-pressed` ให้เปลี่ยนเป็น radio)
- **จำนวนช่อง:** 2–5 ช่อง ถ้าคำไม่พอดีช่องให้ตัดด้วย … ห้ามขึ้นสองบรรทัด

### 4.6 Tabs · ทำใหม่ (canvas `.seg[aria-label="ส่วนของ…"]` บนมือถือ / `.utabs` บนคอม)

```ts
{ label: string; value: string; tabs: Array<{ value: string; text: string; count?: number }>; onChange }
```

- แท็บแบ่ง **ส่วนของหน้า** ไม่ใช่ตัวเลือกค่า
- **หน้าตา:**
  - ขีดใต้ `accent` 2px ใต้แท็บที่อยู่ · เส้นล่างทั้งแถว `hair`
  - ตัวหนังสือ `ink3` → `ink`/600 เมื่ออยู่
  - มือถือแบ่งช่องเท่ากัน สูง 44 · คอมเรียงชิดซ้าย ห่าง 26 สูง 42
- **การเข้าถึงได้:** `role="tablist"`/`tab`/`tabpanel` ลูกศรเลื่อนแท็บ
- **ไม่ติดที่ตอนเลื่อนหน้า** (ตัดสินแล้ว)

### 4.7 StepSlider · ทำใหม่ (canvas `.sld`)

```ts
{ label: string; steps: Array<{ value: number; text: string }>; value: number; onChange }
```

- ใช้กับค่าที่เรียงจากน้อยไปมาก และมีไม่เกิน 6 ขั้น (เช่น ต้องเป็นแบบนี้นาน ทันที–15 นาที)
- **หน้าตา:**
  - ราง 6px สี `track` ส่วนที่ผ่านแล้วสี `accent`
  - ตัวจับวงขาว 22 ขอบ `accent` 2px
  - ป้ายใต้รางกดได้ ป้ายแรกชิดซ้าย ป้ายสุดท้ายชิดขวา ป้ายที่เลือกเป็น `primary-ink`/600
- **การเข้าถึงได้:** `role="slider"` พร้อม `aria-valuetext` เป็นคำ (เช่น "5 นาที") ลูกศรขยับทีละขั้น
- ป้ายต้องจัดตำแหน่งแบบ absolute ในราง (ระวังจุดที่ canvas เคยพัง)

### 4.8 Stepper · แก้ของเดิม (canvas `.stp`)

```ts
{ label: string; value: number; text: string; onStep(dir: -1 | 1): void; min: number; max: number; busy?: boolean }
```

- **หน้าตา:**
  - กล่อง `field` ขอบ `field-line` มุม 14 ระยะใน 3
  - ปุ่ม − + 44×44 บนมือถือ (40 บนคอม) สี `primary-ink`
  - ค่าตรงกลางใช้ Prompt `tabular-nums` 600
- ถึง `min` หรือ `max` แล้ว ปุ่มด้านนั้นปิดใช้ (ความทึบ .35)
- **กดค้าง:** เพิ่ม/ลดต่อเนื่องหลัง 400ms แล้วทุก 100ms
- **การเข้าถึงได้:** `role="spinbutton"`

### 4.9 TextField · PasswordField · SearchField · ทำใหม่ (canvas `.inp .pw .srch` + ป้าย `.flb`)

```ts
TextField     { label: string; value: string; onChange; placeholder?: string; help?: string; error?: string; disabled?: boolean; lockedReason?: string; maxLength?: number; inputMode?; autoComplete? }
PasswordField { label: string; value: string; onChange; autoComplete: 'current-password' | 'new-password'; error?: string }
SearchField   { label: string; value: string; onChange; placeholder: string; onClear(): void; shortcut?: 'Ctrl K' }
```

- **ป้าย:** อยู่บนช่องเสมอ 13/600 `ink2` · ข้อความช่วย 12 `ink3` อยู่ใต้ช่อง
- **ช่อง:** สูง 48 มุม 14 พื้น `field` ขอบ `field-line` ตัวหนังสือ 15 (คอม 14 สูง 40)
- **สถานะ:**
  - โฟกัส = วงแหวน 2px `accent`
  - ผิด = ขอบ 1.5px `bad` และข้อความ `bad` พร้อมไอคอน `bad` ใต้ช่อง แทนข้อความช่วย ที่พิมพ์ไว้ต้องไม่หาย
  - ปิดใช้หรือร้านล็อก = ความทึบ .5 พร้อมไอคอนกุญแจท้ายช่อง และ `lockedReason` อ่านออกเสียงได้
- **PasswordField:**
  - ซ่อนเสมอ มีปุ่มตาสำหรับดู ซึ่งแสดงเฉพาะตอนผู้ใช้กดเอง
  - ห้ามเก็บค่าใน state ที่ log ออกไป
  - ตาม [กฎรหัสผ่าน] ห้าม Claude พิมพ์รหัสจริงใน test ให้ใช้ค่าปลอมใน fixture
- **SearchField:** ไอคอนแว่นเส้นด้านหน้า ปุ่ม × ล้างคำเมื่อมีคำ (พื้นที่กด 44) และบนคอมมีป้าย `Ctrl K`
- **การเข้าถึงได้:** `aria-invalid` และ `aria-describedby` ชี้ข้อความช่วยหรือข้อความผิด

## 5. แสดงสถานะ

### 5.1 StatusWord · แก้ `Tag.tsx`

```ts
{ level: 'ok' | 'warn' | 'bad' | 'off'; children: ReactNode; icon?: IconName }
```

- ไอคอน duo 14 + คำ 13/600 สีของ level โดย `warn` ใช้ `warn` (`#9A5200`) ไม่ใช่สีไอคอน
- ไอคอนเริ่มต้นตาม level: ok→`ok`, warn→`warn`, bad→`bad`, off→`off`

### 5.2 Badge · StatusChip · แก้ `Tag.tsx` (canvas `.badge .pill` / คอม `.chp`)

```ts
{ level: 'ok' | 'warn' | 'bad' | 'off' | 'blue' | 'lock'; icon?: IconName; children }
```

- **มือถือ `Badge`:** สูง 22 มุมเต็ม 12/600
- **คอม `StatusChip`:** สูง 24 ระยะใน 9 ใช้ในตาราง และวางชิดซ้ายของช่อง (ไม่ยืดเต็มช่อง)
- **พื้นตาม level:** `ok-bg`, `warn-bg`, `bad-bg`, `primary-soft` · `off` และ `lock` ไม่มีพื้น ใช้ขอบ `off-line` แทน
- `lock` ใช้ไอคอนกุญแจแบบเส้น และคำ "เปิดเสมอ"

### 5.3 FilterChip · FilterTile · ทำใหม่แทน `Tile.tsx` (canvas `.chip` / `.tile` / คอม `.kt`)

```ts
FilterChip { label: string; text: string; selected?: boolean; onClick }       // opens a sheet to pick (ทุกบ่อ ▾)
FilterTile { level: 'bad' | 'warn' | 'off' | 'ok'; count: number; text: string; selected: boolean; onClick }
```

- **ชิป:** สูง 36 มุมเต็ม ขอบ `hair` ลูกศรลงต่อท้าย · เลือกอยู่ = ขอบและตัวหนังสือ `primary-ink`
- **การ์ดกรอง:** สูง 84 มุม 18 (คอม 14) ไอคอน duo ของ level · ตัวเลข Prompt 20 (คอม 32) · คำ 13
  - เลือกอยู่ = วงแหวน 2px `accent` พื้น `#F5F9FF` ซึ่งต้องเพิ่ม token `tile-selected` (โหมดมืด `rgba(74,157,255,.1)`)
  - นับได้ 0 = ความทึบ .6 แต่ยังกดได้
- **การเข้าถึงได้:** `aria-pressed` และชื่ออ่านเป็น "อันตราย 2 บ่อ"
- **การ์ดอุปกรณ์พาสเทลของเดิม (`Tile` ใน `Tile.tsx`):** เลิกใช้ ไปใช้ `Card` + `DeviceRow`

### 5.4 StatusHero · แก้ของเดิม (canvas `.status` / คอม `.hero`)

```ts
{ level: 'ok' | 'warn' | 'bad' | 'off' | 'loading'; title: string; detail: string; action?: { label: string; onClick } }
```

| level | พื้น | ตัวหนังสือ | ไอคอน |
|---|---|---|---|
| `ok` | `ok-hero` | หัว `ok` / รอง `ink3` | `ok` duo |
| `warn` | `warn-bg` | หัว `warn` / รอง `ink2` | `warn` duo และปุ่ม "ดู" พื้น `warn` (หน้าบ่อใช้เมื่อค่าเก่า เซนเซอร์เสีย หรือค่าออกนอกช่วงแต่ยังไม่ถึงขั้นอันตราย) |
| `bad` | `danger` ทึบ | ขาว | `bad` และปุ่ม "ดู" พื้นขาวโปร่ง .22 |
| `off` | ไม่มีพื้น ขอบ `off-line` | `ink2` / `ink3` | `cloudx` เส้น สี `off` |
| `loading` | กล่องรอโหลดสูงเท่ากัน | — | — |

- **ขนาด:** มือถือสูงอย่างน้อย 46 มุม 16 · คอมสูง 52 มุม 12
- **ห้ามใช้ `bad` เป็นพื้นของตัวหนังสือขาว:** โหมดมืด `bad` เป็นแดงอ่อน ให้ใช้ `danger` เสมอ
- **การเข้าถึงได้:** ใส่ `role="status"` ส่วนตอนเปลี่ยนเป็น `bad` ให้ประกาศด้วย `aria-live="assertive"` ครั้งเดียว

### 5.5 AlertStrip · ทำใหม่ (canvas `.strip`)

```ts
{ level: 'bad' | 'warn' | 'off'; icon: IconName; title: string; detail: string; action?: { label: string; onClick } }
```

- อยู่บนสุดของเนื้อหา ใต้หัวจอ สูงอย่างน้อย 48 มุม 16 (คอม 12)
- **พื้นตาม level:**
  - `bad` = `bad-bg` ตัวหนังสือ `bad` ปุ่มพื้น `danger` ตัวหนังสือขาว
  - `warn` = `warn-bg` ปุ่มพื้น `warn` ตัวหนังสือขาว
  - `off` = ขาวขอบ `off-line` ไอคอนเส้น ไม่มีปุ่ม
- **ซ้อนกันได้ไม่เกิน 2 แถบ** เรียงอันตรายก่อน
- **กดได้ทั้งแถบ** ถ้ามี `action` (ปุ่มเป็นแค่ตัวบอก ไม่ใช่ปุ่มซ้อนในปุ่ม)

### 5.6 Note · ทำใหม่ (canvas `.note`)

```ts
{ level?: 'info' | 'warn' | 'bad'; children }
```

- ไอคอน duo 20 + ข้อความ 14 `ink2` ระยะใน 12×14 มุม 16 (คอม 12)
- **พื้นตาม level:** `info` = ขาวขอบ `hair` · `warn` = `warn-bg` · `bad` = `bad-bg`
- `bad` ใช้บอกส่งบอร์ดไม่สำเร็จ แทนแจ้งชั่วคราว เพราะต้องค้างไว้จนผู้ใช้ลองใหม่

### 5.7 Gauge · MiniChart · BarChart · แก้ของเดิม · LineChart · ทำใหม่

ทุกกราฟเป็น SVG เขียนเอง ไม่เพิ่ม library ตามแอปเดิม

- **Gauge:**
  - ครึ่งวงแบบขีด (canvas การ์ดหน้าบ่อ) เติมสีจากซ้ายถึงค่าตอนนี้ ด้วย tone ของค่า (`temp` / `ph`)
  - เกินช่วงปกติ ทั้งเกจเป็นสี `bad`
  - ช่วงปกติเขียนเป็นคำใต้เกจ
  - **ไม่มีจุดบนเกจ**
- **MiniChart:** เส้น 2px `accent` พื้นไล่สีจาง แถบช่วงปกติ `chart-band` ป้ายเวลาซ้าย/ขวา 12 `ink3`
- **LineChart (กราฟเต็ม):**
  - แกนค่า แกนเวลา และแถบช่วงปกติ
  - แตะหรือชี้เพื่ออ่านค่า มีเส้นชี้และกล่องค่า และปุ่ม ‹ › เลื่อนทีละช่วง
  - แถบเครื่องทำงาน (ปั๊ม ชิลเลอร์ ล้างกรอง) อยู่ใต้กราฟ ใช้แกนเวลาเดียวกัน
  - **มีตารางค่าทุกช่วงให้เปิดดูเสมอ** เพื่อให้อ่านได้โดยไม่ต้องเห็นสี
  - props ในโค้ด: `{ series: { ts; value }[]; band?: [lo, hi]; unit; label; runs?: { label; spans: [from, to][] }[]; gapMs?: number }` · `runs` คือแถบเครื่องทำงานใต้กราฟ · `gapMs` คือช่วงที่ห่างเกินนี้ถือว่าข้อมูลขาด เส้นจึงขาดตรงนั้น
- **BarChart:** แท่งปลายมน 4px ช่องห่าง 2px · พลังงานรายวันใช้สี `power`
- **ภาพขยับ:** เส้นวาดใหม่เมื่อเปลี่ยนค่าหรือช่วง (0.5 วินาที × `--m`)

### 5.8 Toast · แก้ของเดิม

```ts
{ level?: 'info' | 'done' | 'bad'; children; action?: { label; onPress } }
```

- **พื้น:** `info` และ `done` = `#13213D` · `bad` = `#A02C16` เหมือนกันทั้งสองโหมด
  - ต้องเพิ่ม token `toast-bg` และ `toast-bad-bg` (ห้ามเขียนสีใน component)
  - ไอคอนสีอ่อน `#7CC4FF` / `#5BE0A8` / `#FFD2C7`
- **ตำแหน่ง:** มือถือใต้หัวจอ ระยะ 16 · คอมขวาบนใต้แถบบน กว้าง 380 ซ้อนได้ไม่เกิน 3
- **ระยะเวลา:** หายเองใน 4 วินาที ยกเว้น `bad` ที่ค้างจนกดปิด
- **การเข้าถึงได้:** `role="status"` (`bad` ใช้ `role="alert"`) · กล่อง `.toasts` อยู่ในหน้าตลอด (`aria-live="polite"`) แม้ยังไม่มี Toast เพื่อให้ Toast แรกถูกอ่าน
- **`ToastHost` อยู่ที่ไหน:** ใน `ShellProvider` (shell ระดับ route) ไม่ใช่ใน `AppShell` ของแต่ละหน้า · Toast ที่แสดงก่อน `navigate('..')` จึงยังอยู่ และ hook ของหน้าจอ (เรียกก่อนกรอบ) กับหน้าลูกใน Drawer ของ `DetailHost` เรียก `useToast()` ได้ · กล่อง Toast วาดในชั้นของที่ลอยทับ (หัวข้อ 8)

### 5.9 Empty · Skeleton · Spinner · Progress · ทำใหม่

- **Empty `{ icon; tone; title; detail?; action? }`:** กลางกล่อง ไอคอน duo 34 หัว 15/600 รอง 13 `ink3`
- **Skeleton `{ w; h; r? }`:**
  - ไล่สี `track`→`skeleton` 1.5 วินาที × `--m` (เมื่อปิดภาพขยับเป็นสีเรียบ)
  - ต้องมีรูปเดียวกับของจริง เช่น การ์ดรอโหลดสูงเท่าการ์ดจริง
- **Spinner `{ size?: 18 | 20 | 22; onDark?: boolean }`:**
  - ใช้เฉพาะตอนรอบอร์ดตอบ คำบอกอยู่ข้างๆ เสมอ เช่น "รอบอร์ดยืนยัน…"
  - เมื่อปิดภาพขยับไม่หมุน แต่คำยังอยู่
- **Progress `{ steps: number; done: number }`:** แถบขั้นตอนของเริ่มใช้ครั้งแรกและเพิ่มบ่อ สีที่ผ่านแล้วเป็น `accent`

## 6. รายการและการ์ด

### 6.1 Card · ทำใหม่ (canvas `.card` / `.box`)

```ts
{ title?: string; icon?: IconName; tone?: Tone; onOpen?(): void; alarm?: boolean; loading?: boolean; children }
```

- **หน้าตา:**
  - พื้น `surface` วงแหวน `ring-card` มุม 16 (คอม 14)
  - ระยะใน 14 บนมือถือ (การ์ดหน้าบ่อ) หรือ 16 (กล่องทั่วไป)
  - หัวการ์ด: ไอคอนหมวดสีเสมอ 20 + ชื่อ 14/500 `ink2` + ลูกศรขวาถ้า `onOpen`
- **`alarm`:** วงแหวน 1.5px `bad` และเงาแดงจาง
- **`onOpen`:** การ์ดทั้งใบเป็นปุ่มเดียว ห้ามมีปุ่มอื่นซ้อนข้างใน ยกเว้น `Switch` หรือ `PumpButton` (`data-card-action`) ที่แยกพื้นที่กดชัดเจนและวางอยู่ที่ `z-index: 1` เหนือ `.ocover::after`
- **ห้ามการ์ดซ้อนการ์ด:** ของข้างในใช้กล่องขอบเรียบ (`ring-well`)

### 6.2 PowerCard · แก้ของเดิม

หน้าตาตามการ์ดไฟฟ้าใน canvas: ตัวเลขรวม W ใช้ Prompt พร้อมแยกปั๊มกับชิลเลอร์ · ค่าเก่าบอกเวลา · มิเตอร์เสียใช้ `StatusWord off`

### 6.3 List · ListRow · KeyValueRow · OptionRow · SectionHeader

```ts
List          { children }                           // .lst: surface, ring-card, radius 16, overflow hidden
ListRow       { icon: IconName; tone?: Tone; lit?: boolean; title: string; detail?: ReactNode; trailing?: 'chevron' | ReactNode; unread?: boolean; onClick? }
KeyValueRow   { label: string; value: ReactNode; numeric?: boolean }
OptionRow     { icon?; tone?; title; detail?; selected: boolean; onSelect }   // inside Sheet / pickers
SectionHeader { title: string; action?: { label; icon?; onClick } }           // replaces SecH
```

- **ListRow:**
  - สูงอย่างน้อย 60 ระยะใน 10×16 (คอม 10×4 แบบ `.dv2`, สูง 64)
  - บนคอม แถวที่อยู่ใน `List` ที่มีวงแหวน (`.lst`) ใช้ระยะซ้ายขวา 16 และเส้นคั่นเยื้องตาม · ระยะ 4 แบบ `.dv2` ใช้กับรายการเรียบใน `Widget` เท่านั้น
  - ชื่อ 15/500 · รอง 13 `ink3`
  - เส้นคั่นเริ่มหลังไอคอน
- **`unread`:** ไอคอน duo + จุดแดง 9px ก่อนลูกศร · อ่านแล้ว = ไอคอนเส้น `idle`
- **trailing:** เป็น `Switch` ได้ แต่ห้ามใส่ `onClick` ทั้งแถวพร้อมกันกับสวิตช์
- **KeyValueRow:** สูง 50 ป้าย `ink2` ค่า 600 · ตัวเลขชิดขวาด้วย `tabular-nums`
- **OptionRow:**
  - สูง 58 มุม 16 ไม่มีลูกศร · เลือกอยู่ = ไอคอน `ok` duo สี `blue` ท้ายแถว
  - ไอคอนหน้าแถว: tone ค่าเริ่มต้น `blue` เป็นไอคอนเส้นสี `idle` จนกว่าจะเลือก แล้วเป็น duo สี `blue` · ถ้าส่ง tone สถานะ (เช่นระดับของบ่อ) ไอคอนเป็น duo สีนั้นทุกแถว เลือกหรือไม่ก็ตาม · tone `off` เป็นเส้นเสมอ
  - ใช้ `role="radio"` ใน `role="radiogroup"`
- **SectionHeader:** 14/600 `ink2` ห่างการ์ด 8 ลิงก์ด้านขวาใช้ `Button variant="link"` · ตอนนี้ `SecH` มี `note` ให้ย้ายไปเป็นบรรทัดรองใต้หัวข้อ

### 6.4 Avatar · ทำใหม่ (canvas `.av` / คอม `.avt`)

- **ค่าที่รับ:** `{ name: string; size?: 32 | 40 }` แสดงอักษรตัวแรก
- **หน้าตา:** พื้น `selected` ตัวหนังสือ `primary-ink` 600 · มือถือเป็นวงกลม · ในตารางคอมใช้มุม 12

### 6.5 Widget · Kpi · DeviceRow · ทำใหม่ (คอม `.wg .kn .kst .dv2`)

```ts
Widget    { title: string; icon: IconName; tone: Tone; note?: string; link?: { label; onClick }; alarm?: boolean; onOpen?; loading?: boolean; span: 3 | 4 | 6 | 8 | 12; rows?: 1 | 2; children }
Kpi       { value: string; unit?: string; level: 'ok' | 'warn' | 'bad' | 'off'; status: string }
DeviceRow { icon; tone; on: boolean; title; detail; control?: ReactNode }   // the switch goes in control
```

- **Widget:**
  - มุม 14 ระยะใน 16×18 · หัว 14/600 + `note` 13 `ink3` + ลิงก์ขวา
  - `span` คือคอลัมน์ใน bento 12 คอลัมน์ (6 คอลัมน์ที่ 768–1023px ซึ่งค่าที่เกิน 6 ให้ลดเป็น 6)
  - `onOpen` = การ์ดทั้งใบกดได้ ชี้แล้วขอบ `#C9D3E1` ต้องเพิ่ม token `card-hover-ring` (โหมดมืด `rgba(255,255,255,.16)`) · อนุญาตเฉพาะปุ่มควบคุมที่มี `data-card-action` (เช่น `PumpButton` ในกล่องปั๊มน้ำ) วางที่ `z-index: 1` เหนือ `.ocover::after`
- **Kpi:** ตัวเลข Prompt 34/500 + หน่วย 15 `ink3` · ถ้าเกินช่วงตัวเลขเป็น `bad` · ใต้ตัวเลขเป็น `StatusWord` (กล่องปั๊มน้ำใช้ `PumpButton` 64×64 คู่สถานะและสถานะกันเดินแห้งแทน Kpi)
- **DeviceRow:** สูง 64 ไอคอน duo ตอน `on` และเส้นตอนปิด

### 6.6 DataTable · ทำใหม่ (คอม `.tbx .tr .grp`)

```ts
<Row>{ title?: string; count?: string; tools?: ReactNode;
       columns: Array<{ key; header: string; width: string; align?: 'start' | 'end'; render(row: Row): ReactNode }>;
       rows: Row[]; rowKey(row): string; onRowClick?(row): void; selectedKey?: string;
       groups?: Array<{ title: string; note?: string; keys: string[] }>; empty?: ReactNode; loading?: boolean }
```

- **หน้าตา:**
  - หัวตารางสูง 38 พื้น `th-bg` ตัวหนังสือ 12/600 `ink3`
  - แถวสูง 52 ตัวหนังสือ 14 เส้นคั่น `line`
  - ชี้ = `hover` · เลือกอยู่ = `selected` และขีดซ้าย `accent` 3px
  - แถวกลุ่ม (`.grp`) สูง 36 พื้น `th-bg`
- **การกด:** ทั้งแถวกดได้ (เป็นปุ่ม) ลูกศรขวาท้ายแถว ตัวเลขชิดขวา
- **การเข้าถึงได้:** ใช้ `role="grid"` เฉพาะเมื่อแถวกดได้ ถ้าไม่ได้ใช้ `<table>` ปกติ · ลูกศรขึ้นลงเลื่อนแถว Enter เปิด
- **โหลด:** แสดงแถวรอโหลด 5 แถว · ว่างใช้ `Empty` ในตาราง
- **จอ 768–1023px:** ซ่อนคอลัมน์ที่ใส่ `hideNarrow: true`

## 7. โครงหน้าจอ

### 7.1 AppBar · ทำใหม่ (canvas `.abar`) · มือถือ

```ts
{ title: string; subtitle?: string; left?: 'back' | 'account' | null; onBack?; right?: ReactNode /* usually the bell IconButton */ ; onTitle?() /* pond switcher */ }
```

- **หน้าตา:**
  - สูง 96 รวมพื้นที่แถบสถานะเครื่อง (`env(safe-area-inset-top)` แทน 44 ตายตัว)
  - พื้น `bar-bg` ทึบ เส้นล่าง `hair` และติดบน
  - ชื่อกลาง 17/600 · บรรทัดรอง 12–13 `ink3`
- **สีชื่อ:** canvas ใช้สีน้ำเงิน (`--atInk`) ในโค้ดให้ทำเป็น token `appbar-title` ค่าเริ่มต้น `primary-ink`
- **สลับบ่อ:** แตะชื่อแล้วเปิดแผ่นเลือกบ่อ (`onTitle`) และต้องมีลูกศรลงบอกว่ากดได้

### 7.2 BottomNav · แก้ของเดิม · มือถือ

```ts
{ tabs: Array<{ key; text; icon: IconName; count?: number }>; current: string; onChange }
```

- **หน้าตา:**
  - สูง 78 + safe-area พื้น `bar-bg` ทึบ เส้นบน `hair`
  - ช่องเท่ากัน 4 ช่องทั้งลูกค้าและร้าน (ร้านเดิมมี 5 ช่องใน `StaffNav` แต่ F รวมภาพรวมเข้ากับบ่อ ดูฉบับที่ 3 หัวข้อ 4.3)
  - ช่องที่อยู่: ไอคอน duo `blue` + แคปซูล `primary-soft` 58×32 เลื่อนตาม (0.36 วินาที × `--m`) + คำ `primary-ink`/600
  - ช่องอื่น: ไอคอนเส้น คำ `ink2`/500 12
- **`count`:** ป้ายแดง `danger` บนไอคอน
- **ซ่อนเมนูล่าง:** ในหน้าที่เป็นฟอร์ม (ตัดสินแล้ว) โดยหน้าจอบอกผ่าน `AppShell` ว่าเป็นฟอร์ม (หัวข้อ 7.4)

### 7.3 SaveBar · ทำใหม่ · มือถือ

```ts
{ children /* the primary Button */; note?: string }
```

- ติดล่างจอ พื้น `bar-bg` ทึบ เส้นบน `hair` ระยะใน 12×16 ล่าง 30 + safe-area
- อยู่ล่างจอเสมอแม้ฟอร์มจะสั้น เนื้อหาจึงต้องเว้นที่ด้านล่างเท่าความสูงแถบ
  - ในโค้ด: หน้าฟอร์มบนมือถือ (`.shell[data-form]`) พื้นที่เนื้อหาเป็น flex column ไม่มีระยะล่าง กรอบเต็มพื้นที่ และแถบดันตัวเองลงล่าง (`margin-top: auto`) ฟอร์มยาวเลื่อนใต้แถบที่ติดล่าง (sticky) และท้ายฟอร์มเว้น 16 เหนือแถบ · ตรวจใน e2e ที่ `/_ui?page=form`
- **บนคอม:** ไม่ใช้ SaveBar ปุ่มบันทึกอยู่ท้ายการ์ดตั้งค่า (`SettingsCard`)

### 7.4 AppShell · แก้ `useWide.ts` · ทำ component ใหม่

```ts
{ kind: 'customer' | 'shop'; tabs: NavTab[]; form?: boolean; title: string; role?: Role; subtitle?: string;
  onBack?(); onTitle?(); bell?: { count; onClick; expanded }; account?: { name; onClick }; children }
```

- **ช่องที่กรอบเติมให้:** `role` (ช่างเห็นแท็บ `ownerOnly` ติดกุญแจ กดแล้วขึ้น Toast "เฉพาะเจ้าของร้าน") · `subtitle` บรรทัดรองบน AppBar · `onBack` ปุ่มย้อนบน AppBar · `onTitle` ทำให้ชื่อบน AppBar เป็นที่สลับบ่อ · `bell` กระดิ่งบน AppBar (มือถือ) หรือ TopBar (คอม) · `account` รูปบัญชีบน TopBar (และปุ่มซ้ายของ AppBar เมื่อไม่มี `onBack`)
- **`ShellProvider` / `useShell()`:** shell ระดับ route บอก `kind` `tabs` `role` ครั้งเดียว กรอบอ่านแล้ว render `AppShell` เอง หน้าจอจึงไม่ส่ง `kind` หรือ `tabs` · `ShellProvider` ถือ `ToastHost` ตัวเดียวด้วย (ข้อ 5.8) ส่วน `AppShell` เป็นแค่โครงหน้า
- **เลือก layout ตามความกว้าง:**
  - ไม่ถึง 768: มือถือ (`AppBar` + เนื้อหา + `BottomNav` หรือ `SaveBar`)
  - 768–1023: คอมแบบแคบ (`SideRail` + `TopBar`)
  - 1024 ขึ้นไป: คอม (`SideNav` + `TopBar`)
- **hook:** `useWide()` เดิมให้ค่าแค่ true/false ให้เปลี่ยนเป็น `useLayout(): 'phone' | 'narrow' | 'desk'` (คำถามเดียวกัน ค่าละเอียดขึ้น)
- **class ที่ root:** `FRoot` (root `.f` ของหน้าตา F) ใส่ `fd` เมื่อเป็น `narrow` หรือ `desk` (หัวข้อ 2.3) และใส่ `data-layout="phone|narrow|desk"` กับ `data-theme` ด้วย
- **การเลื่อน:** มีที่เลื่อนแห่งเดียว คือพื้นที่เนื้อหา
- **ลิงก์ข้าม:** ต้องมีลิงก์ "ข้ามไปเนื้อหา" สำหรับแป้นพิมพ์

### 7.5 SideNav · NavItem · SideRail · ทำใหม่ · คอม

```ts
SideNav  { brand; sections: Array<{ title?: string; count?: number; items: NavItemProps[] }>; footer?: ReactNode }
NavItem  { icon: IconName; text: string; current?: boolean; count?: number; tone?: Tone; category?: boolean; detail?: ReactNode; onClick }
SideRail { items: NavItemProps[]; ponds?: Array<{ name; level; onClick }> }
```

- **SideNav:**
  - กว้าง 244 พื้น `sidebar` เส้นขวา `hair` ระยะใน 14×12
  - โลโก้สูง 40 · หัวหมวด 12/600 `ink3`
  - NavItem สูง 38 มุม 9 ตัวหนังสือ 14/500 `ink2`
- **NavItem:**
  - อยู่หน้านี้ = พื้น `selected` ตัวหนังสือ `primary-ink`/600 ไอคอน duo · ชี้ = `hover`
  - `count` = ป้ายแดง
  - `category` = ไอคอนหมวดสีเสมอ (เมนูย่อยตั้งค่า กฎไอคอนข้อ 2)
- **รายการบ่อ:** สูง 48 ไอคอนสถานะสีของ level + ชื่อ + บรรทัดรองสีของ level
- **ท้ายเมนู:** กล่องร้านที่ดูแล (ปุ่มโทร) และปุ่มบัญชี
- **SideRail (768–1023):**
  - กว้าง 72 ปุ่ม 48×44 ไอคอนอย่างเดียว ตัวเลขแดงมุมขวาบน
  - ชี้ค้างหรือโฟกัสแล้วมีป้ายชื่อขึ้นทางขวา (พื้น `ink` ตัวหนังสือขาว) และต้องมี `aria-label` ทุกปุ่ม
  - บ่อเหลือไอคอนสถานะ ชื่ออยู่ในป้ายและ `aria-label`

### 7.6 TopBar · ทำใหม่ · คอม

```ts
{ crumbs: Array<{ text; onClick? }>; search?: SearchFieldProps; bell: { count: number; onClick; expanded: boolean }; account: { name; onClick } }
```

- **หน้าตา:** สูง 60 พื้น `sidebar` เส้นล่าง `hair` ระยะใน 0 24 0 28
- **ทางเดิน:** 14 ชั้นสุดท้ายเป็น `ink`/600 ตัวคั่นใช้ "/"
- **ช่องค้นหา:** กว้าง 300 (320 สำหรับร้าน) และ Ctrl K โฟกัสช่องค้นหา
- **ส่วนอื่น:** กระดิ่งเป็น `IconButton` มีจุดแดง · `Avatar` 32

### 7.7 PageHeader · ทำใหม่ · คอม

```ts
{ title: string; description?: string; actions?: ReactNode; tabs?: TabsProps }
```

ชื่อ 24/600 · คำอธิบาย 14 `ink3` · ปุ่มชิดขวา โดยปุ่มหลักอยู่ขวาสุด · ห่างเนื้อหา 18

### 7.8 SettingsLayout · SettingsNav · SettingsCard · ทำใหม่ · คอม

```ts
SettingsLayout { nav: ReactNode; children }       // grid 220px + minmax(0, 680px), gap 32
SettingsNav    { sections: Array<{ title; items: NavItemProps[] /* category: true */ }> }
SettingsCard   { title: string; description?: string; footer: ReactNode /* save + cancel */; children }
```

- **SettingsNav:** ติดที่ตอนเลื่อน
- **SettingsCard:** มุม 14 ระยะใน 22×24 · ชื่อ 18/600 · คำอธิบาย 14 `ink3` · ฟอร์มกว้างประมาณ 640 ชิดซ้าย (ตัดสินแล้ว)
- **ปุ่มท้ายการ์ด:** บันทึก (primary) แล้วตามด้วยยกเลิก (secondary)
- **ออกก่อนบันทึก:** ต้องถามก่อนทั้งบนคอมและมือถือ (ใช้ hook เดียวกับ `useBoardSave`)

## 8. ของที่ลอยทับ

กติการ่วม (หัวข้อ 2.6) และลำดับชั้นจากฉบับที่ 1 หัวข้อ 8

**ชั้นของที่ลอยทับ:** `FRoot` มีชั้นว่างหนึ่งชั้นท้าย root `.f` และส่งให้ทาง context · Sheet, Dialog, Drawer (รวม Inspector ที่เป็น Drawer), Popover และกล่อง Toast วาดลงชั้นนั้นด้วย `createPortal` จึงยังอยู่ใต้ `.f` (ธีม `.fd` และ `data-layout` ถึง) แต่ไม่อยู่ใน Drawer หรือกล่องที่เลื่อนได้ · Dialog หรือ Sheet ที่เปิดจากใน Drawer จึงอยู่กลางจอ พื้นมืดเต็มจอ · ถ้าไม่มี `FRoot` อยู่ด้านบน (test เปล่า) วาดตรงที่อยู่ · ชั้นนี้อยู่ใน `.f` เสมอ ห้ามอยู่ใน `.ph`
- **ลำดับซ้อน:** ของที่ลอยทับซ้อนกันตามลำดับที่เปิด (ตัวที่เปิดทีหลังอยู่บน ทุกตัวใช้ `--z-overlay`) · Toast อยู่บนสุดเสมอ (`--z-toast`)
- **กับดักโฟกัส:** นับเฉพาะตัวที่แสดงอยู่ (ไม่นับ `display:none`) · Esc ที่ตัวควบคุมข้างในใช้ไปแล้ว (`defaultPrevented`) ไม่ปิดของที่ลอยทับ

### 8.1 Sheet · แก้ของเดิม

```ts
{ open: boolean; onClose(); title: string; children; footer?: ReactNode }
```

- **มือถือ:**
  - เลื่อนขึ้นจากล่าง มุมบน 24 (canvas 28) และมีที่จับ 40×5
  - พื้นหลังมืด `scrim` สูงไม่เกิน 86% · ระยะล่าง 26 + safe-area เพื่อให้ท้ายแผ่นพ้นแถบ home ของมือถือ
  - ถ้ายาวกว่านั้น **เลื่อนในแผ่นได้** ซึ่งเป็นข้อยกเว้นเดียวของกฎห้ามเลื่อนซ้อน เพราะแผ่นทับหน้าอยู่และหน้าข้างหลังไม่เลื่อน
- **คอม (`fd`):** กลายเป็นหน้าต่างกลางจอ กว้าง 460 มุม 16 และไม่มีที่จับ
- **การปิด:** ปัดลง แตะพื้นมืด หรือ Esc

### 8.2 Dialog · ทำใหม่ (canvas `.modal`)

```ts
{ open; title: string; detail?: string; tone?: 'bad' | 'info'; confirm: { label; variant: 'danger' | 'primary'; onClick; busy? };
  extra?: { label; onClick }; cancel: { label?: string /* ยกเลิก */; onClick } }
```

- **`extra`:** ปุ่มรองหนึ่งปุ่มระหว่างยืนยันกับยกเลิก (เช่น "ทิ้งที่แก้" ของคำถามก่อนออก) ยังมีปุ่มหลักปุ่มเดียว

- **ใช้กับ:** เรื่องที่ย้อนไม่ได้ (ลบกฎ ตัดกันปั๊มเดินแห้ง ออกก่อนบันทึก) และหลุดจากระบบ
- **ลำดับปุ่ม:**
  - มือถือ: ปุ่มยืนยันอยู่บน ยกเลิกอยู่ล่าง เต็มกว้าง
  - คอม: ปุ่มชิดขวา ยกเลิกอยู่ซ้ายของปุ่มยืนยัน
  - ลำดับใน DOM ตรงกับที่เห็นในแต่ละ layout (มือถือ ยืนยัน · extra · ยกเลิก / คอม ยกเลิก · extra · ยืนยัน) Tab จึงไปทางเดียวกับตา ไม่ใช้ `row-reverse`
- **ขนาด:** มือถือห่างขอบ 16 มุม 28 · คอมกว้าง 420 มุม 16
- **โฟกัสแรก:** อยู่ที่ "ยกเลิก" (กันกดยืนยันโดยไม่ตั้งใจ)

### 8.3 Popover · ทำใหม่ (canvas `.pop`)

```ts
{ open; onClose; anchor: RefObject<HTMLElement>; title: string; children; footer?: ReactNode }
```

- **กล่องกระดิ่ง:** กว้าง 316 มุม 22 (คอม 14) พื้น `popover` เงา `shadow-pop` อยู่ใต้ปุ่มกระดิ่ง
- **ข้างใน:** 3 เรื่องล่าสุด (`aitem`: ไอคอนในกล่องสี 36 มุม 12 + ชื่อ + บ่อ·เวลา) และท้ายกล่องมีลิงก์ "ดูทั้งหมด"
- **การปิด:** กดนอกกล่อง หรือ Esc

### 8.4 Inspector · Drawer · ทำใหม่ · คอม

```ts
Inspector { title: string; onClose(); children; footer?: ReactNode }   // the right pane next to a list
Drawer    { open; onClose(); title: string; children; footer?: ReactNode; dirty?: boolean; save?: () => Promise<{ ok: boolean }> }
```

- **Inspector:**
  - กว้าง 440 อยู่ข้างรายการ มุม 14 หัว 52 พร้อมปุ่มปิด
  - ติดที่ตอนเลื่อนเมื่อสั้นกว่าจอ ถ้ายาวกว่าจอให้เลื่อนไปกับหน้า (`.insp.tall`) **ห้ามเลื่อนซ้อน**
  - ที่ 768–1023px Inspector เปิดเป็น Drawer แทน โดย component เลือกเองจาก `useLayout()`
- **Drawer:**
  - กว้าง 480 เลื่อนจากขวา 0.28 วินาที × `--m` พื้นหลัง `scrim` หัว 60 พร้อมปุ่มปิด
  - ปุ่มบันทึกท้ายเนื้อหา
  - `dirty` = ถามก่อนปิด · มี `save` คำถามมีปุ่ม "บันทึก" ด้วย บันทึกได้ = ปิด ไม่ได้ (หรือ reject) = เปิดค้าง Drawer ไม่แสดงข้อผิดพลาดเอง ให้เนื้อหาแสดง

## 9. ประกอบชิ้นกันอย่างไร

- **หน้ามือถือ:** `AppShell` → `AppBar` → (`AlertStrip`) → `StatusHero` → การ์ดและรายการ → `BottomNav` หรือ `SaveBar`
- **หน้าคอม:** `AppShell` → `SideNav`/`SideRail` + `TopBar` → `PageHeader` → bento ของ `Widget` หรือ `DataTable` + `Inspector`
- **กล่องเดียว:** ห้ามมีปุ่มหลักเกิน 1 ปุ่มในการ์ดเดียวหรือในแผงเดียว
- **ห้ามการ์ดในการ์ด:** ของซ้อนใช้ `List` ขอบเรียบ หรือ `KeyValueRow`
- **ห้ามปุ่มซ้อนในปุ่ม:** `Card onOpen`, `Widget onOpen` และ `ListRow onClick` ต้องไม่มีปุ่มอื่นอยู่ข้างใน ยกเว้น `Switch` หรือ `PumpButton` (`data-card-action`) ที่แยกพื้นที่กดชัดเจน (`z-index: 1`)

## 10. Token ที่ต้องเพิ่มจากฉบับที่ 1

เจอระหว่างเขียนเอกสารนี้ ต้องใส่ใน `tokens.ts` ให้ครบ ห้ามเขียนสีใน component

| token | สว่าง | มืด | ใช้ที่ |
|---|---|---|---|
| `switch-off` | `#D9DEE6` | `#323C50` | รางสวิตช์ตอนปิด |
| `tile-selected` | `#F5F9FF` | `rgba(74,157,255,.1)` | การ์ดกรองที่เลือก |
| `card-hover-ring` | `#C9D3E1` | `rgba(255,255,255,.16)` | การ์ดที่กดได้ตอนชี้ |
| `toast-bg` | `#13213D` | `#13213D` | แจ้งชั่วคราว |
| `toast-bad-bg` | `#A02C16` | `#A02C16` | แจ้งชั่วคราวผิดพลาด |
| `toast-ic-info` · `toast-ic-done` · `toast-ic-bad` | `#7CC4FF` · `#5BE0A8` · `#FFD2C7` | เหมือนสว่าง | สีไอคอนใน Toast (ข้อ 5.8) |
| `tooltip-bg` | `#13213D` | `#E9EEF6` | ป้ายชื่อของเมนูแคบ |
| `appbar-title` | `#0B5FD0` | `#7DBBFF` | ชื่อบนหัวจอมือถือ |
| `ok-hero` | `#EDFAF4` | `rgba(61,211,154,.1)` | พื้นหัวสถานะตอนปกติ (canvas `--stOk`) |
| `chart-band` | `#DCEBFF` | `rgba(74,157,255,.2)` | แถบช่วงปกติในกราฟ (canvas `--band`) |
| `ai-bad` · `ai-warn` · `ai-blue` · `ai-off` | `#FFE6DF` · `#FFF0D9` · `#E2EEFF` · `#E1E7F0` | `rgba(255,127,98,.16)` · `rgba(255,185,102,.16)` · `rgba(74,157,255,.16)` · `#252D3C` | กล่องสีหลังไอคอนในกล่องกระดิ่ง |

`ai-off` สว่าง `#E1E7F0` เป็นพื้นเทาหลังไอคอน (ไม่ใช่หลังตัวหนังสือ) จึงไม่ขัดกฎ

## 11. ของเดิมใน `src/ui/` จะเป็นอะไร

| ไฟล์เดิม | ทำอะไร |
|---|---|
| `Button.tsx` | แก้: variant ใหม่ เลิก `ghost` เก็บ `pulse` และ `busy` |
| `Icon.tsx` | แก้: เปลี่ยนเป็น Solar มี `style` และ `tone` · ชื่อไอคอนเปลี่ยน (`alert`→`bad`, `drop`→`pond`, `fan`→`pump`, `snow`→`cool`, `zap`→`power`, `chevr`→`right`, `x`→`close`, `plus`→`add`) |
| `Switch.tsx` | แก้: เพิ่ม `locked` และ `busy` |
| `Segmented.tsx` | แก้: เปลี่ยนเป็น radio เพิ่ม `icon` |
| `Stepper.tsx` | แก้: กดค้าง และ `busy` |
| `Tag.tsx` | แก้: แยกเป็น `StatusWord` กับ `Badge` และ `StatusChip` |
| `Tile.tsx` | แทน: การ์ดอุปกรณ์พาสเทลเลิกใช้ ชื่อไฟล์ใช้กับ `FilterTile` |
| `StatusHero.tsx` | แก้: level `loading` พื้น `danger` และ `action` |
| `SecH.tsx` | แทนด้วย `SectionHeader` |
| `Sheet.tsx` | แก้: หน้าต่างกลางจอบนคอม |
| `Toast.tsx` | แก้: level และตำแหน่งบนคอม |
| `BottomNav.tsx` | แก้: รับ `tabs` จากข้างนอก รวม `StaffNav` เข้าด้วยกัน ร้านเหลือ 4 แท็บ |
| `Gauge.tsx` · `MiniChart.tsx` · `BarChart.tsx` · `PowerCard.tsx` | แก้หน้าตา ข้อมูลเข้าเหมือนเดิม (`GaugeView` จาก `domain/pond`) |
| `Ticker.tsx` · `Phrases.tsx` · `useReducedMotion.ts` | ใช้ต่อ |
| `useWide.ts` | แก้เป็น `useLayout()` |

**หน้าจอเดิม:** ใน `screens/` มีที่ import จาก `ui/` 150 จุด ฉบับที่ 3 และแผนงานจะบอกลำดับการย้ายหน้าจอทีละกลุ่ม

## 12. หน้าเทียบแบบ `/_ui` และ test

- **หน้า `/_ui`:**
  - หน้าในแอปที่เปิดได้เฉพาะตอนพัฒนา (`import.meta.env.DEV`) แสดงทุกชิ้นทุกสถานะ เรียงหัวข้อเดียวกับบอร์ด F ระบบ
  - มีปุ่มสลับสว่าง/มืด ตัวหนังสือใหญ่ และปิดภาพขยับ
  - **ใช้เทียบกับบอร์ดด้วยตา และถ่ายภาพเทียบด้วย Playwright**
  - ไม่รวมใน build จริง: ตรวจใน `pwa.test.ts` ว่าไม่มี route นี้
- **test ต่อชิ้น (vitest + Testing Library ใน `ui.test.tsx` แยกตามไฟล์):**
  - มีชื่อที่อ่านได้และ role ถูก
  - ทุกสถานะในตารางหัวข้อ 2.4 ใส่แล้วได้ attribute ถูก (`disabled`, `aria-busy`, `aria-invalid`, `aria-checked`, `aria-current`)
  - ใช้แป้นพิมพ์ได้: Tab ถึง · Enter/Space กด · ลูกศรใน `Segmented`, `Tabs`, `StepSlider` และ `DataTable` · Esc ปิดของที่ลอยทับ
  - ของที่ลอยทับคืนโฟกัสเมื่อปิด
- **test ภาพ (Playwright):** ถ่ายหน้า `/_ui` ที่ 390 และ 1440 ทั้งสว่างและมืด เก็บเป็นภาพอ้างอิงหลังผู้ใช้ตรวจผ่าน
- **กฎใน `arch.test.ts` ที่เพิ่ม:**
  - `ui/` ห้าม import จาก `tb/`, `pond/`, `alerts/`, `shop/` และ `settings/` (ชิ้นส่วนรับ props อย่างเดียว) ยกเว้น hook หน้าตา `useDisplay`
  - ห้าม `style="duo"` ในไอคอนกลุ่ม NEUTRAL

## 13. ที่เหลือให้ผู้เขียนโค้ดตัดสินเอง

- โครงภายในของแต่ละ component และชื่อ class ที่ไม่ได้ระบุ (ให้ตามบอร์ดเมื่อมี)
- กล่องข้อความที่ยาวเกินจะตัดหรือขึ้นบรรทัด: ให้ขึ้นบรรทัดเป็นค่าเริ่มต้น ยกเว้นในปุ่ม ตัวเลือก และแท็บ ที่ตัดด้วย …
- จะแยก CSS ของแต่ละกลุ่มละเอียดแค่ไหน ตราบที่อยู่ใน `styles/f/`

## 14. ฉบับถัดไป

ฉบับที่ 3 คือรายละเอียดหน้าจอ: ทุกหน้าของแอปลูกค้าและแอปร้าน ทั้งมือถือ คอมแบบแคบ และคอม แต่ละหน้าบอกชิ้นส่วนที่ใช้ (ชื่อตามเอกสารนี้) สถานะของหน้า (โหลด ว่าง ผิด ออฟไลน์ ไม่มีสิทธิ์) ข้อความภาษาไทยทุกคำ และหน้าไหนไปหน้าไหน
