import { useEffect, useState } from 'react'

import type {
  DeletionImpact,
  DeletionService,
} from '../application/deletion-service'
import type {
  PlanService,
  PlannedAmountInput,
} from '../application/plan-service'
import type { BudgetPlanSummary, EnvelopeLine, IncomeLine } from '../core/plan'
import { formatBRL } from '../domain/money'
import { formatPeriodLabel } from '../domain/period'
import type { PlannedItem } from '../domain/plan'
import { ConfirmDeleteDialog } from './ConfirmDeleteDialog'
import { errorMessage } from './errors'
import { InfoHint } from './InfoHint'
import { PlanItemForm } from './PlanItemForm'
import { PlanItemsTable, type PlanTableRow } from './PlanItemsTable'

interface PlanPageProps {
  service: PlanService
  deletionService: DeletionService
}

type ItemKind = 'income' | 'envelope'

type EditingItem = {
  kind: ItemKind
  id: string
}

function incomeRows(lines: readonly IncomeLine[]): PlanTableRow[] {
  return lines.map(({ item, share, realized, occasions, realizedShare }) => ({
    item,
    share,
    realized,
    occasions,
    realizedShare,
  }))
}

function envelopeRows(lines: readonly EnvelopeLine[]): PlanTableRow[] {
  return lines.map(
    ({
      item,
      share,
      spent,
      occasions,
      remaining,
      consumedShare,
      overBudget,
    }) => ({
      item,
      share,
      realized: spent,
      occasions,
      remaining,
      consumedShare,
      overBudget,
    }),
  )
}

function balanceClass(balance: number): string {
  if (balance < 0) {
    return 'text-rose-600'
  }
  if (balance > 0) {
    return 'text-emerald-600'
  }
  return 'text-slate-600'
}

