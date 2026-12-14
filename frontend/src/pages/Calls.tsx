import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PhoneIncoming, PhoneOutgoing, PhoneMissed, ExternalLink } from 'lucide-react'
import { TopBar } from '@/components/layout/TopBar'
import { Card } from '@/components/ui/Card'
import { CallOutcomeBadge } from '@/components/ui/Badge'
import { Table, Thead, Th, Tbody, Tr, Td } from '@/components/ui/Table'
import { Input, Select } from '@/components/ui/Input'
import { mockCalls, mockTickets } from '@/lib/mockData'
import { formatDateTime, maskPhone } from '@/lib/utils'
import type { CallOutcome } from '@/types'

const recoveryBadge: Record<string, { label: string; cls: string }> = {
  none:      { label: 'N/A',       cls: 'bg-slate-800 text-slate-500' },
  scheduled: { label: 'Scheduled', cls: 'bg-blue-900/50 text-blue-400 border border-blue-700/40' },
  attempted: { label: 'Attempted', cls: 'bg-amber-900/50 text-amber-400 border border-amber-700/40' },
  recovered: { label: 'Recovered', cls: 'bg-emerald-900/50 text-emerald-400 border border-emerald-700/40' },
  failed:    { label: 'Failed',    cls: 'bg-red-900/50 text-red-400 border border-red-700/40' },
}

export function Calls() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [outcomeFilter, setOutcomeFilter] = useState<CallOutcome | 'all'>('all')

  const filtered = mockCalls.filter((c) => {
    const matchSearch =
      c.customer_name.toLowerCase().includes(search.toLowerCase()) ||
      c.customer_phone.includes(search)
    const matchOutcome = outcomeFilter === 'all' || c.outcome === outcomeFilter
    return matchSearch && matchOutcome
  })

  const missed = mockCalls.filter((c) => c.outcome === 'no_answer' || c.outcome === 'busy').length
  const recovered = mockCalls.filter((c) => c.recovery_status === 'recovered').length

  // Resolve ticket number from actual ticket data, not arithmetic
  function ticketNumber(ticketId: number | null): string | null {
    if (!ticketId) return null
    return mockTickets.find((t) => t.id === ticketId)?.ticket_number ?? null
  }

  return (
    <div>
      <TopBar title="Calls & Recovery" subtitle="Inbound and outbound call log with recovery status" />
      <div className="p-6 space-y-5">

        {/* Summary strip */}
        <div className="flex gap-4 flex-wrap">
          {[
            { label: 'Total calls', value: mockCalls.length },
            { label: 'Missed', value: missed },
            { label: 'Recovered', value: recovered },
            { label: 'Recovery rate', value: missed > 0 ? `${Math.round((recovered / missed) * 100)}%` : 'N/A' },
          ].map(({ label, value }) => (
            <div key={label} className="flex-1 min-w-28 bg-slate-900 border border-slate-800 rounded-xl px-4 py-3">
              <p className="text-xs text-slate-500">{label}</p>
              <p className="text-xl font-bold text-slate-100">{value}</p>
            </div>
          ))}
        </div>

        {/* Filters */}
        <div className="flex gap-3 flex-wrap">
          <Input
            className="flex-1 min-w-48"
            placeholder="Search by name or number…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select value={outcomeFilter} onChange={(e) => setOutcomeFilter(e.target.value as CallOutcome | 'all')}>
            <option value="all">All outcomes</option>
            <option value="answered">Answered</option>
            <option value="no_answer">No Answer</option>
            <option value="busy">Busy</option>
            <option value="failed">Failed</option>
            <option value="voicemail">Voicemail</option>
          </Select>
        </div>

        {/* Table */}
        <Card>
          <Table>
            <Thead>
              <tr>
                <Th>Customer</Th>
                <Th>Direction</Th>
                <Th>Outcome</Th>
                <Th>Time</Th>
                <Th>Recovery</Th>
                <Th>Ticket</Th>
              </tr>
            </Thead>
            <Tbody>
              {filtered.map((call) => {
                const tNum = ticketNumber(call.ticket_id)
                return (
                  <Tr key={call.id}>
                    <Td>
                      <p className="font-medium text-slate-200">{call.customer_name}</p>
                      <p className="text-xs text-slate-500 font-mono">{maskPhone(call.customer_phone)}</p>
                    </Td>
                    <Td>
                      <div className="flex items-center gap-1.5 text-xs">
                        {call.direction === 'inbound'
                          ? <PhoneIncoming className="h-3.5 w-3.5 text-emerald-400" />
                          : <PhoneOutgoing className="h-3.5 w-3.5 text-blue-400" />}
                        <span className="capitalize text-slate-400">{call.direction}</span>
                      </div>
                    </Td>
                    <Td>
                      <div className="flex items-center gap-1.5">
                        {(call.outcome === 'no_answer' || call.outcome === 'busy') && (
                          <PhoneMissed className="h-3.5 w-3.5 text-red-400 shrink-0" />
                        )}
                        <CallOutcomeBadge outcome={call.outcome} />
                      </div>
                    </Td>
                    <Td><span className="text-xs">{formatDateTime(call.started_at)}</span></Td>
                    <Td>
                      <span className={`inline-flex px-2 py-0.5 rounded text-xs font-medium ${recoveryBadge[call.recovery_status].cls}`}>
                        {recoveryBadge[call.recovery_status].label}
                      </span>
                    </Td>
                    <Td>
                      {tNum ? (
                        <button
                          onClick={() => navigate(`/tickets/${call.ticket_id}`)}
                          className="flex items-center gap-1 text-blue-400 hover:text-blue-300 text-xs transition-colors"
                        >
                          {tNum} <ExternalLink className="h-3 w-3" />
                        </button>
                      ) : (
                        <span className="text-slate-600 text-xs">—</span>
                      )}
                    </Td>
                  </Tr>
                )
              })}
            </Tbody>
          </Table>
          {filtered.length === 0 && (
            <p className="py-10 text-center text-sm text-slate-500">No calls match the current filters.</p>
          )}
        </Card>
      </div>
    </div>
  )
}
