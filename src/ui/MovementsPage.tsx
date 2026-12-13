import { useEffect, useState } from 'react'

import type { BalanceSourcesService } from '../application/balance-sources-service'
import type {
  MovementInput,
  MovementsService,
} from '../application/movements-service'
import type { PlanService } from '../application/plan-service'
import type {
  BalanceSource,
  FinancialTransaction,
} from '../domain/balance-source'
import { formatBRL } from '../domain/money'
import { formatDateLabel } from '../domain/period'
import type { ExpenseEnvelope, IncomeCategory } from '../domain/plan'
import { errorMessage } from './errors'
import { InfoHint } from './InfoHint'
import { MovementEditRow } from './MovementEditRow'
import { MovementIntake } from './MovementIntake'
import { movementDescriptionText } from './movementText'
import {
  SortableHeader,
  SortResetBar,
  useTableSort,
} from './tableSort'

function typeLabel(type: FinancialTransaction['type']): string {
  if (type === 'EXPENSE') return 'Saída'
  if (type === 'INCOME') return 'Entrada'
  return 'Transferência'
}

function typeColor(type: FinancialTransaction['type']): string {
  if (type === 'EXPENSE') return 'text-rose-600'
  if (type === 'INCOME') return 'text-emerald-600'
  return 'text-slate-600'
}

type RecentSortKey =
  | 'date'
  | 'description'
  | 'type'
  | 'source'
  | 'reference'
  | 'amount'

const RECENT_SORT_LABELS: Record<RecentSortKey, string> = {
  date: 'Data',
  description: 'Descrição',
  type: 'Tipo',
  source: 'Fonte',
  reference: 'ENV/REC/FNT',
  amount: 'Valor',
}

interface MovementsPageProps {
  service: MovementsService
  sourcesService: BalanceSourcesService
  planService: PlanService
  /** Jumps to the Extrato screen, where the recorded history lives. */
  onOpenExtrato?: () => void
}

