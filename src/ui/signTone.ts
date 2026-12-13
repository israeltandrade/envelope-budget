import type { Cents } from '../domain/money'

/**
 * 3-state sign tone: positive is green, negative is red, zero is neutral.
 * Used for: totalCurrentBalance, totalFolga, plannedBalance, balance,
 * remaining, distance — any signed integer whose sign is the signal.
 */
export function signToneClass(value: Cents): string {
  if (value < 0) {
    return 'text-rose-600'
  }
  if (value > 0) {
    return 'text-emerald-600'
  }
  return 'text-slate-600'
}

/**
 * 2-state deficit tone: negative is deficit (red), zero or positive is OK (green).
 * Used for: Folga vs. Saldo Mínimo, distance to minimum — anything where
 * zero means "no deficit" and should read green.
 */
export function deficitToneClass(value: Cents): string {
  return value < 0 ? 'text-rose-600' : 'text-emerald-600'
}

/**
 * 2-state over-threshold tone: realized above planned is emphasized (rose bold),
 * otherwise neutral.
 * Used for: Entradas total card (totalRealized vs totalPlanned),
 * and any comparison where crossing the threshold is the signal.
 */
export function overThresholdClass(realized: Cents, planned: Cents): string {
  return realized > planned ? 'text-rose-600 font-bold' : 'text-slate-600'
}
