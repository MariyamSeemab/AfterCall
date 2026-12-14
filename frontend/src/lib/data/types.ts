import type {
  AuditLogEntry,
  Call,
  Commitment,
  CommitmentType,
  Customer,
  Paginated,
  RecoveryQueueItem,
  Ticket,
  User,
} from '@/types'
import type { Role } from '@/lib/permissions'

export type { Paginated }

/** The signed-in user as the data layer sees them. A real backend reads this from the token. */
export type Viewer = {
  id: string
  name: string
  role: Role
  employeeId?: number
}

export type SortOrder = 'asc' | 'desc'

/** Query parameters shared by every list endpoint. Mirrors the REST contract in docs/BACKEND_FLOW.md. */
export type ListParams = {
  page: number
  page_size: number
  q?: string
  sort?: string
  order?: SortOrder
  from?: string
  to?: string
}

/** `status` also accepts the pseudo-value "open" (not closed or confirmed). */
export type TicketQuery = ListParams & { status?: string; priority?: string; assignee?: string }
export type CallQuery = ListParams & { outcome?: string; recovery?: string; direction?: string }
/** `status` also accepts "attention" (anything not completed or cancelled). */
export type CommitmentQuery = ListParams & { status?: string; type?: string }
/** `status` also accepts "active" (open or in review). */
export type EscalationQuery = ListParams & { status?: string; level?: string }
export type CustomerQuery = ListParams & { language?: string; open_only?: boolean }
export type AuditQuery = ListParams & { actor?: string; entity?: string }
export type EmployeeQuery = { q?: string; role?: string; active?: string }

export type CallRow = Call & { ticket_number: string | null }

/** A call on a ticket. `has_transcript` is false for roles that may not read transcripts. */
export type TicketCall = Call & { has_transcript: boolean }

export type RecoveryQuery = ListParams & { status?: string }
export type RecoveryRow = RecoveryQueueItem & { max_attempts: number }

export type AiAgentStatus = {
  /** False while an admin or manager has paused automatic callbacks. */
  enabled: boolean
  state: 'idle' | 'calling' | 'paused'
  active_calls: number
  /** When the next scheduled callback is due. Null if nothing is scheduled or the agent is paused. */
  next_attempt_at: string | null
  paused_by: string | null
  last_24h: { placed: number; answered: number; tickets_created: number }
}

export type CallStats = {
  total: number
  missed: number
  recovered: number
  recovery_rate: number | null
}

export type TicketDetail = {
  ticket: Ticket
  commitments: Commitment[]
  activity: AuditLogEntry[]
  calls: TicketCall[]
}

export type CustomerRow = { customer: Customer; open: number; total: number }

export type CustomerDetail = {
  customer: Customer
  tickets: Ticket[]
  calls: Call[]
  repeat_categories: { category: string; count: number }[]
}

export type EmployeeRow = User & { open_tickets: number }
export type AssignableEmployee = Pick<User, 'id' | 'name' | 'skills'>

export type NewCommitment = {
  ticket_id: number
  commitment_type: CommitmentType
  description: string
  owner_user_id: number | null
  due_at: string
}

export type NewEmployee = {
  name: string
  email: string
  role: User['role']
  skills: string[]
}

export type MyDashboard = {
  open_tickets: number
  open_commitments: number
  overdue_commitments: number
  missed_calls_today: number
}

export type TeamWorkloadRow = { employee: User; open_tickets: number }

export type AdminSummary = {
  active_employees: number
  inactive_employees: number
  audit_events_7d: number
  open_escalations: number
}

export type NotificationItem = {
  id: string
  type: 'overdue' | 'escalation' | 'unconfirmed' | 'info'
  title: string
  message: string
  link?: string
  read: boolean
  time: string
}

export type SearchResult = {
  key: string
  group: 'Tickets' | 'Customers' | 'Commitments' | 'Employees'
  title: string
  subtitle: string
  to: string
}

export type BusinessSettings = {
  profile: { name: string; timezone: string; phone: string }
  hours: { open: string; close: string; days: string[] }
  callback: { maxAttempts: number; delayMinutes: number; deferOutsideHours: boolean }
  escalation: {
    reminderMins: number
    managerMins: number
    seniorMins: number
    level3OwnerId: number | null
    operationsHeadId: number | null
  }
}

export type SettingsGroup = keyof BusinessSettings
