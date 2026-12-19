/**
 * Shared label typography for every column header (DESIGN.md: The Column
 * Rule). Keeping it in one place stops headers from drifting in color,
 * weight, size or tracking across Distribuição, Alertas and the tables.
 */
export const TABLE_HEADER_LABEL_CLASS =
  'text-xs font-semibold uppercase tracking-wide text-slate-500'

/** Sticky header row for tables inside a horizontal scroll container. */
export const TABLE_HEADER_ROW_CLASS = 'sticky top-0 z-10 bg-slate-50'

/** Non-sortable trailing "Ações" header aligned with the row buttons. */
export const TABLE_ACTIONS_HEAD_CLASS = `${TABLE_HEADER_LABEL_CLASS} whitespace-nowrap px-5 py-3 text-right`
