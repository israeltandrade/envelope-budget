import { type CSSProperties, type FormEvent, useEffect, useState } from 'react'

import type { BalanceSourcesService } from '../application/balance-sources-service'
import {
  draftAmountCents,
  validateMovementDraft,
  type MovementDraft,
  type MovementDraftField,
  type MovementKindSelection,
} from '../application/movement-draft'
import type { MovementsService } from '../application/movements-service'
import type { PlanService } from '../application/plan-service'
import type { BalanceSource } from '../domain/balance-source'
import { formatCentsForInput, parseAmountToCents } from '../domain/money'
import { isoDate } from '../domain/period'
import type { ExpenseEnvelope, IncomeCategory } from '../domain/plan'
import { AmountField, type AmountFeedback } from './AmountField'
import { Disclosure } from './Disclosure'
import { errorMessage } from './errors'
import { QuickCreateDialog, type QuickCreatePayload } from './QuickCreateDialog'
import { useEntityList } from './useEntityList'
import { useTransientWarning } from './useTransientWarning'

const EMPTY_AMOUNT = formatCentsForInput(0)

/** Which missing reference the in-context creation dialog is filling. */
type QuickCreateTarget = 'source' | 'destination' | 'envelope' | 'income'

const SELECT_CLASS =
  'w-full rounded-lg border dark:bg-[#1E293B] py-2 pl-3 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200 dark:focus:border-[#38BDF8] dark:focus:ring-[#38BDF8]/30'

function selectClass(options: {
  isPlaceholder: boolean
  invalid: boolean
}): string {
  const color = options.isPlaceholder
    ? 'text-slate-400 dark:text-[#94A3B8]'
    : 'text-slate-900 dark:text-[#F8FAFC]'
  const rightPadding = options.isPlaceholder ? 'pr-10' : 'pr-3'
  const border = options.invalid
    ? 'border-rose-400 dark:border-[#FB7185]'
    : 'border-slate-300 dark:border-[#334155]'
  return `${SELECT_CLASS} ${rightPadding} ${color} ${border}`
}

function labelClass(invalid: boolean): string {
  return `mb-1 block text-sm font-medium after:ml-0.5 after:text-rose-500 dark:after:text-[#FB7185] after:content-['*'] ${
    invalid
      ? 'text-rose-600 dark:text-[#FB7185]'
      : 'text-slate-700 dark:text-[#E2E8F0]'
  }`
}

interface MovementIntakeProps {
  movementsService: MovementsService
  sourcesService: BalanceSourcesService
  planService: PlanService
  /**
   * A recorded or quick-created item can change the page's data (the
   * Extrato below, balances); the page decides what to reload.
   */
  onCreated: () => void
  /**
   * Isolamento do Modo foco (T2): oculta esta seção visualmente sem
   * `display:none` quando outra seção está focada.
   */
  visuallyHidden?: boolean
  /** Estilo extra no Disclosure (ex.: opacidade animada da transição de fade, T3). */
  style?: CSSProperties
}

/**
 * The intake of a Movimentação: everything between an empty form and a
 * recorded transaction. Owns the Rascunho de Movimentação (GLOSSARY) — its
 * draft state, per-field validation via validateMovementDraft, in-context
 * creation of a missing Fonte/Receita/Envelope — behind a small interface:
 * the three services it needs and onCreated. Loads its own active options;
 * the caller never feeds it data.
 */
