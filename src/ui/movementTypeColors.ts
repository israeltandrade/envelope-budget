import type { FinancialTransaction } from '../domain/balance-source'

/**
 * Returns background and label color classes for a movement type.
 * - INCOME (Entrada): emerald green (positive, realization)
 * - EXPENSE (Saída): rose/pink (negative, spending)
 * - TRANSFER: neutral (no semantic impact)
 */
export function movementTypeClasses(type: FinancialTransaction['type']) {
  if (type === 'INCOME') {
    return {
      rowBg: 'bg-emerald-50/60',
      pinnedBg: 'bg-emerald-50',
      label: 'text-emerald-700',
    }
  }
  if (type === 'EXPENSE') {
    return {
      rowBg: 'bg-rose-50/60',
      pinnedBg: 'bg-rose-50',
      label: 'text-rose-700',
    }
  }
  return {
    rowBg: 'bg-slate-100/60',
    pinnedBg: 'bg-slate-50',
    label: 'text-slate-600',
  }
}

/** Re-export the type for tests and callers. */
export type MovementType = FinancialTransaction['type']
