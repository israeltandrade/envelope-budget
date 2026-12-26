import { useEffect, useState } from 'react'

/**
 * Slices an already sorted list into fixed-size pages. The current page is
 * derived and clamped, so archiving or filtering a row out of an orphaned
 * page falls back to the last valid page instead of showing nothing.
 * Changing the effective page size (e.g. toggling Modo foco) restarts at page 1.
 */
export function usePagedRows<T>(rows: readonly T[], pageSize: number) {
  const [page, setPage] = useState(1)

  // biome-ignore lint/correctness/useExhaustiveDependencies: pageSize is the reset trigger; setPage is stable
  useEffect(() => {
    setPage(1)
  }, [pageSize])

  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const pageStart = (currentPage - 1) * pageSize

  return {
    pageRows: rows.slice(pageStart, pageStart + pageSize),
    currentPage,
    totalPages,
    pageStart,
    setPage,
    resetPage: () => setPage(1),
  }
}
