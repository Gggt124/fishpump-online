// Adding a pond (boards จ4 and จ7): how far a new board has come, and which boards can still be given a pond.
import { bool } from '@/domain/values'
import type { DeviceSnapshot, ShopDevice } from '@/tb/client'

export type BindStep = 'registered' | 'online' | 'first_value'

/** registered: the board exists on the server; online: the server says it is active; first_value: any sensor value has arrived */
export function bindProgress(device: ShopDevice | null, snap: DeviceSnapshot | null): Record<BindStep, boolean> {
  return {
    registered: device !== null,
    online: bool(snap?.server.active) === true,
    first_value: snap !== null && Object.keys(snap.telemetry).length > 0,
  }
}

/** Boards with no customer: those registered since `since` first (newest first), then the older ones (newest first). */
export function freeBoards(devices: ShopDevice[], since: number): ShopDevice[] {
  return devices
    .filter((d) => d.customerId === null)
    .sort((a, b) => Number(b.createdTime >= since) - Number(a.createdTime >= since) || b.createdTime - a.createdTime)
}
