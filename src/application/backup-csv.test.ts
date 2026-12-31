import { describe, expect, it } from 'vitest'

import { toEntityCsv } from './backup-csv'
import type { BackupData } from './ports'

function data(overrides: Partial<BackupData> = {}): BackupData {
  return {
    balanceSources: [],
    incomeCategories: [],
    expenseEnvelopes: [],
    transactions: [],
    ...overrides,
  }
}

describe('backup CSV (Seam A)', () => {
  it('emits the header row for each entity', () => {
    expect(toEntityCsv('balanceSources', data())).toBe(
      'id,name,initialBalance,minimumBalance,isArchived\r\n',
    )
    expect(toEntityCsv('incomeCategories', data())).toBe(
      'id,name,plannedAmount,isArchived\r\n',
    )
    expect(toEntityCsv('expenseEnvelopes', data())).toBe(
      'id,name,plannedAmount,isArchived\r\n',
    )
    expect(toEntityCsv('transactions', data())).toBe(
      'id,date,description,type,amount,sourceId,destinationSourceId,incomeCategoryId,envelopeId,isArchived\r\n',
    )
  })

  it('emits only the header when the entity is empty', () => {
    expect(toEntityCsv('balanceSources', data())).not.toContain('carteira')
  })

  it('quotes text fields, formats monetary values in reais and leaves booleans bare (RFC 4180)', () => {
    const csv = toEntityCsv(
      'transactions',
      data({
        transactions: [
          {
            id: 'tx-1',
            date: '2026-12-05',
            description: 'Salário',
            type: 'INCOME',
            amount: 500_000,
            sourceId: 'src-1',
            incomeCategoryId: 'cat-1',
            isArchived: false,
          },
        ],
      }),
    )

    expect(csv.split('\r\n')[1]).toBe(
      '"tx-1","2026-12-05","Salário","INCOME","5.000,00","src-1",,"cat-1",,false',
    )
  })

  it('escapes quotes and keeps commas and newlines inside quoted fields', () => {
    const csv = toEntityCsv(
      'balanceSources',
      data({
        balanceSources: [
          {
            id: 'src-1',
            name: 'Pote "caseiro", sobra',
            initialBalance: 0,
            minimumBalance: 0,
            isArchived: true,
          },
        ],
      }),
    )

    expect(csv.split('\r\n')[1]).toBe(
      '"src-1","Pote ""caseiro"", sobra","0,00","0,00",true',
    )
  })

  it('excludes toolboxNotes from every CSV entity', () => {
    const withNotes = data({
      toolboxNotes: [{ key: 'general', text: 'Rascunho secreto' }],
    })
    for (const entity of [
      'balanceSources',
      'incomeCategories',
      'expenseEnvelopes',
      'transactions',
    ] as const) {
      expect(toEntityCsv(entity, withNotes)).not.toContain('Rascunho secreto')
      expect(toEntityCsv(entity, withNotes)).not.toContain('toolboxNotes')
    }
  })

  it('renders missing optional references as empty cells', () => {
    const csv = toEntityCsv(
      'transactions',
      data({
        transactions: [
          {
            id: 'tx-2',
            date: '2026-12-06',
            description: 'Compra',
            type: 'EXPENSE',
            amount: 10_000,
            sourceId: 'src-1',
            envelopeId: 'env-1',
            isArchived: false,
          },
        ],
      }),
    )

    expect(csv.split('\r\n')[1]).toBe(
      '"tx-2","2026-12-06","Compra","EXPENSE","100,00","src-1",,,"env-1",false',
    )
  })
})
