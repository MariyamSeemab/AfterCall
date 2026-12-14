/**
 * Mock repository: every function the app uses to read or change data.
 *
 * It behaves like the server will. It checks the caller's role, limits what an agent can see to
 * their own tickets, rejects illegal status changes, and throws ApiError with the same status
 * codes as the FastAPI backend (401, 403, 404, 409, 422). The UI only talks to these functions
 * through the hooks in hooks.ts, so replacing this file with HTTP calls is the whole job of
 * connecting a backend.
 */
import { canAccess, can, canReadDashboardSummary, canReadTranscripts, canViewTicket } from '@/lib/permissions'
import type { Action } from '@/lib/permissions'
import { isOpenStatus, STATUS_TRANSITIONS, SYSTEM_ONLY_STATUSES } from '@/lib/ticketStatus'
import { maskPhone } from '@/lib/utils'
import type {
  AuditLogEntry,
  Call,
  CallTranscript,
  Commitment,
  Escalation,
  Ticket,
  TicketStatus,
  User,
} from '@/types'
import { db, nextId } from './db'
import type {
  AdminSummary,
  AiAgentStatus,
  AssignableEmployee,
  AuditQuery,
  BusinessSettings,
  CallQuery,
  CallRow,
  CallStats,
  CommitmentQuery,
  CustomerDetail,
  CustomerQuery,
  CustomerRow,
  EmployeeQuery,
  EmployeeRow,
  EscalationQuery,
  ListParams,
  MyDashboard,
  NewCommitment,
  NewEmployee,
  NotificationItem,
  Paginated,
  RecoveryQuery,
  RecoveryRow,
  SearchResult,
  SettingsGroup,
  TeamWorkloadRow,
  TicketDetail,
  TicketQuery,
  Viewer,
} from './types'

// ─── Infrastructure ──────────────────────────────────────────────────────────

const LATENCY_MS = 120

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const delay = () => new Promise<void>((resolve) => setTimeout(resolve, LATENCY_MS))

/** Runs a handler after a short delay, so loading states are real, not skipped. */
async function call<T>(handler: () => T): Promise<T> {
  await delay()
  return handler()
}

function requireRead(v: Viewer, path: string) {
  if (!canAccess(v.role, path)) throw new ApiError(403, 'Your role cannot access this resource')
}

function requireAction(v: Viewer, action: Action) {
  if (!can(v.role, action)) throw new ApiError(403, 'Your role does not allow this action')
}

function requireRole(v: Viewer, ...roles: Viewer['role'][]) {
  if (!roles.includes(v.role)) throw new ApiError(403, 'Your role cannot access this resource')
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const text = (a: string, b: string) => a.localeCompare(b)
const ticketNo = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true })
const time = (iso: string) => new Date(iso).getTime()

function inRange(iso: string, from?: string, to?: string): boolean {
  const t = time(iso)
  if (from && t < new Date(`${from}T00:00:00`).getTime()) return false
  if (to && t > new Date(`${to}T23:59:59.999`).getTime()) return false
  return true
}

function sortAndPage<T>(rows: T[], p: ListParams, compare: (a: T, b: T, key: string) => number, fallbackKey: string, fallbackOrder: 'asc' | 'desc'): Paginated<T> {
  const key = p.sort ?? fallbackKey
  const dir = (p.order ?? fallbackOrder) === 'asc' ? 1 : -1
  const sorted = [...rows].sort((a, b) => compare(a, b, key) * dir)
  const start = (p.page - 1) * p.page_size
  return { items: sorted.slice(start, start + p.page_size), total: sorted.length, page: p.page, page_size: p.page_size }
}

function audit(v: Viewer | null, action: string, entityType: string, entityId: number, metadata: Record<string, unknown> = {}) {
  const entry: AuditLogEntry = {
    id: nextId(),
    business_id: 1,
    actor_type: v ? 'user' : 'system',
    actor_id: v?.employeeId ?? null,
    actor_name: v?.name ?? 'System',
    action,
    entity_type: entityType,
    entity_id: entityId,
    metadata,
    created_at: new Date().toISOString(),
  }
  db.audit.push(entry)
}

/** Tickets as the API returns them: assignee and commitment counts are always current. */
function hydrate(t: Ticket): Ticket {
  const commitments = db.commitments.filter((c) => c.ticket_id === t.id)
  const open = commitments.filter((c) => c.status !== 'completed' && c.status !== 'cancelled')
  return {
    ...t,
    assigned_to: t.assigned_to ? (db.employees.find((e) => e.id === t.assigned_to?.id) ?? t.assigned_to) : null,
    commitments_count: commitments.length,
    overdue_commitments_count: open.filter((c) => c.status === 'overdue').length,
  }
}

function visibleTickets(v: Viewer): Ticket[] {
  return db.tickets.filter((t) => canViewTicket(v, t)).map(hydrate)
}

