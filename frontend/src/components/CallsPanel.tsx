import { useState } from 'react'
import { PhoneIncoming, PhoneOutgoing, FileText } from 'lucide-react'
import { Card, CardHeader, CardTitle, CardBody } from '@/components/ui/Card'
import { CallOutcomeBadge } from '@/components/ui/Badge'
import { AiBadge } from '@/components/ui/AiBadge'
import { Button } from '@/components/ui/Button'
import { ErrorState } from '@/components/ui/ErrorState'
import { Skeleton } from '@/components/ui/Skeleton'
import { useCallTranscript } from '@/lib/data/hooks'
import type { TicketCall } from '@/lib/data/types'
import { formatDateTime } from '@/lib/utils'
import { cn } from '@/lib/utils'

function time(iso: string) {
  return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
}

/** The conversation itself plus the AI's one-paragraph summary of it. */
function Transcript({ callId }: { callId: number }) {
  const query = useCallTranscript(callId)

  if (query.isLoading) {
    return (
      <div className="space-y-2 mt-3">
        <Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-3/4" /><Skeleton className="h-10 w-5/6" />
      </div>
    )
  }
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} title="Could not load the transcript" />
  const t = query.data!

  return (
    <div className="mt-3 space-y-3">
      <div className="rounded-lg bg-blue-950/30 border border-blue-800/30 p-3">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-blue-300">AI summary</p>
        <p className="text-sm text-slate-200 mt-1 leading-relaxed">{t.summary}</p>
      </div>

      <ol className="space-y-2" aria-label="Conversation">
        {t.turns.map((turn, i) => (
          <li key={i} className={cn('flex', turn.speaker === 'ai' ? 'justify-start' : 'justify-end')}>
            <div
              className={cn(
                'max-w-[85%] rounded-xl px-3 py-2 text-sm',
                turn.speaker === 'ai' ? 'bg-slate-800 text-slate-200' : 'bg-blue-700/40 text-slate-100',
              )}
            >
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-0.5">
                {turn.speaker === 'ai' ? 'AI agent' : 'Customer'} · {time(turn.at)}
              </p>
              {turn.text}
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}

/** Calls linked to a ticket. AI-handled calls are marked and, when recorded, open to a transcript. */
export function CallsPanel({ calls }: { calls: TicketCall[] }) {
  const [openId, setOpenId] = useState<number | null>(null)

  return (
    <Card>
      <CardHeader><CardTitle>Calls ({calls.length})</CardTitle></CardHeader>
      {calls.length === 0 ? (
        <CardBody><p className="text-sm text-slate-500">No calls are linked to this ticket.</p></CardBody>
      ) : (
        <div className="divide-y divide-slate-800/60">
          {calls.map((c) => (
            <div key={c.id} className="px-5 py-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  {c.direction === 'inbound'
                    ? <PhoneIncoming className="h-4 w-4 text-emerald-400" aria-label="Inbound" />
                    : <PhoneOutgoing className="h-4 w-4 text-blue-400" aria-label="Outbound" />}
                  <span className="text-sm text-slate-200 capitalize">{c.direction}</span>
                  <CallOutcomeBadge outcome={c.outcome} />
                  {c.handled_by === 'ai_agent' && <AiBadge />}
                  {c.handled_by === 'human' && <span className="text-xs text-slate-500">Handled by staff</span>}
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-500">{formatDateTime(c.started_at)}</span>
                  {c.has_transcript && (
                    <Button
                      size="sm" variant="ghost"
                      aria-expanded={openId === c.id}
                      onClick={() => setOpenId(openId === c.id ? null : c.id)}
                    >
                      <FileText className="h-3.5 w-3.5" />
                      {openId === c.id ? 'Hide transcript' : 'View transcript'}
                    </Button>
                  )}
                </div>
              </div>
              {openId === c.id && <Transcript callId={c.id} />}
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}
