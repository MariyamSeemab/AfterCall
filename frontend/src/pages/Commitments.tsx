import { useState } from 'react'
import { Clock, AlertTriangle, Download } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { TopBar } from '@/components/layout/TopBar'
import { Card } from '@/components/ui/Card'
import { CommitmentStatusBadge } from '@/components/ui/Badge'
import { Table, Thead, Th, SortableTh, Tbody, Tr, Td } from '@/components/ui/Table'
import { Input, Select } from '@/components/ui/Input'
import { Pagination } from '@/components/ui/Pagination'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { SkeletonRows } from '@/components/ui/Skeleton'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import {
  useCommitments,
  useCompleteCommitment,
  useEscalateCommitment,
  useExport,
} from '@/lib/data/hooks'
import type { CommitmentQuery } from '@/lib/data/types'
import { useSort, useUrlFilters } from '@/lib/listState'
import { usePageState } from '@/lib/usePagination'
import { formatDateTime, isOverdue, minutesUntil } from '@/lib/utils'
import { downloadCsv, csvFilename } from '@/lib/csv'

type SortKey = 'ticket' | 'owner' | 'type' | 'due_at' | 'status'

const COMMITMENT_TYPES = ['callback', 'status_update', 'technician_visit', 'document_delivery', 'other']
const COLUMNS = 7

