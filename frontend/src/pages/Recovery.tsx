import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PauseCircle, PhoneForwarded, ExternalLink } from 'lucide-react'
import { TopBar } from '@/components/layout/TopBar'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Pagination } from '@/components/ui/Pagination'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { SkeletonRows } from '@/components/ui/Skeleton'
import { Table, Thead, Th, SortableTh, Tbody, Tr, Td } from '@/components/ui/Table'
import { useToast } from '@/components/ui/Toast'
import { useAiAgentStatus, useCancelRecoveryAttempt, useRecoveryAttempts } from '@/lib/data/hooks'
import type { RecoveryQuery, RecoveryRow } from '@/lib/data/types'
import { useSort, useUrlFilters } from '@/lib/listState'
import { usePageState } from '@/lib/usePagination'
import { formatDateTime, maskPhone, minutesUntil } from '@/lib/utils'
import { canAccess } from '@/lib/permissions'
import { useAuth } from '@/context/AuthContext'

type SortKey = 'customer' | 'attempt' | 'scheduled_at' | 'status'

const COLUMNS = 6

const STATUS: Record<RecoveryRow['status'], { label: string; cls: string }> = {
  pending:   { label: 'Scheduled',  cls: 'bg-blue-900/50 text-blue-400 border border-blue-700/40' },
  placed:    { label: 'In progress', cls: 'bg-blue-900/50 text-blue-300 border border-blue-700/40' },
  answered:  { label: 'Answered',   cls: 'bg-emerald-900/50 text-emerald-400 border border-emerald-700/40' },
  no_answer: { label: 'No answer',  cls: 'bg-amber-900/50 text-amber-400 border border-amber-700/40' },
  failed:    { label: 'Failed',     cls: 'bg-red-900/50 text-red-400 border border-red-700/40' },
  cancelled: { label: 'Cancelled',  cls: 'bg-slate-800 text-slate-400' },
}

function whenText(a: RecoveryRow): string {
  if (a.status !== 'pending') return formatDateTime(a.scheduled_at)
  const mins = minutesUntil(a.scheduled_at)
  if (mins <= 0) return `${formatDateTime(a.scheduled_at)} (due now)`
  return `${formatDateTime(a.scheduled_at)} (in ${mins} min)`
}

