import { useEffect, useRef } from 'react'
import type { BalanceSourceSummary } from '../core/balance'
import type { BalanceSource } from '../domain/balance-source'
import { formatBRL } from '../domain/money'
import { LIST_NATURAL_CLASS } from './listNatural'
import { signToneClass } from './signTone'
import { TABLE_ACTIONS_HEAD_CLASS, TABLE_HEADER_ROW_CLASS } from './tableStyles'
import { Pagination, PLAN_PAGE_SIZE } from './Pagination'
import {
  SortableHeader,
  SortResetBar,
  useTableSort,
  type Comparators,
} from './tableSort'
import { useFocusPageSize } from './useFocusPageSize'
import { usePagedRows } from './usePagedRows'
import { useViewportProfile } from './useViewportProfile'

interface BalanceSourcesTableProps {
  summaries: BalanceSourceSummary[]
  onEdit?: (source: BalanceSource) => void
  onArchive?: (source: BalanceSource) => void
  selectedIds?: Set<string>
  onToggleSelection?: (id: string) => void
  onTogglePageSelection?: (pageIds: readonly string[]) => void
}

type SourceSortKey =
  'name' | 'initial' | 'minimum' | 'current' | 'movements' | 'distance'

const SELECTION_CHECKBOX_CLASS =
  'h-4 w-4 block mx-auto cursor-pointer rounded border-slate-300 dark:border-[#94A3B8] accent-slate-900 dark:accent-[#2563EB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-1 dark:focus-visible:ring-[#38BDF8] dark:focus-visible:ring-offset-[#0B1120]'
const SELECTION_CELL_CLASS = 'w-10 px-3 py-3 align-middle'

const SOURCE_COMPARATORS: Comparators<BalanceSourceSummary, SourceSortKey> = {
  name: (a, b) => a.source.name.localeCompare(b.source.name, 'pt-BR'),
  initial: (a, b) => a.source.initialBalance - b.source.initialBalance,
  minimum: (a, b) => a.source.minimumBalance - b.source.minimumBalance,
  current: (a, b) => a.currentBalance - b.currentBalance,
  movements: (a, b) => a.movementCount - b.movementCount,
  distance: (a, b) => a.distanceToMinimum - b.distanceToMinimum,
}

const SOURCE_LABELS: Record<SourceSortKey, string> = {
  name: 'Fonte de saldo',
  initial: 'Saldo inicial',
  minimum: 'Saldo mínimo',
  current: 'Saldo atual',
  movements: 'Movimentações',
  distance: 'Distância do mínimo',
}

