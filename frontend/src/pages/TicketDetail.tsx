import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  ArrowLeft, User, Clock, MessageSquare,
  CheckCircle2, AlertTriangle, Phone, Plus,
} from 'lucide-react'
import { TopBar } from '@/components/layout/TopBar'
import { Card, CardHeader, CardTitle, CardBody } from '@/components/ui/Card'
import { TicketStatusBadge, PriorityBadge, CommitmentStatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { Select, Input } from '@/components/ui/Input'
import { useToast } from '@/components/ui/Toast'
import { useAuth } from '@/context/AuthContext'
import { canViewTicket } from '@/lib/permissions'
import { mockTickets, mockCommitments, mockAuditLog, mockEmployees } from '@/lib/mockData'
import { formatDateTime, formatTimeAgo, maskPhone } from '@/lib/utils'
import type { TicketStatus, Commitment, CommitmentType } from '@/types'

const STATUS_TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  new:                                        ['assigned', 'cancelled' as TicketStatus],
  assigned:                                   ['in_progress', 'reassignment_required' as TicketStatus],
  in_progress:                                ['waiting_for_customer', 'resolved_pending_customer_confirmation', 'escalated'],
  waiting_for_customer:                       ['in_progress', 'escalated'],
  escalated:                                  ['in_progress', 'resolved_pending_customer_confirmation'],
  // 'customer_confirmed' is deliberately absent: only the customer's explicit reply can set it,
  // recorded by the backend with a timestamp and message reference. Employees cannot do it by hand.
  resolved_pending_customer_confirmation:     ['reopened'],
  customer_confirmed:                         ['closed'],
  reopened:                                   ['in_progress', 'escalated'],
  closed:                                     [],
  closed_unconfirmed:                         ['reopened'],
}

const STATUS_LABEL: Record<string, string> = {
  assigned: 'Assigned', in_progress: 'In Progress', waiting_for_customer: 'Waiting for Customer',
  escalated: 'Escalated', resolved_pending_customer_confirmation: 'Mark Resolved (Pending Confirmation)',
  customer_confirmed: 'Customer Confirmed', reopened: 'Reopen', closed: 'Close',
  cancelled: 'Cancel', reassignment_required: 'Flag for Reassignment',
}

