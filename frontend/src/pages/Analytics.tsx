import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  Legend,
} from 'recharts'
import { TopBar } from '@/components/layout/TopBar'
import { Card, CardHeader, CardTitle, CardBody } from '@/components/ui/Card'
import { ErrorState } from '@/components/ui/ErrorState'
import { SkeletonBlock } from '@/components/ui/Skeleton'
import { useAnalytics } from '@/lib/data/hooks'
import { useChartTheme } from '@/lib/useChartTheme'

function pct(v: number) { return `${Math.round(v * 100)}%` }

export function Analytics() {
  const chart = useChartTheme()
  const query = useAnalytics()
  const s = query.data

  if (query.isError || !s) {
    return (
      <div>
        <TopBar title="Analytics" subtitle="Operational metrics and trends" />
        <div className="p-6 space-y-6">
          {query.isError ? (
            <Card><ErrorState error={query.error} onRetry={() => query.refetch()} /></Card>
          ) : (
            <>
              <SkeletonBlock className="h-40" />
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <SkeletonBlock className="h-72" /><SkeletonBlock className="h-72" />
              </div>
            </>
          )}
        </div>
      </div>
    )
  }

  const metricRows = [
    { label: 'Recovery Contact Rate', value: s.recovery_contact_rate, good: '>= 0.7' },
    { label: 'Ticket Conversion Rate', value: s.ticket_conversion_rate, good: '>= 0.85' },
    { label: 'Commitment Fulfilment Rate', value: s.commitment_fulfilment_rate, good: '>= 0.9' },
    { label: 'Customer Confirmation Rate', value: s.customer_confirmation_rate, good: '>= 0.75' },
  ]

  return (
    <div>
      <TopBar title="Analytics" subtitle="Operational metrics and trends" />
      <div className="p-6 space-y-6">
        {/* Metric table */}
        <Card>
          <CardHeader><CardTitle>Key Metrics – This Week</CardTitle></CardHeader>
          <CardBody>
            <div className="space-y-3">
              {metricRows.map((m) => (
                <div key={m.label} className="flex items-center gap-4">
                  <span className="text-sm text-slate-300 w-56 shrink-0">{m.label}</span>
                  <div className="flex-1 bg-slate-800 rounded-full h-2">
                    <div
                      className="h-2 rounded-full bg-blue-500"
                      style={{ width: `${Math.round(m.value * 100)}%` }}
                    />
                  </div>
                  <span className="text-sm font-semibold text-slate-100 w-12 text-right">{pct(m.value)}</span>
                  <span className="text-xs text-slate-500">target {m.good}</span>
                </div>
              ))}
            </div>
          </CardBody>
        </Card>

        {/* Two charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card>
            <CardHeader><CardTitle>Calls – 7 Day Trend</CardTitle></CardHeader>
            <CardBody>
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={s.calls_trend}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
                  <XAxis dataKey="date" tick={chart.axisTick} axisLine={false} tickLine={false} />
                  <YAxis tick={chart.axisTick} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={chart.tooltipContent} />
                  <Legend iconType="circle" iconSize={8} wrapperStyle={chart.legend} />
                  <Line type="monotone" dataKey="missed" name="Missed" stroke="#ef4444" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="recovered" name="Recovered" stroke="#3b82f6" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </CardBody>
          </Card>

          <Card>
            <CardHeader><CardTitle>Tickets by Category</CardTitle></CardHeader>
            <CardBody>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={s.tickets_by_category} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
                  <XAxis type="number" tick={chart.axisTick} axisLine={false} tickLine={false} />
                  <YAxis dataKey="category" type="category" tick={chart.axisTickSmall} axisLine={false} tickLine={false} width={120} />
                  <Tooltip contentStyle={chart.tooltipContent} />
                  <Bar dataKey="count" name="Tickets" fill="#3b82f6" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardBody>
          </Card>
        </div>

        <p className="text-xs text-slate-600 text-center">
          All metrics are calculated from demo seed data. Date range: last 7 days.
        </p>
      </div>
    </div>
  )
}