export function BalanceSourcesTable({
  summaries,
  onEdit,
  onArchive,
  selectedIds = new Set(),
  onToggleSelection = () => {},
  onTogglePageSelection,
}: BalanceSourcesTableProps) {
  const { isShort } = useViewportProfile()
  const cellPadding = isShort ? 'py-2.5' : 'py-4'
  const {
    rows: sortedSummaries,
    sort,
    activeLabel,
    toggleSort,
    resetSort,
  } = useTableSort(summaries, SOURCE_COMPARATORS, SOURCE_LABELS)

  // Fixed pages of ten (five in Modo foco); a sort change restarts at page 1.
  const pageSize = useFocusPageSize(PLAN_PAGE_SIZE)
  const { pageRows, currentPage, totalPages, pageStart, setPage } =
    usePagedRows(sortedSummaries, pageSize)

  // The header checkbox reflects only the current page, matching the Extrato.
  const pageSelectedIds = pageRows.map(({ source }) => source.id)
  const selectedOnPage = pageSelectedIds.filter((id) =>
    selectedIds.has(id),
  ).length
  const allPageSelected =
    pageRows.length > 0 && selectedOnPage === pageRows.length
  const somePageSelected = selectedOnPage > 0 && !allPageSelected
  const headerCheckboxRef = useRef<HTMLInputElement | null>(null)
  useEffect(() => {
    if (headerCheckboxRef.current !== null) {
      headerCheckboxRef.current.indeterminate = somePageSelected
    }
  }, [somePageSelected])

  function handleSort(key: SourceSortKey) {
    toggleSort(key)
    setPage(1)
  }

  function handleResetSort() {
    resetSort()
    setPage(1)
  }

  if (summaries.length === 0) {
    return null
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
              <th scope="col" className={SELECTION_CELL_CLASS}>
                <input
                  ref={headerCheckboxRef}
                  type="checkbox"
                  checked={allPageSelected}
                  onChange={() => onTogglePageSelection?.(pageSelectedIds)}
                  aria-label="Selecionar todas as Fontes de saldo da página"
                  className={SELECTION_CHECKBOX_CLASS}
                />
              </th>
              <SortableHeader
                label="Fonte de saldo"
                sortKey="name"
                sort={sort}
                onToggle={handleSort}
                cellPadding="px-4"
                headerClassName="min-w-[12rem]"
              />
              <SortableHeader
                label="Saldo inicial"
                sortKey="initial"
                sort={sort}
                onToggle={handleSort}
                align="right"
                cellPadding="px-4"
                headerClassName="whitespace-nowrap"
              />
              <SortableHeader
                label="Saldo mínimo"
                sortKey="minimum"
                sort={sort}
                onToggle={handleSort}
                align="right"
                cellPadding="px-4"
                headerClassName="whitespace-nowrap"
              />
              <SortableHeader
                label="Saldo atual"
                sortKey="current"
                sort={sort}
                onToggle={handleSort}
                align="right"
                cellPadding="px-4"
                headerClassName="whitespace-nowrap"
              />
              <SortableHeader
                label="Movimentações"
                sortKey="movements"
                sort={sort}
                onToggle={handleSort}
                align="right"
                cellPadding="px-4"
                headerClassName="whitespace-nowrap"
              />
              <SortableHeader
                label="Distância do mínimo"
                sortKey="distance"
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
            {pageRows.map(
              ({
                source,
                currentBalance,
                distanceToMinimum,
                movementCount,
              }) => (
                <tr key={source.id}>
                  <td
                    className={
                      isShort
                        ? 'w-10 px-3 py-2.5 align-middle'
                        : `${SELECTION_CELL_CLASS} py-4`
                    }
                  >
                    <input
                      type="checkbox"
                      checked={selectedIds.has(source.id)}
                      onChange={() => onToggleSelection(source.id)}
                      aria-label={`Selecionar Fonte de saldo: ${source.name}`}
                      className={SELECTION_CHECKBOX_CLASS}
                    />
                  </td>
                  <td className={`min-w-[12rem] px-4 ${cellPadding}`}>
                    <span className="font-medium text-slate-900 dark:text-[#F8FAFC]">
                      {source.name}
                    </span>
                  </td>
                  <td
                    className={`whitespace-nowrap px-4 ${cellPadding} text-right tabular-nums text-slate-600 dark:text-[#E2E8F0]`}
                  >
                    {formatBRL(source.initialBalance)}
                  </td>
                  <td
                    className={`whitespace-nowrap px-4 ${cellPadding} text-right tabular-nums text-slate-600 dark:text-[#E2E8F0]`}
                  >
                    {formatBRL(source.minimumBalance)}
                  </td>
                  <td
                    className={`whitespace-nowrap px-4 ${cellPadding} text-right tabular-nums ${signToneClass(currentBalance)}`}
                  >
                    {formatBRL(currentBalance)}
                  </td>
                  <td
                    className={`whitespace-nowrap px-4 ${cellPadding} text-right tabular-nums text-slate-600 dark:text-[#E2E8F0]`}
                  >
                    {movementCount}
                  </td>
                  <td
                    className={`whitespace-nowrap ${cellPadding} pl-4 pr-3 text-right tabular-nums ${signToneClass(distanceToMinimum)}`}
                  >
                    {formatBRL(distanceToMinimum)}
                  </td>
                  <td
                    className={`w-px min-w-max shrink-0 whitespace-nowrap border-l border-slate-200 dark:border-[#334155] bg-white dark:bg-[#111827] px-2 ${cellPadding} sm:sticky sm:right-0 sm:z-10`}
                  >
                    <div className="flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => onEdit?.(source)}
                        className="whitespace-nowrap rounded-lg border border-slate-300 dark:border-[#334155] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-[#E2E8F0] transition hover:bg-slate-100 dark:hover:bg-[#1E293B]"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => onArchive?.(source)}
                        className="whitespace-nowrap rounded-lg border border-rose-200 dark:border-[#FB7185]/40 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-[#FB7185] transition hover:bg-rose-50 dark:hover:bg-[#FB7185]/10"
                      >
                        Arquivar
                      </button>
                    </div>
                  </td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>

      <Pagination
        label="Paginação da lista de Fontes de Saldo"
        page={currentPage}
        totalPages={totalPages}
        totalRows={sortedSummaries.length}
        pageStart={pageStart}
        pageSize={pageSize}
        onChange={setPage}
      />
    </>
  )
}