function findVisibleTicket(v: Viewer, id: number): Ticket {
  const ticket = db.tickets.find((t) => t.id === id)
  // Missing and not-yours look identical, so a ticket's existence is not revealed.
  if (!ticket || !canViewTicket(v, ticket)) throw new ApiError(404, 'Ticket not found')
  return hydrate(ticket)
}

const isAttention = (c: Commitment) => c.status !== 'completed' && c.status !== 'cancelled'

function agentOwns(v: Viewer, c: Commitment): boolean {
  if (v.employeeId === undefined) return false
  const ticket = db.tickets.find((t) => t.id === c.ticket_id)
  return c.owner_user_id === v.employeeId || ticket?.assigned_to?.id === v.employeeId
}

// ─── Tickets ─────────────────────────────────────────────────────────────────

const PRIORITY_RANK = { low: 0, normal: 1, high: 2, urgent: 3 } as const

function compareTickets(a: Ticket, b: Ticket, key: string): number {
  switch (key) {
    case 'ticket_number': return ticketNo(a.ticket_number, b.ticket_number)
    case 'customer':      return text(a.customer_name, b.customer_name)
    case 'priority':      return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
    case 'status':        return text(a.status, b.status)
    default:              return time(a.created_at) - time(b.created_at)
  }
}

export function listTickets(v: Viewer, p: TicketQuery) {
  return call<Paginated<Ticket>>(() => {
    requireRead(v, '/tickets')
    const q = p.q?.trim().toLowerCase()
    const assignee = p.assignee === 'me' ? v.employeeId : p.assignee ? Number(p.assignee) : undefined

    const rows = visibleTickets(v).filter(
      (t) =>
        (!q ||
          t.ticket_number.toLowerCase().includes(q) ||
          t.summary.toLowerCase().includes(q) ||
          t.customer_name.toLowerCase().includes(q)) &&
        (!p.status || (p.status === 'open' ? isOpenStatus(t.status) : t.status === p.status)) &&
        (!p.priority || t.priority === p.priority) &&
        (assignee === undefined || t.assigned_to?.id === assignee) &&
        inRange(t.created_at, p.from, p.to),
    )
    return sortAndPage(rows, p, compareTickets, 'created_at', 'desc')
  })
}

export function getTicketDetail(v: Viewer, id: number) {
  return call<TicketDetail>(() => {
    requireRead(v, '/tickets')
    const ticket = findVisibleTicket(v, id)
    const mayReadTranscripts = canReadTranscripts(v.role)
    return {
      ticket,
      commitments: db.commitments.filter((c) => c.ticket_id === id),
      activity: db.audit.filter((a) => a.entity_type === 'ticket' && a.entity_id === id),
      calls: db.calls
        .filter((c) => c.ticket_id === id)
        .sort((a, b) => time(b.started_at) - time(a.started_at))
        .map((c) => ({ ...c, has_transcript: mayReadTranscripts && db.transcripts.some((t) => t.call_id === c.id) })),
    }
  })
}

export function changeTicketStatus(v: Viewer, id: number, to: TicketStatus) {
  return call(() => {
    requireAction(v, 'ticket.update')
    const ticket = findVisibleTicket(v, id)
    if (SYSTEM_ONLY_STATUSES.includes(to)) {
      throw new ApiError(403, `'${to}' is set by the system from the customer's response and cannot be set manually`)
    }
    if (!STATUS_TRANSITIONS[ticket.status].includes(to)) {
      throw new ApiError(409, `Cannot move a ticket from '${ticket.status}' to '${to}'`)
    }
    const stored = db.tickets.find((t) => t.id === id)!
    stored.status = to
    stored.updated_at = new Date().toISOString()
    audit(v, `status_changed_to_${to}`, 'ticket', id)
    return hydrate(stored)
  })
}

export function reassignTicket(v: Viewer, id: number, employeeId: number) {
  return call(() => {
    requireAction(v, 'ticket.reassign')
    findVisibleTicket(v, id)
    const employee = db.employees.find((e) => e.id === employeeId)
    if (!employee || !employee.active || employee.role !== 'employee') {
      throw new ApiError(422, 'Choose an active employee')
    }
    const stored = db.tickets.find((t) => t.id === id)!
    stored.assigned_to = employee
    stored.updated_at = new Date().toISOString()
    audit(v, `ticket_reassigned_to_${employee.name}`, 'ticket', id)
    return hydrate(stored)
  })
}

/** Records a ticket activity that has no state change, such as a manual call or a resent confirmation. */
export function logTicketActivity(v: Viewer, id: number, action: 'manual_call_initiated' | 'confirmation_request_resent') {
  return call(() => {
    requireAction(v, 'ticket.update')
    findVisibleTicket(v, id)
    audit(v, action, 'ticket', id)
    return { ok: true }
  })
}

// ─── Commitments ─────────────────────────────────────────────────────────────

