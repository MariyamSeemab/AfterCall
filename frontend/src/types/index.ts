// ─── Shared primitives ────────────────────────────────────────────────────────

export type ID = number

export type Paginated<T> = {
  items: T[]
  total: number
  page: number
  page_size: number
}

// ─── Enums ────────────────────────────────────────────────────────────────────

export type TicketStatus =
  | 'new'
  | 'assigned'
  | 'in_progress'
  | 'waiting_for_customer'
  | 'escalated'
  | 'resolved_pending_customer_confirmation'
  | 'customer_confirmed'
  | 'reopened'
  | 'closed'
  | 'closed_unconfirmed'

export type TicketPriority = 'low' | 'normal' | 'high' | 'urgent'

export type CallDirection = 'inbound' | 'outbound'

export type CallOutcome =
  | 'answered'
  | 'no_answer'
  | 'busy'
  | 'failed'
  | 'voicemail'
  | 'cancelled'

export type CommitmentStatus =
  | 'pending'
  | 'in_progress'
  | 'completed'
  | 'overdue'
  | 'escalated'
  | 'cancelled'

export type CommitmentType =
  | 'callback'
  | 'status_update'
  | 'technician_visit'
  | 'document_delivery'
  | 'other'

export type EscalationLevel = 1 | 2 | 3

export type UserRole = 'admin' | 'manager' | 'employee'

// ─── Domain models ────────────────────────────────────────────────────────────

export type Business = {
  id: ID
  name: string
  timezone: string
  phone_number: string
}

export type User = {
  id: ID
  business_id: ID
  name: string
  email: string
  role: UserRole
  active: boolean
  skills: string[]
}

export type Customer = {
  id: ID
  business_id: ID
  name: string
  phone_e164: string
  preferred_language: string
}

export type Call = {
  id: ID
  business_id: ID
  customer_id: ID
  customer_name: string
  customer_phone: string
  provider_call_sid: string
  direction: CallDirection
  outcome: CallOutcome
  started_at: string
  ended_at: string | null
  recovery_status: 'none' | 'scheduled' | 'attempted' | 'recovered' | 'failed'
  ticket_id: ID | null
  /** Who spoke to the customer on this call. Absent for calls nobody answered. */
  handled_by?: 'ai_agent' | 'human'
}

export type TranscriptTurn = {
  speaker: 'ai' | 'customer'
  text: string
  at: string
}

/** What was said on a call handled by the AI agent, plus the AI's own summary of it. */
export type CallTranscript = {
  call_id: ID
  language: string
  summary: string
  turns: TranscriptTurn[]
}

export type RecoveryAttempt = {
  id: ID
  call_id: ID
  attempt_number: number
  scheduled_at: string
  status: 'pending' | 'placed' | 'answered' | 'no_answer' | 'failed' | 'cancelled'
}

/** A scheduled or past callback, with the customer details the queue page needs. */
export type RecoveryQueueItem = RecoveryAttempt & {
  customer_name: string
  customer_phone: string
  /** When the original call was missed. */
  missed_at: string
  ticket_id: ID | null
}

export type Ticket = {
  id: ID
  business_id: ID
  customer_id: ID
  customer_name: string
  customer_phone: string
  ticket_number: string
  category: string
  subcategory: string | null
  priority: TicketPriority
  summary: string
  description: string
  status: TicketStatus
  assigned_to: User | null
  created_at: string
  updated_at: string
  commitments_count: number
  overdue_commitments_count: number
  /** Where the ticket came from: the AI voice agent, or a person. */
  source?: 'ai_agent' | 'manual'
}

export type TicketAssignment = {
  id: ID
  ticket_id: ID
  user_id: ID
  user_name: string
  assigned_at: string
  accepted_at: string | null
  ended_at: string | null
  reason: string | null
}

export type Commitment = {
  id: ID
  business_id: ID
  ticket_id: ID
  ticket_number: string
  owner_user_id: ID | null
  owner_name: string | null
  commitment_type: CommitmentType
  description: string
  promised_at: string
  due_at: string
  status: CommitmentStatus
  completed_at: string | null
  completion_note: string | null
}

export type Escalation = {
  id: ID
  business_id: ID
  ticket_id: ID
  ticket_number: string
  commitment_id: ID | null
  level: EscalationLevel
  reason: string
  status: 'open' | 'in_review' | 'resolved'
  created_at: string
  resolved_at: string | null
  assigned_manager_id: ID | null
  assigned_manager_name: string | null
  resolution_note?: string | null
  /** True when level 3 found no available owner. The escalation stays open and senior contacts are notified. */
  unassigned_critical?: boolean
}

export type FollowUpAttempt = {
  id: ID
  ticket_id: ID
  ticket_number: string
  channel: 'sms' | 'voice' | 'email'
  attempt_at: string
  outcome: 'delivered' | 'failed' | 'no_response' | 'confirmed' | 'unresolved'
}

export type AuditLogEntry = {
  id: ID
  business_id: ID
  actor_type: 'user' | 'system' | 'ai_agent'
  actor_id: ID | null
  actor_name: string
  action: string
  entity_type: string
  entity_id: ID
  metadata: Record<string, unknown>
  created_at: string
}

// ─── Dashboard summary ────────────────────────────────────────────────────────

export type DashboardSummary = {
  missed_calls_today: number
  missed_calls_week: number
  recovery_contact_rate: number
  open_tickets: number
  overdue_commitments: number
  open_escalations: number
  customer_confirmation_rate: number
  unconfirmed_resolutions: number
  ticket_conversion_rate: number
  commitment_fulfilment_rate: number
  calls_trend: { date: string; missed: number; recovered: number }[]
  tickets_by_status: { status: TicketStatus; count: number }[]
  tickets_by_category: { category: string; count: number }[]
}
