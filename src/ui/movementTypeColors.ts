import type { FinancialTransaction } from '../domain/balance-source'

/**
 * Returns background and label color classes for a movement type.
 * - INCOME (Entrada): emerald green (positive, realization)
 * - EXPENSE (Saída): rose/pink (negative, spending)
 * - TRANSFER: neutral (no semantic impact)
 *
 * Dark theme keeps the semantic code with translucent tints and luminous text
 * (tokens: #34D399 emerald, #FB7185 rose, #38BDF8 sky) so contrast holds on
 * the dark surfaces without touching the light classes.
 */
export function movementTypeClasses(type: FinancialTransaction['type']) {
  if (type === 'INCOME') {
    return {
      rowBg: 'bg-emerald-50/60 dark:bg-[#34D399]/10',
      pinnedBg: 'bg-emerald-50 dark:bg-[#111827]',
      label: 'text-emerald-700 dark:text-[#34D399]',
    }
  }
  if (type === 'EXPENSE') {
    return {
      rowBg: 'bg-rose-50/60 dark:bg-[#FB7185]/10',
      pinnedBg: 'bg-rose-50 dark:bg-[#111827]',
      label: 'text-rose-700 dark:text-[#FB7185]',
    }
  }
  return {
    rowBg: 'bg-slate-100/60 dark:bg-[#38BDF8]/10',
    pinnedBg: 'bg-slate-50 dark:bg-[#111827]',
    label: 'text-slate-600 dark:text-[#38BDF8]',
  }
}

/** Re-export the type for tests and callers. */
export type MovementType = FinancialTransaction['type']
