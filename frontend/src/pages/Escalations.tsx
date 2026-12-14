import { useState } from 'react'
import { AlertTriangle, Download } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { TopBar } from '@/components/layout/TopBar'
import { Card } from '@/components/ui/Card'
import { Table, Thead, Th, SortableTh, Tbody, Tr, Td } from '@/components/ui/Table'
import { Pagination } from '@/components/ui/Pagination'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { SkeletonRows } from '@/components/ui/Skeleton'
import { Modal } from '@/components/ui/Modal'
import { Input, Select } from '@/components/ui/Input'
import { useToast } from '@/components/ui/Toast'
import {
  useEscalations,
  useExport,
  useResolveEscalation,
  useReviewEscalation,
} from '@/lib/data/hooks'
import type { EscalationQuery } from '@/lib/data/types'
import { formatTimeAgo } from '@/lib/utils'
import { downloadCsv, csvFilename } from '@/lib/csv'
import { usePageState } from '@/lib/usePagination'
import { useSort, useUrlFilters } from '@/lib/listState'
import { useAuth } from '@/context/AuthContext'
import { canAccess } from '@/lib/permissions'

type SortKey = 'ticket' | 'level' | 'status' | 'manager' | 'created_at'

const COLUMNS = 7

const levelLabel: Record<number, { label: string; cls: string }> = {
  1: { label: 'Level 1', cls: 'bg-amber-900/50 text-amber-400 border border-amber-700/40' },
  2: { label: 'Level 2', cls: 'bg-orange-900/50 text-orange-400 border border-orange-700/40' },
  3: { label: 'Level 3', cls: 'bg-red-900/50 text-red-400 border border-red-700/40' },
}

const levelRecipient: Record<number, string> = {
  1: 'Assigned agent',
  2: 'Support manager',
  3: 'Senior support manager / operations head',
}

const statusVariant: Record<string, string> = {
  open:      'bg-red-900/50 text-red-400 border border-red-700/40',
  in_review: 'bg-amber-900/50 text-amber-400 border border-amber-700/40',
  resolved:  'bg-emerald-900/50 text-emerald-400 border border-emerald-700/40',
}

