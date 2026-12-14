import { createContext, useContext, useState } from 'react'
import { mockCommitments, mockEscalations, mockTickets } from '@/lib/mockData'
import { useAuth } from '@/context/AuthContext'
import { canAccessUrl, canViewTicket } from '@/lib/permissions'

export type Notification = {
  id: string
  type: 'overdue' | 'escalation' | 'unconfirmed' | 'info'
  title: string
  message: string
  link?: string
  /** Ticket this alert is about, used to hide it from agents who don't own the ticket. */
  ticketId?: number
  read: boolean
  time: string
}

type NotificationContextValue = {
  notifications: Notification[]
  unreadCount: number
  markRead: (id: string) => void
  markAllRead: () => void
  dismiss: (id: string) => void
}

const NotificationContext = createContext<NotificationContextValue>({
  notifications: [], unreadCount: 0,
  markRead: () => {}, markAllRead: () => {}, dismiss: () => {},
})

function buildInitial(): Notification[] {
  const items: Notification[] = []

  // Overdue commitments
  mockCommitments
    .filter((c) => c.status === 'overdue')
    .forEach((c) => {
      items.push({
        id: `commitment-${c.id}`,
        type: 'overdue',
        title: 'Commitment Overdue',
        message: `${c.owner_name ?? 'Unassigned'}: "${c.description}" on ${c.ticket_number}`,
        link: `/tickets/${c.ticket_id}`,
        ticketId: c.ticket_id,
        read: false,
        time: c.due_at,
      })
    })

  // Open escalations
  mockEscalations
    .filter((e) => e.status !== 'resolved')
    .forEach((e) => {
      items.push({
        id: `escalation-${e.id}`,
        type: 'escalation',
        title: `Level ${e.level} Escalation`,
        message: `${e.ticket_number}: ${e.reason}`,
        link: `/escalations`,
        read: false,
        time: e.created_at,
      })
    })

  // Tickets pending customer confirmation
  mockTickets
    .filter((t) => t.status === 'resolved_pending_customer_confirmation')
    .forEach((t) => {
      items.push({
        id: `unconfirmed-${t.id}`,
        type: 'unconfirmed',
        title: 'Awaiting Customer Confirmation',
        message: `${t.ticket_number}: ${t.summary}`,
        link: `/tickets/${t.id}`,
        ticketId: t.id,
        read: false,
        time: t.updated_at,
      })
    })

  return items
}

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const [all, setNotifications] = useState<Notification[]>(buildInitial)

  // Only show alerts that link to a page this role can open.
  // Agents also only get alerts about tickets assigned to them.
  const notifications = all.filter((n) => {
    if (n.link && !canAccessUrl(user?.role, n.link)) return false
    if (n.ticketId !== undefined) {
      const ticket = mockTickets.find((t) => t.id === n.ticketId)
      return !!ticket && canViewTicket(user, ticket)
    }
    return true
  })
  const unreadCount = notifications.filter((n) => !n.read).length

  function markRead(id: string) {
    setNotifications((prev) => prev.map((n) => n.id === id ? { ...n, read: true } : n))
  }

  function markAllRead() {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
  }

  function dismiss(id: string) {
    setNotifications((prev) => prev.filter((n) => n.id !== id))
  }

  return (
    <NotificationContext.Provider value={{ notifications, unreadCount, markRead, markAllRead, dismiss }}>
      {children}
    </NotificationContext.Provider>
  )
}

export function useNotifications() {
  return useContext(NotificationContext)
}