function compareCommitments(a: Commitment, b: Commitment, key: string): number {
  switch (key) {
    case 'ticket': return ticketNo(a.ticket_number, b.ticket_number)
    case 'owner':  return text(a.owner_name ?? '', b.owner_name ?? '')
    case 'type':   return text(a.commitment_type, b.commitment_type)
    case 'status': return text(a.status, b.status)
    default:       return time(a.due_at) - time(b.due_at)
  }
}

export function listCommitments(v: Viewer, p: CommitmentQuery) {
  return call<Paginated<Commitment>>(() => {
    requireRead(v, '/commitments')
    const q = p.q?.trim().toLowerCase()
    const rows = db.commitments.filter(
      (c) =>
        // Agents see only the commitments they own.
        (v.role !== 'agent' || (v.employeeId !== undefined && c.owner_user_id === v.employeeId)) &&
        (!q ||
          c.ticket_number.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q) ||
          (c.owner_name ?? '').toLowerCase().includes(q)) &&
        (!p.status || (p.status === 'attention' ? isAttention(c) : c.status === p.status)) &&
        (!p.type || c.commitment_type === p.type) &&
        inRange(c.due_at, p.from, p.to),
    )
    return sortAndPage(rows, p, compareCommitments, 'due_at', 'asc')
  })
}

export function createCommitment(v: Viewer, input: NewCommitment) {
  return call(() => {
    requireAction(v, 'commitment.update')
    const ticket = findVisibleTicket(v, input.ticket_id)
    const owner = input.owner_user_id ? db.employees.find((e) => e.id === input.owner_user_id) : null
    if (input.owner_user_id && (!owner || !owner.active)) throw new ApiError(422, 'Choose an active owner')
    if (!input.description.trim()) throw new ApiError(422, 'Description is required')
    if (Number.isNaN(time(input.due_at))) throw new ApiError(422, 'Due date is invalid')

    const commitment: Commitment = {
      id: nextId(),
      business_id: 1,
      ticket_id: ticket.id,
      ticket_number: ticket.ticket_number,
      owner_user_id: owner?.id ?? null,
      owner_name: owner?.name ?? null,
      commitment_type: input.commitment_type,
      description: input.description.trim(),
      promised_at: new Date().toISOString(),
      due_at: input.due_at,
      status: 'pending',
      completed_at: null,
      completion_note: null,
    }
    db.commitments.push(commitment)
    audit(v, 'commitment_created', 'ticket', ticket.id, { commitment_id: commitment.id })
    return commitment
  })
}

function findCommitmentFor(v: Viewer, id: number): Commitment {
  const c = db.commitments.find((x) => x.id === id)
  if (!c || (v.role === 'agent' && !agentOwns(v, c))) throw new ApiError(404, 'Commitment not found')
  return c
}

export function completeCommitment(v: Viewer, id: number) {
  return call(() => {
    requireAction(v, 'commitment.update')
    const c = findCommitmentFor(v, id)
    if (!isAttention(c)) throw new ApiError(409, 'This commitment is already finished')
    c.status = 'completed'
    c.completed_at = new Date().toISOString()
    audit(v, 'commitment_completed', 'ticket', c.ticket_id, { commitment_id: c.id })
    return c
  })
}

/** Manager-level escalation of an overdue commitment. Creates a level 2 escalation. */
export function escalateCommitment(v: Viewer, id: number) {
  return call(() => {
    requireAction(v, 'commitment.update')
    const c = findCommitmentFor(v, id)
    if (c.status !== 'overdue') throw new ApiError(409, 'Only overdue commitments can be escalated')
    if (db.escalations.some((e) => e.commitment_id === c.id && e.status !== 'resolved')) {
      throw new ApiError(409, 'This commitment already has an open escalation')
    }
    const managerId = db.settings.escalation.level3OwnerId
    const manager = db.employees.find((e) => e.id === managerId) ?? db.employees.find((e) => e.role === 'manager')
    c.status = 'escalated'
    const escalation: Escalation = {
      id: nextId(),
      business_id: 1,
      ticket_id: c.ticket_id,
      ticket_number: c.ticket_number,
      commitment_id: c.id,
      level: 2,
      reason: 'Overdue commitment escalated manually',
      status: 'open',
      created_at: new Date().toISOString(),
      resolved_at: null,
      assigned_manager_id: manager?.id ?? null,
      assigned_manager_name: manager?.name ?? null,
    }
    db.escalations.push(escalation)
    audit(v, 'escalation_created', 'escalation', escalation.id, { level: 2, commitment_id: c.id })
    return c
  })
}

// ─── Escalations ─────────────────────────────────────────────────────────────

const ESCALATION_RANK: Record<Escalation['status'], number> = { open: 0, in_review: 1, resolved: 2 }

function compareEscalations(a: Escalation, b: Escalation, key: string): number {
  switch (key) {
    case 'ticket':  return ticketNo(a.ticket_number, b.ticket_number)
    case 'level':   return a.level - b.level
    case 'status':  return ESCALATION_RANK[a.status] - ESCALATION_RANK[b.status]
    case 'manager': return text(a.assigned_manager_name ?? '', b.assigned_manager_name ?? '')
    default:        return time(a.created_at) - time(b.created_at)
  }
}

