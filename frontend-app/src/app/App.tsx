import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { RouterProvider } from 'react-router'
import type { TbClient } from '@/tb/client'
import { TbProvider } from '@/tb/context'
import type { AppRouter } from './routes'

export function App({ tb, router }: { tb: TbClient; router: AppRouter }) {
  const [qc] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true, staleTime: 10_000, networkMode: 'always' } } }),
  )
  return (
    <QueryClientProvider client={qc}>
      <TbProvider client={tb}>
        <RouterProvider router={router} />
      </TbProvider>
    </QueryClientProvider>
  )
}
