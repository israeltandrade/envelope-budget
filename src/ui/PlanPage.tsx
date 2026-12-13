import { useState } from 'react'

import type { BalanceSourcesService } from '../application/balance-sources-service'
import type { DeletionService } from '../application/deletion-service'
import type {
  PlanService,
  PlannedAmountInput,
} from '../application/plan-service'
import type { EnvelopeLine, IncomeLine } from '../core/plan'
import { formatBRL } from '../domain/money'
import { formatPeriodLabel } from '../domain/period'
import type { PlannedItem } from '../domain/plan'
import { ArchivedSection } from './ArchivedSection'
import { BalanceSourceDialog } from './BalanceSourceDialog'
import { BalanceSourcesTable } from './BalanceSourcesTable'
import { Disclosure } from './Disclosure'
import { errorMessage } from './errors'
import { InfoHint } from './InfoHint'
import { PlanItemDialog } from './PlanItemDialog'
import { PlanItemsTable, type PlanTableRow } from './PlanItemsTable'
import { signToneClass } from './signTone'
import { useBalanceSources } from './useBalanceSources'
import { useCascadeDelete } from './useCascadeDelete'
import { useEntityList } from './useEntityList'

interface PlanPageProps {
  service: PlanService
  sourcesService: BalanceSourcesService
  deletionService: DeletionService
}

type ItemKind = 'income' | 'envelope'

type DialogState =
  | { kind: 'income'; mode: 'create' }
  | { kind: 'income'; mode: 'edit'; item: PlannedItem }
  | { kind: 'envelope'; mode: 'create' }
  | { kind: 'envelope'; mode: 'edit'; item: PlannedItem }
  | null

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

