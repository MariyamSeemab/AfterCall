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
import { TicketStatusBadge, PriorityBadge, CommitmentStatusBadge } from '@/components/ui/Badge'
import {
  mockDashboardSummary, mockTickets, mockCommitments, mockEscalations,
  mockEmployees, mockAuditLog,
} from '@/lib/mockData'
import { formatTimeAgo, formatDateTime } from '@/lib/utils'
import { useAuth } from '@/context/AuthContext'
import { canAccess } from '@/lib/permissions'
import type { Role } from '@/lib/permissions'
import type { Ticket as TicketType, Commitment, Escalation } from '@/types'

const PIE_COLORS = ['#3b82f6', '#f59e0b', '#ef4444', '#10b981', '#6366f1', '#8b5cf6', '#64748b']

const CLOSED_TICKET: string[] = ['closed', 'customer_confirmed', 'closed_unconfirmed']
const DONE_COMMITMENT: string[] = ['completed', 'cancelled']

const isOpenTicket = (t: TicketType) => !CLOSED_TICKET.includes(t.status)
const isOpenCommitment = (c: Commitment) => !DONE_COMMITMENT.includes(c.status)
const isActiveEscalation = (e: Escalation) => e.status !== 'resolved'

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

export function Dashboard() {
  const { user } = useAuth()
  const role: Role = user?.role ?? 'viewer'
  const s = mockDashboardSummary

  // Everything below is derived per role, so each role only renders what applies to it.
  let kpis: Kpi[] = []
  let showCharts = false
  let lists: React.ReactNode = null

  const openTickets = mockTickets.filter(isOpenTicket)
  const attentionCommitments = mockCommitments.filter(isOpenCommitment)
  const activeEscalations = mockEscalations.filter(isActiveEscalation)

  if (role === 'admin') {
    const active = mockEmployees.filter((e) => e.active).length
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000
    const recentAudit = mockAuditLog.filter((a) => new Date(a.created_at).getTime() >= weekAgo).length
    showCharts = true
    kpis = [
      { label: 'Active Employees', value: active, icon: Users, variant: 'success', to: '/employees' },
      { label: 'Inactive Employees', value: mockEmployees.length - active, icon: UserX, variant: 'warning', to: '/employees?active=inactive' },
      { label: 'Audit Events (7d)', value: recentAudit, icon: ScrollText, variant: 'default', to: '/audit-log' },
      { label: 'Open Escalations', value: activeEscalations.length, icon: AlertTriangle, variant: 'danger', to: '/escalations' },
    ]
    lists = (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <AuditActivity />
        <TeamAccess />
      </div>
    )
  } else if (role === 'manager') {
    showCharts = true
    kpis = [
      { label: 'Missed Calls Today', value: s.missed_calls_today, icon: PhoneMissed, variant: 'danger', to: '/calls' },
      { label: 'Recovery Rate', value: `${Math.round(s.recovery_contact_rate * 100)}%`, icon: PhoneCall, variant: 'success' },
      { label: 'Open Tickets', value: s.open_tickets, icon: Ticket, variant: 'warning', to: '/tickets' },
      { label: 'Overdue Commitments', value: s.overdue_commitments, icon: Clock, variant: 'danger', to: '/commitments' },
      { label: 'Open Escalations', value: s.open_escalations, icon: AlertTriangle, variant: 'danger', to: '/escalations' },
      { label: 'Confirmation Rate', value: `${Math.round(s.customer_confirmation_rate * 100)}%`, icon: CheckCircle2, variant: 'success' },
      { label: 'Unconfirmed Resolutions', value: s.unconfirmed_resolutions, icon: XCircle, variant: 'warning' },
      { label: 'Ticket Conversion', value: `${Math.round(s.ticket_conversion_rate * 100)}%`, icon: TrendingUp, variant: 'default' },
    ]
    lists = (
      <div className="space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <TicketList title="Recent Tickets" tickets={mockTickets.slice(0, 4)} />
          <CommitmentList title="Commitments Needing Attention" items={attentionCommitments} />
        </div>
        <TeamWorkload />
      </div>
    )
  } else if (role === 'supervisor') {
    kpis = [
      { label: 'Open Escalations', value: activeEscalations.length, icon: AlertTriangle, variant: 'danger', to: '/escalations' },
      { label: 'Overdue Commitments', value: mockCommitments.filter((c) => c.status === 'overdue').length, icon: Clock, variant: 'danger', to: '/commitments' },
      { label: 'Unconfirmed Resolutions', value: mockTickets.filter((t) => t.status === 'resolved_pending_customer_confirmation').length, icon: XCircle, variant: 'warning', to: '/tickets?status=resolved_pending_customer_confirmation' },
      { label: 'Open Tickets', value: openTickets.length, icon: Ticket, variant: 'warning', to: '/tickets' },
    ]
    lists = (
      <div className="space-y-4">
        <EscalationList items={activeEscalations} />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <CommitmentList title="Commitments Needing Attention" items={attentionCommitments} />
          <TicketList title="Recent Tickets" tickets={mockTickets.slice(0, 4)} />
        </div>
      </div>
    )
  } else if (role === 'agent') {
    const mine = user?.employeeId
    // Without a linked employee record nothing is "mine" (avoids matching unassigned items).
    const myTickets = mine === undefined ? [] : openTickets.filter((t) => t.assigned_to?.id === mine)
    const myCommitments = mine === undefined ? [] : attentionCommitments.filter((c) => c.owner_user_id === mine)
    kpis = [
      { label: 'My Open Tickets', value: myTickets.length, icon: Ticket, variant: 'warning', to: '/tickets' },
      { label: 'My Open Commitments', value: myCommitments.length, icon: ClipboardList, variant: 'default', to: '/commitments' },
      { label: 'My Overdue', value: myCommitments.filter((c) => c.status === 'overdue').length, icon: Clock, variant: 'danger', to: '/commitments' },
      { label: 'Missed Calls Today', value: s.missed_calls_today, icon: PhoneMissed, variant: 'danger', to: '/calls' },
    ]
    lists = (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <TicketList title="My Tickets" tickets={myTickets} empty="No open tickets assigned to you." />
        <CommitmentList title="My Commitments" items={myCommitments} empty="You have no open commitments." />
      </div>
    )
  } else {
    // viewer: headline numbers and trends only, no action lists
    showCharts = true
    kpis = [
      { label: 'Missed Calls Today', value: s.missed_calls_today, icon: PhoneMissed, variant: 'danger', to: '/calls' },
      { label: 'Recovery Rate', value: `${Math.round(s.recovery_contact_rate * 100)}%`, icon: PhoneCall, variant: 'success' },
      { label: 'Open Tickets', value: s.open_tickets, icon: Ticket, variant: 'warning', to: '/tickets' },
      { label: 'Confirmation Rate', value: `${Math.round(s.customer_confirmation_rate * 100)}%`, icon: CheckCircle2, variant: 'success' },
    ]
  }

  const { title, subtitle } = VIEW[role]

  return (
    <div>
      <TopBar title={title} subtitle={subtitle} />
      <div className="p-6 space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {kpis.map((k) => (
            <KpiCard key={k.label} kpi={k} role={role} />
          ))}
        </div>

        {showCharts && <Charts />}
        {lists}
      </div>
    </div>
  )
}