export function Commitments() {
  const navigate = useNavigate()
  const { success, warning, info, error: showError } = useToast()
  const exporter = useExport()

  const filters = useUrlFilters()
  const sort = useSort<SortKey>('due_at', 'asc')
  const search = filters.get('q')
  const statusFilter = filters.get('status', 'all')
  const typeFilter = filters.get('type', 'all')
  const from = filters.get('from')
  const to = filters.get('to')

  const filterKey = [search, statusFilter, typeFilter, from, to, sort.key, sort.dir].join('|')
  const { page, setPage, pageSize, setPageSize } = usePageState(filterKey)

  const filterParams: Omit<CommitmentQuery, 'page' | 'page_size'> = {
    q: search || undefined,
    status: statusFilter === 'all' ? undefined : statusFilter,
    type: typeFilter === 'all' ? undefined : typeFilter,
    from: from || undefined,
    to: to || undefined,
    sort: sort.key,
    order: sort.dir,
  }

  const query = useCommitments({ ...filterParams, page, page_size: pageSize })
  // Only the count is needed for the banner, so ask for one row.
  const overdueQuery = useCommitments({ status: 'overdue', page: 1, page_size: 1 })
  const complete = useCompleteCommitment()
  const escalate = useEscalateCommitment()

  const rows = query.data?.items ?? []
  const total = query.data?.total ?? 0
  const overdue = overdueQuery.data?.total ?? 0

  const [confirmId, setConfirmId] = useState<number | null>(null)
  const [confirmAction, setConfirmAction] = useState<'complete' | 'escalate'>('complete')
  const confirmItem = rows.find((c) => c.id === confirmId)
  const busy = complete.isPending || escalate.isPending

  function openConfirm(id: number, action: 'complete' | 'escalate') {
    setConfirmId(id)
    setConfirmAction(action)
  }

  async function applyAction() {
    if (confirmId === null) return
    try {
      if (confirmAction === 'complete') {
        await complete.mutateAsync(confirmId)
        success('Commitment Completed', 'Marked as done and recorded.')
      } else {
        await escalate.mutateAsync(confirmId)
        warning('Commitment Escalated', 'A level 2 escalation was created for the support manager.')
      }
      setConfirmId(null)
    } catch (e) {
      showError('Action failed', e instanceof Error ? e.message : undefined)
    }
  }

  async function exportCsv() {
    try {
      const all = await exporter.commitments(filterParams)
      if (all.length === 0) {
        info('Nothing to export', 'No commitments match the current filters.')
        return
      }
      downloadCsv(
        csvFilename('commitments'),
        ['Ticket', 'Commitment', 'Owner', 'Type', 'Due', 'Status', 'Completed At'],
        all.map((c) => [
          c.ticket_number, c.description, c.owner_name ?? '', c.commitment_type,
          c.due_at, c.status, c.completed_at ?? '',
        ]),
      )
      success('Export Ready', `${all.length} commitment${all.length === 1 ? '' : 's'} exported.`)
    } catch (e) {
      showError('Export failed', e instanceof Error ? e.message : undefined)
    }
  }

  return (
    <div>
      <TopBar title="Commitments" subtitle="All promises made to customers — tracked to completion" />
      <div className="p-6 space-y-5">

        {overdue > 0 && (
          <div className="flex items-center gap-3 p-4 rounded-xl bg-red-950/40 border border-red-800/40">
            <AlertTriangle className="h-5 w-5 text-red-400 shrink-0" />
            <div>
              <p className="text-sm font-medium text-red-300">
                {overdue} overdue commitment{overdue > 1 ? 's' : ''} require attention
              </p>
              <p className="text-xs text-red-500 mt-0.5">
                These have passed their due time without being marked complete.
              </p>
            </div>
          </div>
        )}

        <div className="flex gap-3 flex-wrap items-end">
          <Input
            className="flex-1 min-w-48"
            placeholder="Search by ticket, commitment, or owner…"
            value={search}
            onChange={(e) => filters.set('q', e.target.value)}
          />
          <Select aria-label="Filter by status" value={statusFilter} onChange={(e) => filters.set('status', e.target.value)}>
            <option value="all">All statuses</option>
            <option value="attention">Needs attention (not done)</option>
            <option value="pending">Pending</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
            <option value="overdue">Overdue</option>
            <option value="escalated">Escalated</option>
            <option value="cancelled">Cancelled</option>
          </Select>
          <Select aria-label="Filter by type" value={typeFilter} onChange={(e) => filters.set('type', e.target.value)}>
            <option value="all">All types</option>
            {COMMITMENT_TYPES.map((t) => (
              <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
            ))}
          </Select>
          <Input label="Due from" type="date" value={from} max={to || undefined} onChange={(e) => filters.set('from', e.target.value)} />
          <Input label="Due to" type="date" value={to} min={from || undefined} onChange={(e) => filters.set('to', e.target.value)} />
        </div>

        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>{total} commitment{total === 1 ? '' : 's'}</span>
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
                    <SortableTh {...sort.props('ticket')}>Ticket</SortableTh>
                    <Th>Commitment</Th>
                    <SortableTh {...sort.props('owner')}>Owner</SortableTh>
                    <SortableTh {...sort.props('type')}>Type</SortableTh>
                    <SortableTh {...sort.props('due_at')}>Due</SortableTh>
                    <SortableTh {...sort.props('status')}>Status</SortableTh>
                    <Th>Actions</Th>
                  </tr>
                </Thead>
                <Tbody>
                  {query.isLoading && <SkeletonRows columns={COLUMNS} />}
                  {rows.map((c) => {
                    const mins = minutesUntil(c.due_at)
                    const approaching = mins > 0 && mins <= 30
                    return (
                      <Tr key={c.id}>
                        <Td>
                          <button
                            type="button"
                            onClick={() => navigate(`/tickets/${c.ticket_id}`)}
                            className="font-mono text-xs text-blue-400 hover:text-blue-300 transition-colors"
                          >
                            {c.ticket_number}
                          </button>
                        </Td>
                        <Td><p className="text-slate-200 max-w-64 text-sm">{c.description}</p></Td>
                        <Td><p className="text-slate-300">{c.owner_name ?? '—'}</p></Td>
                        <Td>
                          <span className="text-xs text-slate-400 capitalize">{c.commitment_type.replace(/_/g, ' ')}</span>
                        </Td>
                        <Td>
                          <div>
                            <p className={`text-xs font-medium ${isOverdue(c.due_at) ? 'text-red-400' : approaching ? 'text-amber-400' : 'text-slate-300'}`}>
                              {formatDateTime(c.due_at)}
                            </p>
                            {isOverdue(c.due_at) && c.status !== 'completed' && c.status !== 'cancelled' && (
                              <p className="text-xs text-red-500 flex items-center gap-0.5">
                                <Clock className="h-3 w-3" />{Math.abs(mins)} min overdue
                              </p>
                            )}
                            {approaching && <p className="text-xs text-amber-500">Due in {mins} min</p>}
                          </div>
                        </Td>
                        <Td><CommitmentStatusBadge status={c.status} /></Td>
                        <Td>
                          <div className="flex gap-2">
                            {(c.status === 'pending' || c.status === 'in_progress' || c.status === 'overdue') && (
                              <Button requires="commitment.update" size="sm" variant="secondary" onClick={() => openConfirm(c.id, 'complete')}>
                                Complete
                              </Button>
                            )}
                            {c.status === 'overdue' && (
                              <Button requires="commitment.update" size="sm" variant="danger" onClick={() => openConfirm(c.id, 'escalate')}>
                                Escalate
                              </Button>
                            )}
                          </div>
                        </Td>
                      </Tr>
                    )
                  })}
                </Tbody>
              </Table>
              {!query.isLoading && total === 0 && (
                <EmptyState icon={Clock} title="No commitments match" description="Try changing or clearing the filters." />
              )}
              <Pagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} onPageSizeChange={setPageSize} />
            </>
          )}
        </Card>
      </div>

      {/* Confirm action modal */}
      <Modal
        open={confirmId !== null}
        onClose={() => setConfirmId(null)}
        title={confirmAction === 'complete' ? 'Mark Commitment Complete' : 'Escalate Commitment'}
        size="sm"
      >
        <div className="space-y-4">
          {confirmItem && (
            <p className="text-sm text-slate-300">{confirmItem.description}</p>
          )}
          {confirmAction === 'escalate' && (
            <p className="text-xs text-amber-400 bg-amber-950/40 border border-amber-800/40 rounded-lg px-3 py-2">
              The support manager will be notified of this overdue commitment.
            </p>
          )}
          <div className="flex gap-2 justify-end pt-1">
            <Button variant="ghost" onClick={() => setConfirmId(null)} disabled={busy}>Cancel</Button>
            <Button variant={confirmAction === 'escalate' ? 'danger' : 'primary'} onClick={applyAction} loading={busy}>
              {confirmAction === 'complete' ? 'Mark Complete' : 'Escalate'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
