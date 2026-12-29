import { useEffect, useRef } from 'react'
import type { Cents } from '../domain/money'
import { formatBRL } from '../domain/money'
import { formatPercent } from '../domain/percent'
import type { PlannedItem } from '../domain/plan'
import { LIST_NATURAL_CLASS } from './listNatural'
import { TABLE_ACTIONS_HEAD_CLASS, TABLE_HEADER_ROW_CLASS } from './tableStyles'
import { Pagination, PLAN_PAGE_SIZE } from './Pagination'
import { ProgressBar } from './ProgressBar'
import {
  SortableHeader,
  SortResetBar,
  useTableSort,
  type Comparators,
} from './tableSort'
import { useFocusPageSize } from './useFocusPageSize'
import { usePagedRows } from './usePagedRows'
import { useViewportProfile } from './useViewportProfile'

export type PlanVariant = 'income' | 'envelope'

/** Normalized row so the table can render either planned-item kind. */
export interface PlanTableRow {
  item: PlannedItem
  share: number
  realized: Cents
  occasions: number
  /** Envelopes only: planned minus spent. */
  remaining?: Cents
  /** Envelopes only: spent over planned, or null when planned is zero. */
  consumedShare?: number | null
  /** Envelopes only: amount spent beyond the ceiling. */
  overBudget?: Cents
  /** Income only: realized over planned, or null when planned is zero. */
  realizedShare?: number | null
}

interface PlanItemsTableProps {
  rows: readonly PlanTableRow[]
  variant: PlanVariant
  emptyMessage: string
  /** Ids atualmente selecionados (estado controlado pelo pai). */
  selectedIds?: Set<string>
  /** Alterna a seleção de uma linha do corpo da tabela. */
  onToggleSelection?: (id: string) => void
  /** Seleciona ou desmarca todas as linhas da página atual (cabeçalho). */
  onTogglePageSelection?: (pageIds: readonly string[]) => void
  onEdit?: (item: PlannedItem) => void
  onArchive?: (item: PlannedItem) => void
}

type PlanSortKey =
  'item' | 'planned' | 'share' | 'realized' | 'occasions' | 'progress'

const PLAN_COMPARATORS: Comparators<PlanTableRow, PlanSortKey> = {
  item: (a, b) => a.item.name.localeCompare(b.item.name, 'pt-BR'),
  planned: (a, b) => a.item.plannedAmount - b.item.plannedAmount,
  share: (a, b) => a.share - b.share,
  realized: (a, b) => a.realized - b.realized,
  occasions: (a, b) => a.occasions - b.occasions,
  progress: (a, b) =>
    (a.consumedShare ?? a.realizedShare ?? 0) -
    (b.consumedShare ?? b.realizedShare ?? 0),
}

/** Native checkbox used for row selection and the page-level header toggle. */
const SELECTION_CHECKBOX_CLASS =
  'h-4 w-4 block mx-auto cursor-pointer rounded border-slate-300 dark:border-[#94A3B8] accent-slate-900 dark:accent-[#2563EB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#38BDF8] dark:focus-visible:ring-offset-[#0B1120]'

