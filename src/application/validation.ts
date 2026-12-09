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
