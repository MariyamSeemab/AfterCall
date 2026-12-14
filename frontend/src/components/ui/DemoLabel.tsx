import { AlertTriangle } from 'lucide-react'
import { DEMO_LABEL } from '@/lib/mockData'

export function DemoLabel() {
  return (
    <div className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-amber-950/50 border border-amber-800/40 text-amber-400 text-xs font-medium">
      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
      {DEMO_LABEL}
    </div>
  )
}