export function listEscalations(v: Viewer, p: EscalationQuery) {
  return call<Paginated<Escalation>>(() => {
    requireRead(v, '/escalations')
    const q = p.q?.trim().toLowerCase()
    const rows = db.escalations.filter(
      (e) =>
        (!q ||
          e.ticket_number.toLowerCase().includes(q) ||
          e.reason.toLowerCase().includes(q) ||
          (e.assigned_manager_name ?? '').toLowerCase().includes(q)) &&
        (!p.status || (p.status === 'active' ? e.status !== 'resolved' : e.status === p.status)) &&
        (!p.level || String(e.level) === p.level) &&
        inRange(e.created_at, p.from, p.to),
    )
    return sortAndPage(rows, p, compareEscalations, 'created_at', 'desc')
  })
}

function findEscalation(id: number): Escalation {
  const e = db.escalations.find((x) => x.id === id)
  if (!e) throw new ApiError(404, 'Escalation not found')
  return e
}

export function reviewEscalation(v: Viewer, id: number) {
  return call(() => {
    requireAction(v, 'escalation.update')
    const e = findEscalation(id)
    if (e.status !== 'open') throw new ApiError(409, 'Only open escalations can be marked in review')
    e.status = 'in_review'
    audit(v, 'escalation_in_review', 'escalation', id)
    return e
  })
}

export function resolveEscalation(v: Viewer, id: number, note: string) {
  return call(() => {
    requireAction(v, 'escalation.update')
    const e = findEscalation(id)
    if (e.status === 'resolved') throw new ApiError(409, 'This escalation is already resolved')
    e.status = 'resolved'
    e.resolved_at = new Date().toISOString()
    e.resolution_note = note.trim() || null
    // Resolving an escalation never closes the ticket.
    audit(v, 'escalation_resolved', 'escalation', id, { note: e.resolution_note })
    return e
  })
}

// ─── Employees ───────────────────────────────────────────────────────────────

function openTicketsFor(employeeId: number): number {
  return db.tickets.filter((t) => t.assigned_to?.id === employeeId && isOpenStatus(t.status)).length
}

export function listEmployees(v: Viewer, p: EmployeeQuery) {
  return call<{ items: EmployeeRow[] }>(() => {
    requireRead(v, '/employees')
    const q = p.q?.trim().toLowerCase()
    const items = db.employees
      .filter(
        (e) =>
          (!q ||
            e.name.toLowerCase().includes(q) ||
            e.email.toLowerCase().includes(q) ||
            e.skills.some((s) => s.toLowerCase().includes(q))) &&
          (!p.role || e.role === p.role) &&
          (!p.active || (p.active === 'active' ? e.active : !e.active)),
      )
      .map((e) => ({ ...e, open_tickets: openTicketsFor(e.id) }))
    return { items }
  })
}

/** Active employees who can be given tickets or commitments. Used by the reassign and owner pickers. */
export function listAssignableEmployees(v: Viewer) {
  return call<{ items: AssignableEmployee[] }>(() => {
    if (!can(v.role, 'ticket.reassign') && !can(v.role, 'commitment.update')) {
      throw new ApiError(403, 'Your role cannot access this resource')
    }
    return {
      items: db.employees
        .filter((e) => e.active && e.role === 'employee')
        .map((e) => ({ id: e.id, name: e.name, skills: e.skills })),
    }
  })
}

export function createEmployee(v: Viewer, input: NewEmployee) {
  return call(() => {
    requireAction(v, 'employee.manage')
    const email = input.email.trim().toLowerCase()
    if (!input.name.trim() || !email) throw new ApiError(422, 'Name and email are required')
    if (db.employees.some((e) => e.email.toLowerCase() === email)) throw new ApiError(409, 'An employee with this email already exists')
    const employee: User = {
      id: nextId(),
      business_id: 1,
      name: input.name.trim(),
      email,
      role: input.role,
      active: true,
      skills: input.skills,
    }
    db.employees.push(employee)
    audit(v, 'employee_created', 'employee', employee.id, { role: employee.role })
    return employee
  })
}

export function setEmployeeActive(v: Viewer, id: number, active: boolean) {
  return call(() => {
    requireAction(v, 'employee.manage')
    const employee = db.employees.find((e) => e.id === id)
    if (!employee) throw new ApiError(404, 'Employee not found')
    employee.active = active
    audit(v, active ? 'employee_activated' : 'employee_deactivated', 'employee', id)
    return employee
  })
}

// ─── Customers ───────────────────────────────────────────────────────────────

function compareCustomers(a: CustomerRow, b: CustomerRow, key: string): number {
  switch (key) {
    case 'language': return text(a.customer.preferred_language, b.customer.preferred_language)
    case 'open':     return a.open - b.open
    case 'total':    return a.total - b.total
    default:         return text(a.customer.name, b.customer.name)
  }
}

