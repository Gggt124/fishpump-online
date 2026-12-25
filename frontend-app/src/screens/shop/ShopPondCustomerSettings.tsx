// Shop route wrappers reusing customer settings bodies inside ShopPondScreen's PondLiveProvider + DetailHost.
import { useLocation } from 'react-router'
import { pondBackStateOf } from '@/app/safeFrom'
import { usePondLive } from '@/pond/usePondLive'
import { PumpTimerBody } from '@/screens/settings/PumpTimerScreen'
import { SafeRangeBody } from '@/screens/settings/SafeRangeScreen'
import { WashTimerBody } from '@/screens/settings/WashTimerScreen'
import { WifiBody } from '@/screens/settings/WifiScreen'

function useShopPondChildProps() {
  const { pondId, name } = usePondLive()
  const location = useLocation()
  return {
    key: pondId,
    deviceId: pondId,
    pondTitle: name,
    backTo: `/shop/pond/${pondId}?tab=tech`,
    backState: pondBackStateOf(location.state),
  }
}

export function ShopSafeRangeRoute() {
  const { key, ...props } = useShopPondChildProps()
  return <SafeRangeBody key={key} {...props} />
}

export function ShopPumpTimerRoute() {
  const { key, ...props } = useShopPondChildProps()
  return <PumpTimerBody key={key} {...props} />
}

export function ShopWashTimerRoute() {
  const { key, ...props } = useShopPondChildProps()
  return <WashTimerBody key={key} {...props} />
}

export function ShopWifiRoute() {
  const { key, ...props } = useShopPondChildProps()
  return <WifiBody key={key} {...props} />
}