export function PlanPage({ service, deletionService }: PlanPageProps) {
  const [summary, setSummary] = useState<BudgetPlanSummary | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [editing, setEditing] = useState<EditingItem | null>(null)
  const [deleteImpact, setDeleteImpact] = useState<DeletionImpact | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [refreshToken, setRefreshToken] = useState(0)

  // biome-ignore lint/correctness/useExhaustiveDependencies: refreshToken is a manual refetch trigger, not read by the effect
  useEffect(() => {
    let cancelled = false
    setIsLoading(true)

    service
      .getPlan()
      .then((plan) => {
        if (!cancelled) {
          setSummary(plan)
          setLoadError(null)
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLoadError(errorMessage(error))
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [service, refreshToken])

  function refresh() {
    setRefreshToken((token) => token + 1)
  }

  const createByKind: Record<
    ItemKind,
    (input: PlannedAmountInput) => Promise<PlannedItem>
  > = {
    income: (input) => service.createIncomeCategory(input),
    envelope: (input) => service.createEnvelope(input),
  }

  const updateByKind: Record<
    ItemKind,
    (id: string, input: PlannedAmountInput) => Promise<PlannedItem>
  > = {
    income: (id, input) => service.updateIncomeCategory(id, input),
    envelope: (id, input) => service.updateEnvelope(id, input),
  }

  const archiveByKind: Record<ItemKind, (id: string) => Promise<PlannedItem>> =
    {
      income: (id) => service.archiveIncomeCategory(id),
      envelope: (id) => service.archiveEnvelope(id),
    }

  const unarchiveByKind: Record<
    ItemKind,
    (id: string) => Promise<PlannedItem>
  > = {
    income: (id) => service.unarchiveIncomeCategory(id),
    envelope: (id) => service.unarchiveEnvelope(id),
  }

  async function handleCreate(kind: ItemKind, input: PlannedAmountInput) {
    await createByKind[kind](input)
    setActionError(null)
    refresh()
  }

  async function handleSave(
    kind: ItemKind,
    id: string,
    input: PlannedAmountInput,
  ) {
    await updateByKind[kind](id, input)
    setEditing(null)
    setActionError(null)
    refresh()
  }

  async function handleArchive(kind: ItemKind, item: PlannedItem) {
    const confirmed = window.confirm(
      `Arquivar "${item.name}"? O item sai do plano do período, mas o histórico é preservado.`,
    )
    if (!confirmed) {
      return
    }

    try {
      await archiveByKind[kind](item.id)
      setActionError(null)
      if (editing?.id === item.id) {
        setEditing(null)
      }
      refresh()
    } catch (error) {
      setActionError(errorMessage(error))
    }
  }

  async function handleUnarchive(kind: ItemKind, item: PlannedItem) {
    try {
      await unarchiveByKind[kind](item.id)
      setActionError(null)
      refresh()
    } catch (error) {
      setActionError(errorMessage(error))
    }
  }

  async function handleRequestDelete(kind: ItemKind, item: PlannedItem) {
    try {
      const impact = await deletionService.preview({
        kind: kind === 'income' ? 'incomeCategory' : 'expenseEnvelope',
        id: item.id,
      })
      setDeleteError(null)
      setDeleteImpact(impact)
    } catch (error) {
      setActionError(errorMessage(error))
    }
  }

  async function handleConfirmDelete() {
    if (deleteImpact === null) {
      return
    }

    setIsDeleting(true)
    setDeleteError(null)

    try {
      await deletionService.purge(deleteImpact.target)
      setDeleteImpact(null)
      if (editing?.id === deleteImpact.target.id) {
        setEditing(null)
      }
      refresh()
    } catch (error) {
      setDeleteError(errorMessage(error))
    } finally {
      setIsDeleting(false)
    }
  }

  const activeIncome = incomeRows(
    summary?.incomeCategories.filter(({ item }) => !item.isArchived) ?? [],
  )
  const archivedIncome = incomeRows(
    summary?.incomeCategories.filter(({ item }) => item.isArchived) ?? [],
  )
  const activeEnvelopes = envelopeRows(
    summary?.envelopes.filter(({ item }) => !item.isArchived) ?? [],
  )
  const archivedEnvelopes = envelopeRows(
    summary?.envelopes.filter(({ item }) => item.isArchived) ?? [],
  )
  const archivedTotal = archivedIncome.length + archivedEnvelopes.length

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Receitas e Envelopes
          </h2>
          <InfoHint label="Sobre Receitas e Envelopes">
            <p>
              Plano do período{' '}
              {summary === null
                ? 'corrente'
                : formatPeriodLabel(summary.period)}
              : Receitas previstas e Envelopes com teto de gasto.
            </p>
            <p>
              O Valor Previsto é um teto planejado, não dinheiro custodiado.
            </p>
            <p>O realizado aparece conforme as Movimentações do período.</p>
          </InfoHint>
        </div>
      </div>

      {isLoading && summary === null ? (
        <p className="rounded-2xl border border-slate-200 bg-white px-5 py-8 text-sm text-slate-500">
          Carregando…
        </p>
      ) : loadError !== null ? (
        <p
          role="alert"
          className="rounded-2xl border border-slate-200 bg-white px-5 py-8 text-sm text-rose-700"
        >
          {loadError}
        </p>
      ) : summary !== null ? (
        <section
          aria-labelledby="plan-summary-title"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h3
                id="plan-summary-title"
                className="text-lg font-semibold text-slate-900"
              >
                Resumo do plano
              </h3>
              <p className="mt-1.5 text-sm text-slate-500">
                Período: {formatPeriodLabel(summary.period)}
              </p>
            </div>
          </div>

          <dl className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50 p-4">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Receitas previstas
              </dt>
              <dd className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
                {formatBRL(summary.totalPlannedIncome)}
              </dd>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Envelopes previstos
              </dt>
              <dd className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
                {formatBRL(summary.totalPlannedEnvelopes)}
              </dd>
            </div>
            <div className="rounded-xl bg-emerald-50 p-4">
              <dt className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                Receitas realizadas
              </dt>
              <dd className="mt-1 text-2xl font-bold tabular-nums text-emerald-700">
                {formatBRL(summary.totalRealizedIncome)}
              </dd>
            </div>
            <div className="rounded-xl bg-rose-50 p-4">
              <dt className="text-xs font-semibold uppercase tracking-wide text-rose-700">
                Gastos realizados
              </dt>
              <dd className="mt-1 text-2xl font-bold tabular-nums text-rose-700">
                {formatBRL(summary.totalSpentEnvelopes)}
              </dd>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Balanço Planejado
              </dt>
              <dd
                className={`mt-1 text-2xl font-bold tabular-nums ${balanceClass(summary.plannedBalance)}`}
              >
                {formatBRL(summary.plannedBalance)}
              </dd>
              <p className="mt-1 text-xs text-slate-500">
                {summary.plannedBalance < 0
                  ? 'Envelopes previstos acima das receitas previstas.'
                  : summary.plannedBalance > 0
                    ? 'Capacidade planejada de poupança.'
                    : 'Receitas previstas iguais aos envelopes previstos.'}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Balanço Realizado
              </dt>
              <dd
                className={`mt-1 text-2xl font-bold tabular-nums ${balanceClass(summary.realizedBalance)}`}
              >
                {formatBRL(summary.realizedBalance)}
              </dd>
              <p className="mt-1 text-xs text-slate-500">
                {summary.realizedBalance < 0
                  ? 'Gastos realizados acima das receitas realizadas.'
                  : summary.realizedBalance > 0
                    ? 'Sobra real no período.'
                    : 'Receitas realizadas iguais aos gastos realizados.'}
              </p>
            </div>
          </dl>
        </section>
      ) : null}

      {actionError !== null && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {actionError}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <PlanItemForm
          idPrefix="income-category"
          title="Nova Receita"
          description="Origem prevista de recursos do período."
          submitLabel="Adicionar Receita"
          onSubmit={(input) => handleCreate('income', input)}
        />
        <PlanItemForm
          idPrefix="envelope"
          title="Novo Envelope"
          description="Teto de gasto planejado para o período."
          submitLabel="Adicionar Envelope"
          onSubmit={(input) => handleCreate('envelope', input)}
        />
      </div>

      <section
        aria-labelledby="income-list-title"
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="border-b border-slate-200 px-5 py-4">
          <h3
            id="income-list-title"
            className="text-lg font-semibold text-slate-900"
          >
            Receitas
          </h3>
          <p className="mt-1.5 text-sm text-slate-500">
            Somas e participação sobre o total de receitas previstas.
          </p>
        </div>

        <PlanItemsTable
          rows={activeIncome}
          variant="income"
          mode="active"
          emptyMessage="Nenhuma Receita ativa. Adicione a primeira acima."
          editingId={editing?.kind === 'income' ? editing.id : null}
          onEdit={(item) => setEditing({ kind: 'income', id: item.id })}
          onSave={(id, input) => handleSave('income', id, input)}
          onCancelEdit={() => setEditing(null)}
          onArchive={(item) => void handleArchive('income', item)}
        />
      </section>

      <section
        aria-labelledby="envelope-list-title"
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="border-b border-slate-200 px-5 py-4">
          <h3
            id="envelope-list-title"
            className="text-lg font-semibold text-slate-900"
          >
            Envelopes
          </h3>
          <p className="mt-1.5 text-sm text-slate-500">
            Somas e participação sobre o total de envelopes previstos.
          </p>
        </div>

        <PlanItemsTable
          rows={activeEnvelopes}
          variant="envelope"
          mode="active"
          emptyMessage="Nenhum Envelope ativo. Adicione o primeiro acima."
          editingId={editing?.kind === 'envelope' ? editing.id : null}
          onEdit={(item) => setEditing({ kind: 'envelope', id: item.id })}
          onSave={(id, input) => handleSave('envelope', id, input)}
          onCancelEdit={() => setEditing(null)}
          onArchive={(item) => void handleArchive('envelope', item)}
        />
      </section>

      {archivedTotal > 0 && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <details className="group">
            <summary className="cursor-pointer list-none px-5 py-4 transition hover:bg-slate-50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">
                    Itens arquivados ({archivedTotal})
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-500">
                    Fora do plano do período, com histórico preservado.
                    Desarquive para voltar a usá-los.
                  </p>
                </div>
                <span className="text-xs font-medium text-slate-500">
                  <span className="group-open:hidden">Mostrar</span>
                  <span className="hidden group-open:inline">Ocultar</span>
                </span>
              </div>
            </summary>

            <div className="space-y-6 border-t border-slate-200 p-5">
              {archivedIncome.length > 0 && (
                <div>
                  <h4 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
                    Receitas
                  </h4>
                  <PlanItemsTable
                    rows={archivedIncome}
                    variant="income"
                    mode="archived"
                    emptyMessage=""
                    archivedLabel="Arquivada"
                    onUnarchive={(item) => void handleUnarchive('income', item)}
                    onDelete={(item) =>
                      void handleRequestDelete('income', item)
                    }
                  />
                </div>
              )}

              {archivedEnvelopes.length > 0 && (
                <div>
                  <h4 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
                    Envelopes
                  </h4>
                  <PlanItemsTable
                    rows={archivedEnvelopes}
                    variant="envelope"
                    mode="archived"
                    emptyMessage=""
                    archivedLabel="Arquivado"
                    onUnarchive={(item) =>
                      void handleUnarchive('envelope', item)
                    }
                    onDelete={(item) =>
                      void handleRequestDelete('envelope', item)
                    }
                  />
                </div>
              )}
            </div>
          </details>
        </section>
      )}

      {deleteImpact !== null && (
        <ConfirmDeleteDialog
          impact={deleteImpact}
          isDeleting={isDeleting}
          error={deleteError}
          onCancel={() => setDeleteImpact(null)}
          onConfirm={() => void handleConfirmDelete()}
        />
      )}
    </div>
  )
}
