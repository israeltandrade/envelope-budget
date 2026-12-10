# Coding Standards

Judgement-call rules enforced on the Standards axis of `/code-review`.
If a rule is a fixed syntactic pattern (banned literal, import shape,
file location), build the deterministic check instead of writing it down
here; this file is reserved for things no check can substitute.

## Test expectations

- **Derive currency strings in test expectations.** UI test assertions on
  BRL amounts compute the expected string with `formatBRL(cents)`
  (`src/domain/money.ts`) instead of hand-computed "R$ …" literals — hand
  math drifts (an off-by-100 literal was caught by the suite during #9).
  Existing test files predate this rule; new or modified test files
  follow it.
