import { useNavigate } from 'react-router-dom'
import { PhoneIncoming, PhoneOutgoing, PhoneMissed, ExternalLink, Download } from 'lucide-react'
import { TopBar } from '@/components/layout/TopBar'
import { Card } from '@/components/ui/Card'
import { CallOutcomeBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { AiBadge } from '@/components/ui/AiBadge'
import { Table, Thead, Th, SortableTh, Tbody, Tr, Td } from '@/components/ui/Table'
import { Pagination } from '@/components/ui/Pagination'
import { ErrorState } from '@/components/ui/ErrorState'
import { Skeleton, SkeletonRows } from '@/components/ui/Skeleton'
import { useToast } from '@/components/ui/Toast'
import { Input, Select } from '@/components/ui/Input'
import { useCallStats, useCalls, useExport } from '@/lib/data/hooks'
import type { CallQuery } from '@/lib/data/types'
import { useSort, useUrlFilters } from '@/lib/listState'
import { usePageState } from '@/lib/usePagination'
import { formatDateTime, maskPhone } from '@/lib/utils'
import { downloadCsv, csvFilename } from '@/lib/csv'

type SortKey = 'customer' | 'direction' | 'outcome' | 'started_at' | 'recovery'

const COLUMNS = 7

const recoveryBadge: Record<string, { label: string; cls: string }> = {
  none:      { label: 'N/A',       cls: 'bg-slate-800 text-slate-500' },
  scheduled: { label: 'Scheduled', cls: 'bg-blue-900/50 text-blue-400 border border-blue-700/40' },
  attempted: { label: 'Attempted', cls: 'bg-amber-900/50 text-amber-400 border border-amber-700/40' },
  recovered: { label: 'Recovered', cls: 'bg-emerald-900/50 text-emerald-400 border border-emerald-700/40' },
  failed:    { label: 'Failed',    cls: 'bg-red-900/50 text-red-400 border border-red-700/40' },
}

export function Calls() {
  const navigate = useNavigate()
  const { success, info, error: showError } = useToast()
  const exporter = useExport()

  const filters = useUrlFilters()
  const sort = useSort<SortKey>('started_at', 'desc', ['started_at'])
  const search = filters.get('q')
  const outcomeFilter = filters.get('outcome', 'all')
  const recoveryFilter = filters.get('recovery', 'all')
  const directionFilter = filters.get('direction', 'all')
  const from = filters.get('from')
  const to = filters.get('to')

  const filterKey = [search, outcomeFilter, recoveryFilter, directionFilter, from, to, sort.key, sort.dir].join('|')
  const { page, setPage, pageSize, setPageSize } = usePageState(filterKey)

  const filterParams: Omit<CallQuery, 'page' | 'page_size'> = {
    q: search || undefined,
    outcome: outcomeFilter === 'all' ? undefined : outcomeFilter,
    recovery: recoveryFilter === 'all' ? undefined : recoveryFilter,
    direction: directionFilter === 'all' ? undefined : directionFilter,
    from: from || undefined,
    to: to || undefined,
    sort: sort.key,
    order: sort.dir,
  }

  const query = useCalls({ ...filterParams, page, page_size: pageSize })
  const stats = useCallStats()
  const rows = query.data?.items ?? []
  const total = query.data?.total ?? 0

  async function exportCsv() {
    try {
      const all = await exporter.calls(filterParams)
      if (all.length === 0) {
        info('Nothing to export', 'No calls match the current filters.')
        return
      }
      downloadCsv(
        csvFilename('calls'),
        ['Customer', 'Phone', 'Direction', 'Outcome', 'Started', 'Recovery', 'Handled By', 'Ticket'],
        all.map((c) => [
          c.customer_name, maskPhone(c.customer_phone), c.direction, c.outcome,
          c.started_at, c.recovery_status, c.handled_by ?? '', c.ticket_number ?? '',
        ]),
      )
      success('Export Ready', `${all.length} call${all.length === 1 ? '' : 's'} exported.`)
    } catch (e) {
      showError('Export failed', e instanceof Error ? e.message : undefined)
    }
  }

  const s = stats.data
  const summary = [
    { label: 'Total calls', value: s?.total },
    { label: 'Missed', value: s?.missed },
    { label: 'Recovered', value: s?.recovered },
    { label: 'Recovery rate', value: s ? (s.recovery_rate === null ? 'N/A' : `${Math.round(s.recovery_rate * 100)}%`) : undefined },
  ]

  return (
    <div>
      <TopBar title="Calls & Recovery" subtitle="Inbound and outbound call log with recovery status" />
      <div className="p-6 space-y-5">

        {/* Summary strip */}
        <div className="flex gap-4 flex-wrap">
          {summary.map(({ label, value }) => (
            <div key={label} className="flex-1 min-w-28 bg-slate-900 border border-slate-800 rounded-xl px-4 py-3">
              <p className="text-xs text-slate-500">{label}</p>
              {value === undefined ? <Skeleton className="h-7 w-12 mt-1" /> : <p className="text-xl font-bold text-slate-100">{value}</p>}
            </div>
          ))}
        </div>

        {/* Filters */}
        <div className="flex gap-3 flex-wrap items-end">
          <Input
            className="flex-1 min-w-48"
            placeholder="Search by name or number…"
            value={search}
            onChange={(e) => filters.set('q', e.target.value)}
          />
          <Select aria-label="Filter by outcome" value={outcomeFilter} onChange={(e) => filters.set('outcome', e.target.value)}>
            <option value="all">All outcomes</option>
            <option value="answered">Answered</option>
            <option value="no_answer">No Answer</option>
            <option value="busy">Busy</option>
            <option value="failed">Failed</option>
            <option value="voicemail">Voicemail</option>
          </Select>
          <Select aria-label="Filter by recovery" value={recoveryFilter} onChange={(e) => filters.set('recovery', e.target.value)}>
            <option value="all">All recovery states</option>
            <option value="none">N/A</option>
            <option value="scheduled">Scheduled</option>
            <option value="attempted">Attempted</option>
            <option value="recovered">Recovered</option>
            <option value="failed">Failed</option>
          </Select>
          <Select aria-label="Filter by direction" value={directionFilter} onChange={(e) => filters.set('direction', e.target.value)}>
            <option value="all">Both directions</option>
            <option value="inbound">Inbound</option>
            <option value="outbound">Outbound</option>
          </Select>
          <Input label="From" type="date" value={from} max={to || undefined} onChange={(e) => filters.set('from', e.target.value)} />
          <Input label="To" type="date" value={to} min={from || undefined} onChange={(e) => filters.set('to', e.target.value)} />
        </div>

        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>{total} call{total === 1 ? '' : 's'}</span>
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

        {/* Table */}
        <Card>
          {query.isError ? (
            <ErrorState error={query.error} onRetry={() => query.refetch()} />
          ) : (
            <>
              <Table>
                <Thead>
                  <tr>
                    <SortableTh {...sort.props('customer')}>Customer</SortableTh>
                    <SortableTh {...sort.props('direction')}>Direction</SortableTh>
                    <SortableTh {...sort.props('outcome')}>Outcome</SortableTh>
                    <SortableTh {...sort.props('started_at')}>Time</SortableTh>
                    <SortableTh {...sort.props('recovery')}>Recovery</SortableTh>
                    <Th>Handled by</Th>
                    <Th>Ticket</Th>
                  </tr>
                </Thead>
                <Tbody>
                  {query.isLoading && <SkeletonRows columns={COLUMNS} />}
                  {rows.map((call) => (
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
                        {call.handled_by === 'ai_agent' ? (
                          <AiBadge />
                        ) : call.handled_by === 'human' ? (
                          <span className="text-xs text-slate-400">Staff</span>
                        ) : (
                          <span className="text-slate-600 text-xs">—</span>
                        )}
                      </Td>
                      <Td>
                        {call.ticket_number ? (
                          <button
                            type="button"
                            onClick={() => navigate(`/tickets/${call.ticket_id}`)}
                            className="flex items-center gap-1 text-blue-400 hover:text-blue-300 text-xs transition-colors"
                          >
                            {call.ticket_number} <ExternalLink className="h-3 w-3" />
                          </button>
                        ) : (
                          <span className="text-slate-600 text-xs">—</span>
                        )}
                      </Td>
                    </Tr>
                  ))}
                </Tbody>
              </Table>
              {!query.isLoading && total === 0 && (
                <p className="py-10 text-center text-sm text-slate-500">No calls match the current filters.</p>
              )}
              <Pagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} onPageSizeChange={setPageSize} />
            </>
          )}
        </Card>
      </div>
    </div>
  )
}
