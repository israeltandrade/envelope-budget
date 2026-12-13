import { describe, expect, it } from 'vitest'

import { makeSource, makeTransaction } from '../test/factories'
import type { FinancialTransaction } from '../domain/balance-source'
import type { ExpenseEnvelope, IncomeCategory } from '../domain/plan'
import {
  movementAmountComparator,
  movementDateComparator,
  movementDescriptionComparator,
  movementReferenceComparator,
  movementTypeComparator,
  movementTypeLabel,
  referenceResolver,
  type MovementReferenceOptions,
} from './movementLabel'

function referenceOptions(
  overrides: Partial<MovementReferenceOptions> = {},
): MovementReferenceOptions {
  return {
    sources: [
      makeSource({ id: 'carteira', name: 'Carteira' }),
      makeSource({ id: 'banco', name: 'Banco' }),
    ],
    envelopes: [
      { id: 'mercado', name: 'Mercado', plannedAmount: 100_000, isArchived: false },
      {
        id: 'feira',
        name: 'Feira',
        plannedAmount: 50_000,
        isArchived: true,
      } as ExpenseEnvelope,
    ],
    categories: [
      {
        id: 'salario',
        name: 'Salário',
        plannedAmount: 500_000,
        isArchived: false,
      } as IncomeCategory,
    ],
    ...overrides,
  }
}

describe('movementTypeLabel', () => {
  it('labels each canonical type', () => {
    expect(movementTypeLabel('INCOME')).toBe('Entrada')
    expect(movementTypeLabel('EXPENSE')).toBe('Saída')
    expect(movementTypeLabel('TRANSFER')).toBe('Transferência')
  })
})

describe('referenceResolver', () => {
  it('resolves an Envelope reference to ENV with its name', () => {
    const resolve = referenceResolver(referenceOptions())

    expect(
      resolve(makeTransaction({ type: 'EXPENSE', envelopeId: 'mercado' })),
    ).toEqual({ label: 'ENV', name: 'Mercado' })
  })

  it('resolves a Receita reference to REC with its name', () => {
    const resolve = referenceResolver(referenceOptions())

    expect(
      resolve(
        makeTransaction({ type: 'INCOME', incomeCategoryId: 'salario' }),
      ),
    ).toEqual({ label: 'REC', name: 'Salário' })
  })

  it('resolves a Transferência to the destination Fonte name', () => {
    const resolve = referenceResolver(referenceOptions())

    expect(
      resolve(
        makeTransaction({
          type: 'TRANSFER',
          destinationSourceId: 'banco',
        }),
      ),
    ).toEqual({ label: 'FNT', name: 'Banco' })
  })

  it('falls back to the raw id when the destination Fonte is unknown', () => {
    const resolve = referenceResolver(referenceOptions())

    expect(
      resolve(
        makeTransaction({
          type: 'TRANSFER',
          destinationSourceId: 'sumiu',
        }),
      ),
    ).toEqual({ label: 'FNT', name: 'sumiu' })
  })

  it('returns an empty reference when nothing applies', () => {
    const resolve = referenceResolver(referenceOptions())

    expect(resolve(makeTransaction({ type: 'INCOME' }))).toEqual({
      label: '',
      name: '',
    })
  })

  it('keeps the name of a reference archived after the fact', () => {
    // The archived Envelope lives in the full list: the history keeps its
    // name in every table (the pages previously diverged on this).
    const resolve = referenceResolver(referenceOptions())

    expect(
      resolve(makeTransaction({ type: 'EXPENSE', envelopeId: 'feira' })),
    ).toEqual({ label: 'ENV', name: 'Feira' })
  })
})

describe('movement comparators', () => {
  function movement(
    overrides: Partial<FinancialTransaction>,
  ): FinancialTransaction {
    return makeTransaction(overrides)
  }

  it('orders by date, breaking ties by recording order', () => {
    const older = movement({ date: '2026-12-01', createdAt: 2 })
    const newer = movement({ date: '2026-12-05', createdAt: 1 })
    const sameDayFirst = movement({ date: '2026-12-05', createdAt: 1 })

    expect(movementDateComparator(older, newer)).toBeLessThan(0)
    expect(movementDateComparator(newer, older)).toBeGreaterThan(0)
    expect(
      movementDateComparator(
        newer,
        movement({ date: '2026-12-05', createdAt: 2 }),
      ),
    ).toBeLessThan(0)
    expect(movementDateComparator(sameDayFirst, sameDayFirst)).toBe(0)
  })

  it('orders by description in pt-BR, falling back to Sem descrição', () => {
    const described = movement({ description: 'Compras' })
    const blank = movement({ description: '   ' })

    expect(
      movementDescriptionComparator(blank, described),
    ).toBeGreaterThan(0)
    expect(
      movementDescriptionComparator(described, described),
    ).toBe(0)
  })

  it('orders by type label', () => {
    const expense = movement({ type: 'EXPENSE' })
    const income = movement({ type: 'INCOME' })

    // Entrada < Saída in pt-BR collation.
    expect(movementTypeComparator(income, expense)).toBeLessThan(0)
    expect(movementTypeComparator(expense, income)).toBeGreaterThan(0)
  })

  it('orders by amount', () => {
    expect(
      movementAmountComparator(
        movement({ amount: 1_000 }),
        movement({ amount: 2_000 }),
      ),
    ).toBeLessThan(0)
  })

  it('orders by the resolved reference name', () => {
    const resolve = referenceResolver(referenceOptions())
    const byReference = movementReferenceComparator(resolve)

    const feira = movement({ type: 'EXPENSE', envelopeId: 'feira' })
    const mercado = movement({ type: 'EXPENSE', envelopeId: 'mercado' })

    expect(byReference(feira, mercado)).toBeLessThan(0)
    expect(byReference(mercado, feira)).toBeGreaterThan(0)
  })
})
