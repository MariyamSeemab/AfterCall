import { cn } from '@/lib/utils'
import type { TicketStatus, TicketPriority, CommitmentStatus, CallOutcome } from '@/types'

type BadgeVariant = 'default' | 'success' | 'warning' | 'danger' | 'info' | 'muted'

const variantClasses: Record<BadgeVariant, string> = {
  default: 'bg-slate-700 text-slate-200',
  success: 'bg-emerald-900/60 text-emerald-300 border border-emerald-700/40',
  warning: 'bg-amber-900/60 text-amber-300 border border-amber-700/40',
  danger: 'bg-red-900/60 text-red-300 border border-red-700/40',
  info: 'bg-blue-900/60 text-blue-300 border border-blue-700/40',
  muted: 'bg-slate-800 text-slate-400',
}

type BadgeProps = {
  children: React.ReactNode
  variant?: BadgeVariant
  className?: string
}

export function Badge({ children, variant = 'default', className }: BadgeProps) {
  return (
    <span className={cn('inline-flex items-center px-2 py-0.5 rounded text-xs font-medium', variantClasses[variant], className)}>
      {children}
    </span>
  )
}

// ─── Domain-specific badge helpers ───────────────────────────────────────────

const ticketStatusVariant: Record<TicketStatus, BadgeVariant> = {
  new: 'info',
  assigned: 'info',
  in_progress: 'warning',
  waiting_for_customer: 'muted',
  escalated: 'danger',
  resolved_pending_customer_confirmation: 'warning',
  customer_confirmed: 'success',
  reopened: 'danger',
  closed: 'muted',
  closed_unconfirmed: 'muted',
}

const ticketStatusLabel: Record<TicketStatus, string> = {
  new: 'New',
  assigned: 'Assigned',
  in_progress: 'In Progress',
  waiting_for_customer: 'Waiting',
  escalated: 'Escalated',
  resolved_pending_customer_confirmation: 'Pending Confirmation',
  customer_confirmed: 'Confirmed',
  reopened: 'Reopened',
  closed: 'Closed',
  closed_unconfirmed: 'Closed (Unconfirmed)',
}

export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  return <Badge variant={ticketStatusVariant[status]}>{ticketStatusLabel[status]}</Badge>
}

const priorityVariant: Record<TicketPriority, BadgeVariant> = {
  low: 'muted',
  normal: 'default',
  high: 'warning',
  urgent: 'danger',
}

export function PriorityBadge({ priority }: { priority: TicketPriority }) {
  return (
    <Badge variant={priorityVariant[priority]}>
      {priority.charAt(0).toUpperCase() + priority.slice(1)}
    </Badge>
  )
}

const commitmentStatusVariant: Record<CommitmentStatus, BadgeVariant> = {
  pending: 'info',
  in_progress: 'warning',
  completed: 'success',
  overdue: 'danger',
  escalated: 'danger',
  cancelled: 'muted',
}

export function CommitmentStatusBadge({ status }: { status: CommitmentStatus }) {
  const labels: Record<CommitmentStatus, string> = {
    pending: 'Pending',
    in_progress: 'In Progress',
    completed: 'Completed',
    overdue: 'Overdue',
    escalated: 'Escalated',
    cancelled: 'Cancelled',
  }
  return <Badge variant={commitmentStatusVariant[status]}>{labels[status]}</Badge>
}

const outcomeVariant: Record<CallOutcome, BadgeVariant> = {
  answered: 'success',
  no_answer: 'danger',
  busy: 'warning',
  failed: 'danger',
  voicemail: 'muted',
  cancelled: 'muted',
}

export function CallOutcomeBadge({ outcome }: { outcome: CallOutcome }) {
  const labels: Record<CallOutcome, string> = {
    answered: 'Answered',
    no_answer: 'No Answer',
    busy: 'Busy',
    failed: 'Failed',
    voicemail: 'Voicemail',
    cancelled: 'Cancelled',
  }
  return <Badge variant={outcomeVariant[outcome]}>{labels[outcome]}</Badge>
}
