import { useState } from 'react'

import { useTransientWarning } from './useTransientWarning'
import type { AmountFeedback } from './AmountField'

/**
 * Owns the transient warning/error mapping for an AmountField.
 * The 5 single-error forms (PlanItemForm, BalanceSourceForm,
 * BalanceSourceEditRow, PlanItemEditRow, MovementEditRow) share
 * exactly this mapping. QuickCreateDialog (no warning) and
 * MovementIntake (errors list) have legitimate shape differences.
 */
export function useAmountFeedback() {
  const [warning, setWarning] = useTransientWarning()
  const [error, setError] = useState<string | null>(null)

  function handleAmountFeedback(feedback: AmountFeedback | null) {
    if (feedback?.kind === 'warning') {
      setWarning(feedback.message)
      setError(null)
    } else if (feedback?.kind === 'error') {
      setWarning(null)
      setError(feedback.message)
    } else {
      setWarning(null)
      setError(null)
    }
  }

  return { warning, error, handleAmountFeedback, setWarning, setError }
}
