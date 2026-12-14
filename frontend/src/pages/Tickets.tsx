import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Download, X, Ticket as TicketIcon } from 'lucide-react'
import { TopBar } from '@/components/layout/TopBar'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { TicketStatusBadge, PriorityBadge } from '@/components/ui/Badge'
import { Table, Thead, Th, SortableTh, Tbody, Tr, Td } from '@/components/ui/Table'
import type { SortDir } from '@/components/ui/Table'
import { Input, Select } from '@/components/ui/Input'
import { EmptyState } from '@/components/ui/EmptyState'
import { Pagination } from '@/components/ui/Pagination'
import { useToast } from '@/components/ui/Toast'
import { useVisibleTickets } from '@/lib/visibility'
import { useAuth } from '@/context/AuthContext'
import { formatTimeAgo } from '@/lib/utils'
import { downloadCsv, csvFilename } from '@/lib/csv'
import { usePagination } from '@/lib/usePagination'
import type { Ticket, TicketStatus, TicketPriority } from '@/types'

type SortKey = 'ticket_number' | 'customer' | 'priority' | 'status' | 'created_at'

const PRIORITY_RANK: Record<TicketPriority, number> = { low: 0, normal: 1, high: 2, urgent: 3 }

function compare(a: Ticket, b: Ticket, key: SortKey): number {
  switch (key) {
    case 'ticket_number': return a.ticket_number.localeCompare(b.ticket_number, undefined, { numeric: true })
    case 'customer':      return a.customer_name.localeCompare(b.customer_name)
    case 'priority':      return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
    case 'status':        return a.status.localeCompare(b.status)
    case 'created_at':    return new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  }
}

