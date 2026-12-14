import { useMemo } from 'react'
import { ScrollText, User, Bot, Settings, Download } from 'lucide-react'
import { TopBar } from '@/components/layout/TopBar'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Table, Thead, Th, SortableTh, Tbody, Tr, Td } from '@/components/ui/Table'
import { Input, Select } from '@/components/ui/Input'
import { Pagination } from '@/components/ui/Pagination'
import { EmptyState } from '@/components/ui/EmptyState'
import { useToast } from '@/components/ui/Toast'
import { mockAuditLog } from '@/lib/mockData'
import { formatDateTime } from '@/lib/utils'
import { downloadCsv, csvFilename } from '@/lib/csv'
import { usePagination } from '@/lib/usePagination'
import { useUrlFilters, useSort, inDateRange } from '@/lib/listState'

const actorIcon = {
  user: <User className="h-3.5 w-3.5 text-slate-400" />,
  system: <Settings className="h-3.5 w-3.5 text-slate-500" />,
  ai_agent: <Bot className="h-3.5 w-3.5 text-blue-400" />,
}

type Entry = (typeof mockAuditLog)[number]
type SortKey = 'created_at' | 'actor' | 'action' | 'entity'

function compare(a: Entry, b: Entry, key: SortKey): number {
  switch (key) {
    case 'actor':      return a.actor_name.localeCompare(b.actor_name)
    case 'action':     return a.action.localeCompare(b.action)
    case 'entity':     return a.entity_type.localeCompare(b.entity_type)
    case 'created_at': return new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  }
}

export function AuditLog() {
  const { success, info } = useToast()
  const filters = useUrlFilters()
  const sort = useSort<SortKey>('created_at', 'desc', ['created_at'])
  const search = filters.get('q')
  const actorType = filters.get('actor', 'all')
  const entityType = filters.get('entity', 'all')
  const from = filters.get('from')
  const to = filters.get('to')

  const entityTypes = useMemo(
    () => Array.from(new Set(mockAuditLog.map((e) => e.entity_type))).sort(),
    [],
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const rows = mockAuditLog.filter(
      (e) =>
        (!q ||
          e.actor_name.toLowerCase().includes(q) ||
          e.action.toLowerCase().includes(q) ||
          `${e.entity_type} ${e.entity_id}`.toLowerCase().includes(q) ||
          JSON.stringify(e.metadata).toLowerCase().includes(q)) &&
        (actorType === 'all' || e.actor_type === actorType) &&
        (entityType === 'all' || e.entity_type === entityType) &&
        inDateRange(e.created_at, from, to),
    )
    const dir = sort.dir === 'asc' ? 1 : -1
    return [...rows].sort((a, b) => compare(a, b, sort.key) * dir)
  }, [search, actorType, entityType, from, to, sort.key, sort.dir])

  const resetKey = [search, actorType, entityType, from, to, sort.key, sort.dir].join('|')
  const { page, setPage, pageSize, setPageSize, totalPages, pageItems, total } = usePagination(filtered, resetKey, 25)

  function exportCsv() {
    if (filtered.length === 0) {
      info('Nothing to export', 'No audit entries match the current filters.')
      return
    }
    downloadCsv(
      csvFilename('audit-log'),
      ['Time', 'Actor Type', 'Actor', 'Action', 'Entity Type', 'Entity ID', 'Metadata'],
      filtered.map((e) => [
        e.created_at, e.actor_type, e.actor_name, e.action,
        e.entity_type, e.entity_id, JSON.stringify(e.metadata),
      ]),
    )
    success('Export Ready', `${filtered.length} entr${filtered.length === 1 ? 'y' : 'ies'} exported.`)
  }

  return (
    <div>
      <TopBar title="Audit Log" subtitle="Immutable record of all significant system, user, and AI actions" />
      <div className="p-6 space-y-5">
        <div className="flex gap-3 flex-wrap items-end">
          <Input
            className="flex-1 min-w-48"
            placeholder="Search by actor, action, entity, or metadata…"
            value={search}
            onChange={(e) => filters.set('q', e.target.value)}
          />
          <Select value={actorType} onChange={(e) => filters.set('actor', e.target.value)}>
            <option value="all">All actors</option>
            <option value="user">User</option>
            <option value="system">System</option>
            <option value="ai_agent">AI agent</option>
          </Select>
          <Select value={entityType} onChange={(e) => filters.set('entity', e.target.value)}>
            <option value="all">All entities</option>
            {entityTypes.map((t) => (
              <option key={t} value={t} className="capitalize">{t}</option>
            ))}
          </Select>
          <Input label="From" type="date" value={from} max={to || undefined} onChange={(e) => filters.set('from', e.target.value)} />
          <Input label="To" type="date" value={to} min={from || undefined} onChange={(e) => filters.set('to', e.target.value)} />
        </div>

        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>{total} entr{total === 1 ? 'y' : 'ies'}</span>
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
          <Table>
            <Thead>
              <tr>
                <SortableTh {...sort.props('created_at')}>Time</SortableTh>
                <SortableTh {...sort.props('actor')}>Actor</SortableTh>
                <SortableTh {...sort.props('action')}>Action</SortableTh>
                <SortableTh {...sort.props('entity')}>Entity</SortableTh>
                <Th>Metadata</Th>
              </tr>
            </Thead>
            <Tbody>
              {pageItems.map((entry) => (
                <Tr key={entry.id}>
                  <Td><span className="text-xs font-mono text-slate-400">{formatDateTime(entry.created_at)}</span></Td>
                  <Td>
                    <div className="flex items-center gap-1.5">
                      {actorIcon[entry.actor_type]}
                      <span className="text-sm text-slate-300">{entry.actor_name}</span>
                    </div>
                  </Td>
                  <Td>
                    <span className="font-mono text-xs text-blue-400 bg-blue-950/40 px-1.5 py-0.5 rounded">
                      {entry.action}
                    </span>
                  </Td>
                  <Td>
                    <span className="text-xs text-slate-400 capitalize">
                      {entry.entity_type} #{entry.entity_id}
                    </span>
                  </Td>
                  <Td>
                    <code className="text-xs text-slate-500 max-w-48 block truncate" title={JSON.stringify(entry.metadata)}>
                      {JSON.stringify(entry.metadata)}
                    </code>
                  </Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
          {total === 0 && (
            <EmptyState
              icon={ScrollText}
              title={mockAuditLog.length === 0 ? 'No audit entries yet' : 'No entries match'}
              description={mockAuditLog.length === 0 ? undefined : 'Try changing or clearing the filters.'}
            />
          )}
          <Pagination
            page={page}
            pageSize={pageSize}
            total={total}
            totalPages={totalPages}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </Card>
      </div>
    </div>
  )
}
