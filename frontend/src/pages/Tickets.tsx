import { useNavigate } from 'react-router-dom'
import { Download, X, Ticket as TicketIcon } from 'lucide-react'
import { TopBar } from '@/components/layout/TopBar'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { AiBadge } from '@/components/ui/AiBadge'
import { TicketStatusBadge, PriorityBadge } from '@/components/ui/Badge'
import { Table, Thead, Th, SortableTh, Tbody, Tr, Td } from '@/components/ui/Table'
import { Input, Select } from '@/components/ui/Input'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { SkeletonRows } from '@/components/ui/Skeleton'
import { Pagination } from '@/components/ui/Pagination'
import { useToast } from '@/components/ui/Toast'
import { useAuth } from '@/context/AuthContext'
import { useExport, useTickets } from '@/lib/data/hooks'
import type { TicketQuery } from '@/lib/data/types'
import { useSort, useUrlFilters } from '@/lib/listState'
import { usePageState } from '@/lib/usePagination'
import { downloadCsv, csvFilename } from '@/lib/csv'
import { formatTimeAgo } from '@/lib/utils'

type SortKey = 'ticket_number' | 'customer' | 'priority' | 'status' | 'created_at'

const COLUMNS = 7

export function Tickets() {
  const navigate = useNavigate()
  const { success, info, error: showError } = useToast()
  const { user } = useAuth()
  const exporter = useExport()

  // Filters live in the URL so a filtered view can be bookmarked or shared.
  const filters = useUrlFilters()
  const sort = useSort<SortKey>('created_at', 'desc', ['created_at', 'priority'])
  const search = filters.get('q')
  const statusFilter = filters.get('status', 'all')
  const priorityFilter = filters.get('priority', 'all')
  const assignee = filters.get('assignee')
  const from = filters.get('from')
  const to = filters.get('to')

  const filterKey = [search, statusFilter, priorityFilter, assignee, from, to, sort.key, sort.dir].join('|')
  const { page, setPage, pageSize, setPageSize } = usePageState(filterKey)

  const filterParams: Omit<TicketQuery, 'page' | 'page_size'> = {
    q: search || undefined,
    status: statusFilter === 'all' ? undefined : statusFilter,
    priority: priorityFilter === 'all' ? undefined : priorityFilter,
    assignee: assignee || undefined,
    from: from || undefined,
    to: to || undefined,
    sort: sort.key,
    order: sort.dir,
  }

  const query = useTickets({ ...filterParams, page, page_size: pageSize })
  const rows = query.data?.items ?? []
  const total = query.data?.total ?? 0
  const assigneeName = rows.find((t) => String(t.assigned_to?.id) === assignee)?.assigned_to?.name

  async function exportCsv() {
    try {
      const all = await exporter.tickets(filterParams)
      if (all.length === 0) {
        info('Nothing to export', 'No tickets match the current filters.')
        return
      }
      downloadCsv(
        csvFilename('tickets'),
        ['Ticket', 'Customer', 'Summary', 'Category', 'Subcategory', 'Priority', 'Status', 'Assigned To', 'Created'],
        all.map((t) => [
          t.ticket_number, t.customer_name, t.summary, t.category, t.subcategory,
          t.priority, t.status, t.assigned_to?.name ?? 'Unassigned', t.created_at,
        ]),
      )
      success('Export Ready', `${all.length} ticket${all.length === 1 ? '' : 's'} exported.`)
    } catch (e) {
      showError('Export failed', e instanceof Error ? e.message : undefined)
    }
  }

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
            onChange={(e) => filters.set('q', e.target.value)}
          />
          <Select aria-label="Filter by status" value={statusFilter} onChange={(e) => filters.set('status', e.target.value)}>
            <option value="all">All statuses</option>
            <option value="open">Open (not closed or confirmed)</option>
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
          <Select aria-label="Filter by priority" value={priorityFilter} onChange={(e) => filters.set('priority', e.target.value)}>
            <option value="all">All priorities</option>
            <option value="low">Low</option>
            <option value="normal">Normal</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </Select>
          <Input label="From" type="date" value={from} max={to || undefined} onChange={(e) => filters.set('from', e.target.value)} />
          <Input label="To" type="date" value={to} min={from || undefined} onChange={(e) => filters.set('to', e.target.value)} />
        </div>

        {/* Active filter summary + actions */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2 flex-wrap text-xs text-slate-400">
            <span>{total} ticket{total === 1 ? '' : 's'}</span>
            {assignee && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-900/30 text-blue-400">
                Assignee: {assigneeName ?? `#${assignee}`}
                <button type="button" onClick={() => filters.set('assignee', '')} aria-label="Remove assignee filter">
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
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
          {query.isError ? (
            <ErrorState error={query.error} onRetry={() => query.refetch()} />
          ) : (
            <>
              <Table>
                <Thead>
                  <tr>
                    <SortableTh {...sort.props('ticket_number')}>Ticket</SortableTh>
                    <SortableTh {...sort.props('customer')}>Customer</SortableTh>
                    <Th>Category</Th>
                    <SortableTh {...sort.props('priority')}>Priority</SortableTh>
                    <SortableTh {...sort.props('status')}>Status</SortableTh>
                    <Th>Assigned To</Th>
                    <SortableTh {...sort.props('created_at')}>Created</SortableTh>
                  </tr>
                </Thead>
                <Tbody>
                  {query.isLoading && <SkeletonRows columns={COLUMNS} />}
                  {rows.map((t) => (
                    <Tr key={t.id} onClick={() => navigate(`/tickets/${t.id}`)}>
                      <Td>
                        <div>
                          <span className="font-mono text-sm text-blue-400 font-medium">{t.ticket_number}</span>
                          {t.source === 'ai_agent' && <AiBadge className="ml-2" title="Created by the AI voice agent" />}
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
              {!query.isLoading && total === 0 && (
                <EmptyState icon={TicketIcon} title="No tickets found" description="Adjust filters or wait for the next missed call." />
              )}
              <Pagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} onPageSizeChange={setPageSize} />
            </>
          )}
        </Card>
      </div>
    </div>
  )
}
