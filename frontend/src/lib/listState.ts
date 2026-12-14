import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { SortDir } from '@/components/ui/Table'

/** Filter values stored in the URL query string ("all" and empty values are not stored). */
export function useUrlFilters() {
  const [params, setParams] = useSearchParams()

  const get = (key: string, fallback = '') => params.get(key) ?? fallback

  function set(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value && value !== 'all') next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  function clear() {
    setParams({}, { replace: true })
  }

  return { get, set, clear, hasAny: Array.from(params.keys()).length > 0 }
}

/** Column sort state. `descFirst` lists keys that should start in descending order. */
export function useSort<K extends string>(initialKey: K, initialDir: SortDir, descFirst: K[] = []) {
  const [key, setKey] = useState<K>(initialKey)
  const [dir, setDir] = useState<SortDir>(initialDir)

  function toggle(next: K) {
    if (next === key) setDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else {
      setKey(next)
      setDir(descFirst.includes(next) ? 'desc' : 'asc')
    }
  }

  const props = (k: K) => ({ active: key === k, dir, onSort: () => toggle(k) })

  return { key, dir, props }
}

/** Inclusive date-range check on an ISO timestamp. `from` and `to` are yyyy-mm-dd strings. */
export function inDateRange(iso: string, from: string, to: string): boolean {
  const t = new Date(iso).getTime()
  if (from && t < new Date(`${from}T00:00:00`).getTime()) return false
  if (to && t > new Date(`${to}T23:59:59.999`).getTime()) return false
  return true
}
