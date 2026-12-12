import type {
  BalanceSource,
  FinancialTransaction,
} from '../domain/balance-source'
import type { ExpenseEnvelope, IncomeCategory } from '../domain/plan'
import { ValidationError } from './errors'
import type { BackupData } from './ports'
import { validateIsoDate } from './validation'

/**
 * The backup file format (Q7/#10). Versioned: an unknown version is
 * rejected on import instead of silently misread (Q1/#10).
 */
export const BACKUP_SCHEMA_VERSION = 1

const ROOT_KEYS = [
  'schemaVersion',
  'exportedAt',
  'balanceSources',
  'incomeCategories',
  'expenseEnvelopes',
  'transactions',
] as const

const BALANCE_SOURCE_KEYS = [
  'id',
  'name',
  'initialBalance',
  'minimumBalance',
  'isArchived',
] as const

const CATEGORY_KEYS = ['id', 'name', 'plannedAmount', 'isArchived'] as const

/** Fields allowed on a Movimentação; the conditional ones are enforced per type below. */
const TRANSACTION_KEYS = [
  'id',
  'date',
  'description',
  'type',
  'amount',
  'sourceId',
  'destinationSourceId',
  'incomeCategoryId',
  'envelopeId',
  'isArchived',
  'createdAt',
] as const

const TRANSACTION_REQUIRED_KEYS = [
  'id',
  'date',
  'description',
  'type',
  'amount',
  'sourceId',
  'isArchived',
] as const

function invalid(message: string): never {
  throw new ValidationError(`Backup inválido: ${message}`)
}

function expectObject(value: unknown, label: string): Record<string, unknown> {
  if (
    typeof value !== 'object' ||
    value === null ||
    Array.isArray(value)
  ) {
    invalid(`${label} deve ser um objeto.`)
  }
  return value as Record<string, unknown>
}

function checkExactKeys(
  item: Record<string, unknown>,
  allowedKeys: readonly string[],
  requiredKeys: readonly string[],
  label: string,
): void {
  for (const key of Object.keys(item)) {
    if (!allowedKeys.includes(key)) {
      invalid(`${label}: campo desconhecido '${key}'.`)
    }
  }
  for (const key of requiredKeys) {
    if (!(key in item)) {
      invalid(`${label}: '${key}' é obrigatório.`)
    }
  }
}

function expectText(
  value: unknown,
  label: string,
  key: string,
): string {
  if (typeof value !== 'string' || value.trim() === '') {
    invalid(`${label}: '${key}' deve ser texto não vazio.`)
  }
  return value
}

function expectBoolean(
  value: unknown,
  label: string,
  key: string,
): boolean {
  if (typeof value !== 'boolean') {
    invalid(`${label}: '${key}' deve ser booleano.`)
  }
  return value
}

function expectCents(
  value: unknown,
  label: string,
  key: string,
): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    invalid(`${label}: '${key}' deve ser um valor inteiro em centavos.`)
  }
  if (value < 0) {
    invalid(`${label}: '${key}' não pode ser negativo.`)
  }
  return value
}

function expectPositiveCents(
  value: unknown,
  label: string,
  key: string,
): number {
  const cents = expectCents(value, label, key)
  if (cents === 0) {
    invalid(`${label}: '${key}' deve ser maior que zero.`)
  }
  return cents
}

function expectEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  label: string,
  key: string,
  allowedLabel: string,
): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    invalid(`${label}: '${key}' deve ser ${allowedLabel}.`)
  }
  return value as T
}

function parseBalanceSource(
  raw: unknown,
  index: number,
): BalanceSource {
  const label = `BalanceSource na posição ${index}`
  const item = expectObject(raw, label)
  checkExactKeys(item, BALANCE_SOURCE_KEYS, BALANCE_SOURCE_KEYS, label)

  return {
    id: expectText(item.id, label, 'id'),
    name: expectText(item.name, label, 'name'),
    initialBalance: expectCents(item.initialBalance, label, 'initialBalance'),
    minimumBalance: expectCents(item.minimumBalance, label, 'minimumBalance'),
    isArchived: expectBoolean(item.isArchived, label, 'isArchived'),
  }
}

