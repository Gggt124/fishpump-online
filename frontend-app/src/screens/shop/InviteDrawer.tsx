// Board จ3: the add-customer form. The flow itself (steps, memory of what is done) is in useAddCustomer.
import type { ShopPond } from '@/shop/useShopPonds'
import { Button } from '@/ui/legacy/Button'
import { Icon } from '@/ui/legacy/Icon'
import { Phrases } from '@/ui/Phrases'
import { Sheet } from '@/ui/legacy/Sheet'
import { Input } from './parts'
import { SEND, type AddFlow } from './useAddCustomer'

function Body({ f, free, onClose }: { f: AddFlow; free: ShopPond[]; onClose: () => void }) {
  const { busy, created, link } = f
  const locked = busy || link !== null
  return (
    <>
      <div className="dhead">
        <h2 id="add-t">เพิ่มลูกค้า</h2>
        <button className="back" type="button" aria-label="ปิด" onClick={onClose}><Icon name="x" size={22} /></button>
      </div>
      <Input label="ชื่อลูกค้าหรือร้าน" error={f.errs.name}>
        {(a) => <input id={a.id} className="inp" value={f.name} disabled={locked || created} onChange={(e) => f.setName(e.target.value)} aria-invalid={a.invalid} aria-describedby={a.describedBy} autoComplete="off" />}
      </Input>
      <Input label="อีเมล" hint="ใช้เข้าสู่ระบบ ลูกค้าตั้งรหัสผ่านเองจากลิงก์ในอีเมล ร้านไม่เห็นรหัสผ่าน" error={f.errs.email}>
        {(a) => <input id={a.id} className="inp" type="email" value={f.email} disabled={locked} onChange={(e) => f.setEmail(e.target.value)} aria-invalid={a.invalid} aria-describedby={a.describedBy} autoComplete="off" />}
      </Input>
      <Input label="เบอร์โทร">
        {(a) => <input id={a.id} className="inp" type="tel" value={f.phone} disabled={locked || created} onChange={(e) => f.setPhone(e.target.value)} autoComplete="off" />}
      </Input>
      <div className="fld">
        <span className="lb">ให้ดูบ่อไหน</span>
        {free.length === 0 && !created ? (
          <p className="note">ไม่มีบ่อที่ยังว่าง เพิ่มบ่อก่อนหรือเพิ่มทีหลังได้</p>
        ) : (
          <div className="list">
            {/* ponds already given in this flow leave the free list: keep showing the ones picked */}
            {[...free, ...Object.entries(f.picked).filter(([id]) => !free.some((p) => p.id === id)).map(([id, name]) => ({ id, name, deviceName: '' }))].map((p) => (
              <label className="row pick" key={p.id}>
                <input
                  type="checkbox"
                  checked={p.id in f.picked}
                  disabled={locked || created}
                  onChange={(e) => f.setPicked((cur) => {
                    const { [p.id]: _gone, ...rest } = cur
                    return e.target.checked ? { ...rest, [p.id]: p.name } : rest
                  })}
                />
                <span className="rt"><b>{p.name}</b>{p.deviceName && <small>{p.deviceName}</small>}</span>
              </label>
            ))}
          </div>
        )}
        {created && <span className="hint">ลูกค้าถูกเพิ่มแล้ว เลือกบ่อใหม่ในรอบนี้ไม่ได้ ใช้บ่อที่เลือกไว้ตอนกดครั้งแรก</span>}
      </div>
      {!created && f.shop.error && (
        <div className="note bad" role="alert">
          <Icon name="alert" size={22} /><span>โหลดข้อมูลร้านไม่สำเร็จ</span>
          <Button variant="secondary" small onClick={f.shop.retry}>ลองอีกครั้ง</Button>
        </div>
      )}
      {f.problem && <div className="note bad" role="alert"><Icon name="alert" size={22} /><span><Phrases text={f.problem} /></span></div>}
      {link ? (
        <>
          <div className="note warn" role="status"><Icon name="mail" size={22} /><span><Phrases text="ระบบยังส่งอีเมลไม่ได้ ลูกค้าถูกสร้างแล้ว ส่งลิงก์นี้ให้ลูกค้าเองทาง LINE" /></span></div>
          {link.manual && <input className="inp" readOnly value={link.url} aria-label="ลิงก์เปิดบัญชี" onFocus={(e) => e.currentTarget.select()} />}
          <Button variant="primary" onClick={f.copy}>คัดลอกลิงก์เปิดบัญชี</Button>
          {link.copied && <p className="note ok" role="status"><Icon name="check" size={22} /><span>คัดลอกลิงก์แล้ว</span></p>}
          <Button variant="secondary" onClick={() => { f.reset(); onClose() }}>เสร็จแล้ว</Button>
        </>
      ) : (
        <>
          <Button variant="primary" busy={busy} busyText="กำลังสร้าง…" disabled={f.blocked} onClick={f.press}>
            <Icon name="mail" size={20} />{SEND}
          </Button>
          {created && <Button variant="secondary" disabled={busy} onClick={f.reset}>เริ่มใหม่</Button>}
        </>
      )}
    </>
  )
}

export function InviteDrawer({ wide, flow, free, onClose }: { wide: boolean; flow: AddFlow; free: ShopPond[]; onClose: () => void }) {
  if (wide) {
    return (
      <section className="drawer" aria-labelledby="add-t">
        <Body f={flow} free={free} onClose={onClose} />
      </section>
    )
  }
  return (
    <Sheet open onClose={onClose} labelledBy="add-t">
      <div className="inv"><Body f={flow} free={free} onClose={onClose} /></div>
    </Sheet>
  )
}
