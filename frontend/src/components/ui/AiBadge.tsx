import { Bot } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Marks something the AI voice agent handled or created, so staff can tell it from human work. */
export function AiBadge({ label = 'AI', title = 'Handled by the AI voice agent', className }: { label?: string; title?: string; className?: string }) {
  return (
    <span
      title={title}
      className={cn(
        'inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold leading-none',
        'bg-blue-900/50 text-blue-300 border border-blue-700/40',
        className,
      )}
    >
      <Bot className="h-3 w-3" aria-hidden="true" />
      {label}
    </span>
  )
}
