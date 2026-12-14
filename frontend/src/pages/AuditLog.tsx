import { ScrollText, User, Bot, Settings } from 'lucide-react'
import { TopBar } from '@/components/layout/TopBar'
import { Card } from '@/components/ui/Card'
import { Table, Thead, Th, Tbody, Tr, Td } from '@/components/ui/Table'
import { EmptyState } from '@/components/ui/EmptyState'
import { mockAuditLog } from '@/lib/mockData'
import { formatDateTime } from '@/lib/utils'

const actorIcon = {
  user: <User className="h-3.5 w-3.5 text-slate-400" />,
  system: <Settings className="h-3.5 w-3.5 text-slate-500" />,
  ai_agent: <Bot className="h-3.5 w-3.5 text-blue-400" />,
}

export function AuditLog() {
  return (
    <div>
      <TopBar title="Audit Log" subtitle="Immutable record of all significant system, user, and AI actions" />
      <div className="p-6 space-y-5">
        <Card>
          <Table>
            <Thead>
              <tr>
                <Th>Time</Th>
                <Th>Actor</Th>
                <Th>Action</Th>
                <Th>Entity</Th>
                <Th>Metadata</Th>
              </tr>
            </Thead>
            <Tbody>
              {[...mockAuditLog].reverse().map((entry) => (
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
                    <code className="text-xs text-slate-500 max-w-48 block truncate">
                      {JSON.stringify(entry.metadata)}
                    </code>
                  </Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
          {mockAuditLog.length === 0 && (
            <EmptyState icon={ScrollText} title="No audit entries yet" />
          )}
        </Card>
      </div>
    </div>
  )
}
