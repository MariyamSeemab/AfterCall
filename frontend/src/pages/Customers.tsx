import { useMemo, useState } from 'react'
import { UserCircle, Download } from 'lucide-react'
import { TopBar } from '@/components/layout/TopBar'
import { Card } from '@/components/ui/Card'
import { Table, Thead, Th, SortableTh, Tbody, Tr, Td } from '@/components/ui/Table'
import { Input, Select } from '@/components/ui/Input'
import { Pagination } from '@/components/ui/Pagination'
import { useToast } from '@/components/ui/Toast'
import { EmptyState } from '@/components/ui/EmptyState'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { TicketStatusBadge, PriorityBadge } from '@/components/ui/Badge'
import { mockCustomers, mockCalls } from '@/lib/mockData'
import { useAuth } from '@/context/AuthContext'
import { useVisibleTickets } from '@/lib/visibility'
import { maskPhone, formatTimeAgo, formatDateTime } from '@/lib/utils'
import { useNavigate } from 'react-router-dom'
import { downloadCsv, csvFilename } from '@/lib/csv'
import { usePagination } from '@/lib/usePagination'
import { useUrlFilters, useSort } from '@/lib/listState'
import type { Customer } from '@/types'

type SortKey = 'name' | 'language' | 'open' | 'total'
type Row = { customer: Customer; open: number; total: number }

function compare(a: Row, b: Row, key: SortKey): number {
  switch (key) {
    case 'name':     return a.customer.name.localeCompare(b.customer.name)
    case 'language': return a.customer.preferred_language.localeCompare(b.customer.preferred_language)
    case 'open':     return a.open - b.open
    case 'total':    return a.total - b.total
  }
}

