# Coding Standards

Judgement-call rules enforced on the Standards axis of `/code-review`.
If a rule is a fixed syntactic pattern (banned literal, import shape,
file location), build the deterministic check instead of writing it down
here; this file is reserved for things no check can substitute.

## Test expectations

- **Derive currency strings in test expectations.** UI test assertions on
  BRL amounts compute the expected string from `formatBRL(cents)`
  (`src/domain/money.ts`) instead of hand-computed "R$ …" literals — hand
  math drifts (an off-by-100 literal was caught by the suite during #9).
  `formatBRL` outputs a non-breaking space after "R$", and `getByText`
  matches against whitespace-normalized DOM text, so wrap it in the
  test-file `brl(cents)` helper, which normalizes that space. A
  deterministic check (`npm run check:brl`, CI step **BRL literal check**)
  bans raw numeric BRL literals in test files.
