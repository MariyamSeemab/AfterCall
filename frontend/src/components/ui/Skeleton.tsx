import { cn } from '@/lib/utils'

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn('animate-pulse rounded bg-slate-800', className)} />
}

/** Placeholder rows shown inside <Tbody> while a list loads. */
export function SkeletonRows({ columns, rows = 5 }: { columns: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, r) => (
        <tr key={r} aria-hidden="true">
          {Array.from({ length: columns }).map((__, c) => (
            <td key={c} className="px-4 py-3.5">
              <Skeleton className={cn('h-4', c === 0 ? 'w-24' : 'w-full max-w-40')} />
            </td>
          ))}
        </tr>
      ))}
    </>
  )
}

/** Placeholder block for cards and stat tiles. */
export function SkeletonBlock({ className }: { className?: string }) {
  return <Skeleton className={cn('h-24 w-full rounded-xl', className)} />
}