export function listCustomers(v: Viewer, p: CustomerQuery) {
  return call<Paginated<CustomerRow>>(() => {
    requireRead(v, '/customers')
    const tickets = visibleTickets(v)
    const q = p.q?.trim().toLowerCase()
    const digits = p.q?.replace(/\D/g, '') ?? ''

    const rows = db.customers
      .map<CustomerRow>((customer) => {
        const own = tickets.filter((t) => t.customer_id === customer.id)
        return { customer, open: own.filter((t) => isOpenStatus(t.status)).length, total: own.length }
      })
      // Agents only get the customer information needed for tickets assigned to them.
      .filter((r) => v.role !== 'agent' || r.total > 0)
      .filter(
        ({ customer: c, open }) =>
          (!q || c.name.toLowerCase().includes(q) || (digits !== '' && c.phone_e164.replace(/\D/g, '').includes(digits))) &&
          (!p.language || c.preferred_language === p.language) &&
          (!p.open_only || open > 0),
      )
    return sortAndPage(rows, p, compareCustomers, 'name', 'asc')
  })
}

export function listCustomerLanguages(v: Viewer) {
  return call<{ items: string[] }>(() => {
    requireRead(v, '/customers')
    return { items: Array.from(new Set(db.customers.map((c) => c.preferred_language))).sort() }
  })
}

export function getCustomerDetail(v: Viewer, id: number) {
  return call<CustomerDetail>(() => {
    requireRead(v, '/customers')
    const customer = db.customers.find((c) => c.id === id)
    const tickets = visibleTickets(v).filter((t) => t.customer_id === id)
    // An agent with no ticket for this customer gets the same answer as for a missing customer.
    if (!customer || (v.role === 'agent' && tickets.length === 0)) throw new ApiError(404, 'Customer not found')

    const visibleIds = new Set(tickets.map((t) => t.id))
    const calls = db.calls
      .filter((c) => c.customer_id === id)
      .filter((c) => v.role !== 'agent' || (c.ticket_id !== null && visibleIds.has(c.ticket_id)))
      .sort((a, b) => time(b.started_at) - time(a.started_at))

    const counts: Record<string, number> = {}
    tickets.forEach((t) => { counts[t.category] = (counts[t.category] ?? 0) + 1 })
    const repeat_categories = Object.entries(counts)
      .filter(([, n]) => n > 1)
      .map(([category, count]) => ({ category, count }))

    return { customer, tickets, calls, repeat_categories }
  })
}

// ─── Calls ───────────────────────────────────────────────────────────────────

function compareCalls(a: Call, b: Call, key: string): number {
  switch (key) {
    case 'customer':  return text(a.customer_name, b.customer_name)
    case 'direction': return text(a.direction, b.direction)
    case 'outcome':   return text(a.outcome, b.outcome)
    case 'recovery':  return text(a.recovery_status, b.recovery_status)
    default:          return time(a.started_at) - time(b.started_at)
  }
}

export function listCalls(v: Viewer, p: CallQuery) {
  return call<Paginated<CallRow>>(() => {
    requireRead(v, '/calls')
    const visible = new Map(visibleTickets(v).map((t) => [t.id, t.ticket_number]))
    const q = p.q?.trim().toLowerCase()
    const digits = p.q?.replace(/\D/g, '') ?? ''

    const rows = db.calls.filter(
      (c) =>
        (!q || c.customer_name.toLowerCase().includes(q) || (digits !== '' && c.customer_phone.replace(/\D/g, '').includes(digits))) &&
        (!p.outcome || c.outcome === p.outcome) &&
        (!p.recovery || c.recovery_status === p.recovery) &&
        (!p.direction || c.direction === p.direction) &&
        inRange(c.started_at, p.from, p.to),
    )
    const page = sortAndPage(rows, p, compareCalls, 'started_at', 'desc')
    return {
      ...page,
      // A ticket link is returned only for tickets this user may open.
      items: page.items.map((c) => ({
        ...c,
        ticket_id: c.ticket_id !== null && visible.has(c.ticket_id) ? c.ticket_id : null,
        ticket_number: c.ticket_id !== null ? (visible.get(c.ticket_id) ?? null) : null,
      })),
    }
  })
}

export function getCallStats(v: Viewer) {
  return call<CallStats>(() => {
    requireRead(v, '/calls')
    const missed = db.calls.filter((c) => c.outcome === 'no_answer' || c.outcome === 'busy').length
    const recovered = db.calls.filter((c) => c.recovery_status === 'recovered').length
    return {
      total: db.calls.length,
      missed,
      recovered,
      recovery_rate: missed > 0 ? recovered / missed : null,
    }
  })
}

// ─── AI agent, recovery queue, transcripts ───────────────────────────────────

const ATTEMPT_PLACED = ['placed', 'answered', 'no_answer', 'failed']

