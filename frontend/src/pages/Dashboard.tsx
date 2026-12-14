import { useNavigate } from 'react-router-dom'
import {
  PhoneMissed, Ticket, Clock, AlertTriangle,
  CheckCircle2, TrendingUp, XCircle, PhoneCall, ArrowRight, ClipboardList,
  Users, UserX, ScrollText,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, Legend,
} from 'recharts'
import { TopBar } from '@/components/layout/TopBar'
import { StatCard } from '@/components/ui/StatCard'
import { Card, CardHeader, CardTitle, CardBody } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { SkeletonBlock } from '@/components/ui/Skeleton'
import { TicketStatusBadge, PriorityBadge, CommitmentStatusBadge } from '@/components/ui/Badge'
import {
  useAdminSummary,
  useAuditLog,
  useCommitments,
  useDashboardSummary,
  useEmployees,
  useEscalations,
  useMyDashboard,
  useTeamWorkload,
  useTickets,
} from '@/lib/data/hooks'
import { formatTimeAgo, formatDateTime } from '@/lib/utils'
import { useAuth } from '@/context/AuthContext'
import { canAccess } from '@/lib/permissions'
import { useChartTheme } from '@/lib/useChartTheme'
import type { Role } from '@/lib/permissions'
import type { Ticket as TicketType, Commitment, Escalation } from '@/types'

const PIE_COLORS = ['#3b82f6', '#f59e0b', '#ef4444', '#10b981', '#6366f1', '#8b5cf6', '#64748b']

type Kpi = {
  label: string
  value: string | number
  icon: LucideIcon
  variant: 'default' | 'danger' | 'warning' | 'success'
  to?: string
}

const VIEW: Record<Role, { title: string; subtitle: string }> = {
  admin:      { title: 'Admin Console',   subtitle: 'Team, access and system activity for ABC Computer Care' },
  manager:    { title: 'Overview',        subtitle: 'Real-time operational snapshot for ABC Computer Care' },
  supervisor: { title: 'Supervisor Desk', subtitle: 'Escalations and commitments that need your attention' },
  agent:      { title: 'My Workload',     subtitle: 'Your assigned tickets and commitments' },
  viewer:     { title: 'Overview',        subtitle: 'Read-only summary of call recovery performance' },
}

const pct = (v: number) => `${Math.round(v * 100)}%`

export function Dashboard() {
  const { user } = useAuth()
  const role: Role = user?.role ?? 'viewer'
  const { title, subtitle } = VIEW[role]

  return (
    <div>
      <TopBar title={title} subtitle={subtitle} />
      <div className="p-6 space-y-6">
        {role === 'admin' && <AdminDashboard />}
        {role === 'manager' && <ManagerDashboard />}
        {role === 'supervisor' && <SupervisorDashboard />}
        {role === 'agent' && <AgentDashboard />}
        {role === 'viewer' && <ViewerDashboard />}
      </div>
    </div>
  )
}

// ─── Role views ──────────────────────────────────────────────────────────────

function AdminDashboard() {
  const summary = useAdminSummary()
  const s = summary.data
  const employees = useEmployees({})
  const audit = useAuditLog({ page: 1, page_size: 6, sort: 'created_at', order: 'desc' })

  const kpis: Kpi[] | undefined = s && [
    { label: 'Active Employees', value: s.active_employees, icon: Users, variant: 'success', to: '/employees' },
    { label: 'Inactive Employees', value: s.inactive_employees, icon: UserX, variant: 'warning', to: '/employees?active=inactive' },
    { label: 'Audit Events (7d)', value: s.audit_events_7d, icon: ScrollText, variant: 'default', to: '/audit-log' },
    { label: 'Open Escalations', value: s.open_escalations, icon: AlertTriangle, variant: 'danger', to: '/escalations' },
  ]

  return (
    <>
      <KpiGrid kpis={kpis} error={summary.error} onRetry={() => summary.refetch()} />
      <Charts />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Recent Audit Activity</CardTitle>
            <ViewAll to="/audit-log" />
          </CardHeader>
          <ListBody isLoading={audit.isLoading} error={audit.error} onRetry={() => audit.refetch()}>
            {(audit.data?.items ?? []).length === 0 ? (
              <EmptyState icon={ScrollText} title="No audit entries yet." />
            ) : (
              <AuditRows items={audit.data?.items ?? []} />
            )}
          </ListBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Team &amp; Access</CardTitle>
            <ViewAll to="/employees" />
          </CardHeader>
          <ListBody isLoading={employees.isLoading} error={employees.error} onRetry={() => employees.refetch()}>
            {(employees.data?.items ?? []).length === 0 ? (
              <EmptyState icon={Users} title="No employees configured." />
            ) : (
              <TeamAccessRows employees={employees.data?.items ?? []} />
            )}
          </ListBody>
        </Card>
      </div>
    </>
  )
}

