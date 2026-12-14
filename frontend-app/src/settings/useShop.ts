// The shop that installed the pond: its name and phone, read once and kept for 10 minutes.
import { useQuery } from '@tanstack/react-query'
import { useSession } from '@/app/session'
import { useTb } from '@/tb/context'
import type { ShopContact } from '@/tb/client'
import { qk } from '@/app/queryKeys'

export function useShop(): ShopContact {
  const tb = useTb()
  const { user } = useSession()
  const cid = user?.customerId ?? null
  const q = useQuery({ queryKey: qk.shopContact(cid), queryFn: () => tb.shopContact(cid!), enabled: !!cid, staleTime: 10 * 60_000 })
  return {
    name: q.data?.name ?? null,
    phone: q.data?.phone ?? null,
    since: q.data?.since ?? null,
    hours: q.data?.hours ?? null,
    afterHours: q.data?.afterHours ?? null,
  }
}