export function Escalations() {
  const navigate = useNavigate()
  const { success, info, error: showError } = useToast()
  const { user } = useAuth()
  const exporter = useExport()
  const canOpenTickets = canAccess(user?.role, '/tickets')

  const filters = useUrlFilters()
  const sort = useSort<SortKey>('created_at', 'desc', ['created_at', 'level'])
  const search = filters.get('q')
  const statusFilter = filters.get('status', 'all')
  const levelFilter = filters.get('level', 'all')
  const from = filters.get('from')
  const to = filters.get('to')

  const filterKey = [search, statusFilter, levelFilter, from, to, sort.key, sort.dir].join('|')
  const { page, setPage, pageSize, setPageSize } = usePageState(filterKey)

  const filterParams: Omit<EscalationQuery, 'page' | 'page_size'> = {
    q: search || undefined,
    status: statusFilter === 'all' ? undefined : statusFilter,
    level: levelFilter === 'all' ? undefined : levelFilter,
    from: from || undefined,
    to: to || undefined,
    sort: sort.key,
    order: sort.dir,
  }

  const query = useEscalations({ ...filterParams, page, page_size: pageSize })
  const activeQuery = useEscalations({ status: 'active', page: 1, page_size: 1 })
  const review = useReviewEscalation()
  const resolve = useResolveEscalation()

  const rows = query.data?.items ?? []
  const total = query.data?.total ?? 0
  const open = activeQuery.data?.total ?? 0

  const [reviewId, setReviewId] = useState<number | null>(null)
  const [resolveId, setResolveId] = useState<number | null>(null)
  const [resolveNote, setResolveNote] = useState('')
  const reviewItem = rows.find((e) => e.id === reviewId)
  const resolveItem = rows.find((e) => e.id === resolveId)

  async function confirmReview() {
    if (reviewId === null) return
    try {
      await review.mutateAsync(reviewId)
      setReviewId(null)
      info('Under Review', 'Escalation marked as in review.')
    } catch (e) {
      showError('Action failed', e instanceof Error ? e.message : undefined)
    }
  }

  async function confirmResolve() {
    if (resolveId === null) return
    try {
      await resolve.mutateAsync({ id: resolveId, note: resolveNote })
      setResolveId(null)
      setResolveNote('')
      success('Escalation Resolved', 'The note was saved and the audit log updated.')
    } catch (e) {
      showError('Action failed', e instanceof Error ? e.message : undefined)
    }
  }

  async function exportCsv() {
    try {
      const all = await exporter.escalations(filterParams)
      if (all.length === 0) {
        info('Nothing to export', 'No escalations match the current filters.')
        return
      }
      downloadCsv(
        csvFilename('escalations'),
        ['Ticket', 'Reason', 'Level', 'Status', 'Manager', 'Created', 'Resolved', 'Resolution Note'],
        all.map((e) => [
          e.ticket_number, e.reason, e.level, e.status,
          e.assigned_manager_name ?? '', e.created_at, e.resolved_at ?? '', e.resolution_note ?? '',
        ]),
      )
      success('Export Ready', `${all.length} escalation${all.length === 1 ? '' : 's'} exported.`)
    } catch (e) {
      showError('Export failed', e instanceof Error ? e.message : undefined)
    }
  }

  return (
    <div>
      <TopBar title="Escalations" subtitle="Cases requiring supervisor or specialist attention" />
      <div className="p-6 space-y-5">

        {open > 0 && (
          <div className="flex items-start gap-3 p-4 rounded-xl bg-red-950/40 border border-red-800/40">
            <AlertTriangle className="h-5 w-5 text-red-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-red-300">{open} active escalation{open > 1 ? 's' : ''}</p>
              <p className="text-xs text-red-500 mt-0.5">These require supervisor review and action.</p>
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2 text-xs text-slate-400">
          {[1, 2, 3].map((l) => (
            <span key={l} className="inline-flex items-center gap-2 rounded-lg border border-slate-800 px-3 py-1.5">
              <span className={`inline-flex px-2 py-0.5 rounded font-medium ${levelLabel[l].cls}`}>{levelLabel[l].label}</span>
              {levelRecipient[l]}
            </span>
          ))}
        </div>

        <div className="flex gap-3 flex-wrap items-end">
          <Input
            className="flex-1 min-w-48"
            placeholder="Search by ticket, reason, or manager…"
            value={search}
            onChange={(e) => filters.set('q', e.target.value)}
          />
          <Select aria-label="Filter by status" value={statusFilter} onChange={(e) => filters.set('status', e.target.value)}>
            <option value="all">All statuses</option>
            <option value="active">Active (open or in review)</option>
            <option value="open">Open</option>
            <option value="in_review">In review</option>
            <option value="resolved">Resolved</option>
          </Select>
          <Select aria-label="Filter by level" value={levelFilter} onChange={(e) => filters.set('level', e.target.value)}>
            <option value="all">All levels</option>
            <option value="1">Level 1</option>
            <option value="2">Level 2</option>
            <option value="3">Level 3</option>
          </Select>
          <Input label="From" type="date" value={from} max={to || undefined} onChange={(e) => filters.set('from', e.target.value)} />
          <Input label="To" type="date" value={to} min={from || undefined} onChange={(e) => filters.set('to', e.target.value)} />
        </div>

        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>{total} escalation{total === 1 ? '' : 's'}</span>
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
                    <Th>Reason</Th>
                    <SortableTh {...sort.props('level')}>Level</SortableTh>
                    <SortableTh {...sort.props('status')}>Status</SortableTh>
                    <SortableTh {...sort.props('manager')}>Manager</SortableTh>
                    <SortableTh {...sort.props('created_at')}>Age</SortableTh>
                    <Th>Actions</Th>
                  </tr>
                </Thead>
                <Tbody>
                  {query.isLoading && <SkeletonRows columns={COLUMNS} />}
                  {rows.map((e) => (
                    <Tr key={e.id}>
                      <Td>
                        {canOpenTickets ? (
                          <button
                            type="button"
                            onClick={() => navigate(`/tickets/${e.ticket_id}`)}
                            className="font-mono text-xs text-blue-400 hover:text-blue-300 transition-colors"
                          >
                            {e.ticket_number}
                          </button>
                        ) : (
                          <span className="font-mono text-xs text-slate-300">{e.ticket_number}</span>
                        )}
                        {e.commitment_id && (
                          <p className="text-xs text-slate-500">Commitment #{e.commitment_id}</p>
                        )}
                      </Td>
                      <Td>
                        <p className="text-slate-300 max-w-56 text-sm">{e.reason}</p>
                        {e.resolution_note && (
                          <p className="text-xs text-slate-500 mt-1 max-w-56">Resolution: {e.resolution_note}</p>
                        )}
                        {e.unassigned_critical && (
                          <span className="inline-flex mt-1 px-2 py-0.5 rounded text-xs font-bold bg-red-700/60 text-red-200 border border-red-500/60">
                            UNASSIGNED_CRITICAL
                          </span>
                        )}
                      </Td>
                      <Td>
                        <span
                          title={`Notifies: ${levelRecipient[e.level]}`}
                          className={`inline-flex px-2 py-0.5 rounded text-xs font-medium ${levelLabel[e.level].cls}`}
                        >
                          {levelLabel[e.level].label}
                        </span>
                      </Td>
                      <Td>
                        <span className={`inline-flex px-2 py-0.5 rounded text-xs font-medium capitalize ${statusVariant[e.status]}`}>
                          {e.status.replace('_', ' ')}
                        </span>
                      </Td>
                      <Td><p className="text-slate-300">{e.assigned_manager_name ?? '—'}</p></Td>
                      <Td><span className="text-xs text-slate-400">{formatTimeAgo(e.created_at)}</span></Td>
                      <Td>
                        <div className="flex gap-2">
                          {e.status === 'open' && (
                            <Button requires="escalation.update" size="sm" variant="secondary" onClick={() => setReviewId(e.id)}>Review</Button>
                          )}
                          {e.status !== 'resolved' && (
                            <Button requires="escalation.update" size="sm" variant="primary" onClick={() => { setResolveId(e.id); setResolveNote('') }}>Resolve</Button>
                          )}
                        </div>
                      </Td>
                    </Tr>
                  ))}
                </Tbody>
              </Table>
              {!query.isLoading && total === 0 && (
                <EmptyState
                  icon={AlertTriangle}
                  title={filters.hasAny ? 'No escalations match' : 'No escalations'}
                  description={filters.hasAny ? 'Try changing or clearing the filters.' : 'All cases are within normal operating bounds.'}
                />
              )}
              <Pagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} onPageSizeChange={setPageSize} />
            </>
          )}
        </Card>
      </div>

      {/* Review modal */}
      <Modal open={reviewId !== null} onClose={() => setReviewId(null)} title="Mark Under Review" size="sm">
        <div className="space-y-4">
          {reviewItem && <p className="text-sm text-slate-300">{reviewItem.reason}</p>}
          <p className="text-xs text-slate-400">This confirms you are actively reviewing the escalation. Status will change to "In Review".</p>
          <div className="flex gap-2 justify-end pt-1">
            <Button variant="ghost" onClick={() => setReviewId(null)} disabled={review.isPending}>Cancel</Button>
            <Button variant="primary" onClick={confirmReview} loading={review.isPending}>Confirm Review</Button>
          </div>
        </div>
      </Modal>

      {/* Resolve modal */}
      <Modal open={resolveId !== null} onClose={() => setResolveId(null)} title="Resolve Escalation" size="sm">
        <div className="space-y-4">
          {resolveItem && <p className="text-sm text-slate-300">{resolveItem.reason}</p>}
          <Input
            label="Resolution notes (optional)"
            placeholder="Describe how this was resolved…"
            value={resolveNote}
            onChange={(e) => setResolveNote(e.target.value)}
          />
          <p className="text-xs text-slate-500">Resolving an escalation does not close the ticket.</p>
          <div className="flex gap-2 justify-end pt-1">
            <Button variant="ghost" onClick={() => setResolveId(null)} disabled={resolve.isPending}>Cancel</Button>
            <Button variant="primary" onClick={confirmResolve} loading={resolve.isPending}>Mark Resolved</Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