export function MovementsPage({
  service,
  sourcesService,
  planService,
  onOpenExtrato,
}: MovementsPageProps) {
  const [sources, setSources] = useState<BalanceSource[]>([])
  const [envelopes, setEnvelopes] = useState<ExpenseEnvelope[]>([])
  const [categories, setCategories] = useState<IncomeCategory[]>([])
  const [movements, setMovements] = useState<FinancialTransaction[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [rowError, setRowError] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [refreshToken, setRefreshToken] = useState(0)

  useEffect(() => {
    let cancelled = false

    Promise.all([
      // Full lists: the recent list and the inline editor must still show
      // a reference that was archived after the movement was recorded.
      sourcesService.list({ includeArchived: true }),
      planService.getPlan(),
      service.list(),
    ])
      .then(([sourceSummaries, plan, movementList]) => {
        if (cancelled) {
          return
        }

        setSources(sourceSummaries.map((summary) => summary.source))
        setEnvelopes(plan.envelopes.map((line) => line.item))
        setCategories(plan.incomeCategories.map((line) => line.item))
        setMovements(movementList.slice(0, 10))
        setLoadError(null)
      })
      .catch((loadFailure: unknown) => {
        if (!cancelled) {
          setLoadError(errorMessage(loadFailure))
        }
      })

    return () => {
      cancelled = true
    }
  }, [sourcesService, planService, service, refreshToken])

  async function handleSaveEdit(id: string, input: MovementInput) {
    await service.update(id, input)
    setEditingId(null)
    setRowError(null)
    setRefreshToken((token) => token + 1)
  }

  async function handleArchive(movement: FinancialTransaction) {
    const confirmed = window.confirm(
      `Arquivar a Movimentação "${movementDescriptionText(movement.description)}"? Ela sairá da lista, mas o histórico será preservado.`,
    )
    if (!confirmed) {
      return
    }

    try {
      await service.archive(movement.id)
      setRowError(null)
      if (editingId === movement.id) {
        setEditingId(null)
      }
      setRefreshToken((token) => token + 1)
    } catch (archiveError) {
      setRowError(errorMessage(archiveError))
    }
  }

  const activeEnvelopes = envelopes.filter((envelope) => !envelope.isArchived)
  const activeCategories = categories.filter((category) => !category.isArchived)

  const sourceNameById = new Map(
    sources.map((source) => [source.id, source.name]),
  )
  function getReference(movement: FinancialTransaction) {
    if (movement.incomeCategoryId !== undefined) {
      return {
        label: 'REC',
        name:
          activeCategories.find(
            (category) => category.id === movement.incomeCategoryId,
          )?.name ?? '',
      }
    }
    if (movement.envelopeId !== undefined) {
      return {
        label: 'ENV',
        name:
          activeEnvelopes.find(
            (envelope) => envelope.id === movement.envelopeId,
          )?.name ?? '',
      }
    }
    if (movement.type === 'TRANSFER') {
      const destination =
        sourceNameById.get(movement.destinationSourceId ?? '') ??
        movement.destinationSourceId
      return { label: 'FNT', name: destination ?? '' }
    }
    return { label: '', name: '' }
  }

  const recentSort = useTableSort(
    movements,
    {
      date: (a, b) => {
        const comp = a.date.localeCompare(b.date)
        if (comp !== 0) return comp
        return (a.createdAt ?? 0) - (b.createdAt ?? 0)
      },
      description: (a, b) =>
        movementDescriptionText(a.description).localeCompare(
          movementDescriptionText(b.description),
          'pt-BR',
        ),
      type: (a, b) =>
        typeLabel(a.type).localeCompare(typeLabel(b.type), 'pt-BR'),
      source: (a, b) =>
        (sourceNameById.get(a.sourceId) ?? a.sourceId).localeCompare(
          sourceNameById.get(b.sourceId) ?? b.sourceId,
          'pt-BR',
        ),
      reference: (a, b) =>
        getReference(a).name.localeCompare(getReference(b).name, 'pt-BR'),
      amount: (a, b) => a.amount - b.amount,
    },
    RECENT_SORT_LABELS,
  )

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Movimentações
          </h2>
          <InfoHint label="Sobre Movimentações">
            <p>Entrada credita uma Fonte.</p>
            <p>Saída debita.</p>
            <p>Transferência apenas move dinheiro entre Fontes.</p>
            <p>Não é preciso digitar sinal negativo.</p>
          </InfoHint>
        </div>
      </div>

      {loadError !== null && (
        <p
          role="alert"
          className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700"
        >
          {loadError}
        </p>
      )}

      <MovementIntake
        movementsService={service}
        sourcesService={sourcesService}
        planService={planService}
        onOpenExtrato={onOpenExtrato}
        onCreated={() => setRefreshToken((token) => token + 1)}
      />

      {movements.length > 0 && (
        <section
          aria-labelledby="recent-movements-title"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h3
            id="recent-movements-title"
            className="mb-4 text-lg font-semibold text-slate-900"
          >
            Movimentações recentes
          </h3>

          {rowError !== null && (
            <p
              role="alert"
              className="mb-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700"
            >
              {rowError}
            </p>
          )}

          <SortResetBar
            label={recentSort.activeLabel}
            direction={recentSort.sort?.direction ?? null}
            onReset={recentSort.resetSort}
          />

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <SortableHeader
                    label="Data"
                    sortKey="date"
                    sort={recentSort.sort}
                    onToggle={recentSort.toggleSort}
                  />
                  <SortableHeader
                    label="Descrição"
                    sortKey="description"
                    sort={recentSort.sort}
                    onToggle={recentSort.toggleSort}
                  />
                  <SortableHeader
                    label="Tipo"
                    sortKey="type"
                    sort={recentSort.sort}
                    onToggle={recentSort.toggleSort}
                  />
                  <SortableHeader
                    label="Fonte"
                    sortKey="source"
                    sort={recentSort.sort}
                    onToggle={recentSort.toggleSort}
                  />
                  <SortableHeader
                    label="ENV/REC/FNT"
                    sortKey="reference"
                    sort={recentSort.sort}
                    onToggle={recentSort.toggleSort}
                  />
                  <SortableHeader
                    label="Valor"
                    sortKey="amount"
                    sort={recentSort.sort}
                    onToggle={recentSort.toggleSort}
                    align="right"
                  />
                  <th scope="col" className="px-5 py-3 text-left font-semibold">
                    Ações
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentSort.rows.map((movement) => {
                  const source = sources.find((s) => s.id === movement.sourceId)
                  const sourceName = source?.name ?? movement.sourceId
                  const ref = getReference(movement)

                  if (editingId === movement.id) {
                    return (
                      <MovementEditRow
                        key={movement.id}
                        movement={movement}
                        sources={sources}
                        envelopes={envelopes}
                        categories={categories}
                        columnCount={7}
                        onSave={(input) => handleSaveEdit(movement.id, input)}
                        onCancel={() => setEditingId(null)}
                      />
                    )
                  }

                  return (
                    <tr key={movement.id}>
                      <td className="px-5 py-3 whitespace-nowrap">
                        {formatDateLabel(movement.date)}
                      </td>
                      <td className="px-5 py-3">
                        {movementDescriptionText(movement.description)}
                      </td>
                      <td className="px-5 py-3">
                        <span className={`font-medium ${typeColor(movement.type)}`}>
                          {typeLabel(movement.type)}
                        </span>
                      </td>
                      <td className="px-5 py-3">{sourceName}</td>
                      <td className="px-5 py-3 text-slate-600">
                        <span className="font-semibold text-slate-400">
                          {ref.label}
                        </span>
                        <span className="ml-2">{ref.name}</span>
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums">
                        {formatBRL(movement.amount)}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex justify-start gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(movement.id)}
                            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleArchive(movement)}
                            className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-50"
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
          <p className="mt-3 text-xs text-slate-500">
            Mostrando as 10 mais recentes. Histórico completo na aba Extrato.
          </p>
        </section>
      )}
    </div>
  )
}
