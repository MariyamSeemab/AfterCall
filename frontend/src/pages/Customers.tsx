import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { UserCircle, Download } from 'lucide-react'
import { TopBar } from '@/components/layout/TopBar'
import { Card } from '@/components/ui/Card'
import { Table, Thead, Th, SortableTh, Tbody, Tr, Td } from '@/components/ui/Table'
import { Input, Select } from '@/components/ui/Input'
import { Pagination } from '@/components/ui/Pagination'
import { useToast } from '@/components/ui/Toast'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { Skeleton, SkeletonRows } from '@/components/ui/Skeleton'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { AiBadge } from '@/components/ui/AiBadge'
import { TicketStatusBadge, PriorityBadge } from '@/components/ui/Badge'
import { useCustomerDetail, useCustomerLanguages, useCustomers, useExport } from '@/lib/data/hooks'
import type { CustomerQuery } from '@/lib/data/types'
import { maskPhone, formatTimeAgo, formatDateTime } from '@/lib/utils'
import { downloadCsv, csvFilename } from '@/lib/csv'
import { usePageState } from '@/lib/usePagination'
import { useSort, useUrlFilters } from '@/lib/listState'

type SortKey = 'name' | 'language' | 'open' | 'total'

const COLUMNS = 6

export function Customers() {
  const navigate = useNavigate()
  const { success, info, error: showError } = useToast()
  const exporter = useExport()
  const [selectedId, setSelectedId] = useState<number | null>(null)

  const filters = useUrlFilters()
  const sort = useSort<SortKey>('name', 'asc', ['open', 'total'])
  const search = filters.get('q')
  const language = filters.get('language', 'all')
  const openOnly = filters.get('open') === '1'

  const filterKey = [search, language, openOnly, sort.key, sort.dir].join('|')
  const { page, setPage, pageSize, setPageSize } = usePageState(filterKey)

  const filterParams: Omit<CustomerQuery, 'page' | 'page_size'> = {
    q: search || undefined,
    language: language === 'all' ? undefined : language,
    open_only: openOnly || undefined,
    sort: sort.key,
    order: sort.dir,
  }

  const query = useCustomers({ ...filterParams, page, page_size: pageSize })
  const languages = useCustomerLanguages().data?.items ?? []
  const detail = useCustomerDetail(selectedId)
  const rows = query.data?.items ?? []
  const total = query.data?.total ?? 0

  async function exportCsv() {
    try {
      const all = await exporter.customers(filterParams)
      if (all.length === 0) {
        info('Nothing to export', 'No customers match the current filters.')
        return
      }
      downloadCsv(
        csvFilename('customers'),
        ['Customer', 'Phone', 'Language', 'Open Tickets', 'Total Tickets'],
        all.map(({ customer: c, open, total: count }) => [c.name, maskPhone(c.phone_e164), c.preferred_language, open, count]),
      )
      success('Export Ready', `${all.length} customer${all.length === 1 ? '' : 's'} exported.`)
    } catch (e) {
      showError('Export failed', e instanceof Error ? e.message : undefined)
    }
  }

  const d = detail.data

  return (
    <div>
      <TopBar title="Customers" subtitle="Customer contact records and ticket history" />
      <div className="p-6 space-y-5">
        <div className="flex gap-3 flex-wrap items-end">
          <Input
            className="flex-1 min-w-48"
            placeholder="Search by name or number…"
            value={search}
            onChange={(e) => filters.set('q', e.target.value)}
          />
          <Select aria-label="Filter by language" value={language} onChange={(e) => filters.set('language', e.target.value)}>
            <option value="all">All languages</option>
            {languages.map((l) => (
              <option key={l} value={l} className="capitalize">{l}</option>
            ))}
          </Select>
          <label className="flex items-center gap-2 text-sm text-slate-300 pb-2 cursor-pointer">
            <input
              type="checkbox"
              checked={openOnly}
              onChange={(e) => filters.set('open', e.target.checked ? '1' : '')}
              className="h-4 w-4 rounded accent-blue-500"
            />
            With open tickets
          </label>
        </div>

        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>{total} customer{total === 1 ? '' : 's'}</span>
            {filters.hasAny && (
              <button type="button" onClick={filters.clear} className="text-blue-400 hover:underline">
                Clear all filters
              </button>
            )}
          </div>
          <Button size="sm" variant="outline" onClick={exportCsv}>
            <Download className="h-3.5 w-3.5" /> Export CSV
          </Button>
        </div>

        <Card>
          {query.isError ? (
            <ErrorState error={query.error} onRetry={() => query.refetch()} />
          ) : (
            <>
              <Table>
                <Thead>
                  <tr>
                    <SortableTh {...sort.props('name')}>Customer</SortableTh>
                    <Th>Phone</Th>
                    <SortableTh {...sort.props('language')}>Language</SortableTh>
                    <SortableTh {...sort.props('open')}>Open Tickets</SortableTh>
                    <SortableTh {...sort.props('total')}>Total Tickets</SortableTh>
                    <Th>Actions</Th>
                  </tr>
                </Thead>
                <Tbody>
                  {query.isLoading && <SkeletonRows columns={COLUMNS} />}
                  {rows.map(({ customer: c, open, total: ticketCount }) => (
                    <Tr key={c.id} onClick={() => setSelectedId(c.id)}>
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
                      <Td><span className="text-slate-400">{ticketCount}</span></Td>
                      <Td>
                        <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); setSelectedId(c.id) }}>
                          View History
                        </Button>
                      </Td>
                    </Tr>
                  ))}
                </Tbody>
              </Table>
              {!query.isLoading && total === 0 && (
                <EmptyState icon={UserCircle} title={filters.hasAny ? 'No customers match' : 'No customers yet'} />
              )}
              <Pagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} onPageSizeChange={setPageSize} />
            </>
          )}
        </Card>
      </div>

      {/* Customer detail modal */}
      <Modal
        open={selectedId !== null}
        onClose={() => setSelectedId(null)}
        title={d?.customer.name ?? 'Customer'}
        size="lg"
      >
        {detail.isLoading && (
          <div className="space-y-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        )}
        {detail.isError && <ErrorState error={detail.error} onRetry={() => detail.refetch()} />}
        {d && (
          <div className="space-y-4">
            {/* Contact info */}
            <div className="flex items-center gap-3 p-3 bg-slate-800 rounded-lg">
              <div className="h-10 w-10 rounded-full bg-slate-700 flex items-center justify-center font-bold text-slate-200 text-lg shrink-0">
                {d.customer.name[0]}
              </div>
              <div>
                <p className="font-semibold text-slate-100">{d.customer.name}</p>
                <p className="text-xs text-slate-400 font-mono">{maskPhone(d.customer.phone_e164)}</p>
                <p className="text-xs text-slate-500 capitalize">Language: {d.customer.preferred_language}</p>
              </div>
            </div>

            {/* Ticket history */}
            <div>
              <p className="text-xs text-slate-500 uppercase tracking-wide font-medium mb-2">
                Ticket History ({d.tickets.length})
              </p>
              {d.tickets.length === 0 ? (
                <p className="text-sm text-slate-500">No tickets for this customer.</p>
              ) : (
                <div className="space-y-2">
                  {d.tickets.map((t) => (
                    <button
                      type="button"
                      key={t.id}
                      onClick={() => { setSelectedId(null); navigate(`/tickets/${t.id}`) }}
                      className="w-full text-left flex items-center justify-between p-3 bg-slate-800/60 rounded-lg hover:bg-slate-800 transition-colors"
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
                    </button>
                  ))}
                </div>
              )}
            </div>

            {d.repeat_categories.length > 0 && (
              <p className="text-xs text-amber-400 bg-amber-950/40 border border-amber-800/40 rounded-lg px-3 py-2">
                Possible repeat issue:{' '}
                {d.repeat_categories.map((r) => `${r.category} (${r.count} tickets)`).join(', ')}
              </p>
            )}

            {/* Call history */}
            <div>
              <p className="text-xs text-slate-500 uppercase tracking-wide font-medium mb-2">
                Call History ({d.calls.length})
              </p>
              {d.calls.length === 0 ? (
                <p className="text-sm text-slate-500">No calls to show.</p>
              ) : (
                <div className="space-y-1.5">
                  {d.calls.map((c) => (
                    <div key={c.id} className="flex items-center justify-between p-2.5 bg-slate-800/60 rounded-lg text-xs">
                      <span className="flex items-center gap-2 text-slate-300 capitalize">
                        {c.direction} · {c.outcome.replace(/_/g, ' ')}
                        {c.handled_by === 'ai_agent' && <AiBadge />}
                      </span>
                      <span className="text-slate-500">{formatDateTime(c.started_at)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-1">
              <Button variant="ghost" onClick={() => setSelectedId(null)}>Close</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
