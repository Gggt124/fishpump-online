import { useQuery } from '@tanstack/react-query'
import { useSession } from '@/app/session'
import { qk } from '@/app/queryKeys'
import { useTb } from '@/tb/context'

/** The shop's phone for "โทรหาช่าง", from the customer's attributes (plan 3c writes it). */
export function useShopPhone(): string | null {
  const tb = useTb()
  const { user } = useSession()
  const cid = user?.customerId ?? null
  const q = useQuery({ queryKey: qk.shopContact(cid), queryFn: () => tb.shopContact(cid!), enabled: !!cid, staleTime: 10 * 60_000 })
  return q.data?.phone ?? null
}