export function Customers() {
  const navigate = useNavigate()
  const [selected, setSelected] = useState<Customer | null>(null)

  const { success, info } = useToast()
  const { user } = useAuth()
  const visibleTickets = useVisibleTickets()
  const filters = useUrlFilters()
  const sort = useSort<SortKey>('name', 'asc', ['open', 'total'])
  const search = filters.get('q')
  const language = filters.get('language', 'all')
  const openOnly = filters.get('open') === '1'

  const rows = useMemo<Row[]>(
    () =>
      mockCustomers.map((customer) => {
        const tickets = visibleTickets.filter((t) => t.customer_id === customer.id)
        const open = tickets.filter((t) => !['closed', 'customer_confirmed'].includes(t.status)).length
        return { customer, open, total: tickets.length }
      })
        // Agents only get the customer information needed for tickets assigned to them.
        .filter((r) => user?.role !== 'agent' || r.total > 0),
    [visibleTickets, user?.role],
  )

  const languages = useMemo(
    () => Array.from(new Set(mockCustomers.map((c) => c.preferred_language))).sort(),
    [],
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const digits = search.replace(/\D/g, '')
    const result = rows.filter(
      ({ customer: c, open }) =>
        (!q || c.name.toLowerCase().includes(q) || (digits !== '' && c.phone_e164.replace(/\D/g, '').includes(digits))) &&
        (language === 'all' || c.preferred_language === language) &&
        (!openOnly || open > 0),
    )
    const dir = sort.dir === 'asc' ? 1 : -1
    return [...result].sort((a, b) => compare(a, b, sort.key) * dir)
  }, [rows, search, language, openOnly, sort.key, sort.dir])

  const resetKey = [search, language, openOnly, sort.key, sort.dir].join('|')
  const { page, setPage, pageSize, setPageSize, totalPages, pageItems, total } = usePagination(filtered, resetKey)

  function exportCsv() {
    if (filtered.length === 0) {
      info('Nothing to export', 'No customers match the current filters.')
      return
    }
    downloadCsv(
      csvFilename('customers'),
      ['Customer', 'Phone', 'Language', 'Open Tickets', 'Total Tickets'],
      filtered.map(({ customer: c, open, total: count }) => [c.name, maskPhone(c.phone_e164), c.preferred_language, open, count]),
    )
    success('Export Ready', `${filtered.length} customer${filtered.length === 1 ? '' : 's'} exported.`)
  }

  const customerTickets = selected
    ? visibleTickets.filter((t) => t.customer_id === selected.id)
    : []

  // Call history. For agents, only calls linked to their own tickets.
  const customerCalls = selected
    ? mockCalls
        .filter((c) => c.customer_id === selected.id)
        .filter((c) => user?.role !== 'agent' || visibleTickets.some((t) => t.id === c.ticket_id))
        .sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime())
    : []

  // Several tickets in the same category from one customer suggests a recurring problem.
  const repeatCategories = Object.entries(
    customerTickets.reduce<Record<string, number>>((acc, t) => {
      acc[t.category] = (acc[t.category] ?? 0) + 1
      return acc
    }, {}),
  ).filter(([, n]) => n > 1)

  return (
    <div>
      <TopBar title="Customers" subtitle="Customer contact records and ticket history" />
      <div className="p-6 space-y-5">
        <div className="flex gap-3 flex-wrap items-end">
          <Input
            className="flex-1 min-w-48"
            placeholder="Search by name or number…"
            value={search}
            onChange={(e) => filters.set('q', e.target.value)}
          />
          <Select value={language} onChange={(e) => filters.set('language', e.target.value)}>
            <option value="all">All languages</option>
            {languages.map((l) => (
              <option key={l} value={l} className="capitalize">{l}</option>
            ))}
          </Select>
          <label className="flex items-center gap-2 text-sm text-slate-300 pb-2 cursor-pointer">
            <input
              type="checkbox"
              checked={openOnly}
              onChange={(e) => filters.set('open', e.target.checked ? '1' : '')}
              className="h-4 w-4 rounded accent-blue-500"
            />
            With open tickets
          </label>
        </div>

        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>{total} customer{total === 1 ? '' : 's'}</span>
            {filters.hasAny && (
              <button type="button" onClick={filters.clear} className="text-blue-400 hover:underline">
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
                <SortableTh {...sort.props('name')}>Customer</SortableTh>
                <Th>Phone</Th>
                <SortableTh {...sort.props('language')}>Language</SortableTh>
                <SortableTh {...sort.props('open')}>Open Tickets</SortableTh>
                <SortableTh {...sort.props('total')}>Total Tickets</SortableTh>
                <Th>Actions</Th>
              </tr>
            </Thead>
            <Tbody>
              {pageItems.map(({ customer: c, open, total: ticketCount }) => {
                return (
                  <Tr key={c.id} onClick={() => setSelected(c)} className="cursor-pointer hover:bg-slate-800/40">
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <div className="h-8 w-8 rounded-full bg-slate-700 flex items-center justify-center font-bold text-slate-200 shrink-0">
                          {c.name[0]}
                        </div>
                        <span className="text-slate-200 font-medium">{c.name}</span>
                      </div>
                    </Td>
                    <Td><span className="font-mono text-xs">{maskPhone(c.phone_e164)}</span></Td>
                    <Td><span className="text-slate-400 capitalize">{c.preferred_language}</span></Td>
                    <Td>
                      <span className={open > 0 ? 'text-amber-400 font-medium' : 'text-slate-500'}>{open}</span>
                    </Td>
                    <Td><span className="text-slate-400">{ticketCount}</span></Td>
                    <Td>
                      <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); setSelected(c) }}>
                        View History
                      </Button>
                    </Td>
                  </Tr>
                )
              })}
            </Tbody>
          </Table>
          {total === 0 && (
            <EmptyState icon={UserCircle} title={mockCustomers.length === 0 ? 'No customers yet' : 'No customers match'} />
          )}
          <Pagination page={page} pageSize={pageSize} total={total} totalPages={totalPages} onPageChange={setPage} onPageSizeChange={setPageSize} />
        </Card>
      </div>

      {/* Customer detail modal */}
      <Modal
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected?.name ?? ''}
        size="lg"
      >
        {selected && (
          <div className="space-y-4">
            {/* Contact info */}
            <div className="flex items-center gap-3 p-3 bg-slate-800 rounded-lg">
              <div className="h-10 w-10 rounded-full bg-slate-700 flex items-center justify-center font-bold text-slate-200 text-lg shrink-0">
                {selected.name[0]}
              </div>
              <div>
                <p className="font-semibold text-slate-100">{selected.name}</p>
                <p className="text-xs text-slate-400 font-mono">{maskPhone(selected.phone_e164)}</p>
                <p className="text-xs text-slate-500 capitalize">Language: {selected.preferred_language}</p>
              </div>
            </div>

            {/* Ticket history */}
            <div>
              <p className="text-xs text-slate-500 uppercase tracking-wide font-medium mb-2">
                Ticket History ({customerTickets.length})
              </p>
              {customerTickets.length === 0 ? (
                <p className="text-sm text-slate-500">No tickets for this customer.</p>
              ) : (
                <div className="space-y-2">
                  {customerTickets.map((t) => (
                    <div
                      key={t.id}
                      onClick={() => { setSelected(null); navigate(`/tickets/${t.id}`) }}
                      className="flex items-center justify-between p-3 bg-slate-800/60 rounded-lg cursor-pointer hover:bg-slate-800 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-blue-400">{t.ticket_number}</span>
                          <PriorityBadge priority={t.priority} />
                        </div>
                        <p className="text-sm text-slate-200 mt-0.5 truncate">{t.summary}</p>
                        <p className="text-xs text-slate-500">{formatTimeAgo(t.created_at)}</p>
                      </div>
                      <TicketStatusBadge status={t.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {repeatCategories.length > 0 && (
              <p className="text-xs text-amber-400 bg-amber-950/40 border border-amber-800/40 rounded-lg px-3 py-2">
                Possible repeat issue:{' '}
                {repeatCategories.map(([cat, n]) => `${cat} (${n} tickets)`).join(', ')}
              </p>
            )}

            {/* Call history */}
            <div>
              <p className="text-xs text-slate-500 uppercase tracking-wide font-medium mb-2">
                Call History ({customerCalls.length})
              </p>
              {customerCalls.length === 0 ? (
                <p className="text-sm text-slate-500">No calls to show.</p>
              ) : (
                <div className="space-y-1.5">
                  {customerCalls.map((c) => (
                    <div key={c.id} className="flex items-center justify-between p-2.5 bg-slate-800/60 rounded-lg text-xs">
                      <span className="text-slate-300 capitalize">{c.direction} · {c.outcome.replace(/_/g, ' ')}</span>
                      <span className="text-slate-500">{formatDateTime(c.started_at)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-1">
              <Button variant="ghost" onClick={() => setSelected(null)}>Close</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
