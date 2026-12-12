# งานที่ส่งต่อจาก F phase 0 (ฐานรากหน้าตาใหม่)

อัปเดต: 2026-12-11 · branch `feature/f-phase0` (แยกจาก `feature/frontend-app-3a` ที่ 0ed2c29)
แผน: [`docs/superpowers/plans/2026-12-10-f-phase0-foundation.md`](../superpowers/plans/2026-12-10-f-phase0-foundation.md)
ไฟล์นี้รวมข้อที่ review ทั้งสาขาพบแต่ยังไม่ได้แก้ ทุกข้อไม่กระทบหน้าจอเดิม เพราะ phase 0 ยังไม่ต่อ F เข้ากับ route จริง

---

## (a) ทำก่อนหน้าจอแรกของ phase 1

**ตรวจ 2026-12-12 (Task 14) · ทั้ง 8 ข้อทำแล้ว** ดูหลักฐานท้ายแต่ละข้อ: 1 มี `onChangeCapture`/`onInputCapture`/`onBeforeInputCapture` ใน `app/frames.tsx` · 2 BusyFields ใช้ `contains(e.target)` ข้าม Dialog ที่ portal · 3 `leaveTimer` ใน `app/unsaved.tsx` · 4 กฎ z-index เขียนใน `f-design-system.md` (`--z-overlay`, `--z-toast`) · 5 route ซ้อน `/pond/:pondId` + ลูก ใน `routes.tsx` · 6 7 commit `c34e5e0` + `aria-disabled` ของปุ่มใน dialog · 8 Gauge `b===a` → 0.5, `useId` ใน Icon, Stepper ข้าม `e.button>0`, `.ocover::after` `border-radius: inherit`, ล้าง timer ของ toast นอก updater (อ่านโค้ดยืนยัน ไม่ได้ลองบนเครื่องจริง)

1. **ฟอร์มตอนกำลังส่ง ยังพิมพ์แก้ได้บางทาง** (`app/frames.tsx` BusyFields): Thai IME บน Android, Ctrl+Backspace, Ctrl+Z ยังเปลี่ยนค่าได้ → ใส่ `onChangeCapture` / `onInputCapture` กันไว้
2. **BusyFields กินปุ่มของ Dialog ที่ portal ออกไป** ถ้า Dialog เป็นลูกของ FormFrame (เช่นถามก่อนออกตอนกำลังส่ง) → ข้ามเมื่อ target ไม่อยู่ใน DOM ของ fieldset
3. **`leave(-1)` ตอนไม่มีหน้าก่อนหน้า** (เปิดลิงก์ตรงในแท็บใหม่) ทำให้ตัวกันออกปิดค้าง → รีเซ็ตหลัง navigate จบ หรือใช้ timeout
4. **z-index ของ overlay แบนในชั้นเดียว** (popover 21 · drawer 31 · sheet 41 · dialog 51 · toast 60): Popover ที่เปิดจากใน Drawer จะอยู่ใต้ Drawer → เขียนเป็นกฎใน doc 2 หรือเรียงตามลำดับเปิด และแก้ตาราง z-index ใน doc 1 §8 ให้ตรงโค้ด
5. **route ต้องซ้อนกัน** ให้ `navigate('..')` ของ frame กลับหน้าแม่ (ตอนนี้ `/pond/:id/pump` เป็น route แบน) หรือส่ง `{ relative: 'path' }`
6. **ตัวกันออกได้ทีละฟอร์มต่อ router** (`useBlocker` มีได้ตัวเดียว): ตั้งเป็นกฎ "ฟอร์มที่กันออกได้ทีละหน้า"
7. ปุ่ม แก้ต่อ / ทิ้งที่แก้ ตอนกำลังบันทึก กดแล้วเงียบ → แสดงเป็น `aria-disabled`
8. Gauge `frac` เป็น NaN เมื่อสเกล `[x,x]` · Stepper ไม่รีเซ็ตตอนถึงค่าสูงสุด และรับปุ่มเมาส์ขวา · mask id ของไอคอนซ้ำกัน (ใช้ `useId`) · `.ocover::after` วงโฟกัสเป็นเหลี่ยมบนการ์ดมน · toast ที่ซ่อนอยู่ตอนย่อจอคอมเป็นมือถือ และย้ายการล้าง timer ออกจาก updater ของ `setToasts`

## (b) ทำเมื่อถึงหน้าที่ใช้

- **I4 ที่วางหน้าลึก** (`drawer | inspector | settings`): ตอนนี้ frame รู้จักแค่ Drawer ของ DetailHost ถ้าวางใน Inspector (รายละเอียดแจ้งเตือนบนคอม) หรือข้าง SettingsNav จะได้ AppShell ซ้อน → ทำใน phase 3 (แจ้งเตือน) / 4 (ตั้งค่า) และ SettingsFrame ต้องมี `state`/`onRetry` กับหัวเมนู บ่อ · {ชื่อ} / ทั่วไป / บัญชี
- OptionRow กดลูกศรแล้วเลือกทันที (ระวังตัวสลับบ่อ) · ปุ่มเมนูนำทางเป็น `<button>` ไม่ใช่ลิงก์ (บนคอมเปิดแท็บใหม่ไม่ได้) · DataTable ตอนว่างอาจโดน axe `aria-required-children`
- ชิ้นส่วน Task 6: เงา rgba ที่ยังไม่เป็น token, `.btnsm` + `.btn.pulse` ชนกัน, `.sldl` ซ้อนบนสไลเดอร์แคบ, test ที่ยังขาดตอนชิ้นแรกถูกใช้
- กฎ arch: `queryKey` ที่ส่งผ่าน `const X = [...]` ยังไม่ถูกตรวจ · ตัวนับปุ่มหลักมองไม่เห็นใน Drawer · fieldset inline style → class · Inspector ลงทะเบียนใน `useEffect` (ใช้ `useLayoutEffect`)
- กราฟ (phase 2): ตารางค่าของ LineChart ไม่จำกัดแถว · DataTable group key ชนกัน (phase 5)

## (c) เรื่องของชุดทดสอบ

- `e2e/layout.spec.ts`: บนฐานเดิมทำ dev server ตายทั้งไฟล์ ตอนนี้ผ่าน 16 ข้อ แต่ L11 ล้มเมื่อรันทั้งไฟล์ (ค้างที่ /login) และผ่านเมื่อรันเดี่ยว ทั้งบนฐานเดิมและบน branch นี้
- dev server ของ e2e ตายเงียบเป็นบางครั้ง (เจอใน bench, settings) รันไฟล์นั้นใหม่แล้วผ่าน
- ~~`screens/pond/details.test.tsx` "pump screen adds up today from history" อ่านนาฬิกาจริง ล้มช่วงเที่ยงคืน → ใช้ fake timers~~ **ทำแล้ว** (ตรวจ 2026-12-12: ข้อทดสอบ "today adds up from history" ใช้ `vi.useFakeTimers` + `setSystemTime`)
- `src/test/setup.ts` stub `getClientRects` ให้ทุก element กว้าง 1×1 แต่ `getBoundingClientRect` ยัง 0×0
