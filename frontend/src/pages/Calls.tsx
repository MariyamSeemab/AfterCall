import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { PhoneIncoming, PhoneOutgoing, PhoneMissed, ExternalLink, Download } from 'lucide-react'
import { TopBar } from '@/components/layout/TopBar'
import { Card } from '@/components/ui/Card'
import { CallOutcomeBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Table, Thead, Th, SortableTh, Tbody, Tr, Td } from '@/components/ui/Table'
import type { SortDir } from '@/components/ui/Table'
import { Pagination } from '@/components/ui/Pagination'
import { useToast } from '@/components/ui/Toast'
import { Input, Select } from '@/components/ui/Input'
import { mockCalls } from '@/lib/mockData'
import { useVisibleTickets } from '@/lib/visibility'
import { formatDateTime, maskPhone } from '@/lib/utils'
import { downloadCsv, csvFilename } from '@/lib/csv'
import { usePagination } from '@/lib/usePagination'
import type { Call, CallOutcome } from '@/types'

type SortKey = 'customer' | 'direction' | 'outcome' | 'started_at' | 'recovery'

function compare(a: Call, b: Call, key: SortKey): number {
  switch (key) {
    case 'customer':   return a.customer_name.localeCompare(b.customer_name)
    case 'direction':  return a.direction.localeCompare(b.direction)
    case 'outcome':    return a.outcome.localeCompare(b.outcome)
    case 'recovery':   return a.recovery_status.localeCompare(b.recovery_status)
    case 'started_at': return new Date(a.started_at).getTime() - new Date(b.started_at).getTime()
  }
}

const recoveryBadge: Record<string, { label: string; cls: string }> = {
  none:      { label: 'N/A',       cls: 'bg-slate-800 text-slate-500' },
  scheduled: { label: 'Scheduled', cls: 'bg-blue-900/50 text-blue-400 border border-blue-700/40' },
  attempted: { label: 'Attempted', cls: 'bg-amber-900/50 text-amber-400 border border-amber-700/40' },
  recovered: { label: 'Recovered', cls: 'bg-emerald-900/50 text-emerald-400 border border-emerald-700/40' },
  failed:    { label: 'Failed',    cls: 'bg-red-900/50 text-red-400 border border-red-700/40' },
}

