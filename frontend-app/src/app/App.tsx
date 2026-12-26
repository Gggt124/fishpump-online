import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { RouterProvider } from 'react-router'
import { createBrowserNotifyClient, type NotifyClient } from '@/notify/client'
import { NotifyProvider } from '@/notify/context'
import type { TbClient } from '@/tb/client'
import { TbProvider } from '@/tb/context'
import type { AppRouter } from './routes'

export function App({ tb, notify, router }: { tb: TbClient; notify?: NotifyClient; router: AppRouter }) {
  const [qc] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true, staleTime: 10_000, networkMode: 'always' } } }),
  )
  const notifyClient = useMemo(() => notify ?? createBrowserNotifyClient(tb), [notify, tb])
  useEffect(() => {
    delete document.documentElement.dataset.bootTheme
  }, [])
  return (
    <QueryClientProvider client={qc}>
      <TbProvider client={tb}>
        <NotifyProvider client={notifyClient}>
          <RouterProvider router={router} />
        </NotifyProvider>
      </TbProvider>
    </QueryClientProvider>
  )
}
