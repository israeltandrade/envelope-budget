import { ValidationError } from './errors'

export function normalizeName(name: string): string {
  return name.trim()
}

export function sameName(a: string, b: string): boolean {
  return a.localeCompare(b, 'pt-BR', { sensitivity: 'accent' }) === 0
}

export function validateCents(value: number, label: string): void {
  if (!Number.isSafeInteger(value)) {
    throw new ValidationError(`${label} deve ser um valor inteiro em centavos.`)
  }
  if (value < 0) {
    throw new ValidationError(`${label} não pode ser negativo.`)
  }
}

/** Movimentações always carry a strictly positive amount (ADR-0006). */
export function validatePositiveCents(value: number, label: string): void {
  validateCents(value, label)
  if (value === 0) {
    throw new ValidationError(`${label} deve ser maior que zero.`)
  }
}

export function validateRequiredText(value: string, label: string): string {
  const text = value.trim()
  if (text === '') {
    throw new ValidationError(`${label} é obrigatória.`)
  }
  return text
}

/** Dates are stored as `YYYY-MM-DD` so they sort and compare lexically. */
export function validateIsoDate(value: string, label: string): string {
  const text = value.trim()
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  if (match === null) {
    throw new ValidationError(`${label} deve estar no formato AAAA-MM-DD.`)
  }

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day)

  const isRealDate =
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day

  if (!isRealDate) {
    throw new ValidationError(`${label} inválida.`)
  }

  return text
}