export function getAiAgentStatus(_v: Viewer) {
  return call<AiAgentStatus>(() => {
    const dayAgo = Date.now() - 24 * 60 * 60 * 1000
    const enabled = db.aiAgent.enabled
    const inProgress = db.recoveryAttempts.filter((a) => a.status === 'placed').length
    const pending = db.recoveryAttempts.filter((a) => a.status === 'pending')
    const recent = db.recoveryAttempts.filter((a) => time(a.scheduled_at) >= dayAgo && ATTEMPT_PLACED.includes(a.status))
    const nextAt = pending.length ? pending.map((a) => time(a.scheduled_at)).sort((a, b) => a - b)[0] : null

    return {
      enabled,
      state: !enabled ? 'paused' : inProgress > 0 ? 'calling' : 'idle',
      active_calls: inProgress,
      next_attempt_at: enabled && nextAt !== null ? new Date(nextAt).toISOString() : null,
      paused_by: enabled ? null : db.aiAgent.pausedBy,
      last_24h: {
        placed: recent.length,
        answered: recent.filter((a) => a.status === 'answered').length,
        tickets_created: db.tickets.filter((t) => t.source === 'ai_agent' && time(t.created_at) >= dayAgo).length,
      },
    }
  })
}

/** Stops or restarts automatic callbacks. A call already in progress is not interrupted. */
export function setAiAgentPaused(v: Viewer, paused: boolean) {
  return call(() => {
    requireAction(v, 'ai.control')
    const wasEnabled = db.aiAgent.enabled
    db.aiAgent.enabled = !paused
    db.aiAgent.pausedBy = paused ? v.name : null
    if (wasEnabled === paused) audit(v, paused ? 'ai_agent_paused' : 'ai_agent_resumed', 'ai_agent', 1)
    return { enabled: db.aiAgent.enabled }
  })
}

function compareRecovery(a: RecoveryRow, b: RecoveryRow, key: string): number {
  switch (key) {
    case 'customer': return text(a.customer_name, b.customer_name)
    case 'attempt':  return a.attempt_number - b.attempt_number
    case 'status':   return text(a.status, b.status)
    default:         return time(a.scheduled_at) - time(b.scheduled_at)
  }
}

export function listRecoveryAttempts(v: Viewer, p: RecoveryQuery) {
  return call<Paginated<RecoveryRow>>(() => {
    requireRead(v, '/recovery')
    const q = p.q?.trim().toLowerCase()
    const digits = p.q?.replace(/\D/g, '') ?? ''
    const max = db.settings.callback.maxAttempts
    const rows = db.recoveryAttempts
      .map((a) => ({ ...a, max_attempts: max }))
      .filter(
        (a) =>
          (!q || a.customer_name.toLowerCase().includes(q) || (digits !== '' && a.customer_phone.replace(/\D/g, '').includes(digits))) &&
          (!p.status || a.status === p.status) &&
          inRange(a.scheduled_at, p.from, p.to),
      )
    return sortAndPage(rows, p, compareRecovery, 'scheduled_at', 'desc')
  })
}

export function cancelRecoveryAttempt(v: Viewer, id: number) {
  return call(() => {
    requireAction(v, 'recovery.update')
    const attempt = db.recoveryAttempts.find((a) => a.id === id)
    if (!attempt) throw new ApiError(404, 'Callback not found')
    if (attempt.status !== 'pending') throw new ApiError(409, 'Only a scheduled callback can be cancelled')
    attempt.status = 'cancelled'
    audit(v, 'recovery_attempt_cancelled', 'call', attempt.call_id, { attempt_number: attempt.attempt_number })
    return attempt
  })
}

export function getCallTranscript(v: Viewer, callId: number) {
  return call<CallTranscript>(() => {
    if (!canReadTranscripts(v.role)) throw new ApiError(403, 'Your role cannot read call transcripts')
    const callRow = db.calls.find((c) => c.id === callId)
    const ticket = callRow?.ticket_id != null ? db.tickets.find((t) => t.id === callRow.ticket_id) : undefined
    // An agent may only read transcripts of calls on their own tickets. Everything else looks like "not found".
    if (!callRow || (v.role === 'agent' && (!ticket || !canViewTicket(v, ticket)))) throw new ApiError(404, 'Call not found')
    const transcript = db.transcripts.find((t) => t.call_id === callId)
    if (!transcript) throw new ApiError(404, 'No transcript for this call')
    return structuredClone(transcript)
  })
}

// ─── Audit log ───────────────────────────────────────────────────────────────

function compareAudit(a: AuditLogEntry, b: AuditLogEntry, key: string): number {
  switch (key) {
    case 'actor':  return text(a.actor_name, b.actor_name)
    case 'action': return text(a.action, b.action)
    case 'entity': return text(a.entity_type, b.entity_type)
    default:       return time(a.created_at) - time(b.created_at)
  }
}

