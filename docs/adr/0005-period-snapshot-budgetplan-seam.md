# Current-period snapshot now, with a BudgetPlan seam for monthly periods later

The MVP shows a single snapshot of the current **Período** (like the original spreadsheet): you edit planned amounts for the current month, with no history or month navigation. To add monthly periods later without a rewrite, the plan is isolated behind a conceptual `BudgetPlan` seam (`period × target × amount`), and every **Movimentação** already carries a `date` from which a period is derivable.

**Consequences**: past planned amounts are not historical in the MVP; only future periods will accumulate plan history.
