import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, Ticket, UserCircle, Clock, Users } from 'lucide-react'
import { mockTickets, mockCustomers, mockCommitments, mockEmployees } from '@/lib/mockData'
import { useAuth } from '@/context/AuthContext'
import { canAccess, canViewTicket } from '@/lib/permissions'
import { maskPhone } from '@/lib/utils'
import { cn } from '@/lib/utils'

type Result = {
  key: string
  group: 'Tickets' | 'Customers' | 'Commitments' | 'Employees'
  title: string
  subtitle: string
  to: string
}

const GROUP_ICON = {
  Tickets: Ticket,
  Customers: UserCircle,
  Commitments: Clock,
  Employees: Users,
}

const MAX_PER_GROUP = 5
const MIN_CHARS = 2

export function GlobalSearch() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)

  const results = useMemo<Result[]>(() => {
    const q = query.trim().toLowerCase()
    if (q.length < MIN_CHARS) return []
    const digits = q.replace(/\D/g, '')

    const role = user?.role
    const tickets: Result[] = (canAccess(role, '/tickets') ? mockTickets.filter((t) => canViewTicket(user, t)) : [])
      .filter(
        (t) =>
          t.ticket_number.toLowerCase().includes(q) ||
          t.summary.toLowerCase().includes(q) ||
          t.customer_name.toLowerCase().includes(q),
      )
      .slice(0, MAX_PER_GROUP)
      .map((t) => ({
        key: `t-${t.id}`,
        group: 'Tickets',
        title: `${t.ticket_number} · ${t.customer_name}`,
        subtitle: t.summary,
        to: `/tickets/${t.id}`,
      }))

    const customers: Result[] = (canAccess(role, '/customers') ? mockCustomers : [])
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (digits.length >= MIN_CHARS && c.phone_e164.replace(/\D/g, '').includes(digits)),
      )
      .slice(0, MAX_PER_GROUP)
      .map((c) => ({
        key: `c-${c.id}`,
        group: 'Customers',
        title: c.name,
        subtitle: maskPhone(c.phone_e164),
        to: `/customers?q=${encodeURIComponent(c.name)}`,
      }))

    const commitments: Result[] = (canAccess(role, '/commitments') ? mockCommitments : [])
      .filter((c) => role !== 'agent' || (user?.employeeId !== undefined && c.owner_user_id === user.employeeId))
      .filter(
        (c) =>
          c.description.toLowerCase().includes(q) ||
          (c.owner_name ?? '').toLowerCase().includes(q),
      )
      .slice(0, MAX_PER_GROUP)
      .map((c) => ({
        key: `m-${c.id}`,
        group: 'Commitments',
        title: c.description,
        subtitle: `${c.ticket_number} · ${c.owner_name ?? 'Unassigned'}`,
        to: `/tickets/${c.ticket_id}`,
      }))

    // Employees are restricted by role, so only search them for roles that can open the page.
    const employees: Result[] = canAccess(user?.role, '/employees')
      ? mockEmployees
          .filter(
            (e) =>
              e.name.toLowerCase().includes(q) ||
              e.email.toLowerCase().includes(q) ||
              e.skills.some((s) => s.toLowerCase().includes(q)),
          )
          .slice(0, MAX_PER_GROUP)
          .map((e) => ({
            key: `e-${e.id}`,
            group: 'Employees',
            title: e.name,
            subtitle: e.email,
            to: `/employees?q=${encodeURIComponent(e.name)}`,
          }))
      : []

    return [...tickets, ...customers, ...commitments, ...employees]
  }, [query, user])

  // Keep the highlighted row inside the list when results change.
  useEffect(() => {
    setActive(0)
  }, [query])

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
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [])

  function go(r: Result) {
    setOpen(false)
    setQuery('')
    inputRef.current?.blur()
    navigate(r.to)
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') {
      setOpen(false)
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

  return (
    <div ref={boxRef} className="relative hidden md:block w-64 lg:w-80">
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
            <p className="px-4 py-6 text-center text-sm text-slate-500">No results for "{query.trim()}"</p>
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
  )
}
