# Transaction semantics: positive amount + type, not signed values

Although the source spreadsheet stored signed values (`valor_realizado` with sign), the app stores every **Movimentação** with a strictly positive `amount` plus a semantic `type` (`INCOME` / `EXPENSE` / `TRANSFER`), and the engine infers the accounting sign. Where the two source specs diverge, the app spec is canonical; the spreadsheet remains the source of truth for business rules and formulas the app spec leaves implicit.

**Consequences**: users never type a minus sign; a **Transferência** is a single transaction with a source and a destination; income/expense categories are mutually exclusive per transaction.