export function PlanPage({
  service,
  sourcesService,
  deletionService,
}: PlanPageProps) {
  const [actionError, setActionError] = useState<string | null>(null)
  const [dialog, setDialog] = useState<DialogState>(null)

  const {
    data: summary,
    isLoading,
    loadError,
    refetch,
  } = useEntityList(() => service.getPlan(), [service])
  const sources = useBalanceSources(sourcesService, deletionService)
  const deletion = useCascadeDelete(deletionService, (target) => {
    // An archived item being edited can vanish under the editor's feet.
    if (dialog?.mode === 'edit' && dialog.item.id === target.id) {
      setDialog(null)
    }
    refetch()
  })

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
    setDialog(null)
    refetch()
  }

  async function handleSave(
    kind: ItemKind,
    id: string,
    input: PlannedAmountInput,
  ) {
    await updateByKind[kind](id, input)
    setActionError(null)
    setDialog(null)
    refetch()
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
      if (dialog?.mode === 'edit' && dialog.item.id === item.id) {
        setDialog(null)
      }
      refetch()
    } catch (error) {
      setActionError(errorMessage(error))
    }
  }

  async function handleUnarchive(kind: ItemKind, item: PlannedItem) {
    try {
      await unarchiveByKind[kind](item.id)
      setActionError(null)
      refetch()
    } catch (error) {
      setActionError(errorMessage(error))
    }
  }

  async function handleRequestDelete(kind: ItemKind, item: PlannedItem) {
    try {
      await deletion.requestDelete({
        kind: kind === 'income' ? 'incomeCategory' : 'expenseEnvelope',
        id: item.id,
      })
    } catch (error) {
      setActionError(errorMessage(error))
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
  const archivedTotal =
    sources.archivedSources.length +
    archivedIncome.length +
    archivedEnvelopes.length

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Fontes e Planejamento
          </h2>
          <InfoHint label="Sobre Fontes e Planejamento">
            <p>
              Plano do período{' '}
              {summary === null
                ? 'corrente'
                : formatPeriodLabel(summary.period)}
              : Receitas previstas e Envelopes com teto de gasto. O Valor
              Previsto é um teto planejado, não dinheiro custodiado.
            </p>
            <p>
              Fontes de Saldo: onde o dinheiro está — banco, carteira ou conta
              digital. O Saldo Mínimo dispara um alerta no Dashboard quando o
              saldo fica abaixo dele.
            </p>
            <p>O realizado aparece conforme as Movimentações do período.</p>
          </InfoHint>
        </div>
      </div>

      {actionError !== null && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {actionError}
        </p>
      )}

      {sources.actionError !== null && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {sources.actionError}
        </p>
      )}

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
        <Disclosure
          id="plan-summary"
          title="Resumo do plano"
          hint={`Período: ${formatPeriodLabel(summary.period)}`}
          defaultOpen={true}
        >
          <dl className="grid gap-4 sm:grid-cols-2 p-5">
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
                className={`mt-1 text-2xl font-bold tabular-nums ${signToneClass(summary.plannedBalance)}`}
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
                className={`mt-1 text-2xl font-bold tabular-nums ${signToneClass(summary.realizedBalance)}`}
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
        </Disclosure>
      ) : null}

      <section
        aria-labelledby="balance-sources-list-title"
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="border-b border-slate-200 px-5 py-4 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3
              id="balance-sources-list-title"
              className="text-lg font-semibold text-slate-900"
            >
              Fontes de Saldo
            </h3>
            <p className="mt-1.5 text-sm text-slate-500">
              Saldos de cada fonte e distância até o Saldo Mínimo.
            </p>
          </div>
          <button
            type="button"
            onClick={sources.openCreate}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 shrink-0 min-w-[140px]"
          >
            Nova Fonte
          </button>
        </div>

        {sources.isLoading ? (
          <p className="px-5 py-8 text-sm text-slate-500">Carregando…</p>
        ) : sources.loadError !== null ? (
          <p role="alert" className="px-5 py-8 text-sm text-rose-700">
            {sources.loadError}
          </p>
        ) : sources.activeSources.length === 0 ? (
          <p className="px-5 py-8 text-sm text-slate-500">
            Nenhuma Fonte de Saldo ativa. Use <strong>Nova Fonte</strong> para
            adicionar a primeira.
          </p>
        ) : (
          <BalanceSourcesTable
            summaries={sources.activeSources}
            mode="active"
            onEdit={sources.openEdit}
            onArchive={(source) => void sources.handleArchive(source)}
          />
        )}
      </section>

      <section
        aria-labelledby="income-list-title"
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="border-b border-slate-200 px-5 py-4 flex flex-wrap items-start justify-between gap-2">
          <div>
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
          <button
            type="button"
            onClick={() => setDialog({ kind: 'income', mode: 'create' })}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 shrink-0 min-w-[140px]"
          >
            Nova Receita
          </button>
        </div>

        <PlanItemsTable
          rows={activeIncome}
          variant="income"
          mode="active"
          emptyMessage="Nenhuma Receita ativa. Adicione a primeira acima."
          onEdit={(item) => setDialog({ kind: 'income', mode: 'edit', item })}
          onArchive={(item) => void handleArchive('income', item)}
        />
      </section>

      <section
        aria-labelledby="envelope-list-title"
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="border-b border-slate-200 px-5 py-4 flex flex-wrap items-start justify-between gap-2">
          <div>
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
          <button
            type="button"
            onClick={() => setDialog({ kind: 'envelope', mode: 'create' })}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 shrink-0 min-w-[140px]"
          >
            Novo Envelope
          </button>
        </div>

        <PlanItemsTable
          rows={activeEnvelopes}
          variant="envelope"
          mode="active"
          emptyMessage="Nenhum Envelope ativo. Adicione o primeiro acima."
          onEdit={(item) => setDialog({ kind: 'envelope', mode: 'edit', item })}
          onArchive={(item) => void handleArchive('envelope', item)}
        />
      </section>

      {archivedTotal > 0 && (
        <ArchivedSection
          label="Itens arquivados"
          count={archivedTotal}
          hint="Fora das listas ativas, com histórico preservado. Desarquive para voltar a usá-los."
        >
          <div className="space-y-6 p-5">
            {sources.archivedSources.length > 0 && (
              <div>
                <h4 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
                  Fontes de Saldo
                </h4>
                <BalanceSourcesTable
                  summaries={sources.archivedSources}
                  mode="archived"
                  onUnarchive={(source) => void sources.handleUnarchive(source)}
                  onDelete={(source) =>
                    void sources.handleRequestDelete(source)
                  }
                />
              </div>
            )}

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
                  onDelete={(item) => void handleRequestDelete('income', item)}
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
                  onUnarchive={(item) => void handleUnarchive('envelope', item)}
                  onDelete={(item) =>
                    void handleRequestDelete('envelope', item)
                  }
                />
              </div>
            )}
          </div>
        </ArchivedSection>
      )}

      {sources.dialog !== null && (
        <BalanceSourceDialog
          source={
            sources.dialog.mode === 'edit' ? sources.dialog.source : undefined
          }
          onCancel={sources.closeDialog}
          onSubmit={sources.submitDialog}
        />
      )}

      {dialog !== null && (
        <PlanItemDialog
          kind={dialog.kind}
          item={dialog.mode === 'edit' ? dialog.item : undefined}
          onCancel={() => setDialog(null)}
          onSubmit={async (input) => {
            if (dialog.mode === 'create') {
              await handleCreate(dialog.kind, input)
            } else {
              await handleSave(dialog.kind, dialog.item.id, input)
            }
          }}
        />
      )}

      {deletion.dialog}
      {sources.deletionDialog}
    </div>
  )
}