export function Recovery() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { success, error: showError } = useToast()
  const agent = useAiAgentStatus()
  const cancel = useCancelRecoveryAttempt()
  const [cancelId, setCancelId] = useState<number | null>(null)

  const filters = useUrlFilters()
  const sort = useSort<SortKey>('scheduled_at', 'desc', ['scheduled_at'])
  const search = filters.get('q')
  const statusFilter = filters.get('status', 'all')

  const filterKey = [search, statusFilter, sort.key, sort.dir].join('|')
  const { page, setPage, pageSize, setPageSize } = usePageState(filterKey)

  const params: RecoveryQuery = {
    q: search || undefined,
    status: statusFilter === 'all' ? undefined : statusFilter,
    sort: sort.key,
    order: sort.dir,
    page,
    page_size: pageSize,
  }
  const query = useRecoveryAttempts(params)
  const pending = useRecoveryAttempts({ status: 'pending', page: 1, page_size: 1 })
  const rows = query.data?.items ?? []
  const total = query.data?.total ?? 0
  const cancelItem = rows.find((a) => a.id === cancelId)
  const paused = agent.data?.state === 'paused'
  const canOpenTickets = canAccess(user?.role, '/tickets')

  async function confirmCancel() {
    if (cancelId === null) return
    try {
      await cancel.mutateAsync(cancelId)
      setCancelId(null)
      success('Callback cancelled', 'The AI agent will not call this customer for this attempt.')
    } catch (e) {
      showError('Could not cancel', e instanceof Error ? e.message : undefined)
    }
  }

  return (
    <div>
      <TopBar title="Recovery Queue" subtitle="Callbacks the AI agent has placed or has scheduled for missed calls" />
      <div className="p-6 space-y-5">

        {paused && (
          <div role="status" className="flex items-start gap-3 p-4 rounded-xl bg-amber-950/40 border border-amber-800/40">
            <PauseCircle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-amber-300">The AI agent is paused</p>
              <p className="text-xs text-amber-500 mt-0.5">
                Scheduled callbacks stay in the queue and will not run until it is resumed from the status chip in the top bar.
              </p>
            </div>
          </div>
        )}

        <div className="flex gap-3 flex-wrap items-end">
          <Input
            className="flex-1 min-w-48"
            placeholder="Search by customer name or number…"
            value={search}
            onChange={(e) => filters.set('q', e.target.value)}
          />
          <Select aria-label="Filter by status" value={statusFilter} onChange={(e) => filters.set('status', e.target.value)}>
            <option value="all">All statuses</option>
            <option value="pending">Scheduled</option>
            <option value="placed">In progress</option>
            <option value="answered">Answered</option>
            <option value="no_answer">No answer</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
          </Select>
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-400 flex-wrap">
          <span>{total} callback{total === 1 ? '' : 's'}</span>
          <span>{pending.data?.total ?? 0} scheduled</span>
          {filters.hasAny && (
            <button type="button" onClick={filters.clear} className="text-blue-400 hover:underline">
              Clear all filters
            </button>
          )}
        </div>

        <Card>
          {query.isError ? (
            <ErrorState error={query.error} onRetry={() => query.refetch()} />
          ) : (
            <>
              <Table>
                <Thead>
                  <tr>
                    <SortableTh {...sort.props('customer')}>Customer</SortableTh>
                    <Th>Missed call</Th>
                    <SortableTh {...sort.props('attempt')}>Attempt</SortableTh>
                    <SortableTh {...sort.props('scheduled_at')}>Callback time</SortableTh>
                    <SortableTh {...sort.props('status')}>Status</SortableTh>
                    <Th>Actions</Th>
                  </tr>
                </Thead>
                <Tbody>
                  {query.isLoading && <SkeletonRows columns={COLUMNS} />}
                  {rows.map((a) => (
                    <Tr key={a.id}>
                      <Td>
                        <p className="font-medium text-slate-200">{a.customer_name}</p>
                        <p className="text-xs text-slate-500 font-mono">{maskPhone(a.customer_phone)}</p>
                      </Td>
                      <Td><span className="text-xs">{formatDateTime(a.missed_at)}</span></Td>
                      <Td><span className="text-sm text-slate-300">{a.attempt_number} of {a.max_attempts}</span></Td>
                      <Td><span className="text-xs">{whenText(a)}</span></Td>
                      <Td>
                        <span className={`inline-flex px-2 py-0.5 rounded text-xs font-medium ${STATUS[a.status].cls}`}>
                          {STATUS[a.status].label}
                        </span>
                      </Td>
                      <Td>
                        <div className="flex items-center gap-2">
                          {a.status === 'pending' && (
                            <Button requires="recovery.update" size="sm" variant="secondary" onClick={() => setCancelId(a.id)}>
                              Cancel
                            </Button>
                          )}
                          {a.ticket_id && canOpenTickets && (
                            <button
                              type="button"
                              onClick={() => navigate(`/tickets/${a.ticket_id}`)}
                              className="flex items-center gap-1 text-blue-400 hover:text-blue-300 text-xs"
                            >
                              Ticket <ExternalLink className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </Td>
                    </Tr>
                  ))}
                </Tbody>
              </Table>
              {!query.isLoading && total === 0 && (
                <EmptyState
                  icon={PhoneForwarded}
                  title={filters.hasAny ? 'No callbacks match' : 'No callbacks yet'}
                  description={filters.hasAny ? 'Try changing or clearing the filters.' : 'Missed calls will appear here once the AI agent schedules a callback.'}
                />
              )}
              <Pagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} onPageSizeChange={setPageSize} />
            </>
          )}
        </Card>
      </div>

      <Modal open={cancelId !== null} onClose={() => setCancelId(null)} title="Cancel scheduled callback" size="sm">
        <div className="space-y-4">
          {cancelItem && (
            <p className="text-sm text-slate-300">
              Cancel attempt {cancelItem.attempt_number} to {cancelItem.customer_name}?
            </p>
          )}
          <p className="text-xs text-slate-400">
            The AI agent will not place this call. The missed call stays on record and can be followed up by a person.
          </p>
          <div className="flex gap-2 justify-end pt-1">
            <Button variant="ghost" onClick={() => setCancelId(null)} disabled={cancel.isPending}>Keep it</Button>
            <Button variant="danger" onClick={confirmCancel} loading={cancel.isPending}>Cancel callback</Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