export function listAuditLog(v: Viewer, p: AuditQuery) {
  return call<Paginated<AuditLogEntry>>(() => {
    requireRead(v, '/audit-log')
    const q = p.q?.trim().toLowerCase()
    const rows = db.audit.filter(
      (e) =>
        (!q ||
          e.actor_name.toLowerCase().includes(q) ||
          e.action.toLowerCase().includes(q) ||
          `${e.entity_type} ${e.entity_id}`.toLowerCase().includes(q) ||
          JSON.stringify(e.metadata).toLowerCase().includes(q)) &&
        (!p.actor || e.actor_type === p.actor) &&
        (!p.entity || e.entity_type === p.entity) &&
        inRange(e.created_at, p.from, p.to),
    )
    return sortAndPage(rows, p, compareAudit, 'created_at', 'desc')
  })
}

// ─── Dashboard and analytics ─────────────────────────────────────────────────

export function getDashboardSummary(v: Viewer) {
  return call(() => {
    if (!canReadDashboardSummary(v.role)) throw new ApiError(403, 'Your role cannot access this resource')
    // Counts come from the live data. Rates and trends stay as seeded.
    return {
      ...db.summary,
      open_tickets: db.tickets.filter((t) => isOpenStatus(t.status)).length,
      overdue_commitments: db.commitments.filter((c) => c.status === 'overdue').length,
      open_escalations: db.escalations.filter((e) => e.status !== 'resolved').length,
      unconfirmed_resolutions: db.tickets.filter((t) => t.status === 'resolved_pending_customer_confirmation').length,
    }
  })
}

export function getMyDashboard(v: Viewer) {
  return call<MyDashboard>(() => {
    requireRole(v, 'agent')
    const me = v.employeeId
    const mine = me === undefined ? [] : db.commitments.filter((c) => c.owner_user_id === me && isAttention(c))
    return {
      open_tickets: me === undefined ? 0 : db.tickets.filter((t) => t.assigned_to?.id === me && isOpenStatus(t.status)).length,
      open_commitments: mine.length,
      overdue_commitments: mine.filter((c) => c.status === 'overdue').length,
      missed_calls_today: db.summary.missed_calls_today,
    }
  })
}

export function getTeamWorkload(v: Viewer) {
  return call<{ items: TeamWorkloadRow[] }>(() => {
    requireRole(v, 'manager')
    return {
      items: db.employees
        .filter((e) => e.active && e.role === 'employee')
        .map((employee) => ({ employee, open_tickets: openTicketsFor(employee.id) })),
    }
  })
}

export function getAdminSummary(v: Viewer) {
  return call<AdminSummary>(() => {
    requireRole(v, 'admin')
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000
    const active = db.employees.filter((e) => e.active).length
    return {
      active_employees: active,
      inactive_employees: db.employees.length - active,
      audit_events_7d: db.audit.filter((a) => time(a.created_at) >= weekAgo).length,
      open_escalations: db.escalations.filter((e) => e.status !== 'resolved').length,
    }
  })
}

export function getAnalytics(v: Viewer) {
  return call(() => {
    requireRead(v, '/analytics')
    return db.summary
  })
}

// ─── Notifications ───────────────────────────────────────────────────────────

function stateFor(v: Viewer) {
  return (db.notificationState[v.id] ??= { read: new Set<string>(), dismissed: new Set<string>() })
}

