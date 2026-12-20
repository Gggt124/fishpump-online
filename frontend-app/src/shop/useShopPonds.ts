import { useQuery } from '@tanstack/react-query'
import type { PondView } from '@/domain/pond'
import { usePonds } from '@/pond/usePonds'
import { useSession } from '@/app/session'
import { useTb } from '@/tb/context'
import { pondName } from '@/tb/queries'
import { qk, STALE_TIME } from '@/app/queryKeys'

export interface ShopPond {
  id: string
  /** the name people gave the pond (label), else the board name */
  name: string
  deviceName: string
  customerId: string | null
  customerTitle: string | null
  view: PondView | null
  failed: boolean
  fw: string | null
  lastSeen: number | null
}

/** Every pond of the shop with its customer, status, board version and last contact. */
export function useShopPonds(): { ponds: ShopPond[]; loading: boolean; settled: boolean; error: boolean; retry(): void; updatedAt: number | null } {
  const tb = useTb()
  const { user } = useSession()
  const list = usePonds()
  const devices = useQuery({
    queryKey: qk.shopDevices(user?.id),
    queryFn: () => tb.listShopDevices(),
    enabled: !!user,
    staleTime: STALE_TIME.static,
  })
  const byId = new Map((devices.data ?? []).map((d) => [d.id, d]))
  return {
    ponds: list.ponds.map((p) => ({
      id: p.id,
      name: pondName(p),
      deviceName: p.name,
      customerId: byId.get(p.id)?.customerId ?? null,
      customerTitle: byId.get(p.id)?.customerTitle ?? null,
      view: p.view,
      failed: p.failed,
      fw: p.fw,
      lastSeen: p.lastSeen,
    })),
    loading: list.loading || (devices.isPending && !devices.isError),
    settled: list.settled,
    error: list.error || (devices.isError && !devices.data),
    retry: () => {
      list.retry()
      void devices.refetch()
    },
    updatedAt: list.updatedAt,
  }
}
