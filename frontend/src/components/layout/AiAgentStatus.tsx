import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bot, Pause, Play } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Skeleton'
import { useToast } from '@/components/ui/Toast'
import { useAuth } from '@/context/AuthContext'
import { useAiAgentStatus, useSetAiAgentPaused } from '@/lib/data/hooks'
import { canAccess } from '@/lib/permissions'
import { cn, minutesUntil } from '@/lib/utils'

const STATE = {
  idle:    { label: 'Idle',        dot: 'bg-emerald-400',            text: 'Ready. Waiting for the next scheduled callback.' },
  calling: { label: 'On a call',   dot: 'bg-blue-400 animate-pulse', text: 'Speaking with a customer right now.' },
  paused:  { label: 'Paused',      dot: 'bg-amber-400',              text: 'Automatic callbacks are stopped. Scheduled callbacks will not run until it is resumed.' },
} as const

function nextCallText(iso: string | null): string {
  if (!iso) return 'Nothing scheduled'
  const mins = minutesUntil(iso)
  if (mins <= 0) return 'Due now'
  if (mins < 60) return `In ${mins} min`
  return `In ${Math.round(mins / 60)} h`
}

export function AiAgentStatus() {
  const { user } = useAuth()
  const { success, error: showError } = useToast()
  const status = useAiAgentStatus()
  const setPaused = useSetAiAgentPaused()
  const [open, setOpen] = useState(false)
  const [confirmPause, setConfirmPause] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)

  // Close on outside click or Escape.
  useEffect(() => {
    if (!open) return
    function onDown(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  useEffect(() => {
    if (!open) setConfirmPause(false)
  }, [open])

  const s = status.data
  if (status.isLoading) return <Skeleton className="hidden md:block h-9 w-32 rounded-lg" />
  if (!s) return null

  const view = STATE[s.state]

  async function toggle(pause: boolean) {
    try {
      await setPaused.mutateAsync(pause)
      setConfirmPause(false)
      success(pause ? 'AI agent paused' : 'AI agent resumed', pause ? 'No new automatic callbacks will be placed.' : 'Scheduled callbacks will run again.')
    } catch (e) {
      showError('Could not change the AI agent', e instanceof Error ? e.message : undefined)
    }
  }

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`AI agent: ${view.label}`}
        className={cn(
          'flex items-center gap-2 px-2.5 py-2 rounded-lg text-sm transition-colors',
          'text-slate-400 hover:bg-slate-800 hover:text-slate-200',
          open && 'bg-slate-800 text-slate-200',
        )}
      >
        <span className="relative">
          <Bot className="h-4 w-4" />
          <span className={cn('absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-slate-950', view.dot)} />
        </span>
        <span className="hidden lg:inline text-xs font-medium">AI agent · {view.label}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="AI agent status"
          className="absolute right-0 top-full mt-2 z-50 w-72 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl shadow-black/50 p-4 space-y-4"
        >
          <div>
            <div className="flex items-center gap-2">
              <span className={cn('h-2 w-2 rounded-full', view.dot)} />
              <p className="text-sm font-semibold text-slate-100">AI voice agent · {view.label}</p>
            </div>
            <p className="text-xs text-slate-400 mt-1">{view.text}</p>
            {!s.enabled && s.paused_by && <p className="text-xs text-amber-400 mt-1">Paused by {s.paused_by}.</p>}
          </div>

          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
            <dt className="text-slate-500">Next callback</dt>
            <dd className="text-slate-200 text-right">{s.enabled ? nextCallText(s.next_attempt_at) : 'Paused'}</dd>
            <dt className="text-slate-500">Calls in progress</dt>
            <dd className="text-slate-200 text-right">{s.active_calls}</dd>
            <dt className="text-slate-500">Callbacks, last 24 h</dt>
            <dd className="text-slate-200 text-right">{s.last_24h.placed}</dd>
            <dt className="text-slate-500">Answered</dt>
            <dd className="text-slate-200 text-right">{s.last_24h.answered}</dd>
            <dt className="text-slate-500">Tickets created</dt>
            <dd className="text-slate-200 text-right">{s.last_24h.tickets_created}</dd>
          </dl>

          {confirmPause ? (
            <div className="rounded-lg bg-amber-950/40 border border-amber-800/40 p-3 space-y-2">
              <p className="text-xs text-amber-300">
                Pause automatic callbacks? A call already in progress will finish. Missed calls will wait in the queue.
              </p>
              <div className="flex gap-2 justify-end">
                <Button size="sm" variant="ghost" onClick={() => setConfirmPause(false)} disabled={setPaused.isPending}>Cancel</Button>
                <Button size="sm" variant="danger" loading={setPaused.isPending} onClick={() => toggle(true)}>Pause</Button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              {canAccess(user?.role, '/recovery') ? (
                <Link to="/recovery" onClick={() => setOpen(false)} className="text-xs text-blue-400 hover:underline">
                  Open recovery queue
                </Link>
              ) : <span />}
              {s.enabled ? (
                <Button requires="ai.control" size="sm" variant="outline" onClick={() => setConfirmPause(true)}>
                  <Pause className="h-3.5 w-3.5" /> Pause
                </Button>
              ) : (
                <Button requires="ai.control" size="sm" variant="primary" loading={setPaused.isPending} onClick={() => toggle(false)}>
                  <Play className="h-3.5 w-3.5" /> Resume
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