export function listNotifications(v: Viewer) {
  return call<{ items: NotificationItem[] }>(() => {
    const state = stateFor(v)
    const items = db.notifications
      .filter((n) => !state.dismissed.has(n.id))
      // Only alerts that link to a page this role can open, and for agents only their own tickets.
      .filter((n) => {
        const firstSegment = n.link?.split(/[?#]/)[0].split('/')[1]
        if (firstSegment && !canAccess(v.role, `/${firstSegment}`)) return false
        if (n.ticketId !== undefined) {
          const ticket = db.tickets.find((t) => t.id === n.ticketId)
          return !!ticket && canViewTicket(v, ticket)
        }
        return true
      })
      .map(({ ticketId: _ticketId, ...n }) => ({ ...n, read: n.read || state.read.has(n.id) }))
    return { items }
  })
}

export function markNotificationRead(v: Viewer, id: string) {
  return call(() => {
    stateFor(v).read.add(id)
    return { ok: true }
  })
}

export function markAllNotificationsRead(v: Viewer) {
  return call(() => {
    const state = stateFor(v)
    db.notifications.forEach((n) => state.read.add(n.id))
    return { ok: true }
  })
}

export function dismissNotification(v: Viewer, id: string) {
  return call(() => {
    stateFor(v).dismissed.add(id)
    return { ok: true }
  })
}

// ─── Global search ───────────────────────────────────────────────────────────

const SEARCH_MIN_CHARS = 2
const SEARCH_PER_GROUP = 5

export function searchEverything(v: Viewer, query: string) {
  return call<{ items: SearchResult[] }>(() => {
    const q = query.trim().toLowerCase()
    if (q.length < SEARCH_MIN_CHARS) return { items: [] }
    const digits = q.replace(/\D/g, '')

    const tickets = canAccess(v.role, '/tickets') ? visibleTickets(v) : []
    const ownTicketCustomerIds = new Set(tickets.map((t) => t.customer_id))

    const ticketResults: SearchResult[] = tickets
      .filter((t) => t.ticket_number.toLowerCase().includes(q) || t.summary.toLowerCase().includes(q) || t.customer_name.toLowerCase().includes(q))
      .slice(0, SEARCH_PER_GROUP)
      .map((t) => ({
        key: `t-${t.id}`,
        group: 'Tickets',
        title: `${t.ticket_number} · ${t.customer_name}`,
        subtitle: t.summary,
        to: `/tickets/${t.id}`,
      }))

    const customerResults: SearchResult[] = (canAccess(v.role, '/customers') ? db.customers : [])
      .filter((c) => v.role !== 'agent' || ownTicketCustomerIds.has(c.id))
      .filter((c) => c.name.toLowerCase().includes(q) || (digits.length >= SEARCH_MIN_CHARS && c.phone_e164.replace(/\D/g, '').includes(digits)))
      .slice(0, SEARCH_PER_GROUP)
      .map((c) => ({
        key: `c-${c.id}`,
        group: 'Customers',
        title: c.name,
        subtitle: maskPhone(c.phone_e164),
        to: `/customers?q=${encodeURIComponent(c.name)}`,
      }))

    const commitmentResults: SearchResult[] = (canAccess(v.role, '/commitments') ? db.commitments : [])
      .filter((c) => v.role !== 'agent' || (v.employeeId !== undefined && c.owner_user_id === v.employeeId))
      .filter((c) => c.description.toLowerCase().includes(q) || (c.owner_name ?? '').toLowerCase().includes(q))
      .slice(0, SEARCH_PER_GROUP)
      .map((c) => ({
        key: `m-${c.id}`,
        group: 'Commitments',
        title: c.description,
        subtitle: `${c.ticket_number} · ${c.owner_name ?? 'Unassigned'}`,
        // Link to the ticket only when this user may open it (an agent can own a commitment on another agent's ticket).
        to: tickets.some((t) => t.id === c.ticket_id) ? `/tickets/${c.ticket_id}` : '/commitments',
      }))

    const employeeResults: SearchResult[] = (canAccess(v.role, '/employees') ? db.employees : [])
      .filter((e) => e.name.toLowerCase().includes(q) || e.email.toLowerCase().includes(q) || e.skills.some((s) => s.toLowerCase().includes(q)))
      .slice(0, SEARCH_PER_GROUP)
      .map((e) => ({
        key: `e-${e.id}`,
        group: 'Employees',
        title: e.name,
        subtitle: e.email,
        to: `/employees?q=${encodeURIComponent(e.name)}`,
      }))

    return { items: [...ticketResults, ...customerResults, ...commitmentResults, ...employeeResults] }
  })
}

// ─── Settings and business profile ───────────────────────────────────────────

/** Name and timezone are visible to every signed-in user (sidebar, dates). */
export function getBusiness(_v: Viewer) {
  return call(() => ({ name: db.settings.profile.name, timezone: db.settings.profile.timezone }))
}

export function getSettings(v: Viewer) {
  return call<BusinessSettings>(() => {
    requireRead(v, '/settings')
    return structuredClone(db.settings)
  })
}

export function updateSettings<G extends SettingsGroup>(v: Viewer, group: G, value: BusinessSettings[G]) {
  return call(() => {
    requireAction(v, 'settings.update')
    validateSettings(group, value)
    ;(db.settings as BusinessSettings)[group] = structuredClone(value)
    audit(v, 'settings_updated', 'settings', 1, { group })
    return structuredClone(db.settings)
  })
}

function validateSettings(group: SettingsGroup, value: BusinessSettings[SettingsGroup]) {
  const bad = (msg: string): never => { throw new ApiError(422, msg) }
  if (group === 'profile') {
    const v = value as BusinessSettings['profile']
    if (!v.name.trim()) bad('Business name is required')
  } else if (group === 'hours') {
    const v = value as BusinessSettings['hours']
    if (!v.open || !v.close) bad('Opening and closing times are required')
    if (v.close <= v.open) bad('Closing time must be after opening time')
    if (v.days.length === 0) bad('Choose at least one working day')
  } else if (group === 'callback') {
    const v = value as BusinessSettings['callback']
    if (!Number.isInteger(v.maxAttempts) || v.maxAttempts < 1 || v.maxAttempts > 10) bad('Max attempts must be between 1 and 10')
    if (!Number.isFinite(v.delayMinutes) || v.delayMinutes < 5) bad('Delay must be at least 5 minutes')
  } else if (group === 'escalation') {
    const v = value as BusinessSettings['escalation']
    if (!(v.reminderMins >= 5)) bad('Reminder must be at least 5 minutes')
    if (!(v.managerMins >= 1)) bad('Manager notification must be at least 1 minute')
    if (!(v.seniorMins >= 1)) bad('Senior escalation must be at least 1 minute')
  }
}

