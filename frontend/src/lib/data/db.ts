/**
 * In-memory stand-in for the backend database.
 *
 * It starts from the seed data and is mutated by the repository, so changes survive navigation
 * (they are lost on a full page reload, because there is no server). Nothing outside
 * lib/data should import this file. When a real backend exists, this file and repository.ts
 * are the only things that change.
 */
import * as seed from '@/lib/mockData'
import type {
  AuditLogEntry,
  Call,
  CallTranscript,
  Commitment,
  Customer,
  Escalation,
  RecoveryQueueItem,
  Ticket,
  User,
} from '@/types'
import type { BusinessSettings, NotificationItem } from './types'

const clone = <T,>(value: T): T => structuredClone(value)

export type StoredNotification = NotificationItem & { ticketId?: number }

function buildNotifications(): StoredNotification[] {
  const items: StoredNotification[] = []

  seed.mockCommitments
    .filter((c) => c.status === 'overdue')
    .forEach((c) =>
      items.push({
        id: `commitment-${c.id}`,
        type: 'overdue',
        title: 'Commitment Overdue',
        message: `${c.owner_name ?? 'Unassigned'}: "${c.description}" on ${c.ticket_number}`,
        link: `/tickets/${c.ticket_id}`,
        ticketId: c.ticket_id,
        read: false,
        time: c.due_at,
      }),
    )

  seed.mockEscalations
    .filter((e) => e.status !== 'resolved')
    .forEach((e) =>
      items.push({
        id: `escalation-${e.id}`,
        type: 'escalation',
        title: `Level ${e.level} Escalation`,
        message: `${e.ticket_number}: ${e.reason}`,
        link: '/escalations',
        read: false,
        time: e.created_at,
      }),
    )

  seed.mockTickets
    .filter((t) => t.status === 'resolved_pending_customer_confirmation')
    .forEach((t) =>
      items.push({
        id: `unconfirmed-${t.id}`,
        type: 'unconfirmed',
        title: 'Awaiting Customer Confirmation',
        message: `${t.ticket_number}: ${t.summary}`,
        link: `/tickets/${t.id}`,
        ticketId: t.id,
        read: false,
        time: t.updated_at,
      }),
    )

  return items
}

const firstManagerId = seed.mockEmployees.find((e) => e.role === 'manager')?.id ?? null

export const db = {
  tickets: clone(seed.mockTickets) as Ticket[],
  calls: clone(seed.mockCalls) as Call[],
  commitments: clone(seed.mockCommitments) as Commitment[],
  escalations: clone(seed.mockEscalations) as Escalation[],
  employees: clone(seed.mockEmployees) as User[],
  customers: clone(seed.mockCustomers) as Customer[],
  audit: clone(seed.mockAuditLog) as AuditLogEntry[],
  summary: clone(seed.mockDashboardSummary),
  recoveryAttempts: clone(seed.mockRecoveryAttempts) as RecoveryQueueItem[],
  transcripts: clone(seed.mockTranscripts) as CallTranscript[],
  /** Whether the AI agent places automatic callbacks. Pausing does not interrupt a call in progress. */
  aiAgent: { enabled: true, pausedBy: null as string | null },
  notifications: buildNotifications(),
  /** Read and dismissed state is kept per user, as a real backend would. */
  notificationState: {} as Record<string, { read: Set<string>; dismissed: Set<string> }>,
  settings: {
    profile: { name: 'ABC Computer Care', timezone: 'Asia/Kolkata', phone: '+91XXXXXXXXXX' },
    hours: { open: '09:00', close: '18:00', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] },
    callback: { maxAttempts: 3, delayMinutes: 30, deferOutsideHours: true },
    escalation: {
      reminderMins: 30,
      managerMins: 15,
      seniorMins: 60,
      level3OwnerId: firstManagerId,
      operationsHeadId: firstManagerId,
    },
  } as BusinessSettings,
}

let idCounter = 10_000
/** Ids for new rows. A real database assigns these. */
export function nextId(): number {
  idCounter += 1
  return idCounter
}
