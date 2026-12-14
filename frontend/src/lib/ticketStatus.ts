import type { TicketStatus } from '@/types'

/**
 * Moves a person may make. Must match USER_TRANSITIONS in backend/app/services/ticket_state.py.
 *
 * 'customer_confirmed' and 'closed_unconfirmed' are absent on purpose. Only the customer's explicit
 * reply can confirm a resolution, and nothing closes a ticket just because the customer is silent.
 */
export const STATUS_TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  new:                                    ['assigned'],
  assigned:                               ['in_progress'],
  in_progress:                            ['waiting_for_customer', 'resolved_pending_customer_confirmation', 'escalated'],
  waiting_for_customer:                   ['in_progress', 'escalated'],
  escalated:                              ['in_progress', 'resolved_pending_customer_confirmation'],
  resolved_pending_customer_confirmation: ['reopened'],
  customer_confirmed:                     ['closed'],
  reopened:                               ['in_progress', 'escalated'],
  closed:                                 [],
  closed_unconfirmed:                     ['reopened'],
}

export const SYSTEM_ONLY_STATUSES: TicketStatus[] = ['customer_confirmed', 'closed_unconfirmed']

export const STATUS_LABEL: Partial<Record<TicketStatus, string>> = {
  assigned: 'Assigned',
  in_progress: 'In Progress',
  waiting_for_customer: 'Waiting for Customer',
  escalated: 'Escalated',
  resolved_pending_customer_confirmation: 'Mark Resolved (Pending Confirmation)',
  customer_confirmed: 'Customer Confirmed',
  reopened: 'Reopen',
  closed: 'Close',
}

const FINISHED: TicketStatus[] = ['closed', 'customer_confirmed', 'closed_unconfirmed']

/** A ticket is open until it is closed or the customer has confirmed it. */
export function isOpenStatus(status: TicketStatus): boolean {
  return !FINISHED.includes(status)
}
