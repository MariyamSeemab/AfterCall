import { useNavigate } from 'react-router-dom'
import {
  PhoneMissed, Ticket, Clock, AlertTriangle,
  CheckCircle2, TrendingUp, XCircle, PhoneCall, ArrowRight,
} from 'lucide-react'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, Legend,
} from 'recharts'
import { TopBar } from '@/components/layout/TopBar'
import { StatCard } from '@/components/ui/StatCard'
import { Card, CardHeader, CardTitle, CardBody } from '@/components/ui/Card'
import { mockDashboardSummary, mockTickets, mockCommitments } from '@/lib/mockData'
import { TicketStatusBadge, PriorityBadge, CommitmentStatusBadge } from '@/components/ui/Badge'
import { formatTimeAgo, formatDateTime } from '@/lib/utils'

const PIE_COLORS = ['#3b82f6', '#f59e0b', '#ef4444', '#10b981', '#6366f1', '#8b5cf6', '#64748b']

export function Dashboard() {
  const navigate = useNavigate()
  const s = mockDashboardSummary

  return (
    <div>
      <TopBar title="Overview" subtitle="Real-time operational snapshot for ABC Computer Care" />
      <div className="p-6 space-y-6">

        {/* KPI row 1 */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div onClick={() => navigate('/calls')} className="cursor-pointer">
            <StatCard label="Missed Calls Today" value={s.missed_calls_today} icon={PhoneMissed} variant="danger" />
          </div>
          <StatCard label="Recovery Rate" value={`${Math.round(s.recovery_contact_rate * 100)}%`} icon={PhoneCall} variant="success" />
          <div onClick={() => navigate('/tickets')} className="cursor-pointer">
            <StatCard label="Open Tickets" value={s.open_tickets} icon={Ticket} variant="warning" />
          </div>
          <div onClick={() => navigate('/commitments')} className="cursor-pointer">
            <StatCard label="Overdue Commitments" value={s.overdue_commitments} icon={Clock} variant="danger" />
          </div>
        </div>

        {/* KPI row 2 */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div onClick={() => navigate('/escalations')} className="cursor-pointer">
            <StatCard label="Open Escalations" value={s.open_escalations} icon={AlertTriangle} variant="danger" />
          </div>
          <StatCard label="Confirmation Rate" value={`${Math.round(s.customer_confirmation_rate * 100)}%`} icon={CheckCircle2} variant="success" />
          <StatCard label="Unconfirmed Resolutions" value={s.unconfirmed_resolutions} icon={XCircle} variant="warning" />
          <StatCard label="Ticket Conversion" value={`${Math.round(s.ticket_conversion_rate * 100)}%`} icon={TrendingUp} variant="default" />
        </div>

        {/* Charts */}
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

        {/* Recent tickets + commitments */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Recent Tickets</CardTitle>
              <button onClick={() => navigate('/tickets')} className="flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 transition-colors">
                View all <ArrowRight className="h-3 w-3" />
              </button>
            </CardHeader>
            <div className="divide-y divide-slate-800/60">
              {mockTickets.slice(0, 4).map((t) => (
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
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Commitments Needing Attention</CardTitle>
              <button onClick={() => navigate('/commitments')} className="flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 transition-colors">
                View all <ArrowRight className="h-3 w-3" />
              </button>
            </CardHeader>
            <div className="divide-y divide-slate-800/60">
              {mockCommitments.map((c) => (
                <div
                  key={c.id}
                  onClick={() => navigate('/commitments')}
                  className="px-5 py-3 flex items-start justify-between gap-3 hover:bg-slate-800/40 cursor-pointer transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono text-blue-400">{c.ticket_number}</span>
                      <CommitmentStatusBadge status={c.status} />
                    </div>
                    <p className="text-sm text-slate-200 mt-0.5 truncate">{c.description}</p>
                    <p className="text-xs text-slate-500">{c.owner_name} · Due {formatDateTime(c.due_at)}</p>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
