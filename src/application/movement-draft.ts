import type { Cents } from '../domain/money'
import { parseAmountToCents } from '../domain/money'
import type { TransactionType } from '../domain/balance-source'

/**
 * The Rascunho de Movimentação (GLOSSARY): a Movimentação being filled in,
 * before it is confirmed. This module owns the draft's structural
 * invariants and reports one error per field, so the intake form and the
 * inline editor judge the same draft through the same interface.
 *
 * It only knows what the draft itself knows (shape). Checks that depend on
 * state the draft cannot see — an archived Fonte, a missing Envelope at
 * write time — stay in MovementsService (revalidated on create/update).
 */

/** UI kind of the Rascunho; maps 1:1 to the canonical types (ADR-0006). */
export type MovementKind = 'expense' | 'income' | 'transfer'

/** Empty is the deliberate "nothing selected yet" state for the Tipo field. */
export type MovementKindSelection = MovementKind | ''

export type MovementDraftField =
  | 'kind'
  | 'amount'
  | 'date'
  | 'source'
  | 'envelope'
  | 'category'
  | 'destination'

export interface MovementDraft {
  kind: MovementKindSelection
  /** Raw user text; parsing is the validator's job, not the caller's. */
  amount: string
  date: string
  description: string
  sourceId: string
  envelopeId: string
  incomeCategoryId: string
  destinationSourceId: string
}

export interface MovementDraftFieldError {
  field: MovementDraftField
  message: string
}

export function transactionTypeToKind(
  type: TransactionType,
): MovementKind {
  if (type === 'INCOME') {
    return 'income'
  }
  if (type === 'EXPENSE') {
    return 'expense'
  }
  return 'transfer'
}

/** Parses the draft's raw amount text; null when it is not valid. */
export function draftAmountCents(draft: MovementDraft): Cents | null {
  return parseAmountToCents(draft.amount)
}

/**
 * Structural invariants of a Rascunho de Movimentação: a type, a positive
 * parsed amount, a date, an origin Fonte and the reference the type
 * demands — the Transferência destination must differ from the origin.
 * Returns every failure, so all pending fields light up at once.
 */
export function validateMovementDraft(
  draft: MovementDraft,
): MovementDraftFieldError[] {
  const cents = draftAmountCents(draft)
  const failures: MovementDraftFieldError[] = []

  if (draft.kind === '') {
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
  if (draft.date === '') {
    failures.push({ field: 'date', message: 'Informe a data.' })
  }
  if (draft.sourceId === '') {
    failures.push({
      field: 'source',
      message: 'Selecione uma Fonte de Saldo.',
    })
  }
  if (draft.kind === 'expense' && draft.envelopeId === '') {
    failures.push({ field: 'envelope', message: 'Selecione um Envelope.' })
  }
  if (draft.kind === 'income' && draft.incomeCategoryId === '') {
    failures.push({ field: 'category', message: 'Selecione uma Receita.' })
  }
  if (draft.kind === 'transfer' && draft.destinationSourceId === '') {
    failures.push({
      field: 'destination',
      message: 'Selecione uma Fonte de destino.',
    })
  }
  if (
    draft.kind === 'transfer' &&
    draft.sourceId !== '' &&
    draft.sourceId === draft.destinationSourceId
  ) {
    failures.push({
      field: 'destination',
      message: 'A origem e o destino devem ser Fontes diferentes.',
    })
  }

  return failures
}
