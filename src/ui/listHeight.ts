/**
 * Calculates the scroll height for a list based on the number of visible rows.
 * Grows linearly up to 10 rows (4.8rem per row), then saturates at 48rem.
 * Empty list (0 rows) has height 0.
 */
export function listHeightClass(rowCount: number): string {
  if (rowCount === 0) {
    return 'h-0'
  }
  const maxRows = 10
  const maxHeight = 48
  const rowHeight = maxHeight / maxRows // 4.8rem
  const height = Math.min(rowCount * rowHeight, maxHeight)
  return `h-[${height}rem]`
}
