import { describe, expect, it } from 'vitest'

import {
  draftAmountCents,
  transactionTypeToKind,
  validateMovementDraft,
  type MovementDraft,
} from './movement-draft'

function emptyDraft(overrides: Partial<MovementDraft> = {}): MovementDraft {
  return {
    kind: '',
    amount: '',
    date: '',
    description: '',
    sourceId: '',
    envelopeId: '',
    incomeCategoryId: '',
    destinationSourceId: '',
    ...overrides,
  }
}

describe('validateMovementDraft', () => {
  it('lists every pending field when the draft is empty', () => {
    const failures = validateMovementDraft(emptyDraft())

    expect(failures.map((failure) => failure.field)).toEqual([
      'kind',
      'amount',
      'date',
      'source',
    ])
  })

  it('requires an Envelope for a Saída', () => {
    const failures = validateMovementDraft(
      emptyDraft({
        kind: 'expense',
        amount: '40,00',
        date: '2026-12-05',
        sourceId: 'carteira',
      }),
    )

    expect(failures).toEqual([
      { field: 'envelope', message: 'Selecione um Envelope.' },
    ])
  })

  it('requires a Receita for an Entrada', () => {
    const failures = validateMovementDraft(
      emptyDraft({
        kind: 'income',
        amount: '100,00',
        date: '2026-12-05',
        sourceId: 'carteira',
      }),
    )

    expect(failures).toEqual([
      { field: 'category', message: 'Selecione uma Receita.' },
    ])
  })

  it('requires a destination Fonte for a Transferência', () => {
    const failures = validateMovementDraft(
      emptyDraft({
        kind: 'transfer',
        amount: '50,00',
        date: '2026-12-05',
        sourceId: 'carteira',
      }),
    )

    expect(failures).toEqual([
      { field: 'destination', message: 'Selecione uma Fonte de destino.' },
    ])
  })

  it('rejects a Transferência whose destination equals the origin', () => {
    const failures = validateMovementDraft(
      emptyDraft({
        kind: 'transfer',
        amount: '50,00',
        date: '2026-12-05',
        sourceId: 'carteira',
        destinationSourceId: 'carteira',
      }),
    )

    expect(failures).toEqual([
      {
        field: 'destination',
        message: 'A origem e o destino devem ser Fontes diferentes.',
      },
    ])
  })

  it('rejects a zero amount without blocking the kind and reference checks', () => {
    const failures = validateMovementDraft(
      emptyDraft({
        kind: 'expense',
        amount: '0,00',
        date: '2026-12-05',
        sourceId: 'carteira',
        envelopeId: 'mercado',
      }),
    )

    expect(failures).toEqual([
      {
        field: 'amount',
        message: 'Informe um valor maior que zero (ex.: 1.234,56).',
      },
    ])
  })

  it('rejects an amount that does not parse', () => {
    const failures = validateMovementDraft(
      emptyDraft({
        kind: 'expense',
        amount: '12,345',
        date: '2026-12-05',
        sourceId: 'carteira',
        envelopeId: 'mercado',
      }),
    )

    expect(failures).toHaveLength(1)
    expect(failures[0]?.field).toBe('amount')
  })

  it('accepts a complete Saída with no failures', () => {
    const failures = validateMovementDraft(
      emptyDraft({
        kind: 'expense',
        amount: '1.234,56',
        date: '2026-12-05',
        description: 'Compras',
        sourceId: 'carteira',
        envelopeId: 'mercado',
      }),
    )

    expect(failures).toEqual([])
  })

  it('accepts a complete Transferência with no failures', () => {
    const failures = validateMovementDraft(
      emptyDraft({
        kind: 'transfer',
        amount: '50,00',
        date: '2026-12-05',
        sourceId: 'carteira',
        destinationSourceId: 'banco',
      }),
    )

    expect(failures).toEqual([])
  })

  it('ignores the destination check when the origin is still empty', () => {
    const failures = validateMovementDraft(
      emptyDraft({
        kind: 'transfer',
        amount: '50,00',
        date: '2026-12-05',
        destinationSourceId: 'banco',
      }),
    )

    expect(failures.map((failure) => failure.field)).toEqual(['source'])
  })
})

describe('draftAmountCents', () => {
  it('parses the pt-BR amount text', () => {
    expect(
      draftAmountCents(emptyDraft({ amount: '1.234,56' })),
    ).toBe(123_456)
  })

  it('returns null for empty or invalid text', () => {
    expect(draftAmountCents(emptyDraft({ amount: '' }))).toBeNull()
    expect(draftAmountCents(emptyDraft({ amount: 'abc' }))).toBeNull()
  })
})

describe('transactionTypeToKind', () => {
  it('maps the canonical types to the draft kinds', () => {
    expect(transactionTypeToKind('INCOME')).toBe('income')
    expect(transactionTypeToKind('EXPENSE')).toBe('expense')
    expect(transactionTypeToKind('TRANSFER')).toBe('transfer')
  })
})
