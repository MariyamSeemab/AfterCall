/**
 * React Query hooks. Pages use these and never import the repository or the mock data.
 *
 * Every hook reads the signed-in user, includes them in the query key (so one user's cached data is
 * never shown to another) and is disabled until someone is signed in. After any change, all active
 * queries are refreshed, which keeps counts, badges and lists consistent.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useAuth } from '@/context/AuthContext'
import type { TicketStatus } from '@/types'
import * as repo from './repository'
import type {
  AuditQuery,
  BusinessSettings,
  CallQuery,
  CommitmentQuery,
  CustomerQuery,
  EmployeeQuery,
  EscalationQuery,
  NewCommitment,
  NewEmployee,
  RecoveryQuery,
  SettingsGroup,
  TicketQuery,
  Viewer,
} from './types'

export { ApiError } from './repository'

/** Page size used when exporting, so the file holds every matching row and not just one page. */
const EXPORT_ALL = 100_000

function useViewer(): Viewer | null {
  const { user } = useAuth()
  return useMemo(
    () => (user ? { id: user.id, name: user.name, role: user.role, employeeId: user.employeeId } : null),
    [user],
  )
}

function useVk(): string {
  const viewer = useViewer()
  return viewer ? `${viewer.id}:${viewer.role}` : 'anonymous'
}

// ─── Tickets ─────────────────────────────────────────────────────────────────

export function useTickets(params: TicketQuery) {
  const viewer = useViewer()
  const vk = useVk()
  return useQuery({
    queryKey: ['tickets', 'list', vk, params],
    queryFn: () => repo.listTickets(viewer!, params),
    enabled: !!viewer,
    placeholderData: keepPreviousData,
  })
}

export function useTicketDetail(id: number) {
  const viewer = useViewer()
  const vk = useVk()
  return useQuery({
    queryKey: ['tickets', 'detail', vk, id],
    queryFn: () => repo.getTicketDetail(viewer!, id),
    enabled: !!viewer && Number.isFinite(id),
  })
}

export function useChangeTicketStatus() {
  const viewer = useViewer()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { id: number; to: TicketStatus }) => repo.changeTicketStatus(viewer!, v.id, v.to),
    onSuccess: () => qc.invalidateQueries(),
  })
}

export function useReassignTicket() {
  const viewer = useViewer()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { id: number; employeeId: number }) => repo.reassignTicket(viewer!, v.id, v.employeeId),
    onSuccess: () => qc.invalidateQueries(),
  })
}

export function useLogTicketActivity() {
  const viewer = useViewer()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { id: number; action: 'manual_call_initiated' | 'confirmation_request_resent' }) =>
      repo.logTicketActivity(viewer!, v.id, v.action),
    onSuccess: () => qc.invalidateQueries(),
  })
}

// ─── Commitments ─────────────────────────────────────────────────────────────

export function useCommitments(params: CommitmentQuery) {
  const viewer = useViewer()
  const vk = useVk()
  return useQuery({
    queryKey: ['commitments', 'list', vk, params],
    queryFn: () => repo.listCommitments(viewer!, params),
    enabled: !!viewer,
    placeholderData: keepPreviousData,
  })
}

export function useCreateCommitment() {
  const viewer = useViewer()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: NewCommitment) => repo.createCommitment(viewer!, input),
    onSuccess: () => qc.invalidateQueries(),
  })
}

export function useCompleteCommitment() {
  const viewer = useViewer()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => repo.completeCommitment(viewer!, id),
    onSuccess: () => qc.invalidateQueries(),
  })
}

export function useEscalateCommitment() {
  const viewer = useViewer()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => repo.escalateCommitment(viewer!, id),
    onSuccess: () => qc.invalidateQueries(),
  })
}

// ─── Escalations ─────────────────────────────────────────────────────────────

export function useEscalations(params: EscalationQuery) {
  const viewer = useViewer()
  const vk = useVk()
  return useQuery({
    queryKey: ['escalations', 'list', vk, params],
    queryFn: () => repo.listEscalations(viewer!, params),
    enabled: !!viewer,
    placeholderData: keepPreviousData,
  })
}

export function useReviewEscalation() {
  const viewer = useViewer()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => repo.reviewEscalation(viewer!, id),
    onSuccess: () => qc.invalidateQueries(),
  })
}

export function useResolveEscalation() {
  const viewer = useViewer()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { id: number; note: string }) => repo.resolveEscalation(viewer!, v.id, v.note),
    onSuccess: () => qc.invalidateQueries(),
  })
}

// ─── Employees ───────────────────────────────────────────────────────────────

export function useEmployees(params: EmployeeQuery) {
  const viewer = useViewer()
  const vk = useVk()
  return useQuery({
    queryKey: ['employees', 'list', vk, params],
    queryFn: () => repo.listEmployees(viewer!, params),
    enabled: !!viewer,
    placeholderData: keepPreviousData,
  })
}

