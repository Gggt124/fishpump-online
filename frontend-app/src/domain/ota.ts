// Firmware version helpers shared by the shop screens.

function parts(version: string): number[] {
  return version.trim().replace(/^v/i, '').split(/[.\-+]/).map((p) => Number.parseInt(p, 10) || 0)
}

/** Compare x.y.z as numbers (so 0.10.0 is above 0.9.1); a leading "v" is ignored. Negative when a is older than b. */
export function compareVersion(a: string, b: string): number {
  const x = parts(a)
  const y = parts(b)
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0)
    if (d !== 0) return d
  }
  return 0
}