export function Tickets() {
  const navigate = useNavigate()
  const { success, info } = useToast()
  const { user } = useAuth()
  const visibleTickets = useVisibleTickets()
  const [params, setParams] = useSearchParams()

  // Filters live in the URL so a filtered view can be bookmarked or shared.
  const search = params.get('q') ?? ''
  const statusFilter = (params.get('status') ?? 'all') as TicketStatus | 'all'
  const priorityFilter = (params.get('priority') ?? 'all') as TicketPriority | 'all'
  const assignee = params.get('assignee') ?? ''
  const from = params.get('from') ?? ''
  const to = params.get('to') ?? ''

  const [sortKey, setSortKey] = useState<SortKey>('created_at')
  const [sortDir, setSortDir] = useState<SortDir>('desc')

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value && value !== 'all') next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  function clearFilters() {
    setParams({}, { replace: true })
  }

  function toggleSort(key: SortKey) {
    if (key === sortKey) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else {
      setSortKey(key)
      setSortDir(key === 'created_at' || key === 'priority' ? 'desc' : 'asc')
    }
  }

  const assigneeName = useMemo(
    () => visibleTickets.find((t) => String(t.assigned_to?.id) === assignee)?.assigned_to?.name,
    [assignee, visibleTickets],
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const fromMs = from ? new Date(`${from}T00:00:00`).getTime() : null
    const toMs = to ? new Date(`${to}T23:59:59.999`).getTime() : null

    const rows = visibleTickets.filter((t) => {
      const created = new Date(t.created_at).getTime()
      return (
        (!q ||
          t.ticket_number.toLowerCase().includes(q) ||
          t.summary.toLowerCase().includes(q) ||
          t.customer_name.toLowerCase().includes(q)) &&
        (statusFilter === 'all' || t.status === statusFilter) &&
        (priorityFilter === 'all' || t.priority === priorityFilter) &&
        (!assignee || String(t.assigned_to?.id) === assignee) &&
        (fromMs === null || created >= fromMs) &&
        (toMs === null || created <= toMs)
      )
    })

    const dir = sortDir === 'asc' ? 1 : -1
    return [...rows].sort((a, b) => compare(a, b, sortKey) * dir)
  }, [visibleTickets, search, statusFilter, priorityFilter, assignee, from, to, sortKey, sortDir])

  const resetKey = [search, statusFilter, priorityFilter, assignee, from, to, sortKey, sortDir].join('|')
  const { page, setPage, pageSize, setPageSize, totalPages, pageItems, total } = usePagination(filtered, resetKey)

  const hasFilters = !!(search || assignee || from || to || statusFilter !== 'all' || priorityFilter !== 'all')

  function exportCsv() {
    if (filtered.length === 0) {
      info('Nothing to export', 'No tickets match the current filters.')
      return
    }
    downloadCsv(
      csvFilename('tickets'),
      ['Ticket', 'Customer', 'Summary', 'Category', 'Subcategory', 'Priority', 'Status', 'Assigned To', 'Created'],
      filtered.map((t) => [
        t.ticket_number, t.customer_name, t.summary, t.category, t.subcategory,
        t.priority, t.status, t.assigned_to?.name ?? 'Unassigned', t.created_at,
      ]),
    )
    success('Export Ready', `${filtered.length} ticket${filtered.length === 1 ? '' : 's'} exported.`)
  }

  const sortProps = (key: SortKey) => ({
    active: sortKey === key,
    dir: sortDir,
    onSort: () => toggleSort(key),
  })

  return (
    <div>
      <TopBar
        title="Tickets"
        subtitle={
          user?.role === 'agent'
            ? 'Tickets assigned to you'
            : user?.role === 'admin'
              ? 'All support tickets (read-only oversight)'
              : 'All support tickets created from calls and conversations'
        }
      />
      <div className="p-6 space-y-5">
        {/* Filters */}
        <div className="flex gap-3 flex-wrap items-end">
          <Input
            className="flex-1 min-w-48"
            placeholder="Search by ticket number, summary, or customer…"
            value={search}
            onChange={(e) => setParam('q', e.target.value)}
          />
          <Select value={statusFilter} onChange={(e) => setParam('status', e.target.value)}>
            <option value="all">All statuses</option>
            <option value="new">New</option>
            <option value="assigned">Assigned</option>
            <option value="in_progress">In Progress</option>
            <option value="waiting_for_customer">Waiting for Customer</option>
            <option value="escalated">Escalated</option>
            <option value="resolved_pending_customer_confirmation">Pending Confirmation</option>
            <option value="customer_confirmed">Customer Confirmed</option>
            <option value="reopened">Reopened</option>
            <option value="closed">Closed</option>
            <option value="closed_unconfirmed">Closed Unconfirmed</option>
          </Select>
          <Select value={priorityFilter} onChange={(e) => setParam('priority', e.target.value)}>
            <option value="all">All priorities</option>
            <option value="low">Low</option>
            <option value="normal">Normal</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </Select>
          <Input label="From" type="date" value={from} max={to || undefined} onChange={(e) => setParam('from', e.target.value)} />
          <Input label="To" type="date" value={to} min={from || undefined} onChange={(e) => setParam('to', e.target.value)} />
        </div>

        {/* Active filter summary + actions */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2 flex-wrap text-xs text-slate-400">
            <span>{total} ticket{total === 1 ? '' : 's'}</span>
            {assignee && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-900/30 text-blue-400">
                Assignee: {assigneeName ?? `#${assignee}`}
                <button type="button" onClick={() => setParam('assignee', '')} aria-label="Remove assignee filter">
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {hasFilters && (
              <button type="button" onClick={clearFilters} className="text-blue-400 hover:underline">
                Clear all filters
              </button>
            )}
          </div>
          <Button size="sm" variant="outline" onClick={exportCsv}>
            <Download className="h-3.5 w-3.5" /> Export CSV
          </Button>
        </div>

        <Card>
          <Table>
            <Thead>
              <tr>
                <SortableTh {...sortProps('ticket_number')}>Ticket</SortableTh>
                <SortableTh {...sortProps('customer')}>Customer</SortableTh>
                <Th>Category</Th>
                <SortableTh {...sortProps('priority')}>Priority</SortableTh>
                <SortableTh {...sortProps('status')}>Status</SortableTh>
                <Th>Assigned To</Th>
                <SortableTh {...sortProps('created_at')}>Created</SortableTh>
              </tr>
            </Thead>
            <Tbody>
              {pageItems.map((t) => (
                <Tr key={t.id} onClick={() => navigate(`/tickets/${t.id}`)}>
                  <Td>
                    <div>
                      <span className="font-mono text-sm text-blue-400 font-medium">{t.ticket_number}</span>
                      {t.overdue_commitments_count > 0 && (
                        <span className="ml-2 text-xs text-red-400 font-medium">⚠ overdue</span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5 max-w-56 truncate">{t.summary}</p>
                  </Td>
                  <Td>
                    <p className="text-slate-200 font-medium">{t.customer_name}</p>
                  </Td>
                  <Td>
                    <div>
                      <p className="text-slate-300">{t.category}</p>
                      {t.subcategory && <p className="text-xs text-slate-500">{t.subcategory}</p>}
                    </div>
                  </Td>
                  <Td><PriorityBadge priority={t.priority} /></Td>
                  <Td><TicketStatusBadge status={t.status} /></Td>
                  <Td>
                    {t.assigned_to ? (
                      <p className="text-slate-300">{t.assigned_to.name}</p>
                    ) : (
                      <span className="text-slate-600 text-xs">Unassigned</span>
                    )}
                  </Td>
                  <Td><span className="text-xs text-slate-400">{formatTimeAgo(t.created_at)}</span></Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
          {total === 0 && (
            <EmptyState icon={TicketIcon} title="No tickets found" description="Adjust filters or wait for the next missed call." />
          )}
          <Pagination
            page={page}
            pageSize={pageSize}
            total={total}
            totalPages={totalPages}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </Card>
      </div>
    </div>
  )
}
