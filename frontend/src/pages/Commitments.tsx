import { useState } from 'react'
import { Clock, AlertTriangle } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { TopBar } from '@/components/layout/TopBar'
import { Card } from '@/components/ui/Card'
import { CommitmentStatusBadge } from '@/components/ui/Badge'
import { Table, Thead, Th, Tbody, Tr, Td } from '@/components/ui/Table'
import { Select } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { mockCommitments } from '@/lib/mockData'
import { formatDateTime, isOverdue, minutesUntil } from '@/lib/utils'
import type { Commitment, CommitmentStatus } from '@/types'

export function Commitments() {
  const navigate = useNavigate()
  const { success, warning } = useToast()
  const [statusFilter, setStatusFilter] = useState<CommitmentStatus | 'all'>('all')
  const [items, setItems] = useState<Commitment[]>(mockCommitments)
  const [confirmId, setConfirmId] = useState<number | null>(null)
  const [confirmAction, setConfirmAction] = useState<'complete' | 'escalate'>('complete')

  const filtered = items.filter((c) => statusFilter === 'all' || c.status === statusFilter)
  const overdue = items.filter((c) => c.status === 'overdue').length

  function openConfirm(id: number, action: 'complete' | 'escalate') {
    setConfirmId(id); setConfirmAction(action)
  }

  function applyAction() {
    if (confirmId === null) return
    if (confirmAction === 'complete') {
      setItems((prev) => prev.map((c) =>
        c.id === confirmId ? { ...c, status: 'completed' as CommitmentStatus, completed_at: new Date().toISOString() } : c
      ))
      success('Commitment Completed', 'Marked as done and recorded.')
    } else {
      setItems((prev) => prev.map((c) =>
        c.id === confirmId ? { ...c, status: 'escalated' as CommitmentStatus } : c
      ))
      warning('Commitment Escalated', 'Manager has been notified.')
    }
    setConfirmId(null)
  }

  const confirmItem = items.find((c) => c.id === confirmId)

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

        <div>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as CommitmentStatus | 'all')}>
            <option value="all">All statuses</option>
            <option value="pending">Pending</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
            <option value="overdue">Overdue</option>
            <option value="escalated">Escalated</option>
            <option value="cancelled">Cancelled</option>
          </Select>
        </div>

        <Card>
          <Table>
            <Thead>
              <tr>
                <Th>Ticket</Th>
                <Th>Commitment</Th>
                <Th>Owner</Th>
                <Th>Type</Th>
                <Th>Due</Th>
                <Th>Status</Th>
                <Th>Actions</Th>
              </tr>
            </Thead>
            <Tbody>
              {filtered.map((c) => {
                const mins = minutesUntil(c.due_at)
                const approaching = mins > 0 && mins <= 30
                return (
                  <Tr key={c.id}>
                    <Td>
                      <button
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
                          <Button size="sm" variant="secondary" onClick={() => openConfirm(c.id, 'complete')}>
                            Complete
                          </Button>
                        )}
                        {c.status === 'overdue' && (
                          <Button size="sm" variant="danger" onClick={() => openConfirm(c.id, 'escalate')}>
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
          {filtered.length === 0 && (
            <EmptyState icon={Clock} title="No commitments match" description="Try changing the status filter." />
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
              Manager Rajan Iyer will be notified of this overdue commitment.
            </p>
          )}
          <div className="flex gap-2 justify-end pt-1">
            <Button variant="ghost" onClick={() => setConfirmId(null)}>Cancel</Button>
            <Button variant={confirmAction === 'escalate' ? 'danger' : 'primary'} onClick={applyAction}>
              {confirmAction === 'complete' ? 'Mark Complete' : 'Escalate'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
