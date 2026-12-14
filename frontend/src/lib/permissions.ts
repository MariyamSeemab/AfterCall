export type Role = 'admin' | 'manager' | 'supervisor' | 'agent' | 'viewer'

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Administrator',
  manager: 'Manager',
  supervisor: 'Supervisor',
  agent: 'Agent',
  viewer: 'Viewer',
}

// Roles allowed to open each top-level route. Routes not listed are open to every signed-in user.
const OPERATIONS: Role[] = ['manager', 'supervisor', 'agent', 'viewer']
// Admins get read-only oversight of tickets, calls, commitments and customers
// (see ACTIONS below for what they cannot change).
const OVERSIGHT: Role[] = ['admin', ...OPERATIONS]

export const ROUTE_ROLES: Record<string, Role[]> = {
  // Visibility: who can open the page.
  '/calls': OVERSIGHT,
  '/recovery': ['admin', 'manager', 'supervisor'],
  '/tickets': OVERSIGHT,
  '/commitments': OVERSIGHT,
  '/customers': OVERSIGHT,
  // Oversight
  '/escalations': ['admin', 'manager', 'supervisor'],
  '/analytics': ['admin', 'manager', 'supervisor'],
  // Team management
  '/employees': ['admin', 'manager'],
  // System administration
  '/audit-log': ['admin'],
  '/settings': ['admin'],
}

export function canAccess(role: Role | undefined, path: string): boolean {
  if (!role) return false
  const allowed = ROUTE_ROLES[path]
  return !allowed || allowed.includes(role)
}

// Control: who can change things. Kept separate from page access so a role can see a page
// (admin on Tickets) without being able to act on it.
export type Action =
  | 'ticket.update'      // change status, add notes, call the customer
  | 'ticket.reassign'
  | 'commitment.update'  // create or complete commitments
  | 'escalation.update'  // review or resolve escalations
  | 'employee.manage'
  | 'settings.update'
  | 'recovery.update'    // cancel a scheduled callback
  | 'ai.control'         // pause or resume the AI agent's automatic callbacks

const ACTIONS: Record<Action, Role[]> = {
  'ticket.update':     ['manager', 'supervisor', 'agent'],
  'ticket.reassign':   ['manager', 'supervisor'],
  'commitment.update': ['manager', 'supervisor', 'agent'],
  'escalation.update': ['admin', 'manager', 'supervisor'],
  'employee.manage':   ['admin', 'manager'],
  'settings.update':   ['admin'],
  'recovery.update':   ['manager', 'supervisor'],
  'ai.control':        ['admin', 'manager'],
}

/** Call transcripts contain the customer's own words, so viewers do not get them. */
export function canReadTranscripts(role: Role | undefined): boolean {
  return role === 'admin' || role === 'manager' || role === 'supervisor' || role === 'agent'
}

/** Business-wide dashboard numbers. Agents get their own summary instead. */
export function canReadDashboardSummary(role: Role | undefined): boolean {
  return role === 'admin' || role === 'manager' || role === 'supervisor' || role === 'viewer'
}

export function can(role: Role | undefined, action: Action): boolean {
  return !!role && ACTIONS[action].includes(role)
}

type Viewer = { role: Role; employeeId?: number } | null | undefined

/** Agents see only tickets assigned to them. Every other role that can open Tickets sees all of them. */
export function canViewTicket(user: Viewer, ticket: { assigned_to: { id: number } | null }): boolean {
  if (!user) return false
  if (user.role === 'agent') return user.employeeId !== undefined && ticket.assigned_to?.id === user.employeeId
  return true
}

/** Same check for a full URL such as "/tickets/4?x=1", using its first path segment. */
export function canAccessUrl(role: Role | undefined, url: string): boolean {
  const first = url.split(/[?#]/)[0].split('/')[1] ?? ''
  return canAccess(role, `/${first}`)
}

// Roles that may change data (viewers are read-only).
export function canEdit(role: Role | undefined): boolean {
  return !!role && role !== 'viewer'
}