export function MovementIntake({
  movementsService: service,
  sourcesService,
  planService,
  onCreated,
  visuallyHidden = false,
  style,
}: MovementIntakeProps) {
  const [kind, setKind] = useState<MovementKindSelection>('')
  const [amount, setAmount] = useState(EMPTY_AMOUNT)
  const [date, setDate] = useState(isoDate())
  const [description, setDescription] = useState('')
  const [sourceId, setSourceId] = useState('')
  const [envelopeId, setEnvelopeId] = useState('')
  const [incomeCategoryId, setIncomeCategoryId] = useState('')
  const [destinationSourceId, setDestinationSourceId] = useState('')

  const [activeSources, setActiveSources] = useState<BalanceSource[]>([])
  const [activeEnvelopes, setActiveEnvelopes] = useState<ExpenseEnvelope[]>([])
  const [activeCategories, setActiveCategories] = useState<IncomeCategory[]>([])
  const [errors, setErrors] = useState<string[]>([])
  const [success, setSuccess] = useState<string | null>(null)
  const [warning, setWarning] = useTransientWarning()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [invalidFields, setInvalidFields] = useState<MovementDraftField[]>([])
  const [quickCreate, setQuickCreate] = useState<QuickCreateTarget | null>(null)

  const { data, isLoading, loadError, refetch } = useEntityList(async () => {
    const [sourceSummaries, plan] = await Promise.all([
      sourcesService.list({ includeArchived: true }),
      planService.getPlan(),
    ])
    return {
      activeSources: sourceSummaries
        .map((summary) => summary.source)
        .filter((source) => !source.isArchived),
      activeEnvelopes: plan.envelopes
        .map((line) => line.item)
        .filter((item) => !item.isArchived),
      activeCategories: plan.incomeCategories
        .map((line) => line.item)
        .filter((item) => !item.isArchived),
    }
  }, [sourcesService, planService])

  useEffect(() => {
    if (data === null) {
      return
    }

    setActiveSources(data.activeSources)
    setActiveEnvelopes(data.activeEnvelopes)
    setActiveCategories(data.activeCategories)
    // Nothing is auto-selected. Keep a choice only while it is still a
    // valid active option; anything archived or deleted becomes empty and
    // the placeholder returns.
    setSourceId((previous) =>
      data.activeSources.some((source) => source.id === previous)
        ? previous
        : '',
    )
    setDestinationSourceId((previous) =>
      data.activeSources.some((source) => source.id === previous)
        ? previous
        : '',
    )
    setEnvelopeId((previous) =>
      data.activeEnvelopes.some((envelope) => envelope.id === previous)
        ? previous
        : '',
    )
    setIncomeCategoryId((previous) =>
      data.activeCategories.some((category) => category.id === previous)
        ? previous
        : '',
    )
  }, [data])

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

  function isInvalid(field: MovementDraftField): boolean {
    return invalidFields.includes(field)
  }

  function clearInvalid(...fields: MovementDraftField[]) {
    setInvalidFields((current) =>
      current.filter((field) => !fields.includes(field)),
    )
  }

  function handleKindChange(next: MovementKindSelection) {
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

    const draft: MovementDraft = {
      kind,
      amount,
      date,
      description,
      sourceId,
      envelopeId,
      incomeCategoryId,
      destinationSourceId,
    }
    const failures = validateMovementDraft(draft)

    setInvalidFields(failures.map((failure) => failure.field))

    if (failures.length > 0) {
      setErrors(failures.map((failure) => failure.message))
      return
    }
    // The draft check above already guarantees a positive, parsed amount.
    const cents = draftAmountCents(draft)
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
      onCreated()
    } catch (submitError) {
      setErrors([errorMessage(submitError)])
    } finally {
      setIsSubmitting(false)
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
    // Reload the active options so the new item shows up in its select,
    // and let the page refresh whatever its tables need.
    refetch()
    onCreated()
  }

  return (
    <Disclosure
      id="movement-form"
      title="Nova movimentação"
      hint={`Saída consome o envelope e entrada realiza a receita.\nCampos com * são obrigatórios.`}
      ariaLabel="Nova movimentação"
      visuallyHidden={visuallyHidden}
      style={style}
    >
      <div className="p-5">
        {isLoading ? (
          <p className="text-sm text-slate-500 dark:text-[#94A3B8]">
            Carregando…
          </p>
        ) : loadError !== null ? (
          <p
            role="alert"
            className="rounded-lg bg-rose-50 dark:bg-[#FB7185]/10 px-3 py-2 text-sm text-rose-700 dark:text-[#FB7185]"
          >
            {loadError}
          </p>
        ) : (
          <form className="grid gap-4 sm:grid-cols-2" onSubmit={handleSubmit}>
            {/* Linha 1: Data | Tipo */}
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
                className={`w-full rounded-lg border dark:bg-[#1E293B] px-3 py-2 text-sm ${
                  date === ''
                    ? 'text-slate-400 dark:text-[#94A3B8]'
                    : 'text-slate-900 dark:text-[#F8FAFC]'
                } outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200 dark:focus:border-[#38BDF8] dark:focus:ring-[#38BDF8]/30 ${
                  isInvalid('date')
                    ? 'border-rose-400 dark:border-[#FB7185]'
                    : 'border-slate-300 dark:border-[#334155]'
                }`}
              />
            </div>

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
                  handleKindChange(event.target.value as MovementKindSelection)
                }
                className={selectClass({
                  isPlaceholder: kind === '',
                  invalid: isInvalid('kind'),
                })}
              >
                <option value="" disabled hidden data-placeholder="true">
                  Selecione Entrada / Saída / Transferência
                </option>
                <option value="income">Entrada</option>
                <option value="expense">Saída</option>
                <option value="transfer">Transferência</option>
              </select>
              {kind === '' && (
                <p className="mt-1 text-xs text-slate-500 dark:text-[#94A3B8]">
                  Escolha o tipo para exibir os campos restantes.
                </p>
              )}
            </div>

            {/* Linha 2: Descrição — fica oculta até Tipo ser selecionado */}
            {kind !== '' && (
              <div className="sm:col-span-2">
                <label
                  htmlFor="movement-description"
                  className="mb-1 block text-sm font-medium text-slate-700 dark:text-[#E2E8F0] after:ml-1 after:font-normal after:text-slate-400 after:content-['(opcional)']"
                >
                  Descrição
                </label>
                <input
                  id="movement-description"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Ex.: compras da semana"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#334155] dark:bg-[#1E293B] px-3 py-2 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200 dark:focus:border-[#38BDF8] dark:focus:ring-[#38BDF8]/30 placeholder:text-slate-400 dark:placeholder:text-[#94A3B8]"
                />
              </div>
            )}

            {kind !== '' && (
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
                emptyAsPlaceholder
              />
            )}

            {kind !== '' && (
              <>
                <div>
                  <label
                    htmlFor="movement-source"
                    className={labelClass(isInvalid('source'))}
                  >
                    {kind === 'transfer'
                      ? 'Fonte de saldo (origem)'
                      : 'Fonte de saldo'}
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
                    <option value="" disabled hidden data-placeholder="true">
                      {kind === 'transfer'
                        ? 'Selecione a fonte de saldo (origem)'
                        : 'Selecione a fonte de saldo'}
                    </option>
                    {activeSources.length === 0 ? (
                      <option disabled data-placeholder="true">
                        Nenhuma fonte ativa — cadastre em Fontes e planejamento.
                      </option>
                    ) : (
                      activeSources.map((source) => (
                        <option key={source.id} value={source.id}>
                          {source.name}
                        </option>
                      ))
                    )}
                  </select>
                  <button
                    type="button"
                    onClick={() => setQuickCreate('source')}
                    className="mt-1 text-xs font-medium text-slate-600 dark:text-[#E2E8F0] underline underline-offset-2 transition hover:text-slate-900 dark:hover:text-[#F8FAFC]"
                  >
                    Criar fonte de saldo
                  </button>
                </div>

                {kind === 'expense' && (
                  <div>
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
                      <option value="" disabled hidden data-placeholder="true">
                        Selecione o Envelope
                      </option>
                      {activeEnvelopes.length === 0 ? (
                        <option disabled data-placeholder="true">
                          Nenhum envelope ativo — cadastre em Fontes e
                          planejamento.
                        </option>
                      ) : (
                        activeEnvelopes.map((envelope) => (
                          <option key={envelope.id} value={envelope.id}>
                            {envelope.name}
                          </option>
                        ))
                      )}
                    </select>
                    <button
                      type="button"
                      onClick={() => setQuickCreate('envelope')}
                      className="mt-1 text-xs font-medium text-slate-600 dark:text-[#E2E8F0] underline underline-offset-2 transition hover:text-slate-900 dark:hover:text-[#F8FAFC]"
                    >
                      Criar envelope
                    </button>
                  </div>
                )}

                {kind === 'income' && (
                  <div>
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
                      <option value="" disabled hidden data-placeholder="true">
                        Selecione a Receita
                      </option>
                      {activeCategories.length === 0 ? (
                        <option disabled data-placeholder="true">
                          Nenhuma receita ativa — cadastre em Fontes e
                          planejamento.
                        </option>
                      ) : (
                        activeCategories.map((category) => (
                          <option key={category.id} value={category.id}>
                            {category.name}
                          </option>
                        ))
                      )}
                    </select>
                    <button
                      type="button"
                      onClick={() => setQuickCreate('income')}
                      className="mt-1 text-xs font-medium text-slate-600 dark:text-[#E2E8F0] underline underline-offset-2 transition hover:text-slate-900 dark:hover:text-[#F8FAFC]"
                    >
                      Criar receita
                    </button>
                  </div>
                )}

                {kind === 'transfer' && (
                  <div>
                    <label
                      htmlFor="movement-destination"
                      className={labelClass(isInvalid('destination'))}
                    >
                      Fonte de saldo (destino)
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
                      <option value="" disabled hidden data-placeholder="true">
                        Selecione a fonte de saldo (destino)
                      </option>
                      {activeSources.filter((source) => source.id !== sourceId)
                        .length === 0 ? (
                        <option disabled data-placeholder="true">
                          Nenhuma fonte de destino ativa — cadastre em Fontes e
                          planejamento.
                        </option>
                      ) : (
                        activeSources
                          .filter((source) => source.id !== sourceId)
                          .map((source) => (
                            <option key={source.id} value={source.id}>
                              {source.name}
                            </option>
                          ))
                      )}
                    </select>
                    <button
                      type="button"
                      onClick={() => setQuickCreate('destination')}
                      className="mt-1 text-xs font-medium text-slate-600 dark:text-[#E2E8F0] underline underline-offset-2 transition hover:text-slate-900 dark:hover:text-[#F8FAFC]"
                    >
                      Criar fonte de saldo
                    </button>
                  </div>
                )}
              </>
            )}

            {warning !== null && (
              <p
                role="status"
                className="sm:col-span-2 rounded-lg bg-amber-50 dark:bg-amber-400/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-300"
              >
                {warning}
              </p>
            )}

            {errors.length > 0 && (
              <div
                role="alert"
                className="sm:col-span-2 rounded-lg bg-rose-50 dark:bg-[#FB7185]/10 px-3 py-2 text-sm text-rose-700 dark:text-[#FB7185]"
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
              <div className="sm:col-span-2 rounded-lg bg-emerald-50 dark:bg-[#34D399]/10 px-4 py-3 text-sm text-emerald-700 dark:text-[#34D399]">
                <p role="status">{success}</p>
              </div>
            )}

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="rounded-lg bg-slate-900 dark:bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 dark:hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-60"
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
    </Disclosure>
  )
}