function ManagerDashboard() {
  const summary = useDashboardSummary()
  const s = summary.data
  const tickets = useTickets({ page: 1, page_size: 4, sort: 'created_at', order: 'desc' })
  const commitments = useCommitments({ status: 'attention', page: 1, page_size: 5 })
  const workload = useTeamWorkload()

  const kpis: Kpi[] | undefined = s && [
    { label: 'Missed Calls Today', value: s.missed_calls_today, icon: PhoneMissed, variant: 'danger', to: '/calls' },
    { label: 'Recovery Rate', value: pct(s.recovery_contact_rate), icon: PhoneCall, variant: 'success' },
    { label: 'Open Tickets', value: s.open_tickets, icon: Ticket, variant: 'warning', to: '/tickets?status=open' },
    { label: 'Overdue Commitments', value: s.overdue_commitments, icon: Clock, variant: 'danger', to: '/commitments?status=overdue' },
    { label: 'Open Escalations', value: s.open_escalations, icon: AlertTriangle, variant: 'danger', to: '/escalations?status=active' },
    { label: 'Confirmation Rate', value: pct(s.customer_confirmation_rate), icon: CheckCircle2, variant: 'success' },
    { label: 'Unconfirmed Resolutions', value: s.unconfirmed_resolutions, icon: XCircle, variant: 'warning', to: '/tickets?status=resolved_pending_customer_confirmation' },
    { label: 'Ticket Conversion', value: pct(s.ticket_conversion_rate), icon: TrendingUp, variant: 'default' },
  ]

  return (
    <>
      <KpiGrid kpis={kpis} error={summary.error} onRetry={() => summary.refetch()} />
      <Charts />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <TicketList title="Recent Tickets" query={tickets} />
        <CommitmentList title="Commitments Needing Attention" query={commitments} />
      </div>
      <TeamWorkload query={workload} />
    </>
  )
}

function SupervisorDashboard() {
  const summary = useDashboardSummary()
  const s = summary.data
  const escalations = useEscalations({ status: 'active', page: 1, page_size: 5 })
  const commitments = useCommitments({ status: 'attention', page: 1, page_size: 5 })
  const tickets = useTickets({ page: 1, page_size: 4, sort: 'created_at', order: 'desc' })

  const kpis: Kpi[] | undefined = s && [
    { label: 'Open Escalations', value: s.open_escalations, icon: AlertTriangle, variant: 'danger', to: '/escalations?status=active' },
    { label: 'Overdue Commitments', value: s.overdue_commitments, icon: Clock, variant: 'danger', to: '/commitments?status=overdue' },
    { label: 'Unconfirmed Resolutions', value: s.unconfirmed_resolutions, icon: XCircle, variant: 'warning', to: '/tickets?status=resolved_pending_customer_confirmation' },
    { label: 'Open Tickets', value: s.open_tickets, icon: Ticket, variant: 'warning', to: '/tickets?status=open' },
  ]

  return (
    <>
      <KpiGrid kpis={kpis} error={summary.error} onRetry={() => summary.refetch()} />
      <EscalationList query={escalations} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <CommitmentList title="Commitments Needing Attention" query={commitments} />
        <TicketList title="Recent Tickets" query={tickets} />
      </div>
    </>
  )
}

function AgentDashboard() {
  const mine = useMyDashboard()
  const s = mine.data
  // The server already limits both lists to this agent's own work.
  const tickets = useTickets({ status: 'open', page: 1, page_size: 5, sort: 'created_at', order: 'desc' })
  const commitments = useCommitments({ status: 'attention', page: 1, page_size: 5 })

  const kpis: Kpi[] | undefined = s && [
    { label: 'My Open Tickets', value: s.open_tickets, icon: Ticket, variant: 'warning', to: '/tickets?status=open' },
    { label: 'My Open Commitments', value: s.open_commitments, icon: ClipboardList, variant: 'default', to: '/commitments?status=attention' },
    { label: 'My Overdue', value: s.overdue_commitments, icon: Clock, variant: 'danger', to: '/commitments?status=overdue' },
    { label: 'Missed Calls Today', value: s.missed_calls_today, icon: PhoneMissed, variant: 'danger', to: '/calls' },
  ]

  return (
    <>
      <KpiGrid kpis={kpis} error={mine.error} onRetry={() => mine.refetch()} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <TicketList title="My Tickets" query={tickets} empty="No open tickets assigned to you." />
        <CommitmentList title="My Commitments" query={commitments} empty="You have no open commitments." />
      </div>
    </>
  )
}