/** For the reassign and owner pickers. Pass `enabled: false` until the dialog opens. */
export function useAssignableEmployees(enabled = true) {
  const viewer = useViewer()
  const vk = useVk()
  return useQuery({
    queryKey: ['employees', 'assignable', vk],
    queryFn: () => repo.listAssignableEmployees(viewer!),
    enabled: !!viewer && enabled,
  })
}

export function useCreateEmployee() {
  const viewer = useViewer()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: NewEmployee) => repo.createEmployee(viewer!, input),
    onSuccess: () => qc.invalidateQueries(),
  })
}

export function useSetEmployeeActive() {
  const viewer = useViewer()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { id: number; active: boolean }) => repo.setEmployeeActive(viewer!, v.id, v.active),
    onSuccess: () => qc.invalidateQueries(),
  })
}

// ─── Customers ───────────────────────────────────────────────────────────────

export function useCustomers(params: CustomerQuery) {
  const viewer = useViewer()
  const vk = useVk()
  return useQuery({
    queryKey: ['customers', 'list', vk, params],
    queryFn: () => repo.listCustomers(viewer!, params),
    enabled: !!viewer,
    placeholderData: keepPreviousData,
  })
}

export function useCustomerLanguages() {
  const viewer = useViewer()
  const vk = useVk()
  return useQuery({
    queryKey: ['customers', 'languages', vk],
    queryFn: () => repo.listCustomerLanguages(viewer!),
    enabled: !!viewer,
  })
}

export function useCustomerDetail(id: number | null) {
  const viewer = useViewer()
  const vk = useVk()
  return useQuery({
    queryKey: ['customers', 'detail', vk, id],
    queryFn: () => repo.getCustomerDetail(viewer!, id!),
    enabled: !!viewer && id !== null,
  })
}

// ─── Calls ───────────────────────────────────────────────────────────────────

export function useCalls(params: CallQuery) {
  const viewer = useViewer()
  const vk = useVk()
  return useQuery({
    queryKey: ['calls', 'list', vk, params],
    queryFn: () => repo.listCalls(viewer!, params),
    enabled: !!viewer,
    placeholderData: keepPreviousData,
  })
}

export function useCallStats() {
  const viewer = useViewer()
  const vk = useVk()
  return useQuery({
    queryKey: ['calls', 'stats', vk],
    queryFn: () => repo.getCallStats(viewer!),
    enabled: !!viewer,
  })
}

// ─── Audit log ───────────────────────────────────────────────────────────────

// ─── AI agent, recovery queue, transcripts ───────────────────────────────────

export function useAiAgentStatus() {
  const viewer = useViewer()
  const vk = useVk()
  return useQuery({
    queryKey: ['ai-agent', 'status', vk],
    queryFn: () => repo.getAiAgentStatus(viewer!),
    enabled: !!viewer,
    // The chip should reflect calls as they start and finish.
    refetchInterval: 15_000,
  })
}

export function useSetAiAgentPaused() {
  const viewer = useViewer()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (paused: boolean) => repo.setAiAgentPaused(viewer!, paused),
    onSuccess: () => qc.invalidateQueries(),
  })
}

export function useRecoveryAttempts(params: RecoveryQuery) {
  const viewer = useViewer()
  const vk = useVk()
  return useQuery({
    queryKey: ['recovery', 'list', vk, params],
    queryFn: () => repo.listRecoveryAttempts(viewer!, params),
    enabled: !!viewer,
    placeholderData: keepPreviousData,
  })
}

export function useCancelRecoveryAttempt() {
  const viewer = useViewer()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => repo.cancelRecoveryAttempt(viewer!, id),
    onSuccess: () => qc.invalidateQueries(),
  })
}

/** Loads one call's transcript. Pass null to skip (for example until a panel is opened). */
export function useCallTranscript(callId: number | null) {
  const viewer = useViewer()
  const vk = useVk()
  return useQuery({
    queryKey: ['calls', 'transcript', vk, callId],
    queryFn: () => repo.getCallTranscript(viewer!, callId!),
    enabled: !!viewer && callId !== null,
  })
}

export function useAuditLog(params: AuditQuery) {
  const viewer = useViewer()
  const vk = useVk()
  return useQuery({
    queryKey: ['audit', 'list', vk, params],
    queryFn: () => repo.listAuditLog(viewer!, params),
    enabled: !!viewer,
    placeholderData: keepPreviousData,
  })
}

// ─── Dashboard and analytics ─────────────────────────────────────────────────

export function useDashboardSummary(enabled = true) {
  const viewer = useViewer()
  const vk = useVk()
  return useQuery({
    queryKey: ['dashboard', 'summary', vk],
    queryFn: () => repo.getDashboardSummary(viewer!),
    enabled: !!viewer && enabled,
  })
}

export function useMyDashboard(enabled = true) {
  const viewer = useViewer()
  const vk = useVk()
  return useQuery({
    queryKey: ['dashboard', 'me', vk],
    queryFn: () => repo.getMyDashboard(viewer!),
    enabled: !!viewer && enabled,
  })
}

