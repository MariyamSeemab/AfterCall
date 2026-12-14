import { useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { TopBar } from '@/components/layout/TopBar'
import { Card } from '@/components/ui/Card'
import { Table, Thead, Th, Tbody, Tr, Td } from '@/components/ui/Table'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import { useToast } from '@/components/ui/Toast'
import { mockEscalations } from '@/lib/mockData'
import { formatTimeAgo } from '@/lib/utils'
import type { Escalation } from '@/types'

const levelLabel: Record<number, { label: string; cls: string }> = {
  1: { label: 'Level 1', cls: 'bg-amber-900/50 text-amber-400 border border-amber-700/40' },
  2: { label: 'Level 2', cls: 'bg-orange-900/50 text-orange-400 border border-orange-700/40' },
  3: { label: 'Level 3', cls: 'bg-red-900/50 text-red-400 border border-red-700/40' },
}

const statusVariant: Record<string, string> = {
  open:      'bg-red-900/50 text-red-400 border border-red-700/40',
  in_review: 'bg-amber-900/50 text-amber-400 border border-amber-700/40',
  resolved:  'bg-emerald-900/50 text-emerald-400 border border-emerald-700/40',
}

export function Escalations() {
  const navigate = useNavigate()
  const { success, info } = useToast()
  const [items, setItems] = useState<Escalation[]>(mockEscalations)
  const [reviewId, setReviewId] = useState<number | null>(null)
  const [resolveId, setResolveId] = useState<number | null>(null)
  const [resolveNote, setResolveNote] = useState('')

  const open = items.filter((e) => e.status !== 'resolved').length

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

        <Card>
          <Table>
            <Thead>
              <tr>
                <Th>Ticket</Th>
                <Th>Reason</Th>
                <Th>Level</Th>
                <Th>Status</Th>
                <Th>Manager</Th>
                <Th>Age</Th>
                <Th>Actions</Th>
              </tr>
            </Thead>
            <Tbody>
              {items.map((e) => (
                <Tr key={e.id}>
                  <Td>
                    <button
                      onClick={() => navigate(`/tickets/${e.ticket_id}`)}
                      className="font-mono text-xs text-blue-400 hover:text-blue-300 transition-colors"
                    >
                      {e.ticket_number}
                    </button>
                    {e.commitment_id && (
                      <p className="text-xs text-slate-500">Commitment #{e.commitment_id}</p>
                    )}
                  </Td>
                  <Td><p className="text-slate-300 max-w-56 text-sm">{e.reason}</p></Td>
                  <Td>
                    <span className={`inline-flex px-2 py-0.5 rounded text-xs font-medium ${levelLabel[e.level].cls}`}>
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
                        <Button size="sm" variant="secondary" onClick={() => setReviewId(e.id)}>Review</Button>
                      )}
                      {e.status !== 'resolved' && (
                        <Button size="sm" variant="primary" onClick={() => { setResolveId(e.id); setResolveNote('') }}>Resolve</Button>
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
