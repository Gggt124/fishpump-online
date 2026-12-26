import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { qk } from '@/app/queryKeys'
import { compareVersion } from '@/domain/ota'
import { lastSeenText } from '@/domain/overview'
import { signalWord } from '@/domain/settingsText'
import { num } from '@/domain/values'
import { wifiFrom } from '@/domain/wifi'
import type { PondLive } from '@/pond/usePond'
import { fwOf } from '@/pond/usePonds'
import { useTb } from '@/tb/context'
import { Badge } from '@/ui/Badge'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { KeyValueRow, List } from '@/ui/List'
import { Note } from '@/ui/Note'

const NO_VAL = 'ยังไม่ได้ค่าจากบอร์ด'

/** F Board panel (`บอร์ด` tab in ShopPondScreen): device name, firmware status, Wi-Fi, IP, last seen, and update key. */
export function BoardPanel({ deviceId, deviceName, live }: { deviceId: string; deviceName: string; live: PondLive }) {
  const tb = useTb()
  const navigate = useNavigate()
  const fw = useQuery({ queryKey: qk.deviceFirmware(deviceId), queryFn: () => tb.deviceFirmware(deviceId) })
  const packages = useQuery({ queryKey: qk.fwPackages(), queryFn: () => tb.firmwarePackages() })

  const version = fwOf(live.snapshot.client.tb_link?.value) ?? fw.data?.running ?? null
  const newest = packages.data?.[0]?.version ?? null
  const outdated = version !== null && newest !== null && compareVersion(version, newest) < 0
  const wifi = wifiFrom(live.snapshot.client.wifi?.value)
  const rssi = num(live.snapshot.telemetry.wifi_rssi_dbm)
  const signal = signalWord(rssi)
  const offline = !live.view.online

  const wifiText = offline
    ? 'ไม่ทราบ (ไม่ตอบ)'
    : wifi?.ssid
      ? `${wifi.ssid} · ${signal.word}`
      : NO_VAL

  return (
    <div className="shop-stack">
      <Card title="บอร์ด" icon="cpu" tone={offline ? 'off' : 'blue'}>
        <List>
          <KeyValueRow label="ชื่อบอร์ด" value={deviceName} numeric />
          <KeyValueRow
            label="รุ่นบอร์ด"
            value={
              <span className="shop-fw-cell num">
                <span>{version ?? NO_VAL}</span>
                {version && newest && (
                  outdated ? (
                    <Button variant="link" size="sm" onClick={() => navigate('/shop/settings/firmware')}>
                      {`อัปเดตเป็น ${newest}`}
                    </Button>
                  ) : (
                    <Badge level="ok">ล่าสุดแล้ว</Badge>
                  )
                )}
              </span>
            }
          />
          <KeyValueRow label="Wi‑Fi" value={wifiText} />
          <KeyValueRow label="IP ในบ้าน" value={offline ? '–' : (wifi?.ip ?? '–')} numeric />
          <KeyValueRow label="ติดต่อล่าสุด" value={lastSeenText(live.view.lastTs, live.now)} numeric />
          <KeyValueRow
            label="คีย์อัปเดต"
            value={fw.data?.keyFp ? `${fw.data.keyFp} · ดูได้ในหน้าเว็บของบอร์ด` : '•••• ดูได้ในหน้าเว็บของบอร์ด'}
            numeric
          />
        </List>
      </Card>

      {fw.data?.devKey && (
        <Note level="warn">บอร์ดนี้ใช้คีย์ทดสอบ อัปเดตทางเว็บของบอร์ดไม่ปลอดภัย</Note>
      )}
      {offline && (
        <Note level="warn">บอร์ดไม่ตอบ อัปเดตและตั้งค่าไม่ได้ตอนนี้ บอร์ดยังคุมปั๊มเองตามรอบเดิม</Note>
      )}
      <Note>เปลี่ยนขาบอร์ดและตั้ง IP เอง ทำได้ที่หน้างานผ่านหน้าเว็บของบอร์ดเท่านั้น</Note>
      <p className="shop-cap">อัปเดตแล้วบอร์ดดาวน์โหลดเอง ตรวจไฟล์ แล้วรีสตาร์ต 1 ครั้ง ลูกค้าไม่ต้องทำอะไร</p>
    </div>
  )
}
