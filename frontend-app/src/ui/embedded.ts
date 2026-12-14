import { createContext, useContext } from 'react'

/** True inside an Inspector (aside on desk, or Inspector Drawer on narrow), so embedded DetailFrame omits AppShell. */
export const EmbeddedContext = createContext(false)

export function useEmbedded(): boolean {
  return useContext(EmbeddedContext)
}
