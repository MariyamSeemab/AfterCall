import { useMemo, useState } from 'react'
import { AlertTriangle, Download } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { TopBar } from '@/components/layout/TopBar'
import { Card } from '@/components/ui/Card'
import { Table, Thead, Th, SortableTh, Tbody, Tr, Td } from '@/components/ui/Table'
import { Pagination } from '@/components/ui/Pagination'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Modal } from '@/components/ui/Modal'
import { Input, Select } from '@/components/ui/Input'
import { useToast } from '@/components/ui/Toast'
import { mockEscalations } from '@/lib/mockData'
import { formatTimeAgo } from '@/lib/utils'
import { downloadCsv, csvFilename } from '@/lib/csv'
import { usePagination } from '@/lib/usePagination'
import { useUrlFilters, useSort, inDateRange } from '@/lib/listState'
import { useAuth } from '@/context/AuthContext'
import { canAccess } from '@/lib/permissions'
import type { Escalation } from '@/types'

type SortKey = 'ticket' | 'level' | 'status' | 'manager' | 'created_at'

const STATUS_RANK: Record<Escalation['status'], number> = { open: 0, in_review: 1, resolved: 2 }

function compare(a: Escalation, b: Escalation, key: SortKey): number {
  switch (key) {
    case 'ticket':     return a.ticket_number.localeCompare(b.ticket_number, undefined, { numeric: true })
    case 'level':      return a.level - b.level
    case 'status':     return STATUS_RANK[a.status] - STATUS_RANK[b.status]
    case 'manager':    return (a.assigned_manager_name ?? '').localeCompare(b.assigned_manager_name ?? '')
    case 'created_at': return new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  }
}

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
  const { success, info } = useToast()
  const { user } = useAuth()
  const canOpenTickets = canAccess(user?.role, '/tickets')
  const filters = useUrlFilters()
  const sort = useSort<SortKey>('created_at', 'desc', ['created_at', 'level'])
  const search = filters.get('q')
  const statusFilter = filters.get('status', 'all')
  const levelFilter = filters.get('level', 'all')
  const from = filters.get('from')
  const to = filters.get('to')
  const [items, setItems] = useState<Escalation[]>(mockEscalations)
  const [reviewId, setReviewId] = useState<number | null>(null)
  const [resolveId, setResolveId] = useState<number | null>(null)
  const [resolveNote, setResolveNote] = useState('')

  const open = items.filter((e) => e.status !== 'resolved').length

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const rows = items.filter(
      (e) =>
        (!q ||
          e.ticket_number.toLowerCase().includes(q) ||
          e.reason.toLowerCase().includes(q) ||
          (e.assigned_manager_name ?? '').toLowerCase().includes(q)) &&
        (statusFilter === 'all' || e.status === statusFilter) &&
        (levelFilter === 'all' || String(e.level) === levelFilter) &&
        inDateRange(e.created_at, from, to),
    )
    const dir = sort.dir === 'asc' ? 1 : -1
    return [...rows].sort((a, b) => compare(a, b, sort.key) * dir)
  }, [items, search, statusFilter, levelFilter, from, to, sort.key, sort.dir])

  const resetKey = [search, statusFilter, levelFilter, from, to, sort.key, sort.dir].join('|')
  const { page, setPage, pageSize, setPageSize, totalPages, pageItems, total } = usePagination(filtered, resetKey)

  function exportCsv() {
    if (filtered.length === 0) {
      info('Nothing to export', 'No escalations match the current filters.')
      return
    }
    downloadCsv(
      csvFilename('escalations'),
      ['Ticket', 'Reason', 'Level', 'Status', 'Manager', 'Created', 'Resolved'],
      filtered.map((e) => [
        e.ticket_number, e.reason, e.level, e.status,
        e.assigned_manager_name ?? '', e.created_at, e.resolved_at ?? '',
      ]),
    )
    success('Export Ready', `${filtered.length} escalation${filtered.length === 1 ? '' : 's'} exported.`)
  }

  function markInReview(id: number) {
    setItems((prev) => prev.map((e) => e.id === id ? { ...e, status: 'in_review' } : e))
    setReviewId(null)
    info('Under Review', 'Escalation marked as in review.')
  }

  function markResolved() {
    if (!resolveId) return
    setItems((prev) => prev.map((e) =>
      e.id === resolveId ? { ...e, status: 'resolved', resolved_at: new Date().toISOString() } : e
    ))
    setResolveId(null); setResolveNote('')
    success('Escalation Resolved', 'Recorded and audit log updated.')
  }

  const reviewItem  = items.find((e) => e.id === reviewId)
  const resolveItem = items.find((e) => e.id === resolveId)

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
          <Select value={statusFilter} onChange={(e) => filters.set('status', e.target.value)}>
            <option value="all">All statuses</option>
            <option value="open">Open</option>
            <option value="in_review">In review</option>
            <option value="resolved">Resolved</option>
          </Select>
          <Select value={levelFilter} onChange={(e) => filters.set('level', e.target.value)}>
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
              {pageItems.map((e) => (
                <Tr key={e.id}>
                  <Td>
                    {canOpenTickets ? (
                      <button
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
          {items.length === 0 && (
            <EmptyState icon={AlertTriangle} title="No escalations" description="All cases are within normal operating bounds." />
          )}
        </Card>
      </div>

      {/* Review modal */}
      <Modal open={reviewId !== null} onClose={() => setReviewId(null)} title="Mark Under Review" size="sm">
        <div className="space-y-4">
          {reviewItem && <p className="text-sm text-slate-300">{reviewItem.reason}</p>}
          <p className="text-xs text-slate-400">This confirms you are actively reviewing the escalation. Status will change to "In Review".</p>
          <div className="flex gap-2 justify-end pt-1">
            <Button variant="ghost" onClick={() => setReviewId(null)}>Cancel</Button>
            <Button variant="primary" onClick={() => reviewId && markInReview(reviewId)}>Confirm Review</Button>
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
          <div className="flex gap-2 justify-end pt-1">
            <Button variant="ghost" onClick={() => setResolveId(null)}>Cancel</Button>
            <Button variant="primary" onClick={markResolved}>Mark Resolved</Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
