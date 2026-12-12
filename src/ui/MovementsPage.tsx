import { type FormEvent, useEffect, useState } from 'react'

import type { BalanceSourcesService } from '../application/balance-sources-service'
import type {
  MovementInput,
  MovementsService,
} from '../application/movements-service'
import type { PlanService } from '../application/plan-service'
import type { BalanceSource } from '../domain/balance-source'
import type { FinancialTransaction } from '../domain/balance-source'
import { formatBRL, parseAmountToCents } from '../domain/money'
import { formatDateLabel, isoDate } from '../domain/period'
import type { ExpenseEnvelope, IncomeCategory } from '../domain/plan'
import { AmountField, type AmountFeedback } from './AmountField'
import { errorMessage } from './errors'
import { InfoHint } from './InfoHint'
import { MovementEditRow } from './MovementEditRow'
import { movementDescriptionText } from './movementText'
import { QuickCreateDialog, type QuickCreatePayload } from './QuickCreateDialog'
import { useTransientWarning } from './useTransientWarning'
import { SortableHeader, SortResetBar, useTableSort } from './tableSort'

const EMPTY_AMOUNT = '0,00'

type MovementKind = 'expense' | 'income' | 'transfer'

/** Empty is the deliberate "nothing selected yet" state for the Tipo field. */
type KindSelection = MovementKind | ''

type FieldKey =
  | 'kind'
  | 'amount'
  | 'date'
  | 'source'
  | 'envelope'
  | 'category'
  | 'destination'

/** Which missing reference the in-context creation dialog is filling. */
type QuickCreateTarget = 'source' | 'destination' | 'envelope' | 'income'

const SELECT_CLASS =
  'w-full rounded-lg border px-3 py-2 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200'

function selectClass(options: {
  isPlaceholder: boolean
  invalid: boolean
}): string {
  const color = options.isPlaceholder ? 'text-slate-400' : 'text-slate-900'
  const border = options.invalid ? 'border-rose-400' : 'border-slate-300'
  return `${SELECT_CLASS} ${color} ${border}`
}

function labelClass(invalid: boolean): string {
  return `mb-1 block text-sm font-medium after:ml-0.5 after:text-rose-500 after:content-['*'] ${
    invalid ? 'text-rose-600' : 'text-slate-700'
  }`
}

