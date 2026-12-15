import { useQuery } from '@tanstack/react-query'
import { DetailFrame } from '@/app/frames'
import { qk } from '@/app/queryKeys'
import { useSession } from '@/app/session'
import { avatarLetters, isYes, ROLE_ROWS } from '@/domain/roles'
import type { AppUser, Customer } from '@/tb/client'
import { useTb } from '@/tb/context'
import { Avatar } from '@/ui/Avatar'
import { Button } from '@/ui/Button'
import { Icon, type IconName, type Tone } from '@/ui/Icon'
import { Note } from '@/ui/Note'

function AvatarCluster({ names }: { names: string[] }) {
  const shown = names.slice(0, 4)
  const extra = names.length - shown.length
  return (
    <div className="shop-role-avs" aria-hidden="true">
      {shown.map((n, i) => (
        <Avatar key={`${n}-${i}`} name={n} size={32} />
      ))}
      {extra > 0 && <span className="shop-role-more num">{`+${extra}`}</span>}
    </div>
  )
}

function RoleCountCard({
  icon,
  tone,
  title,
  count,
  failed,
  names,
}: {
  icon: IconName
  tone: Tone
  title: string
  count: string | null
  failed: boolean
  names: string[]
}) {
  return (
    <div className="shop-role-count">
      <div className="shop-role-who">
        <span className="rico">
          <Icon name={icon} size={22} style="duo" tone={tone} />
        </span>
        <div className="shop-cell-stack">
          <b className="shop-cell-title">{title}</b>
          <span className="shop-cell-sub num">{failed ? 'อ่านไม่ได้' : (count ?? 'กำลังโหลด…')}</span>
        </div>
      </div>
      <AvatarCluster names={names} />
    </div>
  )
}

/** `/shop/settings/roles`: live account counts + read-only capability matrix from `ROLE_ROWS`. */
export function RolesScreen() {
  const tb = useTb()
  const { user } = useSession()
  const admins = useQuery({ queryKey: qk.admins(), queryFn: () => tb.tenantAdmins() })
  const customers = useQuery({ queryKey: qk.customers(), queryFn: () => tb.listCustomers() })
  const devices = useQuery({ queryKey: qk.shopDevices(user?.id), queryFn: () => tb.listShopDevices(), enabled: !!user })

  const adminList: AppUser[] | null = admins.data ?? null
  const customerList: Customer[] | null = customers.data ?? null
  const ponds = devices.data ? devices.data.filter((d) => d.customerId !== null).length : null

  const owners = adminList?.filter((u) => u.role === 'owner') ?? []
  const techs = adminList?.filter((u) => u.role === 'technician') ?? []
  const adminsFailed = admins.isError && !admins.data
  const customersFailed = (customers.isError && !customers.data) || (devices.isError && !devices.data)

  const retry = () => {
    if (admins.isError) void admins.refetch()
    if (customers.isError) void customers.refetch()
    if (devices.isError) void devices.refetch()
  }

  return (
    <DetailFrame
      title="ใครทำอะไรได้บ้าง"
      subtitle="แบ่งตามบัญชีของแต่ละคน ช่างทุกคนได้สิทธิ์เท่ากัน"
      backTo="/shop/settings"
    >
      <div className="shop-stack">
        <div className="shop-roles-counts">
          <RoleCountCard
            icon="shield"
            tone="blue"
            title="เจ้าของร้าน"
            count={adminList ? `${owners.length} คน` : null}
            failed={adminsFailed}
            names={owners.map(avatarLetters)}
          />
          <RoleCountCard
            icon="cpu"
            tone="guard"
            title="ช่าง"
            count={adminList ? `${techs.length} คน` : null}
            failed={adminsFailed}
            names={techs.map(avatarLetters)}
          />
          <RoleCountCard
            icon="users"
            tone="pump"
            title="ลูกค้า"
            count={customerList && ponds !== null ? `${customerList.length} ราย · ${ponds} บ่อ` : null}
            failed={customersFailed}
            names={(customerList ?? []).map((c) => avatarLetters({ firstName: c.title, email: '' }))}
          />
        </div>

        {(adminsFailed || customersFailed) && (
          <div>
            <Button variant="secondary" size="sm" full={false} onClick={retry}>
              ลองอีกครั้ง
            </Button>
          </div>
        )}

        <div className="shop-roles-wrap">
          <table className="shop-roles-tbl" aria-label="สิทธิ์ของแต่ละคน">
            <thead>
              <tr>
                <th scope="col">สิ่งที่ทำได้</th>
                <th scope="col">เจ้าของร้าน</th>
                <th scope="col">ช่าง</th>
                <th scope="col">ลูกค้า</th>
              </tr>
            </thead>
            <tbody>
              {ROLE_ROWS.flatMap((r, idx) => {
                const head =
                  idx === 0 || ROLE_ROWS[idx - 1].group !== r.group
                    ? [
                        <tr className="grp-row" key={`g-${r.group}`}>
                          <td colSpan={4}>{r.group}</td>
                        </tr>,
                      ]
                    : []
                return [
                  ...head,
                  <tr key={r.text}>
                    <td>
                      <span className="shop-role-feat">{r.text}</span>
                      {r.hint && <span className="shop-role-hint">{r.hint}</span>}
                    </td>
                    {[r.owner, r.technician, r.customer].map((cell, i) => {
                      const yes = isYes(cell)
                      return (
                        <td key={i}>
                          <span className={yes ? 'shop-role-cell ok' : 'shop-role-cell off'}>
                            <Icon name={yes ? 'ok' : 'close'} size={16} style={yes ? 'duo' : 'line'} tone={yes ? 'guard' : 'off'} />
                            <span>{cell}</span>
                          </span>
                        </td>
                      )
                    })}
                  </tr>,
                ]
              })}
            </tbody>
          </table>
        </div>

        <Note level="info">
          คนในบ้านที่ลูกค้าเชิญเข้ามาดูบ่อได้ เปิดหรือหยุดปั๊มได้ แต่ตั้งช่วงปลอดภัย กฎ หรือดูบัญชีร้านไม่ได้
        </Note>
        <Note level="info">
          ค่าที่อันตรายส่งถึงบอร์ดได้ทางเดียว คือผ่านบัญชีของร้าน และบอร์ดไม่รับค่าที่เกินขีดปลอดภัยไม่ว่าใครตั้ง ทุกการแก้ค่าถูกบันทึกว่าใครทำเมื่อไร
        </Note>
      </div>
    </DetailFrame>
  )
}