function ViewerDashboard() {
  const summary = useDashboardSummary()
  const s = summary.data
  const kpis: Kpi[] | undefined = s && [
    { label: 'Missed Calls Today', value: s.missed_calls_today, icon: PhoneMissed, variant: 'danger', to: '/calls' },
    { label: 'Recovery Rate', value: pct(s.recovery_contact_rate), icon: PhoneCall, variant: 'success' },
    { label: 'Open Tickets', value: s.open_tickets, icon: Ticket, variant: 'warning', to: '/tickets?status=open' },
    { label: 'Confirmation Rate', value: pct(s.customer_confirmation_rate), icon: CheckCircle2, variant: 'success' },
  ]
  return (
    <>
      <KpiGrid kpis={kpis} error={summary.error} onRetry={() => summary.refetch()} />
      <Charts />
    </>
  )
}

// ─── Shared pieces ───────────────────────────────────────────────────────────

function KpiGrid({ kpis, error, onRetry }: { kpis: Kpi[] | undefined; error: unknown; onRetry: () => void }) {
  if (error) {
    return <Card><ErrorState error={error} onRetry={onRetry} /></Card>
  }
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {kpis
        ? kpis.map((k) => <KpiCard key={k.label} kpi={k} />)
        : Array.from({ length: 4 }).map((_, i) => <SkeletonBlock key={i} />)}
    </div>
  )
}

function KpiCard({ kpi }: { kpi: Kpi }) {
  const navigate = useNavigate()
  const { user } = useAuth()
  // Only link to pages this role can actually open.
  const path = kpi.to ? `/${kpi.to.split(/[?#]/)[0].split('/')[1]}` : null
  const target = kpi.to && path && canAccess(user?.role, path) ? kpi.to : null
  const card = <StatCard label={kpi.label} value={kpi.value} icon={kpi.icon} variant={kpi.variant} />

  if (!target) return card
  return (
    <div
      role="link"
      tabIndex={0}
      onClick={() => navigate(target)}
      onKeyDown={(e) => { if (e.key === 'Enter') navigate(target) }}
      className="cursor-pointer"
    >
      {card}
    </div>
  )
}