export function PlanItemsTable({
  rows,
  variant,
  emptyMessage,
  onEdit,
  onArchive,
  selectedIds = new Set(),
  onToggleSelection,
  onTogglePageSelection,
}: PlanItemsTableProps) {
  const { isShort } = useViewportProfile()
  const cellPadding = isShort ? 'py-2.5' : 'py-4'
  const {
    rows: sortedRows,
    sort,
    activeLabel,
    toggleSort,
    resetSort,
  } = useTableSort(rows, PLAN_COMPARATORS, {
    item: variant === 'income' ? 'Receita' : 'Envelope',
    planned: 'Valor previsto',
    share: 'Participação',
    realized: variant === 'envelope' ? 'Gasto' : 'Realizado',
    occasions: 'Movimentações',
    progress: '% do previsto',
  })

  // Fixed pages of ten (five in Modo foco); a sort change restarts at page 1.
  const pageSize = useFocusPageSize(PLAN_PAGE_SIZE)
  const { pageRows, currentPage, totalPages, pageStart, setPage } =
    usePagedRows(sortedRows, pageSize)

  // Estado da seleção da página atual, derivado do estado controlado pelo
  // pai (não há estado próprio de seleção nesta tabela).
  const pageSelectedIds = pageRows.map((row) => row.item.id)
  const selectedOnPage = pageSelectedIds.filter((id) =>
    selectedIds.has(id),
  ).length
  const allPageSelected =
    pageRows.length > 0 && selectedOnPage === pageRows.length
  const somePageSelected = selectedOnPage > 0 && !allPageSelected

  // O checkbox do cabeçalho reflete marcado/indeterminado/desmarcado apenas
  // da página atual, controlado por ref + useEffect (mesmo mecanismo do
  // hook useRowSelection do ticket #123). `indeterminate` é uma propriedade
  // do DOM, não um atributo React, então é atualizada aqui.
  const headerCheckboxRef = useRef<HTMLInputElement | null>(null)
  useEffect(() => {
    if (headerCheckboxRef.current !== null) {
      headerCheckboxRef.current.indeterminate = somePageSelected
    }
  }, [somePageSelected])

  function handleSort(key: PlanSortKey) {
    toggleSort(key)
    setPage(1)
  }

  function handleResetSort() {
    resetSort()
    setPage(1)
  }

  if (rows.length === 0) {
    return (
      <p className="px-5 py-8 text-sm text-slate-500 dark:text-[#94A3B8]">
        {emptyMessage}
      </p>
    )
  }

  return (
    <>
      <SortResetBar
        label={activeLabel}
        direction={sort?.direction ?? null}
        onReset={handleResetSort}
      />
      <div className={LIST_NATURAL_CLASS}>
        <table className="min-w-full divide-y divide-slate-200 dark:divide-[#334155] text-sm sm:w-full">
          <colgroup>
            <col className="w-10" />
            <col className="sm:w-[21%]" />
            <col className="sm:w-[13%]" />
            <col className="sm:w-[14%]" />
            <col className="sm:w-[14%]" />
            <col className="sm:w-[11%]" />
            <col className="sm:w-[15%]" />
            <col />
          </colgroup>
          <thead className={TABLE_HEADER_ROW_CLASS}>
            <tr>
              <th scope="col" className="w-10 px-3 py-3 align-middle">
                <input
                  ref={headerCheckboxRef}
                  type="checkbox"
                  checked={allPageSelected}
                  onChange={() => onTogglePageSelection?.(pageSelectedIds)}
                  aria-label={
                    variant === 'income'
                      ? 'Selecionar todas as Receitas da página'
                      : 'Selecionar todos os Envelopes da página'
                  }
                  className={SELECTION_CHECKBOX_CLASS}
                />
              </th>
              <SortableHeader
                label={variant === 'income' ? 'Receita' : 'Envelope'}
                sortKey="item"
                sort={sort}
                onToggle={handleSort}
                cellPadding="px-4"
                headerClassName="min-w-[12rem]"
              />
              <SortableHeader
                label="Valor previsto"
                sortKey="planned"
                sort={sort}
                onToggle={handleSort}
                align="right"
                cellPadding="px-4"
                headerClassName="whitespace-nowrap"
              />
              <SortableHeader
                label="Participação"
                sortKey="share"
                sort={sort}
                onToggle={handleSort}
                align="right"
                cellPadding="px-4"
                headerClassName="whitespace-nowrap"
              />
              <SortableHeader
                label={variant === 'envelope' ? 'Gasto' : 'Realizado'}
                sortKey="realized"
                sort={sort}
                onToggle={handleSort}
                align="right"
                cellPadding="px-4"
                headerClassName="whitespace-nowrap"
              />
              <SortableHeader
                label="Movimentações"
                sortKey="occasions"
                sort={sort}
                onToggle={handleSort}
                align="right"
                cellPadding="px-4"
                headerClassName="whitespace-nowrap"
              />
              <SortableHeader
                label="% do previsto"
                sortKey="progress"
                sort={sort}
                onToggle={handleSort}
                align="right"
                cellPadding="pl-4 pr-3"
                headerClassName="whitespace-nowrap"
              />
              <th
                scope="col"
                className={`${TABLE_ACTIONS_HEAD_CLASS} border-l border-slate-200 dark:border-[#334155] bg-slate-50 dark:bg-[#1E293B] sm:sticky sm:right-0 sm:z-20`}
              >
                Ações
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-[#334155]">
            {pageRows.map((row) => {
              const { item } = row

              return (
                <tr key={item.id}>
                  <td className={`w-10 px-3 ${cellPadding} align-middle`}>
                    <input
                      type="checkbox"
                      checked={selectedIds.has(item.id)}
                      onChange={() => onToggleSelection?.(item.id)}
                      aria-label={`Selecionar ${item.name}`}
                      className={SELECTION_CHECKBOX_CLASS}
                    />
                  </td>
                  <td className={`min-w-[12rem] px-4 ${cellPadding}`}>
                    <span className="font-medium text-slate-900 dark:text-[#F8FAFC]">
                      {item.name}
                    </span>
                  </td>
                  <td
                    className={`whitespace-nowrap px-4 ${cellPadding} text-right tabular-nums text-slate-600 dark:text-[#E2E8F0]`}
                  >
                    {formatBRL(item.plannedAmount)}
                  </td>
                  <td
                    className={`whitespace-nowrap px-4 ${cellPadding} text-right tabular-nums text-slate-600 dark:text-[#E2E8F0]`}
                  >
                    {formatPercent(row.share)}
                  </td>
                  <td
                    className={`whitespace-nowrap px-4 ${cellPadding} text-right tabular-nums text-slate-600 dark:text-[#E2E8F0]`}
                  >
                    {formatBRL(row.realized)}
                  </td>
                  <td
                    className={`whitespace-nowrap px-4 ${cellPadding} text-right tabular-nums text-slate-600 dark:text-[#E2E8F0]`}
                  >
                    {row.occasions}
                  </td>
                  <td
                    className={`whitespace-nowrap ${cellPadding} pl-4 pr-3 text-right tabular-nums`}
                  >
                    {variant === 'envelope' ? (
                      row.consumedShare === null ||
                      row.consumedShare === undefined ? (
                        row.realized === 0 ? (
                          <span className="text-xs text-slate-500 dark:text-[#94A3B8]">
                            Sem teto
                          </span>
                        ) : (
                          <ProgressBar
                            planned={item.plannedAmount}
                            realized={row.realized}
                            kind="consumption"
                            className="ml-auto w-32"
                          />
                        )
                      ) : (
                        <ProgressBar
                          planned={item.plannedAmount}
                          realized={row.realized}
                          kind="consumption"
                          className="ml-auto w-32"
                        />
                      )
                    ) : row.realizedShare === null ||
                      row.realizedShare === undefined ? (
                      row.realized === 0 ? (
                        <span className="text-slate-500 dark:text-[#94A3B8]">
                          —
                        </span>
                      ) : (
                        <ProgressBar
                          planned={item.plannedAmount}
                          realized={row.realized}
                          kind="realized"
                          className="ml-auto w-32"
                        />
                      )
                    ) : (
                      <ProgressBar
                        planned={item.plannedAmount}
                        realized={row.realized}
                        kind="realized"
                        className="ml-auto w-32"
                      />
                    )}
                  </td>
                  <td
                    className={`w-px min-w-max shrink-0 whitespace-nowrap border-l border-slate-200 dark:border-[#334155] bg-white dark:bg-[#111827] px-2 ${cellPadding} sm:sticky sm:right-0 sm:z-10`}
                  >
                    <div className="flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => onEdit?.(item)}
                        className="whitespace-nowrap rounded-lg border border-slate-300 dark:border-[#334155] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-[#E2E8F0] transition hover:bg-slate-100 dark:hover:bg-[#1E293B]"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => onArchive?.(item)}
                        className="whitespace-nowrap rounded-lg border border-rose-200 dark:border-[#FB7185]/40 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-[#FB7185] transition hover:bg-rose-50 dark:hover:bg-[#FB7185]/10"
                      >
                        Arquivar
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <Pagination
        label={`Paginação da lista de ${variant === 'envelope' ? 'Envelopes' : 'Receitas'}`}
        page={currentPage}
        totalPages={totalPages}
        totalRows={sortedRows.length}
        pageStart={pageStart}
        pageSize={pageSize}
        onChange={setPage}
      />
    </>
  )
}