function parsePlannedItem<T extends { id: string; name: string; plannedAmount: number; isArchived: boolean }>(
  raw: unknown,
  label: string,
): T {
  const item = expectObject(raw, label)
  checkExactKeys(item, CATEGORY_KEYS, CATEGORY_KEYS, label)

  return {
    id: expectText(item.id, label, 'id'),
    name: expectText(item.name, label, 'name'),
    plannedAmount: expectCents(item.plannedAmount, label, 'plannedAmount'),
    isArchived: expectBoolean(item.isArchived, label, 'isArchived'),
  } as T
}

function parseTransaction(
  raw: unknown,
  index: number,
): FinancialTransaction {
  const label = `Movimentação na posição ${index}`
  const item = expectObject(raw, label)
  // The reference fields are allowed everywhere but required only for
  // their own type (checked below, alongside the domain rules).
  checkExactKeys(item, TRANSACTION_KEYS, TRANSACTION_REQUIRED_KEYS, label)

  const type = expectEnum(
    item.type,
    ['INCOME', 'EXPENSE', 'TRANSFER'],
    label,
    'type',
    'INCOME, EXPENSE ou TRANSFER',
  )
  const sourceId = expectText(item.sourceId, label, 'sourceId')

  const destinationSourceId = expectOptionalReference(
    item.destinationSourceId,
    label,
    'destinationSourceId',
    type === 'TRANSFER',
    `'destinationSourceId' é obrigatório em Transferências.`,
    `'destinationSourceId' só é válido em Transferências.`,
  )
  if (
    type === 'TRANSFER' &&
    destinationSourceId !== undefined &&
    destinationSourceId === sourceId
  ) {
    invalid(
      `${label}: 'destinationSourceId' deve ser diferente da fonte de origem.`,
    )
  }

  const incomeCategoryId = expectOptionalReference(
    item.incomeCategoryId,
    label,
    'incomeCategoryId',
    type === 'INCOME',
    undefined,
    `'incomeCategoryId' só é válido em Movimentações do tipo INCOME.`,
  )

  const envelopeId = expectOptionalReference(
    item.envelopeId,
    label,
    'envelopeId',
    type === 'EXPENSE',
    undefined,
    `'envelopeId' só é válido em Movimentações do tipo EXPENSE.`,
  )

  return {
    id: expectText(item.id, label, 'id'),
    date: validateIsoDate(expectText(item.date, label, 'date'), 'Data'),
    description: expectText(item.description, label, 'description'),
    type,
    amount: expectPositiveCents(item.amount, label, 'amount'),
    sourceId,
    destinationSourceId,
    incomeCategoryId,
    envelopeId,
    isArchived: expectBoolean(item.isArchived, label, 'isArchived'),
    createdAt:
      typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
        ? item.createdAt
        : undefined,
  }
}

function expectOptionalReference(
  value: unknown,
  label: string,
  key: string,
  required: boolean,
  requiredMessage: string | undefined,
  forbiddenMessage: string,
): string | undefined {
  if (value === undefined || value === null) {
    if (required && requiredMessage !== undefined) {
      invalid(`${label}: ${requiredMessage}`)
    }
    return undefined
  }
  if (!required) {
    invalid(`${label}: ${forbiddenMessage}`)
  }
  return expectText(value, label, key)
}

function parseArray(
  value: unknown,
  label: string,
): readonly unknown[] {
  if (!Array.isArray(value)) {
    invalid(`'${label}' deve ser um array.`)
  }
  return value
}

function checkUniqueIds(items: readonly { id: string }[], key: string): void {
  const seen = new Set<string>()
  for (const item of items) {
    if (seen.has(item.id)) {
      invalid(`id duplicado '${item.id}' em '${key}'.`)
    }
    seen.add(item.id)
  }
}

