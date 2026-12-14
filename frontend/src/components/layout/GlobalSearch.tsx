import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, Ticket, UserCircle, Clock, Users } from 'lucide-react'
import { useGlobalSearch } from '@/lib/data/hooks'
import type { SearchResult } from '@/lib/data/types'
import { cn } from '@/lib/utils'

const GROUP_ICON = {
  Tickets: Ticket,
  Customers: UserCircle,
  Commitments: Clock,
  Employees: Users,
}

const MIN_CHARS = 2
const DEBOUNCE_MS = 250

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return debounced
}

export function GlobalSearch() {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  // On phones the search box is hidden behind an icon and opens as a bar across the top of the screen.
  const [mobileOpen, setMobileOpen] = useState(false)
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)

  const debounced = useDebounced(query.trim(), DEBOUNCE_MS)
  const search = useGlobalSearch(debounced)
  // What is on screen only counts as current once the debounced text has caught up with the input.
  const settled = debounced === query.trim()
  const results: SearchResult[] = search.data?.items ?? []

  // Keep the highlighted row inside the list when results change.
  useEffect(() => {
    setActive(0)
  }, [debounced])

  // Ctrl/Cmd+K or "/" focuses the box.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null
      const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        inputRef.current?.focus()
        setOpen(true)
      } else if (e.key === '/' && !typing) {
        e.preventDefault()
        inputRef.current?.focus()
        setOpen(true)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  // Close when clicking elsewhere.
  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false)
        setMobileOpen(false)
      }
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [])

  function go(r: SearchResult) {
    setOpen(false)
    setMobileOpen(false)
    setQuery('')
    inputRef.current?.blur()
    navigate(r.to)
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') {
      setOpen(false)
      setMobileOpen(false)
      inputRef.current?.blur()
    } else if (e.key === 'ArrowDown' && results.length) {
      e.preventDefault()
      setActive((i) => (i + 1) % results.length)
    } else if (e.key === 'ArrowUp' && results.length) {
      e.preventDefault()
      setActive((i) => (i - 1 + results.length) % results.length)
    } else if (e.key === 'Enter' && results[active]) {
      e.preventDefault()
      go(results[active])
    }
  }

  const showPanel = open && query.trim().length >= MIN_CHARS
  const searching = !settled || search.isFetching

  return (
    <>
    {!mobileOpen && (
      <button
        type="button"
        onClick={() => { setMobileOpen(true); setOpen(true); setTimeout(() => inputRef.current?.focus(), 0) }}
        aria-label="Search"
        className="md:hidden p-2 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition-colors"
      >
        <Search className="h-4 w-4" />
      </button>
    )}
    <div
      ref={boxRef}
      className={mobileOpen ? 'fixed inset-x-3 top-3 z-50' : 'relative hidden md:block w-64 lg:w-80'}
    >
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500 pointer-events-none" />
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={(e) => { setQuery(e.target.value); setOpen(true) }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder="Search tickets, customers…"
        aria-label="Global search"
        role="combobox"
        aria-expanded={showPanel}
        aria-controls="global-search-results"
        className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-9 pr-12 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
      />
      <kbd className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-500 border border-slate-700 rounded px-1 py-0.5 pointer-events-none">
        Ctrl K
      </kbd>

      {showPanel && (
        <div
          id="global-search-results"
          role="listbox"
          className="absolute right-0 left-0 top-full mt-2 z-50 max-h-96 overflow-y-auto bg-slate-900 border border-slate-700 rounded-xl shadow-2xl shadow-black/50"
        >
          {results.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-slate-500">
              {searching ? 'Searching…' : search.isError ? 'Search failed. Try again.' : `No results for "${query.trim()}"`}
            </p>
          ) : (
            results.map((r, i) => {
              const Icon = GROUP_ICON[r.group]
              const firstOfGroup = i === 0 || results[i - 1].group !== r.group
              return (
                <div key={r.key}>
                  {firstOfGroup && (
                    <p className="px-4 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      {r.group}
                    </p>
                  )}
                  <button
                    type="button"
                    role="option"
                    aria-selected={i === active}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => go(r)}
                    className={cn(
                      'w-full flex items-start gap-3 px-4 py-2 text-left transition-colors',
                      i === active ? 'bg-slate-800' : 'hover:bg-slate-800/60',
                    )}
                  >
                    <Icon className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                    <span className="min-w-0">
                      <span className="block text-sm text-slate-100 truncate">{r.title}</span>
                      <span className="block text-xs text-slate-500 truncate">{r.subtitle}</span>
                    </span>
                  </button>
                </div>
              )
            })
          )}
        </div>
      )}
    </div>
    </>
  )
}
