import { createContext, useCallback, useContext, useMemo, useState } from 'react'

type NavContextValue = { open: boolean; openNav: () => void; closeNav: () => void }

const NavContext = createContext<NavContextValue | null>(null)

/** Open state of the mobile navigation drawer. On wide screens the sidebar is always visible and this is unused. */
export function NavProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const openNav = useCallback(() => setOpen(true), [])
  const closeNav = useCallback(() => setOpen(false), [])
  const value = useMemo(() => ({ open, openNav, closeNav }), [open, openNav, closeNav])
  return <NavContext.Provider value={value}>{children}</NavContext.Provider>
}

export function useNav(): NavContextValue {
  const ctx = useContext(NavContext)
  if (!ctx) throw new Error('useNav must be used inside NavProvider')
  return ctx
}
