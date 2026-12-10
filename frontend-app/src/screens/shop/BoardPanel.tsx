// Board จ2: which board this pond has, its version, update key and Wi-Fi. Read only.
import { useQuery } from '@tanstack/react-query'
import { wifiFrom } from '@/domain/wifi'
import type { PondLive } from '@/pond/usePond'
import { fwOf } from '@/pond/usePonds'
import { useTb } from '@/tb/context'
import { None, Note } from './parts'
import { qk } from '@/app/queryKeys'

export function BoardPanel({ deviceId, deviceName, live }: { deviceId: string; deviceName: string; live: PondLive }) {
  const tb = useTb()
  const fw = useQuery({ queryKey: qk.deviceFirmware(deviceId), queryFn: () => tb.deviceFirmware(deviceId) })
  const version = fwOf(live.snapshot.client.tb_link?.value) ?? fw.data?.running ?? null
  const wifi = wifiFrom(live.snapshot.client.wifi?.value)
  return (
    <section className="panel" aria-label="บอร์ด">
      <div className="ph2"><h2>บอร์ด</h2></div>
      <div className="pbody">
        <div>
          <div className="kv"><span>ชื่อบอร์ด</span><b>{deviceName}</b></div>
          <div className="kv"><span>รุ่น</span><b>{version ?? <None />}</b></div>
          <div className="kv"><span>คีย์อัปเดต</span><b>{fw.data?.keyFp ?? <None />}</b></div>
          <div className="kv"><span>Wi‑Fi</span><b>{wifi?.ssid ? `${wifi.ssid} · ${wifi.ip ?? '–'}` : <None />}</b></div>
        </div>
        {fw.data?.devKey && <Note level="warn" text="บอร์ดนี้ใช้คีย์ทดสอบ อัปเดตทางเว็บของบอร์ดไม่ปลอดภัย" />}
        <Note icon="lock" text="เปลี่ยนขาบอร์ดและตั้ง IP เอง ทำได้ที่หน้างานผ่านหน้าเว็บของบอร์ดเท่านั้น" />
      </div>
    </section>
  )
}