export function useTeamWorkload(enabled = true) {
  const viewer = useViewer()
  const vk = useVk()
  return useQuery({
    queryKey: ['dashboard', 'team-workload', vk],
    queryFn: () => repo.getTeamWorkload(viewer!),
    enabled: !!viewer && enabled,
  })
}

export function useAdminSummary(enabled = true) {
  const viewer = useViewer()
  const vk = useVk()
  return useQuery({
    queryKey: ['dashboard', 'admin', vk],
    queryFn: () => repo.getAdminSummary(viewer!),
    enabled: !!viewer && enabled,
  })
}

export function useAnalytics() {
  const viewer = useViewer()
  const vk = useVk()
  return useQuery({
    queryKey: ['analytics', vk],
    queryFn: () => repo.getAnalytics(viewer!),
    enabled: !!viewer,
  })
}

// ─── Notifications ───────────────────────────────────────────────────────────

export type { NotificationItem as Notification } from './types'

export function useNotifications() {
  const viewer = useViewer()
  const vk = useVk()
  const qc = useQueryClient()
  const query = useQuery({
    queryKey: ['notifications', vk],
    queryFn: () => repo.listNotifications(viewer!),
    enabled: !!viewer,
    // The bell stays current without a page reload. A real backend can swap this for a stream.
    refetchInterval: 30_000,
  })

  const refresh = () => qc.invalidateQueries({ queryKey: ['notifications'] })
  const read = useMutation({ mutationFn: (id: string) => repo.markNotificationRead(viewer!, id), onSuccess: refresh })
  const readAll = useMutation({ mutationFn: () => repo.markAllNotificationsRead(viewer!), onSuccess: refresh })
  const dismissOne = useMutation({ mutationFn: (id: string) => repo.dismissNotification(viewer!, id), onSuccess: refresh })

  const notifications = query.data?.items ?? []
  return {
    notifications,
    unreadCount: notifications.filter((n) => !n.read).length,
    isLoading: query.isLoading,
    markRead: (id: string) => read.mutate(id),
    markAllRead: () => readAll.mutate(),
    dismiss: (id: string) => dismissOne.mutate(id),
  }
}

// ─── Search ──────────────────────────────────────────────────────────────────

export function useGlobalSearch(query: string) {
  const viewer = useViewer()
  const vk = useVk()
  return useQuery({
    queryKey: ['search', vk, query],
    queryFn: () => repo.searchEverything(viewer!, query),
    enabled: !!viewer && query.trim().length >= 2,
    placeholderData: keepPreviousData,
  })
}

// ─── Business and settings ───────────────────────────────────────────────────

export function useBusiness() {
  const viewer = useViewer()
  const vk = useVk()
  return useQuery({
    queryKey: ['business', vk],
    queryFn: () => repo.getBusiness(viewer!),
    enabled: !!viewer,
    staleTime: 5 * 60_000,
  })
}

export function useSettings() {
  const viewer = useViewer()
  const vk = useVk()
  return useQuery({
    queryKey: ['settings', vk],
    queryFn: () => repo.getSettings(viewer!),
    enabled: !!viewer,
  })
}

/** One settings group and its new value, for example { group: 'hours', value: { open, close, days } }. */
export type SettingsUpdate = { [G in SettingsGroup]: { group: G; value: BusinessSettings[G] } }[SettingsGroup]

export function useUpdateSettings() {
  const viewer = useViewer()
  const qc = useQueryClient()
  return useMutation({
    // The union above guarantees the value matches its group; TypeScript cannot correlate them here.
    mutationFn: (v: SettingsUpdate) => repo.updateSettings(viewer!, v.group, v.value as never),
    onSuccess: () => qc.invalidateQueries(),
  })
}

// ─── Export ──────────────────────────────────────────────────────────────────

type NoPaging<T> = Omit<T, 'page' | 'page_size'>

/** Fetches every row that matches the filters, for CSV export. A real backend exposes /export endpoints. */
export function useExport() {
  const viewer = useViewer()
  const all = { page: 1, page_size: EXPORT_ALL }
  return {
    tickets: (p: NoPaging<TicketQuery>) => repo.listTickets(viewer!, { ...p, ...all }).then((r) => r.items),
    calls: (p: NoPaging<CallQuery>) => repo.listCalls(viewer!, { ...p, ...all }).then((r) => r.items),
    commitments: (p: NoPaging<CommitmentQuery>) => repo.listCommitments(viewer!, { ...p, ...all }).then((r) => r.items),
    escalations: (p: NoPaging<EscalationQuery>) => repo.listEscalations(viewer!, { ...p, ...all }).then((r) => r.items),
    customers: (p: NoPaging<CustomerQuery>) => repo.listCustomers(viewer!, { ...p, ...all }).then((r) => r.items),
    audit: (p: NoPaging<AuditQuery>) => repo.listAuditLog(viewer!, { ...p, ...all }).then((r) => r.items),
    employees: (p: EmployeeQuery) => repo.listEmployees(viewer!, p).then((r) => r.items),
  }
}