export function TicketDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { success, warning, info } = useToast()

  const { user } = useAuth()
  const foundTicket = mockTickets.find((t) => t.id === Number(id))
  // An agent opening someone else's ticket gets the same "not found" view as a missing ticket.
  const baseTicket = foundTicket && canViewTicket(user, foundTicket) ? foundTicket : undefined

  // Local mutable state for demo
  const [status, setStatus]           = useState<TicketStatus>(baseTicket?.status ?? 'new')
  const [assigneeId, setAssigneeId]   = useState<number | null>(baseTicket?.assigned_to?.id ?? null)
  const [commitments, setCommitments] = useState<Commitment[]>(
    mockCommitments.filter((c) => c.ticket_id === Number(id))
  )
  const [activity, setActivity]       = useState(
    mockAuditLog.filter((a) => a.entity_id === Number(id) && a.entity_type === 'ticket')
  )

  // Modal state
  const [statusModalOpen,     setStatusModalOpen]     = useState(false)
  const [reassignModalOpen,   setReassignModalOpen]   = useState(false)
  const [commitmentModalOpen, setCommitmentModalOpen] = useState(false)
  const [callModalOpen,       setCallModalOpen]       = useState(false)
  const [pendingStatus,       setPendingStatus]       = useState<TicketStatus | ''>('')
  const [pendingAssignee,     setPendingAssignee]     = useState<string>('')

  // New commitment form state
  const [newCommitType, setNewCommitType] = useState<CommitmentType>('callback')
  const [newCommitDesc, setNewCommitDesc] = useState('')
  const [newCommitOwner, setNewCommitOwner] = useState('')
  const [newCommitDue,  setNewCommitDue]  = useState('')

  if (!baseTicket) {
    return (
      <div className="p-6">
        <p className="text-slate-400">Ticket not found.</p>
        <Button variant="ghost" onClick={() => navigate('/tickets')} className="mt-3">
          <ArrowLeft className="h-4 w-4" /> Back to tickets
        </Button>
      </div>
    )
  }

  // After the guard baseTicket is definitely defined; alias for use inside callbacks
  const definedTicket = baseTicket
  const ticket = { ...baseTicket, status }
  const assignee = mockEmployees.find((e) => e.id === assigneeId) ?? baseTicket.assigned_to

  function addActivity(action: string, actorName = 'Manager') {
    setActivity((prev) => [
      ...prev,
      {
        id: Date.now(), business_id: 1,
        actor_type: 'user', actor_id: 4, actor_name: actorName,
        action, entity_type: 'ticket', entity_id: definedTicket.id,
        metadata: {}, created_at: new Date().toISOString(),
      },
    ])
  }

  function applyStatus() {
    if (!pendingStatus) return
    setStatus(pendingStatus)
    addActivity(`status_changed_to_${pendingStatus}`)
    setStatusModalOpen(false)
    if (pendingStatus === 'resolved_pending_customer_confirmation') {
      success('Marked as Resolved', 'SMS confirmation request will be sent to the customer.')
    } else if (pendingStatus === 'escalated') {
      warning('Ticket Escalated', 'Supervisor has been notified.')
    } else {
      info('Status Updated', `Ticket moved to "${STATUS_LABEL[pendingStatus] ?? pendingStatus}".`)
    }
  }

  function applyReassign() {
    const empId = Number(pendingAssignee)
    if (!empId) return
    setAssigneeId(empId)
    const emp = mockEmployees.find((e) => e.id === empId)
    addActivity(`ticket_reassigned_to_${emp?.name ?? empId}`)
    setReassignModalOpen(false)
    success('Ticket Reassigned', `Assigned to ${emp?.name}.`)
  }

  function completeCommitment(cid: number) {
    setCommitments((prev) =>
      prev.map((c) => c.id === cid ? { ...c, status: 'completed', completed_at: new Date().toISOString() } : c)
    )
    addActivity('commitment_completed')
    success('Commitment Completed', 'Marked as done and recorded in audit log.')
  }

  function addCommitment() {
    if (!newCommitDesc.trim() || !newCommitDue) return
    const ownerId = Number(newCommitOwner) || null
    const owner = ownerId ? mockEmployees.find((e) => e.id === ownerId) : null
    const newC: Commitment = {
      id: Date.now(), business_id: 1, ticket_id: definedTicket.id,
      ticket_number: definedTicket.ticket_number,
      owner_user_id: ownerId, owner_name: owner?.name ?? null,
      commitment_type: newCommitType,
      description: newCommitDesc,
      promised_at: new Date().toISOString(),
      due_at: new Date(newCommitDue).toISOString(),
      status: 'pending', completed_at: null, completion_note: null,
    }
    setCommitments((prev) => [...prev, newC])
    addActivity('commitment_created')
    setCommitmentModalOpen(false)
    setNewCommitDesc(''); setNewCommitDue(''); setNewCommitOwner('')
    success('Commitment Added', `Due ${new Date(newCommitDue).toLocaleString()}`)
  }

  const transitions = STATUS_TRANSITIONS[status] ?? []

  return (
    <div>
      <TopBar title={`Ticket ${ticket.ticket_number}`} subtitle={ticket.summary} />
      <div className="p-6 space-y-5">

        <Button variant="ghost" size="sm" onClick={() => navigate('/tickets')}>
          <ArrowLeft className="h-4 w-4" /> All tickets
        </Button>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

          {/* ── Main column ── */}
          <div className="lg:col-span-2 space-y-5">

            {/* Header card */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="font-mono text-blue-400 text-lg font-bold">{ticket.ticket_number}</span>
                  <TicketStatusBadge status={status} />
                  <PriorityBadge priority={ticket.priority} />
                </div>
                <div className="flex gap-2 flex-wrap">
                  <Button requires="ticket.reassign" size="sm" variant="secondary" onClick={() => { setPendingAssignee(String(assigneeId ?? '')); setReassignModalOpen(true) }}>
                    Reassign
                  </Button>
                  <Button
                    requires="ticket.update" size="sm" variant="primary"
                    disabled={transitions.length === 0}
                    onClick={() => { setPendingStatus(transitions[0]); setStatusModalOpen(true) }}
                  >
                    Update Status
                  </Button>
                </div>
              </CardHeader>
              <CardBody className="space-y-4">
                <div>
                  <p className="text-xs text-slate-500 uppercase tracking-wide font-medium">Summary</p>
                  <p className="mt-1 text-slate-200">{ticket.summary}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 uppercase tracking-wide font-medium">Description</p>
                  <p className="mt-1 text-slate-300 text-sm leading-relaxed">{ticket.description}</p>
                </div>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-xs text-slate-500">Category</p>
                    <p className="text-slate-200">{ticket.category}{ticket.subcategory && ` / ${ticket.subcategory}`}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Created</p>
                    <p className="text-slate-200">{formatDateTime(ticket.created_at)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Last Updated</p>
                    <p className="text-slate-200">{formatTimeAgo(ticket.updated_at)}</p>
                  </div>
                </div>
              </CardBody>
            </Card>

            {/* Pending confirmation notice */}
            {status === 'resolved_pending_customer_confirmation' && (
              <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-950/40 border border-amber-800/40">
                <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-amber-300">Awaiting Customer Confirmation</p>
                  <p className="text-xs text-amber-500 mt-1">
                    Confirmation request sent. Only the customer's explicit YES can confirm the resolution, and it cannot be
                    marked confirmed by staff. A NO reply reopens the ticket. If the customer does not reply, the ticket stays here.
                  </p>
                  <Button
                    requires="ticket.update" size="sm" variant="outline" className="mt-3"
                    onClick={() => {
                      addActivity('confirmation_request_resent')
                      info('Confirmation Request Resent', `A new request was sent to ${ticket.customer_name}.`)
                    }}
                  >
                    Resend confirmation request
                  </Button>
                </div>
              </div>
            )}

            {/* Commitments */}
            <Card>
              <CardHeader>
                <CardTitle>Commitments ({commitments.length})</CardTitle>
                <Button requires="commitment.update" size="sm" variant="outline" onClick={() => setCommitmentModalOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> Add Commitment
                </Button>
              </CardHeader>
              {commitments.length === 0 ? (
                <CardBody><p className="text-sm text-slate-500">No commitments yet.</p></CardBody>
              ) : (
                <div className="divide-y divide-slate-800/60">
                  {commitments.map((c) => (
                    <div key={c.id} className="px-5 py-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <CommitmentStatusBadge status={c.status} />
                            <span className="text-xs text-slate-500 capitalize">{c.commitment_type.replace(/_/g, ' ')}</span>
                          </div>
                          <p className="text-sm text-slate-200 mt-1">{c.description}</p>
                          <div className="flex items-center gap-4 mt-1.5 text-xs text-slate-500">
                            <span className="flex items-center gap-1"><User className="h-3 w-3" />{c.owner_name ?? 'Unassigned'}</span>
                            <span className="flex items-center gap-1"><Clock className="h-3 w-3" />Due {formatDateTime(c.due_at)}</span>
                          </div>
                        </div>
                        {(c.status === 'pending' || c.status === 'in_progress' || c.status === 'overdue') && (
                          <Button requires="commitment.update" size="sm" variant="secondary" onClick={() => completeCommitment(c.id)}>
                            Complete
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Activity timeline */}
            <Card>
              <CardHeader><CardTitle>Activity</CardTitle></CardHeader>
              <CardBody>
                <ol className="relative border-l border-slate-800 ml-3 space-y-5">
                  {[...activity].reverse().map((entry) => (
                    <li key={entry.id} className="ml-5">
                      <span className="absolute -left-2 flex h-4 w-4 items-center justify-center rounded-full bg-slate-800 ring-4 ring-slate-950">
                        {entry.actor_type === 'ai_agent'
                          ? <MessageSquare className="h-2 w-2 text-blue-400" />
                          : entry.actor_type === 'user'
                          ? <User className="h-2 w-2 text-slate-400" />
                          : <CheckCircle2 className="h-2 w-2 text-slate-500" />}
                      </span>
                      <p className="text-xs text-slate-400">
                        <span className="font-medium text-slate-300">{entry.actor_name}</span>
                        {' · '}
                        <span className="font-mono text-blue-400">{entry.action.replace(/_/g, ' ')}</span>
                      </p>
                      <p className="text-xs text-slate-600">{formatTimeAgo(entry.created_at)}</p>
                    </li>
                  ))}
                </ol>
              </CardBody>
            </Card>
          </div>

          {/* ── Side column ── */}
          <div className="space-y-4">
            <Card>
              <CardHeader><CardTitle>Customer</CardTitle></CardHeader>
              <CardBody className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-full bg-slate-700 flex items-center justify-center font-bold text-slate-200">
                    {ticket.customer_name[0]}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-slate-200">{ticket.customer_name}</p>
                    <p className="text-xs text-slate-500 font-mono">{maskPhone(ticket.customer_phone)}</p>
                  </div>
                </div>
                <Button requires="ticket.update" size="sm" variant="outline" className="w-full" onClick={() => setCallModalOpen(true)}>
                  <Phone className="h-3.5 w-3.5" /> Call Customer
                </Button>
              </CardBody>
            </Card>

            <Card>
              <CardHeader><CardTitle>Assigned To</CardTitle></CardHeader>
              <CardBody>
                {assignee ? (
                  <div>
                    <div className="flex items-center gap-3">
                      <div className="h-9 w-9 rounded-full bg-blue-800 flex items-center justify-center font-bold text-blue-200">
                        {assignee.name[0]}
                      </div>
                      <div>
                        <p className="text-sm font-medium text-slate-200">{assignee.name}</p>
                        <p className="text-xs text-slate-500 capitalize">{assignee.role}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1 mt-2">
                      {assignee.skills.map((s) => (
                        <span key={s} className="text-xs px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 font-mono">{s}</span>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">Not yet assigned.</p>
                )}
              </CardBody>
            </Card>

            {/* Quick actions */}
            <Card>
              <CardHeader><CardTitle>Quick Actions</CardTitle></CardHeader>
              <CardBody className="space-y-2">
                {transitions.map((s) => (
                  <Button
                    key={s} requires="ticket.update" size="sm" variant={s === 'escalated' ? 'danger' : s === 'resolved_pending_customer_confirmation' ? 'primary' : 'secondary'}
                    className="w-full justify-start"
                    onClick={() => { setPendingStatus(s); setStatusModalOpen(true) }}
                  >
                    {STATUS_LABEL[s] ?? s}
                  </Button>
                ))}
                {transitions.length === 0 && (
                  <p className="text-xs text-slate-500">No further transitions available.</p>
                )}
              </CardBody>
            </Card>
          </div>
        </div>
      </div>

      {/* ── Update Status Modal ── */}
      <Modal open={statusModalOpen} onClose={() => setStatusModalOpen(false)} title="Update Ticket Status">
        <div className="space-y-4">
          <Select
            label="New status"
            value={pendingStatus}
            onChange={(e) => setPendingStatus(e.target.value as TicketStatus)}
          >
            <option value="">Select…</option>
            {transitions.map((s) => (
              <option key={s} value={s}>{STATUS_LABEL[s] ?? s}</option>
            ))}
          </Select>
          {pendingStatus === 'resolved_pending_customer_confirmation' && (
            <p className="text-xs text-amber-400 bg-amber-950/40 border border-amber-800/40 rounded-lg px-3 py-2">
              A confirmation request will be sent to {ticket.customer_name}. The ticket stays open until they explicitly confirm.
            </p>
          )}
          {pendingStatus === 'escalated' && (
            <p className="text-xs text-red-400 bg-red-950/40 border border-red-800/40 rounded-lg px-3 py-2">
              Manager Rajan Iyer will be notified immediately.
            </p>
          )}
          <div className="flex gap-2 justify-end pt-1">
            <Button variant="ghost" onClick={() => setStatusModalOpen(false)}>Cancel</Button>
            <Button variant="primary" disabled={!pendingStatus} onClick={applyStatus}>Apply</Button>
          </div>
        </div>
      </Modal>

      {/* ── Reassign Modal ── */}
      <Modal open={reassignModalOpen} onClose={() => setReassignModalOpen(false)} title="Reassign Ticket">
        <div className="space-y-4">
          <Select
            label="Assign to"
            value={pendingAssignee}
            onChange={(e) => setPendingAssignee(e.target.value)}
          >
            <option value="">Select employee…</option>
            {mockEmployees.filter((e) => e.role === 'employee').map((e) => (
              <option key={e.id} value={e.id}>
                {e.name} — {e.skills.join(', ')}
              </option>
            ))}
          </Select>
          <div className="flex gap-2 justify-end pt-1">
            <Button variant="ghost" onClick={() => setReassignModalOpen(false)}>Cancel</Button>
            <Button variant="primary" disabled={!pendingAssignee} onClick={applyReassign}>Reassign</Button>
          </div>
        </div>
      </Modal>

      {/* ── Add Commitment Modal ── */}
      <Modal open={commitmentModalOpen} onClose={() => setCommitmentModalOpen(false)} title="Add Commitment" size="lg">
        <div className="space-y-4">
          <Select label="Type" value={newCommitType} onChange={(e) => setNewCommitType(e.target.value as CommitmentType)}>
            <option value="callback">Callback</option>
            <option value="status_update">Status Update</option>
            <option value="technician_visit">Technician Visit</option>
            <option value="document_delivery">Document Delivery</option>
            <option value="other">Other</option>
          </Select>
          <Input
            label="Description"
            placeholder="Describe the promise made to the customer…"
            value={newCommitDesc}
            onChange={(e) => setNewCommitDesc(e.target.value)}
          />
          <Select label="Owner" value={newCommitOwner} onChange={(e) => setNewCommitOwner(e.target.value)}>
            <option value="">Select owner…</option>
            {mockEmployees.filter((e) => e.role === 'employee').map((e) => (
              <option key={e.id} value={e.id}>{e.name}</option>
            ))}
          </Select>
          <Input
            label="Due date & time"
            type="datetime-local"
            value={newCommitDue}
            onChange={(e) => setNewCommitDue(e.target.value)}
          />
          <div className="flex gap-2 justify-end pt-1">
            <Button variant="ghost" onClick={() => setCommitmentModalOpen(false)}>Cancel</Button>
            <Button variant="primary" disabled={!newCommitDesc.trim() || !newCommitDue} onClick={addCommitment}>
              Add Commitment
            </Button>
          </div>
        </div>
      </Modal>

      {/* ── Call Customer Modal ── */}
      <Modal open={callModalOpen} onClose={() => setCallModalOpen(false)} title="Call Customer" size="sm">
        <div className="space-y-4">
          <div className="flex items-center gap-3 p-3 bg-slate-800 rounded-lg">
            <div className="h-9 w-9 rounded-full bg-slate-700 flex items-center justify-center font-bold text-slate-200">
              {ticket.customer_name[0]}
            </div>
            <div>
              <p className="text-sm font-medium text-slate-200">{ticket.customer_name}</p>
              <p className="text-xs text-slate-400 font-mono">{maskPhone(ticket.customer_phone)}</p>
            </div>
          </div>
          <p className="text-xs text-slate-400">
            In production this initiates a Twilio outbound call. For this demo, the action is logged.
          </p>
          <div className="flex gap-2 justify-end pt-1">
            <Button variant="ghost" onClick={() => setCallModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={() => { setCallModalOpen(false); addActivity('manual_call_initiated'); success('Call Initiated', `Calling ${ticket.customer_name}…`) }}>
              <Phone className="h-3.5 w-3.5" /> Call Now
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
