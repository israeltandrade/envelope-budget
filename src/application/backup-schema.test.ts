import { describe, expect, it } from 'vitest'

import { ValidationError } from './errors'
import { BACKUP_SCHEMA_VERSION, parseBackupJson } from './backup-schema'

function validBackup(): Record<string, unknown> {
  return {
    schemaVersion: 1,
    exportedAt: '2026-12-10T18:00:00.000Z',
    balanceSources: [
      {
        id: 'src-1',
        name: 'Carteira',
        initialBalance: 100_000,
        minimumBalance: 20_000,
        isArchived: false,
      },
    ],
    incomeCategories: [
      {
        id: 'cat-1',
        name: 'Salário',
        plannedAmount: 300_000,
        isArchived: false,
      },
    ],
    expenseEnvelopes: [
      {
        id: 'env-1',
        name: 'Mercado',
        plannedAmount: 150_000,
        isArchived: false,
      },
    ],
    transactions: [
      {
        id: 'tx-1',
        date: '2026-12-09',
        description: 'Supermercado',
        type: 'EXPENSE',
        amount: 25_000,
        sourceId: 'src-1',
        envelopeId: 'env-1',
        isArchived: false,
      },
    ],
  }
}

describe('backup schema (Seam A)', () => {
  it('accepts a valid backup and returns the plain data', () => {
    const data = parseBackupJson(JSON.stringify(validBackup()))

    expect(data.balanceSources).toHaveLength(1)
    expect(data.balanceSources[0]).toEqual({
      id: 'src-1',
      name: 'Carteira',
      initialBalance: 100_000,
      minimumBalance: 20_000,
      isArchived: false,
    })
    expect(data.incomeCategories[0]).toMatchObject({ id: 'cat-1' })
    expect(data.expenseEnvelopes[0]).toMatchObject({ id: 'env-1' })
    expect(data.transactions[0]).toMatchObject({ id: 'tx-1' })
  })

  it('accepts a legacy v2 backup without toolboxNotes and treats absence as empty', () => {
    const legacy = { ...validBackup(), schemaVersion: 2 }
    const data = parseBackupJson(JSON.stringify(legacy))

    expect(data.toolboxNotes).toEqual([])
    expect(data.balanceSources).toHaveLength(1)
  })

  it('accepts and returns the optional toolboxNotes collection', () => {
    const backup = {
      ...validBackup(),
      schemaVersion: 2,
      toolboxNotes: [
        { key: 'general', text: 'Linha 1\nLinha 2' },
        { key: 'section/plan/income-list', text: 'Nota da seção' },
      ],
    }

    const data = parseBackupJson(JSON.stringify(backup))

    expect(data.toolboxNotes).toEqual([
      { key: 'general', text: 'Linha 1\nLinha 2' },
      { key: 'section/plan/income-list', text: 'Nota da seção' },
    ])
  })

  it('rejects invalid toolboxNotes values', () => {
    const withNotes = (toolboxNotes: unknown) =>
      JSON.stringify({
        ...validBackup(),
        schemaVersion: 2,
        toolboxNotes,
      })

    expect(() => parseBackupJson(withNotes('not-array'))).toThrow(
      /'toolboxNotes' deve ser um array/,
    )
    expect(() => parseBackupJson(withNotes([{ key: 'general' }]))).toThrow(
      /Nota na posição 0: 'text' é obrigatório/,
    )
    expect(() =>
      parseBackupJson(withNotes([{ key: 'general', text: 'x', extra: 1 }])),
    ).toThrow(/Nota na posição 0: campo desconhecido 'extra'/)
    expect(() => parseBackupJson(withNotes([{ key: ' ', text: 'x' }]))).toThrow(
      /Nota na posição 0: 'key' deve ser texto não vazio/,
    )
    expect(() =>
      parseBackupJson(withNotes([{ key: 'general', text: '   ' }])),
    ).toThrow(/Nota na posição 0: 'text' deve ser texto não vazio/)
    expect(() =>
      parseBackupJson(
        withNotes([
          { key: 'general', text: 'a' },
          { key: 'general', text: 'b' },
        ]),
      ),
    ).toThrow(/chave duplicada 'general' em 'toolboxNotes'/)
  })

  it('exposes the current schema version for the export side', () => {
    expect(BACKUP_SCHEMA_VERSION).toBe(2)
  })

  it('accepts a backup with empty arrays and no optional fields', () => {
    const data = parseBackupJson(
      JSON.stringify({
        schemaVersion: 1,
        balanceSources: [],
        incomeCategories: [],
        expenseEnvelopes: [],
        transactions: [],
      }),
    )

    expect(data).toEqual({
      balanceSources: [],
      incomeCategories: [],
      expenseEnvelopes: [],
      transactions: [],
      toolboxNotes: [],
    })
  })

  it.each([
    ['not JSON at all', 'isto não é json'],
    ['a JSON array', '[]'],
    ['a JSON string', '"backup"'],
  ])('rejects %s', (_label, text) => {
    expect(() => parseBackupJson(text)).toThrow(ValidationError)
  })

  it('rejects a schema version higher than the current one', () => {
    const backup = { ...validBackup(), schemaVersion: 3 }

    expect(() => parseBackupJson(JSON.stringify(backup))).toThrow(
      /'schemaVersion' 3 não é suportado \(versão máxima suportada: 2\)/,
    )
  })

  it('accepts a v1 backup and migrates it to current version', () => {
    const v1Backup = { ...validBackup(), schemaVersion: 1 }

    const data = parseBackupJson(JSON.stringify(v1Backup))

    expect(data.balanceSources).toHaveLength(1)
    expect(data.incomeCategories).toHaveLength(1)
    expect(data.expenseEnvelopes).toHaveLength(1)
    expect(data.transactions).toHaveLength(1)
  })

  it('rejects a missing or non-integer schema version', () => {
    const { schemaVersion: _omitted, ...withoutVersion } = validBackup()

    expect(() => parseBackupJson(JSON.stringify(withoutVersion))).toThrow(
      /'schemaVersion' deve ser um número inteiro/,
    )
    expect(() =>
      parseBackupJson(JSON.stringify({ ...validBackup(), schemaVersion: '1' })),
    ).toThrow(/'schemaVersion' deve ser um número inteiro/)
  })

  it('rejects unknown root fields', () => {
    const backup = { ...validBackup(), surpresa: true }

    expect(() => parseBackupJson(JSON.stringify(backup))).toThrow(
      /campo desconhecido 'surpresa'/,
    )
  })

  it('rejects a mistyped exportedAt when present', () => {
    const backup = { ...validBackup(), exportedAt: 123 }

    expect(() => parseBackupJson(JSON.stringify(backup))).toThrow(
      /'exportedAt' deve ser texto/,
    )
  })

  it.each([
    'balanceSources',
    'incomeCategories',
    'expenseEnvelopes',
    'transactions',
  ])('rejects a missing %s array', (key) => {
    const backup = validBackup()
    delete backup[key]

    expect(() => parseBackupJson(JSON.stringify(backup))).toThrow(
      new RegExp(`'${key}' deve ser um array`),
    )
  })

  it('rejects an entity with an unknown field', () => {
    const backup = validBackup()
    ;(backup.balanceSources as Record<string, unknown>[])[0]!.extra = 1

    expect(() => parseBackupJson(JSON.stringify(backup))).toThrow(
      /campo desconhecido 'extra'/,
    )
  })

  it('rejects an entity with a missing required field', () => {
    const backup = validBackup()
    const source = (backup.balanceSources as Record<string, unknown>[])[0]!
    delete source.name

    expect(() => parseBackupJson(JSON.stringify(backup))).toThrow(
      /'name' é obrigatório/,
    )
  })

  it('rejects negative or fractional cent amounts', () => {
    const backup = validBackup()
    const source = (backup.balanceSources as Record<string, unknown>[])[0]!

    expect(() =>
      parseBackupJson(
        JSON.stringify({
          ...backup,
          balanceSources: [{ ...source, initialBalance: -1 }],
        }),
      ),
    ).toThrow(/não pode ser negativo/)
    expect(() =>
      parseBackupJson(
        JSON.stringify({
          ...backup,
          balanceSources: [{ ...source, initialBalance: 10.5 }],
        }),
      ),
    ).toThrow(/inteiro em centavos/)
  })

  it('rejects a transaction with a non-positive amount', () => {
    const backup = validBackup()
    const transaction = (backup.transactions as Record<string, unknown>[])[0]!

    expect(() =>
      parseBackupJson(
        JSON.stringify({
          ...backup,
          transactions: [{ ...transaction, amount: 0 }],
        }),
      ),
    ).toThrow(/maior que zero/)
  })

  it('rejects a transaction with an unknown type', () => {
    const backup = validBackup()
    const transaction = (backup.transactions as Record<string, unknown>[])[0]!

    expect(() =>
      parseBackupJson(
        JSON.stringify({
          ...backup,
          transactions: [{ ...transaction, type: 'GIFT' }],
        }),
      ),
    ).toThrow(/'type' deve ser INCOME, EXPENSE ou TRANSFER/)
  })

  it('rejects a transaction with an invalid date', () => {
    const backup = validBackup()
    const transaction = (backup.transactions as Record<string, unknown>[])[0]!

    expect(() =>
      parseBackupJson(
        JSON.stringify({
          ...backup,
          transactions: [{ ...transaction, date: '09/12/2026' }],
        }),
      ),
    ).toThrow(/AAAA-MM-DD/)

    expect(() =>
      parseBackupJson(
        JSON.stringify({
          ...backup,
          transactions: [{ ...transaction, date: '2026-13-45' }],
        }),
      ),
    ).toThrow(/Data inválida/)
  })

  it('rejects type-specific reference fields on the wrong type', () => {
    const backup = validBackup()
    const transaction = (backup.transactions as Record<string, unknown>[])[0]!

    // envelopeId belongs to EXPENSE only
    expect(() =>
      parseBackupJson(
        JSON.stringify({
          ...backup,
          transactions: [{ ...transaction, type: 'INCOME' }],
        }),
      ),
    ).toThrow(/'envelopeId' só é válido em Movimentações do tipo EXPENSE/)

    // TRANSFER requires destinationSourceId
    expect(() =>
      parseBackupJson(
        JSON.stringify({
          ...backup,
          transactions: [{ ...transaction, type: 'TRANSFER' }],
        }),
      ),
    ).toThrow(/'destinationSourceId' é obrigatório em Transferências/)
  })

  it('rejects a Transferência back to its own source', () => {
    const backup = validBackup()
    const transaction = (backup.transactions as Record<string, unknown>[])[0]!

    expect(() =>
      parseBackupJson(
        JSON.stringify({
          ...backup,
          transactions: [
            {
              ...transaction,
              type: 'TRANSFER',
              destinationSourceId: 'src-1',
            },
          ],
        }),
      ),
    ).toThrow(/diferente da fonte de origem/)
  })

  it('rejects dangling references to entities that are not in the backup', () => {
    const backup = validBackup()
    const transaction = (backup.transactions as Record<string, unknown>[])[0]!

    expect(() =>
      parseBackupJson(
        JSON.stringify({
          ...backup,
          transactions: [{ ...transaction, sourceId: 'src-desconhecida' }],
        }),
      ),
    ).toThrow(/referencia uma Fonte de Saldo inexistente/)

    expect(() =>
      parseBackupJson(
        JSON.stringify({
          ...backup,
          transactions: [{ ...transaction, envelopeId: 'env-desconhecido' }],
        }),
      ),
    ).toThrow(/referencia um Envelope inexistente/)
  })

  it('rejects duplicate ids within an entity', () => {
    const backup = validBackup()
    const source = (backup.balanceSources as Record<string, unknown>[])[0]!

    expect(() =>
      parseBackupJson(
        JSON.stringify({ ...backup, balanceSources: [source, { ...source }] }),
      ),
    ).toThrow(/id duplicado 'src-1'/)
  })

  it('points at the failing position when an entity is invalid', () => {
    const backup = validBackup()
    ;(backup.balanceSources as Record<string, unknown>[]).push({
      id: 'src-2',
      name: '',
      initialBalance: 0,
      minimumBalance: 0,
      isArchived: false,
    })

    expect(() => parseBackupJson(JSON.stringify(backup))).toThrow(
      /BalanceSource na posição 1/,
    )
  })
})
