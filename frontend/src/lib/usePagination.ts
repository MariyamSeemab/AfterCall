import { useState } from 'react'

export const PAGE_SIZES = [10, 25, 50, 100]

/**
 * Page number and page size for a server-paginated list.
 * The page returns to 1 whenever `resetKey` changes (filters or sort), and when the page size changes.
 */
export function usePageState(resetKey: string, initialSize = 10) {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSizeState] = useState(initialSize)
  const [seenKey, setSeenKey] = useState(resetKey)

  // Adjusting state while rendering (React's documented pattern for derived resets) avoids a request
  // for a page number that no longer exists.
  if (seenKey !== resetKey) {
    setSeenKey(resetKey)
    setPage(1)
  }

  function setPageSize(size: number) {
    setPageSizeState(size)
    setPage(1)
  }

  return { page, setPage, pageSize, setPageSize }
}
