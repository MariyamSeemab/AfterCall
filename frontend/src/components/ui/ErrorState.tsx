import { AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/Button'

type ErrorStateProps = {
  error: unknown
  onRetry?: () => void
  title?: string
}

export function ErrorState({ error, onRetry, title = 'Could not load this data' }: ErrorStateProps) {
  const message = error instanceof Error ? error.message : 'Something went wrong.'
  return (
    <div role="alert" className="flex flex-col items-center text-center px-6 py-10">
      <div className="p-3 rounded-full bg-red-900/30 mb-3">
        <AlertTriangle className="h-5 w-5 text-red-400" />
      </div>
      <p className="text-sm font-medium text-slate-200">{title}</p>
      <p className="text-xs text-slate-500 mt-1 max-w-sm">{message}</p>
      {onRetry && (
        <Button size="sm" variant="outline" className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  )
}
