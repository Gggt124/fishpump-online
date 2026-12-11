import type { PondLive } from '@/pond/usePond'
import { LoadError, Splash } from '@/app/theme'

/** What a pond screen shows until its first values arrive: the splash, or an error with a retry when they cannot be read. */
export function PondLoading({ live }: { live: PondLive }) {
  return live.loadFailed ? <LoadError title="โหลดสถานะบ่อไม่สำเร็จ" onRetry={live.reload} /> : <Splash />
}