function Charts() {
  const chart = useChartTheme()
  const summary = useDashboardSummary()
  const s = summary.data

  if (summary.error) {
    return <Card><ErrorState error={summary.error} onRetry={() => summary.refetch()} /></Card>
  }
  if (!s) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <SkeletonBlock className="h-72 lg:col-span-2" />
        <SkeletonBlock className="h-72" />
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Calls This Week</CardTitle>
          <span className="text-xs text-slate-500">Missed vs Recovered</span>
        </CardHeader>
        <CardBody>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={s.calls_trend}>
              <defs>
                <linearGradient id="colorMissed" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="colorRecovered" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
              <XAxis dataKey="date" tick={chart.axisTick} axisLine={false} tickLine={false} />
              <YAxis tick={chart.axisTick} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={chart.tooltipContent} labelStyle={chart.tooltipLabel} />
              <Area type="monotone" dataKey="missed" name="Missed" stroke="#ef4444" fill="url(#colorMissed)" strokeWidth={2} />
              <Area type="monotone" dataKey="recovered" name="Recovered" stroke="#3b82f6" fill="url(#colorRecovered)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </CardBody>
      </Card>

      <Card>
        <CardHeader><CardTitle>Tickets by Category</CardTitle></CardHeader>
        <CardBody>
          <ResponsiveContainer width="100%" height={220}>
            <PieChart>
              <Pie data={s.tickets_by_category} dataKey="count" nameKey="category" cx="50%" cy="50%" innerRadius={55} outerRadius={80} paddingAngle={3}>
                {s.tickets_by_category.map((_, i) => (
                  <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip contentStyle={chart.tooltipContent} />
              <Legend iconType="circle" iconSize={8} wrapperStyle={chart.legendSmall} />
            </PieChart>
          </ResponsiveContainer>
        </CardBody>
      </Card>
    </div>
  )
}

function ViewAll({ to }: { to: string }) {
  const navigate = useNavigate()
  const { user } = useAuth()
  if (!canAccess(user?.role, to)) return null
  return (
    <button
      type="button"
      onClick={() => navigate(to)}
      className="flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 transition-colors"
    >
      View all <ArrowRight className="h-3 w-3" />
    </button>
  )
}

/** Shows a loading placeholder or an error inside a list card, otherwise the content. */
function ListBody({ isLoading, error, onRetry, children }: { isLoading: boolean; error: unknown; onRetry: () => void; children: React.ReactNode }) {
  if (error) return <ErrorState error={error} onRetry={onRetry} />
  if (isLoading) {
    return (
      <div className="p-4 space-y-3">
        <SkeletonBlock className="h-12" /><SkeletonBlock className="h-12" /><SkeletonBlock className="h-12" />
      </div>
    )
  }
  return <>{children}</>
}

type ListQuery<T> = { data?: { items: T[] }; isLoading: boolean; error: unknown; refetch: () => unknown }

function TicketList({ title, query, empty = 'No tickets to show.' }: { title: string; query: ListQuery<TicketType>; empty?: string }) {
  const navigate = useNavigate()
  const items = query.data?.items ?? []
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <ViewAll to="/tickets" />
      </CardHeader>
      <ListBody isLoading={query.isLoading} error={query.error} onRetry={() => query.refetch()}>
        {items.length === 0 ? (
          <EmptyState icon={Ticket} title={empty} />
        ) : (
          <div className="divide-y divide-slate-800/60">
            {items.map((t) => (
              <div
                key={t.id}
                role="link"
                tabIndex={0}
                onClick={() => navigate(`/tickets/${t.id}`)}
                onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/tickets/${t.id}`) }}
                className="px-5 py-3 flex items-start justify-between gap-3 hover:bg-slate-800/40 cursor-pointer transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono text-blue-400">{t.ticket_number}</span>
                    <PriorityBadge priority={t.priority} />
                  </div>
                  <p className="text-sm text-slate-200 mt-0.5 truncate">{t.summary}</p>
                  <p className="text-xs text-slate-500">{t.customer_name} · {formatTimeAgo(t.created_at)}</p>
                </div>
                <TicketStatusBadge status={t.status} />
              </div>
            ))}
          </div>
        )}
      </ListBody>
    </Card>
  )
}

function CommitmentList({ title, query, empty = 'No commitments need attention.' }: { title: string; query: ListQuery<Commitment>; empty?: string }) {
  const navigate = useNavigate()
  const items = query.data?.items ?? []
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <ViewAll to="/commitments" />
      </CardHeader>
      <ListBody isLoading={query.isLoading} error={query.error} onRetry={() => query.refetch()}>
        {items.length === 0 ? (
          <EmptyState icon={Clock} title={empty} />
        ) : (
          <div className="divide-y divide-slate-800/60">
            {items.map((c) => (
              <div
                key={c.id}
                role="link"
                tabIndex={0}
                onClick={() => navigate(`/tickets/${c.ticket_id}`)}
                onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/tickets/${c.ticket_id}`) }}
                className="px-5 py-3 flex items-start justify-between gap-3 hover:bg-slate-800/40 cursor-pointer transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono text-blue-400">{c.ticket_number}</span>
                    <CommitmentStatusBadge status={c.status} />
                  </div>
                  <p className="text-sm text-slate-200 mt-0.5 truncate">{c.description}</p>
                  <p className="text-xs text-slate-500">{c.owner_name ?? 'Unassigned'} · Due {formatDateTime(c.due_at)}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </ListBody>
    </Card>
  )
}

function EscalationList({ query }: { query: ListQuery<Escalation> }) {
  const navigate = useNavigate()
  const items = query.data?.items ?? []
  return (
    <Card>
      <CardHeader>
        <CardTitle>Escalations Awaiting Action</CardTitle>
        <ViewAll to="/escalations" />
      </CardHeader>
      <ListBody isLoading={query.isLoading} error={query.error} onRetry={() => query.refetch()}>
        {items.length === 0 ? (
          <EmptyState icon={AlertTriangle} title="No active escalations." />
        ) : (
          <div className="divide-y divide-slate-800/60">
            {items.map((e) => (
              <div
                key={e.id}
                role="link"
                tabIndex={0}
                onClick={() => navigate('/escalations')}
                onKeyDown={(ev) => { if (ev.key === 'Enter') navigate('/escalations') }}
                className="px-5 py-3 flex items-start justify-between gap-3 hover:bg-slate-800/40 cursor-pointer transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono text-blue-400">{e.ticket_number}</span>
                    <span className="text-xs text-orange-400">Level {e.level}</span>
                  </div>
                  <p className="text-sm text-slate-200 mt-0.5 truncate">{e.reason}</p>
                  <p className="text-xs text-slate-500">{e.assigned_manager_name ?? 'Unassigned'} · {formatTimeAgo(e.created_at)}</p>
                </div>
                <span className="text-xs capitalize text-slate-400 shrink-0">{e.status.replace('_', ' ')}</span>
              </div>
            ))}
          </div>
        )}
      </ListBody>
    </Card>
  )
}

/** Manager view: how much open work each active team member is carrying. */
function TeamWorkload({ query }: { query: { data?: { items: { employee: { id: number; name: string }; open_tickets: number }[] }; isLoading: boolean; error: unknown; refetch: () => unknown } }) {
  const navigate = useNavigate()
  const team = query.data?.items ?? []
  const max = Math.max(1, ...team.map((t) => t.open_tickets))

  return (
    <Card>
      <CardHeader>
        <CardTitle>Team Workload</CardTitle>
        <ViewAll to="/employees" />
      </CardHeader>
      <ListBody isLoading={query.isLoading} error={query.error} onRetry={() => query.refetch()}>
        {team.length === 0 ? (
          <EmptyState icon={Users} title="No active team members." />
        ) : (
          <div className="divide-y divide-slate-800/60">
            {team.map(({ employee, open_tickets }) => (
              <div
                key={employee.id}
                role="link"
                tabIndex={0}
                onClick={() => navigate(`/tickets?assignee=${employee.id}`)}
                onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/tickets?assignee=${employee.id}`) }}
                className="px-5 py-3 flex items-center gap-4 hover:bg-slate-800/40 cursor-pointer transition-colors"
              >
                <p className="w-36 shrink-0 text-sm text-slate-200 truncate">{employee.name}</p>
                <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div className="h-full rounded-full bg-blue-500" style={{ width: `${(open_tickets / max) * 100}%` }} />
                </div>
                <p className="w-24 shrink-0 text-right text-xs text-slate-400">
                  {open_tickets} open ticket{open_tickets === 1 ? '' : 's'}
                </p>
              </div>
            ))}
          </div>
        )}
      </ListBody>
    </Card>
  )
}

function AuditRows({ items }: { items: { id: number; action: string; actor_name: string; entity_type: string; entity_id: number; created_at: string }[] }) {
  const navigate = useNavigate()
  return (
    <div className="divide-y divide-slate-800/60">
      {items.map((a) => (
        <div
          key={a.id}
          role="link"
          tabIndex={0}
          onClick={() => navigate(`/audit-log?q=${encodeURIComponent(a.action)}`)}
          onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/audit-log?q=${encodeURIComponent(a.action)}`) }}
          className="px-5 py-3 hover:bg-slate-800/40 cursor-pointer transition-colors"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="font-mono text-xs text-blue-400">{a.action}</span>
            <span className="text-xs text-slate-500 shrink-0">{formatTimeAgo(a.created_at)}</span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            {a.actor_name} · <span className="capitalize">{a.entity_type}</span> #{a.entity_id}
          </p>
        </div>
      ))}
    </div>
  )
}

function TeamAccessRows({ employees }: { employees: { id: number; name: string; email: string; role: string; active: boolean }[] }) {
  const navigate = useNavigate()
  return (
    <div className="divide-y divide-slate-800/60">
      {employees.map((e) => (
        <div
          key={e.id}
          role="link"
          tabIndex={0}
          onClick={() => navigate(`/employees?q=${encodeURIComponent(e.name)}`)}
          onKeyDown={(ev) => { if (ev.key === 'Enter') navigate(`/employees?q=${encodeURIComponent(e.name)}`) }}
          className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-800/40 cursor-pointer transition-colors"
        >
          <div className="min-w-0">
            <p className="text-sm text-slate-200 truncate">{e.name}</p>
            <p className="text-xs text-slate-500 truncate">{e.email}</p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs capitalize text-slate-400">{e.role}</span>
            <span className={`h-2 w-2 rounded-full ${e.active ? 'bg-emerald-400' : 'bg-slate-600'}`} title={e.active ? 'Active' : 'Inactive'} />
          </div>
        </div>
      ))}
    </div>
  )
}