/**
 * Strict backup-file reader (Q4/#10): the JSON must be an object with a
 * known schemaVersion, exactly the documented fields and domain-valid
 * values; references must resolve inside the backup itself. Returns only
 * the data — file metadata (schemaVersion/exportedAt) stays behind.
 */
export function parseBackupJson(text: string): BackupData {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    invalid('o conteúdo não é um JSON válido.')
  }

  const root = expectObject(parsed, 'O conteúdo')
  for (const key of Object.keys(root)) {
    if (!ROOT_KEYS.includes(key as (typeof ROOT_KEYS)[number])) {
      invalid(`campo desconhecido '${key}'.`)
    }
  }

  const version = root.schemaVersion
  if (typeof version !== 'number' || !Number.isSafeInteger(version)) {
    invalid("'schemaVersion' deve ser o número 1.")
  }
  if (version > BACKUP_SCHEMA_VERSION) {
    invalid(
      `'schemaVersion' ${version} não é suportado (versão conhecida: ${BACKUP_SCHEMA_VERSION}).`,
    )
  }
  if (version !== BACKUP_SCHEMA_VERSION) {
    invalid("'schemaVersion' deve ser o número 1.")
  }

  const exportedAt = root.exportedAt
  if (exportedAt !== undefined && typeof exportedAt !== 'string') {
    invalid("'exportedAt' deve ser texto.")
  }

  const balanceSources = parseArray(root.balanceSources, 'balanceSources').map(
    (raw, index) => parseBalanceSource(raw, index),
  )
  const incomeCategories = parseArray(
    root.incomeCategories,
    'incomeCategories',
  ).map((raw, index) =>
    parsePlannedItem<IncomeCategory>(
      raw,
      `Receita na posição ${index}`,
    ),
  )
  const expenseEnvelopes = parseArray(
    root.expenseEnvelopes,
    'expenseEnvelopes',
  ).map((raw, index) =>
    parsePlannedItem<ExpenseEnvelope>(
      raw,
      `Envelope na posição ${index}`,
    ),
  )
  const transactions = parseArray(root.transactions, 'transactions').map(
    (raw, index) => parseTransaction(raw, index),
  )

  checkUniqueIds(balanceSources, 'balanceSources')
  checkUniqueIds(incomeCategories, 'incomeCategories')
  checkUniqueIds(expenseEnvelopes, 'expenseEnvelopes')
  checkUniqueIds(transactions, 'transactions')

  const sourceIds = new Set(balanceSources.map((source) => source.id))
  const categoryIds = new Set(incomeCategories.map((category) => category.id))
  const envelopeIds = new Set(expenseEnvelopes.map((envelope) => envelope.id))

  transactions.forEach((transaction, index) => {
    const label = `Movimentação na posição ${index}`
    if (!sourceIds.has(transaction.sourceId)) {
      invalid(
        `${label}: 'sourceId' referencia uma Fonte de Saldo inexistente.`,
      )
    }
    if (
      transaction.destinationSourceId !== undefined &&
      !sourceIds.has(transaction.destinationSourceId)
    ) {
      invalid(
        `${label}: 'destinationSourceId' referencia uma Fonte de Saldo inexistente.`,
      )
    }
    if (
      transaction.incomeCategoryId !== undefined &&
      !categoryIds.has(transaction.incomeCategoryId)
    ) {
      invalid(
        `${label}: 'incomeCategoryId' referencia uma Receita inexistente.`,
      )
    }
    if (
      transaction.envelopeId !== undefined &&
      !envelopeIds.has(transaction.envelopeId)
    ) {
      invalid(`${label}: 'envelopeId' referencia um Envelope inexistente.`)
    }
  })

  return { balanceSources, incomeCategories, expenseEnvelopes, transactions }
}
