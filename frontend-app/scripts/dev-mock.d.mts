export function buildViteArgs(extraArgs: string[]): string[]
export function readVitePort(args: string[]): string
export function formatBanner(info: {
  viteUrl: string
  mockPort: number
  accounts: Record<string, { email: string; password?: string }>
}): string
