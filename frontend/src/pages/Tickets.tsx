import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { TopBar } from '@/components/layout/TopBar'
import { Card } from '@/components/ui/Card'
import { TicketStatusBadge, PriorityBadge } from '@/components/ui/Badge'
import { Table, Thead, Th, Tbody, Tr, Td } from '@/components/ui/Table'
import { Input, Select } from '@/components/ui/Input'
import { EmptyState } from '@/components/ui/EmptyState'
import { mockTickets } from '@/lib/mockData'
import { formatTimeAgo } from '@/lib/utils'
import type { TicketStatus, TicketPriority } from '@/types'
import { Ticket as TicketIcon } from 'lucide-react'

export function Tickets() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<TicketStatus | 'all'>('all')
  const [priorityFilter, setPriorityFilter] = useState<TicketPriority | 'all'>('all')

  const filtered = mockTickets.filter((t) => {
    const matchSearch =
      t.ticket_number.toLowerCase().includes(search.toLowerCase()) ||
      t.summary.toLowerCase().includes(search.toLowerCase()) ||
      t.customer_name.toLowerCase().includes(search.toLowerCase())
    const matchStatus = statusFilter === 'all' || t.status === statusFilter
    const matchPriority = priorityFilter === 'all' || t.priority === priorityFilter
    return matchSearch && matchStatus && matchPriority
  })

  return (
    <div>
      <TopBar title="Tickets" subtitle="All support tickets created from calls and conversations" />
      <div className="p-6 space-y-5">
        {/* Filters */}
        <div className="flex gap-3 flex-wrap">
          <Input
            className="flex-1 min-w-48"
            placeholder="Search by ticket number, summary, or customer…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as TicketStatus | 'all')}>
            <option value="all">All statuses</option>
            <option value="new">New</option>
            <option value="assigned">Assigned</option>
            <option value="in_progress">In Progress</option>
            <option value="waiting_for_customer">Waiting for Customer</option>
            <option value="escalated">Escalated</option>
            <option value="resolved_pending_customer_confirmation">Pending Confirmation</option>
            <option value="customer_confirmed">Customer Confirmed</option>
            <option value="reopened">Reopened</option>
            <option value="closed">Closed</option>
            <option value="closed_unconfirmed">Closed Unconfirmed</option>
          </Select>
          <Select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value as TicketPriority | 'all')}>
            <option value="all">All priorities</option>
            <option value="low">Low</option>
            <option value="normal">Normal</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </Select>
        </div>

        <Card>
          <Table>
            <Thead>
              <tr>
                <Th>Ticket</Th>
                <Th>Customer</Th>
                <Th>Category</Th>
                <Th>Priority</Th>
                <Th>Status</Th>
                <Th>Assigned To</Th>
                <Th>Created</Th>
              </tr>
            </Thead>
            <Tbody>
              {filtered.map((t) => (
                <Tr key={t.id} onClick={() => navigate(`/tickets/${t.id}`)}>
                  <Td>
                    <div>
                      <span className="font-mono text-sm text-blue-400 font-medium">{t.ticket_number}</span>
                      {t.overdue_commitments_count > 0 && (
                        <span className="ml-2 text-xs text-red-400 font-medium">⚠ overdue</span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5 max-w-56 truncate">{t.summary}</p>
                  </Td>
                  <Td>
                    <p className="text-slate-200 font-medium">{t.customer_name}</p>
                  </Td>
                  <Td>
                    <div>
                      <p className="text-slate-300">{t.category}</p>
                      {t.subcategory && <p className="text-xs text-slate-500">{t.subcategory}</p>}
                    </div>
                  </Td>
                  <Td><PriorityBadge priority={t.priority} /></Td>
                  <Td><TicketStatusBadge status={t.status} /></Td>
                  <Td>
                    {t.assigned_to ? (
                      <p className="text-slate-300">{t.assigned_to.name}</p>
                    ) : (
                      <span className="text-slate-600 text-xs">Unassigned</span>
                    )}
                  </Td>
                  <Td><span className="text-xs text-slate-400">{formatTimeAgo(t.created_at)}</span></Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
          {filtered.length === 0 && (
            <EmptyState icon={TicketIcon} title="No tickets found" description="Adjust filters or wait for the next missed call." />
          )}
        </Card>
      </div>
    </div>
  )
}