export function Calls() {
  const navigate = useNavigate()
  const { success, info } = useToast()
  const visibleTickets = useVisibleTickets()
  const [params, setParams] = useSearchParams()

  const search = params.get('q') ?? ''
  const outcomeFilter = (params.get('outcome') ?? 'all') as CallOutcome | 'all'
  const recoveryFilter = params.get('recovery') ?? 'all'
  const directionFilter = params.get('direction') ?? 'all'
  const from = params.get('from') ?? ''
  const to = params.get('to') ?? ''

  const [sortKey, setSortKey] = useState<SortKey>('started_at')
  const [sortDir, setSortDir] = useState<SortDir>('desc')

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value && value !== 'all') next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  function toggleSort(key: SortKey) {
    if (key === sortKey) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else {
      setSortKey(key)
      setSortDir(key === 'started_at' ? 'desc' : 'asc')
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const digits = search.replace(/\D/g, '')
    const fromMs = from ? new Date(`${from}T00:00:00`).getTime() : null
    const toMs = to ? new Date(`${to}T23:59:59.999`).getTime() : null

    const rows = mockCalls.filter((c) => {
      const started = new Date(c.started_at).getTime()
      return (
        (!q || c.customer_name.toLowerCase().includes(q) || (digits !== '' && c.customer_phone.replace(/\D/g, '').includes(digits))) &&
        (outcomeFilter === 'all' || c.outcome === outcomeFilter) &&
        (recoveryFilter === 'all' || c.recovery_status === recoveryFilter) &&
        (directionFilter === 'all' || c.direction === directionFilter) &&
        (fromMs === null || started >= fromMs) &&
        (toMs === null || started <= toMs)
      )
    })

    const dir = sortDir === 'asc' ? 1 : -1
    return [...rows].sort((a, b) => compare(a, b, sortKey) * dir)
  }, [search, outcomeFilter, recoveryFilter, directionFilter, from, to, sortKey, sortDir])

  const resetKey = [search, outcomeFilter, recoveryFilter, directionFilter, from, to, sortKey, sortDir].join('|')
  const { page, setPage, pageSize, setPageSize, totalPages, pageItems, total } = usePagination(filtered, resetKey)

  const hasFilters = !!(search || from || to || outcomeFilter !== 'all' || recoveryFilter !== 'all' || directionFilter !== 'all')

  function exportCsv() {
    if (filtered.length === 0) {
      info('Nothing to export', 'No calls match the current filters.')
      return
    }
    downloadCsv(
      csvFilename('calls'),
      ['Customer', 'Phone', 'Direction', 'Outcome', 'Started', 'Recovery', 'Ticket'],
      filtered.map((c) => [
        c.customer_name, maskPhone(c.customer_phone), c.direction, c.outcome,
        c.started_at, c.recovery_status, ticketNumber(c.ticket_id) ?? '',
      ]),
    )
    success('Export Ready', `${filtered.length} call${filtered.length === 1 ? '' : 's'} exported.`)
  }

  const sortProps = (key: SortKey) => ({ active: sortKey === key, dir: sortDir, onSort: () => toggleSort(key) })
  const missed = mockCalls.filter((c) => c.outcome === 'no_answer' || c.outcome === 'busy').length
  const recovered = mockCalls.filter((c) => c.recovery_status === 'recovered').length

  // Resolve ticket number from actual ticket data, not arithmetic
  function ticketNumber(ticketId: number | null): string | null {
    if (!ticketId) return null
    // Only tickets the user may see (agents: their own), so the link never leads to a hidden ticket.
    return visibleTickets.find((t) => t.id === ticketId)?.ticket_number ?? null
  }

  return (
    <div>
      <TopBar title="Calls & Recovery" subtitle="Inbound and outbound call log with recovery status" />
      <div className="p-6 space-y-5">

        {/* Summary strip */}
        <div className="flex gap-4 flex-wrap">
          {[
            { label: 'Total calls', value: mockCalls.length },
            { label: 'Missed', value: missed },
            { label: 'Recovered', value: recovered },
            { label: 'Recovery rate', value: missed > 0 ? `${Math.round((recovered / missed) * 100)}%` : 'N/A' },
          ].map(({ label, value }) => (
            <div key={label} className="flex-1 min-w-28 bg-slate-900 border border-slate-800 rounded-xl px-4 py-3">
              <p className="text-xs text-slate-500">{label}</p>
              <p className="text-xl font-bold text-slate-100">{value}</p>
            </div>
          ))}
        </div>

        {/* Filters */}
        <div className="flex gap-3 flex-wrap items-end">
          <Input
            className="flex-1 min-w-48"
            placeholder="Search by name or number…"
            value={search}
            onChange={(e) => setParam('q', e.target.value)}
          />
          <Select value={outcomeFilter} onChange={(e) => setParam('outcome', e.target.value)}>
            <option value="all">All outcomes</option>
            <option value="answered">Answered</option>
            <option value="no_answer">No Answer</option>
            <option value="busy">Busy</option>
            <option value="failed">Failed</option>
            <option value="voicemail">Voicemail</option>
          </Select>
          <Select value={recoveryFilter} onChange={(e) => setParam('recovery', e.target.value)}>
            <option value="all">All recovery states</option>
            <option value="none">N/A</option>
            <option value="scheduled">Scheduled</option>
            <option value="attempted">Attempted</option>
            <option value="recovered">Recovered</option>
            <option value="failed">Failed</option>
          </Select>
          <Select value={directionFilter} onChange={(e) => setParam('direction', e.target.value)}>
            <option value="all">Both directions</option>
            <option value="inbound">Inbound</option>
            <option value="outbound">Outbound</option>
          </Select>
          <Input label="From" type="date" value={from} max={to || undefined} onChange={(e) => setParam('from', e.target.value)} />
          <Input label="To" type="date" value={to} min={from || undefined} onChange={(e) => setParam('to', e.target.value)} />
        </div>

        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>{total} call{total === 1 ? '' : 's'}</span>
            {hasFilters && (
              <button type="button" onClick={() => setParams({}, { replace: true })} className="text-blue-400 hover:underline">
                Clear all filters
              </button>
            )}
          </div>
          <Button size="sm" variant="outline" onClick={exportCsv}>
            <Download className="h-3.5 w-3.5" /> Export CSV
          </Button>
        </div>

        {/* Table */}
        <Card>
          <Table>
            <Thead>
              <tr>
                <SortableTh {...sortProps('customer')}>Customer</SortableTh>
                <SortableTh {...sortProps('direction')}>Direction</SortableTh>
                <SortableTh {...sortProps('outcome')}>Outcome</SortableTh>
                <SortableTh {...sortProps('started_at')}>Time</SortableTh>
                <SortableTh {...sortProps('recovery')}>Recovery</SortableTh>
                <Th>Ticket</Th>
              </tr>
            </Thead>
            <Tbody>
              {pageItems.map((call) => {
                const tNum = ticketNumber(call.ticket_id)
                return (
                  <Tr key={call.id}>
                    <Td>
                      <p className="font-medium text-slate-200">{call.customer_name}</p>
                      <p className="text-xs text-slate-500 font-mono">{maskPhone(call.customer_phone)}</p>
                    </Td>
                    <Td>
                      <div className="flex items-center gap-1.5 text-xs">
                        {call.direction === 'inbound'
                          ? <PhoneIncoming className="h-3.5 w-3.5 text-emerald-400" />
                          : <PhoneOutgoing className="h-3.5 w-3.5 text-blue-400" />}
                        <span className="capitalize text-slate-400">{call.direction}</span>
                      </div>
                    </Td>
                    <Td>
                      <div className="flex items-center gap-1.5">
                        {(call.outcome === 'no_answer' || call.outcome === 'busy') && (
                          <PhoneMissed className="h-3.5 w-3.5 text-red-400 shrink-0" />
                        )}
                        <CallOutcomeBadge outcome={call.outcome} />
                      </div>
                    </Td>
                    <Td><span className="text-xs">{formatDateTime(call.started_at)}</span></Td>
                    <Td>
                      <span className={`inline-flex px-2 py-0.5 rounded text-xs font-medium ${recoveryBadge[call.recovery_status].cls}`}>
                        {recoveryBadge[call.recovery_status].label}
                      </span>
                    </Td>
                    <Td>
                      {tNum ? (
                        <button
                          onClick={() => navigate(`/tickets/${call.ticket_id}`)}
                          className="flex items-center gap-1 text-blue-400 hover:text-blue-300 text-xs transition-colors"
                        >
                          {tNum} <ExternalLink className="h-3 w-3" />
                        </button>
                      ) : (
                        <span className="text-slate-600 text-xs">—</span>
                      )}
                    </Td>
                  </Tr>
                )
              })}
            </Tbody>
          </Table>
          {total === 0 && (
            <p className="py-10 text-center text-sm text-slate-500">No calls match the current filters.</p>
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
