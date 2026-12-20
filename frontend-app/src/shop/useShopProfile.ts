import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useSession } from '@/app/session'
import type { ShopProfile } from '@/tb/client'
import { useTb } from '@/tb/context'
import { qk, STALE_TIME } from '@/app/queryKeys'

/** The shop's own name, phone and server (tenant attributes). `save` rejects when ThingsBoard refuses. */
export function useShopProfile(): { profile: ShopProfile | null; loading: boolean; error: boolean; retry(): void; save(p: ShopProfile): Promise<void> } {
  const tb = useTb()
  const qc = useQueryClient()
  const { user } = useSession()
  const q = useQuery({
    queryKey: qk.shopProfile(),
    queryFn: () => tb.shopProfile(),
    enabled: !!user,
    staleTime: STALE_TIME.static,
  })
  return {
    profile: q.data ?? null,
    loading: q.isPending && !q.isError,
    error: q.isError && !q.data,
    retry: () => void q.refetch(),
    save: async (p) => {
      await tb.saveShopProfile(p)
      qc.setQueryData(qk.shopProfile(), p)
    },
  }
}