interface MovementsPageProps {
  service: MovementsService
  sourcesService: BalanceSourcesService
  planService: PlanService
  /** Jumps to the Extrato screen, where the recorded history lives. */
  onOpenExtrato?: () => void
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

type RecentSortKey =
  'date' | 'description' | 'type' | 'source' | 'reference' | 'amount'

const RECENT_SORT_LABELS: Record<RecentSortKey, string> = {
  date: 'Data',
  description: 'Descrição',
  type: 'Tipo',
  source: 'Fonte',
  reference: 'ENV/REC/FNT',
  amount: 'Valor',
}

export function MovementsPage({
  service,
  sourcesService,
  planService,
  onOpenExtrato,
}: MovementsPageProps) {
  const [kind, setKind] = useState<KindSelection>('')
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
  const [errors, setErrors] = useState<string[]>([])
  const [success, setSuccess] = useState<string | null>(null)
  const [warning, setWarning] = useTransientWarning()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [invalidFields, setInvalidFields] = useState<FieldKey[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [rowError, setRowError] = useState<string | null>(null)
  const [refreshToken, setRefreshToken] = useState(0)
  const [quickCreate, setQuickCreate] = useState<QuickCreateTarget | null>(null)

  // biome-ignore lint/correctness/useExhaustiveDependencies: refreshToken is a manual refetch trigger, not read by the effect
  useEffect(() => {
    let cancelled = false
    setIsLoading(true)

    Promise.all([
      sourcesService.list({ includeArchived: true }),
      planService.getPlan(),
      service.list(),
    ])
      .then(([sourceSummaries, plan, movementList]) => {
        if (cancelled) {
          return
        }

        const allSources = sourceSummaries.map((summary) => summary.source)
        const allEnvelopes = plan.envelopes.map((line) => line.item)
        const allCategories = plan.incomeCategories.map((line) => line.item)

        const activeSources = allSources.filter((source) => !source.isArchived)
        const activeEnvelopes = allEnvelopes.filter((item) => !item.isArchived)
        const activeCategories = allCategories.filter(
          (item) => !item.isArchived,
        )

        // Keep the full lists so the inline editor can still show a
        // reference that was archived after the movement was recorded.
        setSources(allSources)
        setEnvelopes(allEnvelopes)
        setCategories(allCategories)
        setMovements(movementList.slice(0, 10))
        // Nothing is auto-selected. Keep a choice only while it is still a
        // valid active option; anything archived or deleted becomes empty and
        // the placeholder returns.
        setSourceId((previous) =>
          activeSources.some((source) => source.id === previous)
            ? previous
            : '',
        )
        setDestinationSourceId((previous) =>
          activeSources.some((source) => source.id === previous)
            ? previous
            : '',
        )
        setEnvelopeId((previous) =>
          activeEnvelopes.some((envelope) => envelope.id === previous)
            ? previous
            : '',
        )
        setIncomeCategoryId((previous) =>
          activeCategories.some((category) => category.id === previous)
            ? previous
            : '',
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
      setErrors([])
    } else if (feedback?.kind === 'error') {
      setWarning(null)
      setErrors([feedback.message])
    } else {
      setWarning(null)
      setErrors([])
    }
  }

  function isInvalid(field: FieldKey): boolean {
    return invalidFields.includes(field)
  }

  function clearInvalid(...fields: FieldKey[]) {
    setInvalidFields((current) =>
      current.filter((field) => !fields.includes(field)),
    )
  }

  function handleKindChange(next: KindSelection) {
    setKind(next)
    // The reference fields belong to one kind; switching clears them so a
    // stale Envelope or Receita never rides along into another Tipo.
    setEnvelopeId('')
    setIncomeCategoryId('')
    setDestinationSourceId('')
    clearInvalid('kind', 'envelope', 'category', 'destination')
  }

  function handleSourceChange(next: string) {
    setSourceId(next)
    clearInvalid('source')
    if (destinationSourceId === next) {
      setDestinationSourceId('')
      clearInvalid('destination')
    }
  }

  function resetForm() {
    setKind('')
    setAmount(EMPTY_AMOUNT)
    setDate(isoDate())
    setDescription('')
    setSourceId('')
    setEnvelopeId('')
    setIncomeCategoryId('')
    setDestinationSourceId('')
    setInvalidFields([])
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setWarning(null)
    setSuccess(null)

    const cents = parseAmountToCents(amount)
    const failures: Array<{ field: FieldKey; message: string }> = []

    if (kind === '') {
      failures.push({
        field: 'kind',
        message: 'Selecione o tipo: Entrada, Saída ou Transferência.',
      })
    }
    if (cents === null || cents <= 0) {
      failures.push({
        field: 'amount',
        message: 'Informe um valor maior que zero (ex.: 1.234,56).',
      })
    }
    if (date === '') {
      failures.push({ field: 'date', message: 'Informe a data.' })
    }
    if (sourceId === '') {
      failures.push({
        field: 'source',
        message: 'Selecione uma Fonte de Saldo.',
      })
    }
    if (kind === 'expense' && envelopeId === '') {
      failures.push({ field: 'envelope', message: 'Selecione um Envelope.' })
    }
    if (kind === 'income' && incomeCategoryId === '') {
      failures.push({ field: 'category', message: 'Selecione uma Receita.' })
    }
    if (kind === 'transfer' && destinationSourceId === '') {
      failures.push({
        field: 'destination',
        message: 'Selecione uma Fonte de destino.',
      })
    }
    if (
      kind === 'transfer' &&
      sourceId !== '' &&
      sourceId === destinationSourceId
    ) {
      failures.push({
        field: 'destination',
        message: 'A origem e o destino devem ser Fontes diferentes.',
      })
    }

    setInvalidFields(failures.map((failure) => failure.field))

    if (failures.length > 0) {
      setErrors(failures.map((failure) => failure.message))
      return
    }
    // The failures above already guarantee a positive, parsed amount.
    if (cents === null || cents <= 0) {
      return
    }

    setIsSubmitting(true)
    setErrors([])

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

      resetForm()
      setRefreshToken((token) => token + 1)
    } catch (submitError) {
      setErrors([errorMessage(submitError)])
    } finally {
      setIsSubmitting(false)
    }
  }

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

  /**
   * Creates the missing reference from inside the form and selects it, so
   * every field already typed in the Movimentação survives the detour.
   */
  async function handleQuickCreate(payload: QuickCreatePayload) {
    if (payload.kind === 'source') {
      const source = await sourcesService.create({
        name: payload.name,
        initialBalance: payload.initialBalance,
        minimumBalance: payload.minimumBalance,
      })

      if (quickCreate === 'destination') {
        setDestinationSourceId(source.id)
        clearInvalid('destination')
      } else {
        setSourceId(source.id)
        clearInvalid('source')
      }
    } else if (payload.kind === 'income') {
      const category = await planService.createIncomeCategory({
        name: payload.name,
        plannedAmount: payload.plannedAmount,
      })
      setIncomeCategoryId(category.id)
      clearInvalid('category')
    } else {
      const envelope = await planService.createEnvelope({
        name: payload.name,
        plannedAmount: payload.plannedAmount,
      })
      setEnvelopeId(envelope.id)
      clearInvalid('envelope')
    }

    setQuickCreate(null)
    setErrors([])
    setRefreshToken((token) => token + 1)
  }

  const activeSources = sources.filter((source) => !source.isArchived)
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
          <p className="mt-1.5 text-sm text-slate-500">
            Saída consome o Envelope; Entrada realiza a Receita. Campos com{' '}
            <span className="text-rose-500">*</span> são obrigatórios.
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
                className={labelClass(isInvalid('kind'))}
              >
                Tipo
              </label>
              <select
                id="movement-kind"
                value={kind}
                aria-invalid={isInvalid('kind') || undefined}
                aria-required="true"
                onChange={(event) =>
                  handleKindChange(event.target.value as KindSelection)
                }
                className={selectClass({
                  isPlaceholder: kind === '',
                  invalid: isInvalid('kind'),
                })}
              >
                <option value="" disabled hidden>
                  Selecione Entrada / Saída / Transferência
                </option>
                <option value="income">Entrada</option>
                <option value="expense">Saída</option>
                <option value="transfer">Transferência</option>
              </select>
            </div>

            <AmountField
              id="movement-amount"
              label="Valor"
              value={amount}
              onChange={(next) => {
                setAmount(next)
                clearInvalid('amount')
              }}
              onFeedback={handleAmountFeedback}
              invalid={isInvalid('amount')}
              showRequired
            />

            <div>
              <label
                htmlFor="movement-date"
                className={labelClass(isInvalid('date'))}
              >
                Data
              </label>
              <input
                id="movement-date"
                type="date"
                value={date}
                aria-invalid={isInvalid('date') || undefined}
                onChange={(event) => {
                  setDate(event.target.value)
                  clearInvalid('date')
                }}
                className={`w-full rounded-lg border px-3 py-2 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200 ${
                  isInvalid('date') ? 'border-rose-400' : 'border-slate-300'
                }`}
              />
            </div>

            <div>
              <label
                htmlFor="movement-source"
                className={labelClass(isInvalid('source'))}
              >
                {kind === 'transfer' ? 'Fonte (origem)' : 'Fonte de Saldo'}
              </label>
              <select
                id="movement-source"
                value={sourceId}
                aria-invalid={isInvalid('source') || undefined}
                aria-required="true"
                onChange={(event) => handleSourceChange(event.target.value)}
                className={selectClass({
                  isPlaceholder: sourceId === '',
                  invalid: isInvalid('source'),
                })}
              >
                <option value="" disabled hidden>
                  {kind === 'transfer'
                    ? 'Selecione a Fonte de origem'
                    : 'Selecione a Fonte de Saldo'}
                </option>
                {activeSources.map((source) => (
                  <option key={source.id} value={source.id}>
                    {source.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setQuickCreate('source')}
                className="mt-1 text-xs font-medium text-slate-600 underline underline-offset-2 transition hover:text-slate-900"
              >
                Criar Fonte de Saldo
              </button>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="movement-description"
                className="mb-1 block text-sm font-medium text-slate-700 after:ml-1 after:font-normal after:text-slate-400 after:content-['(opcional)']"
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
                  className={labelClass(isInvalid('envelope'))}
                >
                  Envelope
                </label>
                <select
                  id="movement-envelope"
                  value={envelopeId}
                  aria-invalid={isInvalid('envelope') || undefined}
                  aria-required="true"
                  onChange={(event) => {
                    setEnvelopeId(event.target.value)
                    clearInvalid('envelope')
                  }}
                  className={selectClass({
                    isPlaceholder: envelopeId === '',
                    invalid: isInvalid('envelope'),
                  })}
                >
                  <option value="" disabled hidden>
                    Selecione o Envelope
                  </option>
                  {activeEnvelopes.map((envelope) => (
                    <option key={envelope.id} value={envelope.id}>
                      {envelope.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setQuickCreate('envelope')}
                  className="mt-1 text-xs font-medium text-slate-600 underline underline-offset-2 transition hover:text-slate-900"
                >
                  Criar Envelope
                </button>
              </div>
            ) : kind === 'income' ? (
              <div className="sm:col-span-2">
                <label
                  htmlFor="movement-income-category"
                  className={labelClass(isInvalid('category'))}
                >
                  Receita
                </label>
                <select
                  id="movement-income-category"
                  value={incomeCategoryId}
                  aria-invalid={isInvalid('category') || undefined}
                  aria-required="true"
                  onChange={(event) => {
                    setIncomeCategoryId(event.target.value)
                    clearInvalid('category')
                  }}
                  className={selectClass({
                    isPlaceholder: incomeCategoryId === '',
                    invalid: isInvalid('category'),
                  })}
                >
                  <option value="" disabled hidden>
                    Selecione a Receita
                  </option>
                  {activeCategories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setQuickCreate('income')}
                  className="mt-1 text-xs font-medium text-slate-600 underline underline-offset-2 transition hover:text-slate-900"
                >
                  Criar Receita
                </button>
              </div>
            ) : kind === 'transfer' ? (
              <div className="sm:col-span-2">
                <label
                  htmlFor="movement-destination"
                  className={labelClass(isInvalid('destination'))}
                >
                  Fonte (destino)
                </label>
                <select
                  id="movement-destination"
                  value={destinationSourceId}
                  aria-invalid={isInvalid('destination') || undefined}
                  aria-required="true"
                  onChange={(event) => {
                    setDestinationSourceId(event.target.value)
                    clearInvalid('destination')
                  }}
                  className={selectClass({
                    isPlaceholder: destinationSourceId === '',
                    invalid: isInvalid('destination'),
                  })}
                >
                  <option value="" disabled hidden>
                    Selecione a Fonte de destino
                  </option>
                  {activeSources
                    .filter((source) => source.id !== sourceId)
                    .map((source) => (
                      <option key={source.id} value={source.id}>
                        {source.name}
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  onClick={() => setQuickCreate('destination')}
                  className="mt-1 text-xs font-medium text-slate-600 underline underline-offset-2 transition hover:text-slate-900"
                >
                  Criar Fonte de Saldo
                </button>
              </div>
            ) : null}

            {kind === '' && (
              <p className="sm:col-span-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
                Selecione o Tipo para completar o registro.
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

            {errors.length > 0 && (
              <div
                role="alert"
                className="sm:col-span-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700"
              >
                <p className="font-medium">Faltam informações:</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5">
                  {errors.map((message) => (
                    <li key={message}>{message}</li>
                  ))}
                </ul>
              </div>
            )}

            {success !== null && (
              <div className="sm:col-span-2 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
                <p role="status">{success}</p>
                {onOpenExtrato !== undefined && (
                  <button
                    type="button"
                    onClick={onOpenExtrato}
                    className="mt-4 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-800 transition hover:bg-emerald-100"
                  >
                    Ver no Extrato
                  </button>
                )}
              </div>
            )}

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting
                  ? 'Registrando…'
                  : kind === 'expense'
                    ? 'Registrar Saída'
                    : kind === 'income'
                      ? 'Registrar Entrada'
                      : kind === 'transfer'
                        ? 'Registrar Transferência'
                        : 'Registrar'}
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
                        <span
                          className={`font-medium ${typeColor(movement.type)}`}
                        >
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

      {quickCreate !== null && (
        <QuickCreateDialog
          kind={
            quickCreate === 'source' || quickCreate === 'destination'
              ? 'source'
              : quickCreate
          }
          suggestedPlannedAmount={parseAmountToCents(amount) ?? undefined}
          onCancel={() => setQuickCreate(null)}
          onCreate={handleQuickCreate}
        />
      )}
    </div>
  )
}