function KpiCard({ kpi, role }: { kpi: Kpi; role: Role }) {
  const navigate = useNavigate()
  // Only link to pages this role can actually open.
  const path = kpi.to?.split('?')[0]
  const target = kpi.to && path && canAccess(role, path) ? kpi.to : null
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
  const s = mockDashboardSummary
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
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#94a3b8', fontSize: 12 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: 8 }} labelStyle={{ color: '#94a3b8' }} />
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
              <Tooltip contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: 8 }} />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11, color: '#94a3b8' }} />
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

function TicketList({ title, tickets, empty = 'No tickets to show.' }: { title: string; tickets: TicketType[]; empty?: string }) {
  const navigate = useNavigate()
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <ViewAll to="/tickets" />
      </CardHeader>
      {tickets.length === 0 ? (
        <EmptyState icon={Ticket} title={empty} />
      ) : (
        <div className="divide-y divide-slate-800/60">
          {tickets.map((t) => (
            <div
              key={t.id}
              onClick={() => navigate(`/tickets/${t.id}`)}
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
    </Card>
  )
}

function CommitmentList({ title, items, empty = 'No commitments need attention.' }: { title: string; items: Commitment[]; empty?: string }) {
  const navigate = useNavigate()
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <ViewAll to="/commitments" />
      </CardHeader>
      {items.length === 0 ? (
        <EmptyState icon={Clock} title={empty} />
      ) : (
        <div className="divide-y divide-slate-800/60">
          {items.map((c) => (
            <div
              key={c.id}
              onClick={() => navigate(`/tickets/${c.ticket_id}`)}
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
    </Card>
  )
}

function EscalationList({ items }: { items: Escalation[] }) {
  const navigate = useNavigate()
  return (
    <Card>
      <CardHeader>
        <CardTitle>Escalations Awaiting Action</CardTitle>
        <ViewAll to="/escalations" />
      </CardHeader>
      {items.length === 0 ? (
        <EmptyState icon={AlertTriangle} title="No active escalations." />
      ) : (
        <div className="divide-y divide-slate-800/60">
          {items.map((e) => (
            <div
              key={e.id}
              onClick={() => navigate('/escalations')}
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
    </Card>
  )
}

function openTicketsFor(employeeId: number) {
  return mockTickets.filter((t) => t.assigned_to?.id === employeeId && isOpenTicket(t)).length
}

/** Manager view: how much open work each active team member is carrying. */
function TeamWorkload() {
  const navigate = useNavigate()
  const team = mockEmployees
    .filter((e) => e.active && e.role === 'employee')
    .map((e) => ({ e, open: openTicketsFor(e.id) }))
  const max = Math.max(1, ...team.map((t) => t.open))

  return (
    <Card>
      <CardHeader>
        <CardTitle>Team Workload</CardTitle>
        <ViewAll to="/employees" />
      </CardHeader>
      {team.length === 0 ? (
        <EmptyState icon={Users} title="No active team members." />
      ) : (
        <div className="divide-y divide-slate-800/60">
          {team.map(({ e, open }) => (
            <div
              key={e.id}
              onClick={() => navigate(`/tickets?assignee=${e.id}`)}
              className="px-5 py-3 flex items-center gap-4 hover:bg-slate-800/40 cursor-pointer transition-colors"
            >
              <p className="w-36 shrink-0 text-sm text-slate-200 truncate">{e.name}</p>
              <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                <div className="h-full rounded-full bg-blue-500" style={{ width: `${(open / max) * 100}%` }} />
              </div>
              <p className="w-20 shrink-0 text-right text-xs text-slate-400">
                {open} open ticket{open === 1 ? '' : 's'}
              </p>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}

/** Admin view: latest audit entries. */
function AuditActivity() {
  const navigate = useNavigate()
  const latest = [...mockAuditLog]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 6)

  return (
    <Card>
      <CardHeader>
        <CardTitle>Recent Audit Activity</CardTitle>
        <ViewAll to="/audit-log" />
      </CardHeader>
      {latest.length === 0 ? (
        <EmptyState icon={ScrollText} title="No audit entries yet." />
      ) : (
        <div className="divide-y divide-slate-800/60">
          {latest.map((a) => (
            <div
              key={a.id}
              onClick={() => navigate(`/audit-log?q=${encodeURIComponent(a.action)}`)}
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
      )}
    </Card>
  )
}

/** Admin view: team members with role and status. */
function TeamAccess() {
  const navigate = useNavigate()
  return (
    <Card>
      <CardHeader>
        <CardTitle>Team &amp; Access</CardTitle>
        <ViewAll to="/employees" />
      </CardHeader>
      {mockEmployees.length === 0 ? (
        <EmptyState icon={Users} title="No employees configured." />
      ) : (
        <div className="divide-y divide-slate-800/60">
          {mockEmployees.map((e) => (
            <div
              key={e.id}
              onClick={() => navigate(`/employees?q=${encodeURIComponent(e.name)}`)}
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
      )}
    </Card>
  )
}
