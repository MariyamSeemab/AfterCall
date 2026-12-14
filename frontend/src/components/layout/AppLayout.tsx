import { useEffect, useRef } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { X } from 'lucide-react'
import { Sidebar } from './Sidebar'
import { NavProvider, useNav } from './NavContext'

/** The sidebar as a slide-in drawer for screens narrower than the `lg` breakpoint. */
function MobileNav() {
  const { open, closeNav } = useNav()
  const { pathname } = useLocation()
  const panelRef = useRef<HTMLDivElement>(null)

  // Following a link closes the drawer.
  useEffect(() => {
    closeNav()
  }, [pathname, closeNav])

  useEffect(() => {
    if (!open) return
    const previouslyFocused = document.activeElement as HTMLElement | null
    document.body.style.overflow = 'hidden'
    panelRef.current?.querySelector<HTMLElement>('a[href]')?.focus()

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') closeNav()
      if (e.key !== 'Tab') return
      // Keep Tab inside the drawer while it is open.
      const items = Array.from(panelRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') ?? [])
      if (items.length === 0) return
      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement
      if (e.shiftKey && active === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = ''
      if (previouslyFocused && document.contains(previouslyFocused)) previouslyFocused.focus()
    }
  }, [open, closeNav])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
      <div className="absolute inset-0 bg-black/60" onClick={closeNav} aria-hidden="true" />
      <div ref={panelRef} className="relative h-full w-60 max-w-[85vw] shadow-2xl">
        <Sidebar />
        <button
          type="button"
          onClick={closeNav}
          aria-label="Close navigation"
          className="absolute top-4 -right-12 p-2 rounded-lg bg-slate-900 text-slate-300 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}

export function AppLayout() {
  return (
    <NavProvider>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-blue-600 focus:text-white focus:text-sm"
      >
        Skip to main content
      </a>
      <div className="flex h-screen overflow-hidden bg-slate-950">
        <div className="hidden lg:block">
          <Sidebar />
        </div>
        <MobileNav />
        <div className="flex-1 flex flex-col overflow-hidden min-w-0">
          <main id="main-content" tabIndex={-1} className="flex-1 overflow-y-auto focus:outline-none">
            <Outlet />
          </main>
        </div>
      </div>
    </NavProvider>
  )
}
