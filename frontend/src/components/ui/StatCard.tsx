import { cn } from '@/lib/utils'
import type { LucideIcon } from 'lucide-react'

type StatCardProps = {
  label: string
  value: string | number
  icon: LucideIcon
  trend?: { value: number; label: string }
  variant?: 'default' | 'danger' | 'warning' | 'success'
  className?: string
}

const variantMap = {
  default: 'text-blue-400 bg-blue-900/30',
  danger: 'text-red-400 bg-red-900/30',
  warning: 'text-amber-400 bg-amber-900/30',
  success: 'text-emerald-400 bg-emerald-900/30',
}

export function StatCard({ label, value, icon: Icon, trend, variant = 'default', className }: StatCardProps) {
  return (
    <div className={cn('bg-slate-900 border border-slate-800 rounded-xl p-5', className)}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs text-slate-400 font-medium uppercase tracking-wide">{label}</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-100">{value}</p>
          {trend && (
            <p className={cn('mt-1 text-xs', trend.value >= 0 ? 'text-emerald-400' : 'text-red-400')}>
              {trend.value >= 0 ? '↑' : '↓'} {Math.abs(trend.value)}% {trend.label}
            </p>
          )}
        </div>
        <div className={cn('p-2.5 rounded-lg', variantMap[variant])}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  )
}
