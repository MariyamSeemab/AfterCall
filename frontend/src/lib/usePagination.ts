import { useEffect, useMemo, useState } from 'react'

export const PAGE_SIZES = [10, 25, 50, 100]

export function usePagination<T>(items: T[], resetKey: string, initialSize = 10) {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(initialSize)

  // Go back to page 1 whenever the filters or sort change.
  useEffect(() => {
    setPage(1)
  }, [resetKey, pageSize])

  const totalPages = Math.max(1, Math.ceil(items.length / pageSize))
  const safePage = Math.min(page, totalPages)

  const pageItems = useMemo(
    () => items.slice((safePage - 1) * pageSize, safePage * pageSize),
    [items, safePage, pageSize],
  )

  return { page: safePage, setPage, pageSize, setPageSize, totalPages, pageItems, total: items.length }
}
