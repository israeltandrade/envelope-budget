# Envelopes track plan vs. actual, they are not money custody

An **Envelope** is a planned spending ceiling compared against actual **Gasto**; money never "lives" in an envelope and there is no funding-allocation step (moving balance from a **Fonte de Saldo** into an envelope). This deviates from classic envelope budgeting, which would custody money per envelope. We keep it this way because it mirrors the original spreadsheet's value: confront the plan with reality and surface where to adapt.

**Considered Options**: full funding model where source balances are allocated into envelopes (rejected for the MVP: more state, more failure modes, and not how the spreadsheet worked).

**Consequences**: an envelope's remaining balance is derived (`planned − spent`), never an authoritative stored amount.
