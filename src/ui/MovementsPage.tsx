import { type FormEvent, useEffect, useState } from 'react'

import type { BalanceSourcesService } from '../application/balance-sources-service'
import type { MovementsService } from '../application/movements-service'
import type { PlanService } from '../application/plan-service'
import type { BalanceSource } from '../domain/balance-source'
import type { FinancialTransaction } from '../domain/balance-source'
import { formatBRL, parseAmountToCents } from '../domain/money'
import { isoDate } from '../domain/period'
import type { ExpenseEnvelope, IncomeCategory } from '../domain/plan'
import { AmountField, type AmountFeedback } from './AmountField'
import { errorMessage } from './errors'
import { useTransientWarning } from './useTransientWarning'

const EMPTY_AMOUNT = '0,00'

type MovementKind = 'expense' | 'income' | 'transfer'

interface MovementsPageProps {
  service: MovementsService
  sourcesService: BalanceSourcesService
  planService: PlanService
  /** Jumps to the Envelopes & Orçamento screen, where the realized values show. */
  onOpenPlan?: () => void
}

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

export function MovementsPage({
  service,
  sourcesService,
  planService,
  onOpenPlan,
}: MovementsPageProps) {
  const [kind, setKind] = useState<MovementKind>('expense')
  const [amount, setAmount] = useState(EMPTY_AMOUNT)
  const [date, setDate] = useState(isoDate())
  const [description, setDescription] = useState('')
  const [sourceId, setSourceId] = useState('')
  const [envelopeId, setEnvelopeId] = useState('')
  const [incomeCategoryId, setIncomeCategoryId] = useState('')
  const [destinationSourceId, setDestinationSourceId] = useState('')

  const [sources, setSources] = useState<BalanceSource[]>([])
  const [envelopes, setEnvelopes] = useState<ExpenseEnvelope[]>([])
  const [categories, setCategories] = useState<IncomeCategory[]>([])
  const [movements, setMovements] = useState<FinancialTransaction[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [warning, setWarning] = useTransientWarning()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [refreshToken, setRefreshToken] = useState(0)

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)

    Promise.all([sourcesService.list(), planService.getPlan(), service.list()])
      .then(([sourceSummaries, plan, movementList]) => {
        if (cancelled) {
          return
        }

        const activeSources = sourceSummaries
          .map((summary) => summary.source)
          .filter((source) => !source.isArchived)
        const activeEnvelopes = plan.envelopes
          .map((line) => line.item)
          .filter((item) => !item.isArchived)
        const activeCategories = plan.incomeCategories
          .map((line) => line.item)
          .filter((item) => !item.isArchived)

        setSources(activeSources)
        setEnvelopes(activeEnvelopes)
        setCategories(activeCategories)
        setMovements(movementList.slice(0, 10))
        setSourceId((previous) =>
          activeSources.some((source) => source.id === previous)
            ? previous
            : (activeSources[0]?.id ?? ''),
        )
        // Default the transfer destination to a source different from the
        // origin so the form is valid out of the box when two exist.
        setDestinationSourceId((previous) =>
          activeSources.some((source) => source.id === previous)
            ? previous
            : (activeSources[1]?.id ?? activeSources[0]?.id ?? ''),
        )
        setEnvelopeId((previous) =>
          activeEnvelopes.some((envelope) => envelope.id === previous)
            ? previous
            : (activeEnvelopes[0]?.id ?? ''),
        )
        setIncomeCategoryId((previous) =>
          activeCategories.some((category) => category.id === previous)
            ? previous
            : (activeCategories[0]?.id ?? ''),
        )
        setLoadError(null)
      })
      .catch((loadFailure: unknown) => {
        if (!cancelled) {
          setLoadError(errorMessage(loadFailure))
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
  }, [sourcesService, planService, service, refreshToken])

  function handleAmountFeedback(feedback: AmountFeedback | null) {
    if (feedback?.kind === 'warning') {
      setWarning(feedback.message)
      setError(null)
    } else if (feedback?.kind === 'error') {
      setWarning(null)
      setError(feedback.message)
    } else {
      setWarning(null)
      setError(null)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setWarning(null)
    setSuccess(null)

    const cents = parseAmountToCents(amount)
    if (cents === null || cents <= 0) {
      setError('Informe um valor maior que zero (ex.: 1.234,56).')
      return
    }
    if (description.trim() === '') {
      setError('Descrição é obrigatória.')
      return
    }
    if (sourceId === '') {
      setError('Selecione uma Fonte de Saldo.')
      return
    }
    if (kind === 'expense' && envelopeId === '') {
      setError('Selecione um Envelope.')
      return
    }
    if (kind === 'income' && incomeCategoryId === '') {
      setError('Selecione uma Categoria de Receita.')
      return
    }
    if (kind === 'transfer' && destinationSourceId === '') {
      setError('Selecione uma Fonte de destino.')
      return
    }
    if (kind === 'transfer' && sourceId === destinationSourceId) {
      setError('A origem e o destino devem ser Fontes diferentes.')
      return
    }

    setIsSubmitting(true)
    setError(null)

    try {
      if (kind === 'expense') {
        await service.createExpense({
          amount: cents,
          date,
          description,
          sourceId,
          envelopeId,
        })
        setSuccess('Saída registrada.')
      } else if (kind === 'income') {
        await service.createIncome({
          amount: cents,
          date,
          description,
          sourceId,
          incomeCategoryId,
        })
        setSuccess('Entrada registrada.')
      } else {
        await service.createTransfer({
          amount: cents,
          date,
          description,
          sourceId,
          destinationSourceId,
        })
        setSuccess('Transferência registrada.')
      }

      setAmount(EMPTY_AMOUNT)
      setDescription('')
      setRefreshToken((token) => token + 1)
    } catch (submitError) {
      setError(errorMessage(submitError))
    } finally {
      setIsSubmitting(false)
    }
  }

  const hasSource = sources.length > 0
  const hasTarget =
    kind === 'expense'
      ? envelopes.length > 0
      : kind === 'income'
        ? categories.length > 0
        : sources.length >= 2
  const canSubmit = hasSource && hasTarget && !isSubmitting

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">
          Movimentações
        </h2>
        <p className="text-sm text-slate-500">
          Registre uma Saída ou Entrada. O tipo define o efeito contábil; nunca
          é preciso digitar sinal negativo.
        </p>
      </div>

      <section
        aria-labelledby="movement-form-title"
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="mb-4">
          <h3
            id="movement-form-title"
            className="text-lg font-semibold text-slate-900"
          >
            Registrar Movimentação
          </h3>
          <p className="text-sm text-slate-500">
            Saída debita a Fonte e consome o Envelope. Entrada credita a Fonte e
            realiza a Categoria de Receita.
          </p>
        </div>

        {isLoading ? (
          <p className="text-sm text-slate-500">Carregando…</p>
        ) : loadError !== null ? (
          <p
            role="alert"
            className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700"
          >
            {loadError}
          </p>
        ) : (
          <form className="grid gap-4 sm:grid-cols-2" onSubmit={handleSubmit}>
            <div>
              <label
                htmlFor="movement-kind"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Tipo
              </label>
              <select
                id="movement-kind"
                value={kind}
                onChange={(event) =>
                  setKind(event.target.value as MovementKind)
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
              >
                <option value="expense">Saída</option>
                <option value="income">Entrada</option>
                <option value="transfer">Transferência</option>
              </select>
            </div>

            <AmountField
              id="movement-amount"
              label="Valor"
              value={amount}
              onChange={setAmount}
              onFeedback={handleAmountFeedback}
            />

            <div>
              <label
                htmlFor="movement-date"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Data
              </label>
              <input
                id="movement-date"
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
              />
            </div>

            <div>
              <label
                htmlFor="movement-source"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                {kind === 'transfer' ? 'Fonte (origem)' : 'Fonte de Saldo'}
              </label>
              <select
                id="movement-source"
                value={sourceId}
                onChange={(event) => setSourceId(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
              >
                {sources.map((source) => (
                  <option key={source.id} value={source.id}>
                    {source.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="movement-description"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Descrição
              </label>
              <input
                id="movement-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Ex.: compras da semana"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
              />
            </div>

            {kind === 'expense' ? (
              <div className="sm:col-span-2">
                <label
                  htmlFor="movement-envelope"
                  className="mb-1 block text-sm font-medium text-slate-700"
                >
                  Envelope
                </label>
                <select
                  id="movement-envelope"
                  value={envelopeId}
                  onChange={(event) => setEnvelopeId(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
                >
                  {envelopes.map((envelope) => (
                    <option key={envelope.id} value={envelope.id}>
                      {envelope.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : kind === 'income' ? (
              <div className="sm:col-span-2">
                <label
                  htmlFor="movement-income-category"
                  className="mb-1 block text-sm font-medium text-slate-700"
                >
                  Categoria de Receita
                </label>
                <select
                  id="movement-income-category"
                  value={incomeCategoryId}
                  onChange={(event) => setIncomeCategoryId(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
                >
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="sm:col-span-2">
                <label
                  htmlFor="movement-destination"
                  className="mb-1 block text-sm font-medium text-slate-700"
                >
                  Fonte (destino)
                </label>
                <select
                  id="movement-destination"
                  value={destinationSourceId}
                  onChange={(event) =>
                    setDestinationSourceId(event.target.value)
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
                >
                  {sources
                    .filter((source) => source.id !== sourceId)
                    .map((source) => (
                      <option key={source.id} value={source.id}>
                        {source.name}
                      </option>
                    ))}
                </select>
              </div>
            )}

            {!hasSource && (
              <p className="sm:col-span-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                Cadastre uma Fonte de Saldo ativa para registrar Movimentações.
              </p>
            )}

            {hasSource && !hasTarget && (
              <p className="sm:col-span-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                {kind === 'expense'
                  ? 'Cadastre um Envelope ativo para registrar Saídas.'
                  : kind === 'income'
                    ? 'Cadastre uma Categoria de Receita ativa para registrar Entradas.'
                    : 'Cadastre pelo menos duas Fontes de Saldo ativas para registrar Transferências.'}
              </p>
            )}

            {warning !== null && (
              <p
                role="status"
                className="sm:col-span-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800"
              >
                {warning}
              </p>
            )}

            {error !== null && (
              <p
                role="alert"
                className="sm:col-span-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700"
              >
                {error}
              </p>
            )}

            {success !== null && (
              <div className="sm:col-span-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                <p role="status">{success}</p>
                {onOpenPlan !== undefined && (
                  <button
                    type="button"
                    onClick={onOpenPlan}
                    className="mt-1 rounded-lg bg-emerald-600 px-3 py-1 text-xs font-medium text-white transition hover:bg-emerald-500"
                  >
                    Ver no Envelopes & Orçamento
                  </button>
                )}
              </div>
            )}

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={!canSubmit}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting
                  ? 'Registrando…'
                  : kind === 'expense'
                    ? 'Registrar Saída'
                    : kind === 'income'
                      ? 'Registrar Entrada'
                      : 'Registrar Transferência'}
              </button>
            </div>
          </form>
        )}
      </section>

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
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" className="px-5 py-3 font-semibold">
                    Data
                  </th>
                  <th scope="col" className="px-5 py-3 font-semibold">
                    Descrição
                  </th>
                  <th scope="col" className="px-5 py-3 font-semibold">
                    Tipo
                  </th>
                  <th scope="col" className="px-5 py-3 font-semibold">
                    Fonte
                  </th>
                  <th scope="col" className="px-5 py-3 text-right font-semibold">
                    Valor
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movements.map((movement) => {
                  const source = sources.find((s) => s.id === movement.sourceId)
                  const sourceName = source?.name ?? movement.sourceId
                  return (
                    <tr key={movement.id}>
                      <td className="px-5 py-3 whitespace-nowrap">
                        {movement.date}
                      </td>
                      <td className="px-5 py-3">
                        {movement.description}
                      </td>
                      <td className="px-5 py-3">
                        <span className={`font-medium ${typeColor(movement.type)}`}>
                          {typeLabel(movement.type)}
                        </span>
                      </td>
                      <td className="px-5 py-3">{sourceName}</td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums">
                        {formatBRL(movement.amount)}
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
