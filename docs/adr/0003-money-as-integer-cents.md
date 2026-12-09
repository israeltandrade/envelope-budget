# Money stored as integer cents

Monetary values are stored and computed as integers in the smallest currency unit (cents), then formatted to BRL only at the UI edge. This avoids the floating-point rounding errors that would corrupt balances and budgets over time. Percentages and allocation targets are stored as exact fractions in `[0, 1]`.

**Considered Options**: floating-point numbers (rejected: rounding errors); `decimal.js` strings (viable, but integer cents are simpler and exact for a fixed two-decimal currency).
