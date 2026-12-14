import { ScrollText, User, Bot, Settings, Download } from 'lucide-react'
import { TopBar } from '@/components/layout/TopBar'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Table, Thead, Th, SortableTh, Tbody, Tr, Td } from '@/components/ui/Table'
import { Input, Select } from '@/components/ui/Input'
import { Pagination } from '@/components/ui/Pagination'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { SkeletonRows } from '@/components/ui/Skeleton'
import { useToast } from '@/components/ui/Toast'
import { useAuditLog, useExport } from '@/lib/data/hooks'
import type { AuditQuery } from '@/lib/data/types'
import { formatDateTime } from '@/lib/utils'
import { downloadCsv, csvFilename } from '@/lib/csv'
import { usePageState } from '@/lib/usePagination'
import { useSort, useUrlFilters } from '@/lib/listState'

const actorIcon = {
  user: <User className="h-3.5 w-3.5 text-slate-400" />,
  system: <Settings className="h-3.5 w-3.5 text-slate-500" />,
  ai_agent: <Bot className="h-3.5 w-3.5 text-blue-400" />,
}

type SortKey = 'created_at' | 'actor' | 'action' | 'entity'

const ENTITY_TYPES = ['ai_agent', 'call', 'commitment', 'employee', 'escalation', 'settings', 'ticket']
const COLUMNS = 5

export function AuditLog() {
  const { success, info, error: showError } = useToast()
  const exporter = useExport()

  const filters = useUrlFilters()
  const sort = useSort<SortKey>('created_at', 'desc', ['created_at'])
  const search = filters.get('q')
  const actorType = filters.get('actor', 'all')
  const entityType = filters.get('entity', 'all')
  const from = filters.get('from')
  const to = filters.get('to')

  const filterKey = [search, actorType, entityType, from, to, sort.key, sort.dir].join('|')
  const { page, setPage, pageSize, setPageSize } = usePageState(filterKey, 25)

  const filterParams: Omit<AuditQuery, 'page' | 'page_size'> = {
    q: search || undefined,
    actor: actorType === 'all' ? undefined : actorType,
    entity: entityType === 'all' ? undefined : entityType,
    from: from || undefined,
    to: to || undefined,
    sort: sort.key,
    order: sort.dir,
  }

  const query = useAuditLog({ ...filterParams, page, page_size: pageSize })
  const rows = query.data?.items ?? []
  const total = query.data?.total ?? 0

  async function exportCsv() {
    try {
      const all = await exporter.audit(filterParams)
      if (all.length === 0) {
        info('Nothing to export', 'No audit entries match the current filters.')
        return
      }
      downloadCsv(
        csvFilename('audit-log'),
        ['Time', 'Actor Type', 'Actor', 'Action', 'Entity Type', 'Entity ID', 'Metadata'],
        all.map((e) => [
          e.created_at, e.actor_type, e.actor_name, e.action,
          e.entity_type, e.entity_id, JSON.stringify(e.metadata),
        ]),
      )
      success('Export Ready', `${all.length} entr${all.length === 1 ? 'y' : 'ies'} exported.`)
    } catch (e) {
      showError('Export failed', e instanceof Error ? e.message : undefined)
    }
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
          <Select aria-label="Filter by actor type" value={actorType} onChange={(e) => filters.set('actor', e.target.value)}>
            <option value="all">All actors</option>
            <option value="user">User</option>
            <option value="system">System</option>
            <option value="ai_agent">AI agent</option>
          </Select>
          <Select aria-label="Filter by entity type" value={entityType} onChange={(e) => filters.set('entity', e.target.value)}>
            <option value="all">All entities</option>
            {ENTITY_TYPES.map((t) => (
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
          {query.isError ? (
            <ErrorState error={query.error} onRetry={() => query.refetch()} />
          ) : (
            <>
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
                  {query.isLoading && <SkeletonRows columns={COLUMNS} />}
                  {rows.map((entry) => (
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
              {!query.isLoading && total === 0 && (
                <EmptyState
                  icon={ScrollText}
                  title={filters.hasAny ? 'No entries match' : 'No audit entries yet'}
                  description={filters.hasAny ? 'Try changing or clearing the filters.' : undefined}
                />
              )}
              <Pagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} onPageSizeChange={setPageSize} />
            </>
          )}
        </Card>
      </div>
    </div>
  )
}
