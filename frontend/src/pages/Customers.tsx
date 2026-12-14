import { useState } from 'react'
import { UserCircle } from 'lucide-react'
import { TopBar } from '@/components/layout/TopBar'
import { Card } from '@/components/ui/Card'
import { Table, Thead, Th, Tbody, Tr, Td } from '@/components/ui/Table'
import { EmptyState } from '@/components/ui/EmptyState'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { TicketStatusBadge, PriorityBadge } from '@/components/ui/Badge'
import { mockCustomers, mockTickets } from '@/lib/mockData'
import { maskPhone, formatTimeAgo } from '@/lib/utils'
import { useNavigate } from 'react-router-dom'
import type { Customer } from '@/types'

export function Customers() {
  const navigate = useNavigate()
  const [selected, setSelected] = useState<Customer | null>(null)

  const customerTickets = selected
    ? mockTickets.filter((t) => t.customer_id === selected.id)
    : []

  return (
    <div>
      <TopBar title="Customers" subtitle="Customer contact records and ticket history" />
      <div className="p-6 space-y-5">
        <Card>
          <Table>
            <Thead>
              <tr>
                <Th>Customer</Th>
                <Th>Phone</Th>
                <Th>Language</Th>
                <Th>Open Tickets</Th>
                <Th>Total Tickets</Th>
                <Th>Actions</Th>
              </tr>
            </Thead>
            <Tbody>
              {mockCustomers.map((c) => {
                const tickets = mockTickets.filter((t) => t.customer_id === c.id)
                const open = tickets.filter((t) => !['closed', 'customer_confirmed'].includes(t.status)).length
                return (
                  <Tr key={c.id} onClick={() => setSelected(c)} className="cursor-pointer hover:bg-slate-800/40">
                    <Td>
                      <div className="flex items-center gap-2.5">
                        <div className="h-8 w-8 rounded-full bg-slate-700 flex items-center justify-center font-bold text-slate-200 shrink-0">
                          {c.name[0]}
                        </div>
                        <span className="text-slate-200 font-medium">{c.name}</span>
                      </div>
                    </Td>
                    <Td><span className="font-mono text-xs">{maskPhone(c.phone_e164)}</span></Td>
                    <Td><span className="text-slate-400 capitalize">{c.preferred_language}</span></Td>
                    <Td>
                      <span className={open > 0 ? 'text-amber-400 font-medium' : 'text-slate-500'}>{open}</span>
                    </Td>
                    <Td><span className="text-slate-400">{tickets.length}</span></Td>
                    <Td>
                      <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); setSelected(c) }}>
                        View History
                      </Button>
                    </Td>
                  </Tr>
                )
              })}
            </Tbody>
          </Table>
          {mockCustomers.length === 0 && (
            <EmptyState icon={UserCircle} title="No customers yet" />
          )}
        </Card>
      </div>

      {/* Customer detail modal */}
      <Modal
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected?.name ?? ''}
        size="lg"
      >
        {selected && (
          <div className="space-y-4">
            {/* Contact info */}
            <div className="flex items-center gap-3 p-3 bg-slate-800 rounded-lg">
              <div className="h-10 w-10 rounded-full bg-slate-700 flex items-center justify-center font-bold text-slate-200 text-lg shrink-0">
                {selected.name[0]}
              </div>
              <div>
                <p className="font-semibold text-slate-100">{selected.name}</p>
                <p className="text-xs text-slate-400 font-mono">{maskPhone(selected.phone_e164)}</p>
                <p className="text-xs text-slate-500 capitalize">Language: {selected.preferred_language}</p>
              </div>
            </div>

            {/* Ticket history */}
            <div>
              <p className="text-xs text-slate-500 uppercase tracking-wide font-medium mb-2">
                Ticket History ({customerTickets.length})
              </p>
              {customerTickets.length === 0 ? (
                <p className="text-sm text-slate-500">No tickets for this customer.</p>
              ) : (
                <div className="space-y-2">
                  {customerTickets.map((t) => (
                    <div
                      key={t.id}
                      onClick={() => { setSelected(null); navigate(`/tickets/${t.id}`) }}
                      className="flex items-center justify-between p-3 bg-slate-800/60 rounded-lg cursor-pointer hover:bg-slate-800 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-blue-400">{t.ticket_number}</span>
                          <PriorityBadge priority={t.priority} />
                        </div>
                        <p className="text-sm text-slate-200 mt-0.5 truncate">{t.summary}</p>
                        <p className="text-xs text-slate-500">{formatTimeAgo(t.created_at)}</p>
                      </div>
                      <TicketStatusBadge status={t.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-1">
              <Button variant="ghost" onClick={() => setSelected(null)}>Close</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
