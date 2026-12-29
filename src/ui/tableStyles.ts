/**
 * Shared label typography for every column header (DESIGN.md: The Column
 * Rule). Keeping it in one place stops headers from drifting in color,
 * weight, size or tracking across Distribuição, Alertas and the tables.
 * Headers are sentence case: no `uppercase` here.
 */
export const TABLE_HEADER_LABEL_CLASS =
  'text-xs font-semibold tracking-wide text-slate-500 dark:text-[#94A3B8]'

/** Sticky header row for tables inside a horizontal scroll container. */
export const TABLE_HEADER_ROW_CLASS =
  'sticky top-0 z-10 bg-slate-50 dark:bg-[#1E293B]'

/**
 * Non-sortable trailing "Ações" header, centered over the compact action
 * column (Extrato pattern): `w-px` keeps it shrink-to-content so the outer
 * gaps match `gap-2` between the buttons.
 */
export const TABLE_ACTIONS_HEAD_CLASS = `${TABLE_HEADER_LABEL_CLASS} w-px whitespace-nowrap px-2 py-3 text-center`

/**
 * Shared layout for the two priority-alert mini-tables ("Envelopes
 * estourados" and "Fontes abaixo do mínimo"): fixed table layout from sm
 * up, with the table filling its container, plus a <colgroup> whose three
 * numeric columns share ALERT_NUMERIC_COL_CLASS. Equal column widths make
 * the gap between the right-hand columns identical in both tables; below
 * sm the table stays auto-layout and scrolls in its overflow-x-auto
 * container.
 */
export const ALERT_TABLE_CLASS = 'min-w-full text-sm sm:table-fixed sm:w-full'

/**
 * Equal width of the three right-hand numeric columns of alert tables.
 * Sized so the longest header ("Abaixo do mínimo") never clips: 160px
 * leaves comfortable headroom while the name column absorbs the remaining
 * width (wrapping via break-words).
 */
export const ALERT_NUMERIC_COL_CLASS = 'sm:w-40'
