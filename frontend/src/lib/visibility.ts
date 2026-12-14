import { useMemo } from 'react'
import { useAuth } from '@/context/AuthContext'
import { mockTickets } from '@/lib/mockData'
import { canViewTicket } from '@/lib/permissions'

/** Tickets the signed-in user may see. Agents get only their own; other roles get all. */
export function useVisibleTickets() {
  const { user } = useAuth()
  return useMemo(() => mockTickets.filter((t) => canViewTicket(user, t)), [user])
}
