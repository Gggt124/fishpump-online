import { useQuery } from '@tanstack/react-query'
import { useSession } from '@/app/session'
import { qk } from '@/app/queryKeys'
import { useTb } from '@/tb/context'

/** The shop that looks after the customer, from the customer's attributes (plan 3c writes them). */
export function useShopContact(): { name: string | null; phone: string | null } {
  const tb = useTb()
  const { user } = useSession()
  const cid = user?.customerId ?? null
  const q = useQuery({ queryKey: qk.shopContact(cid), queryFn: () => tb.shopContact(cid!), enabled: !!cid, staleTime: 10 * 60_000 })
  return { name: q.data?.name ?? null, phone: q.data?.phone ?? null }
}

/** The shop's phone for "โทรหาช่าง". */
export function useShopPhone(): string | null {
  return useShopContact().phone
}
