# Movimentação edit validation rules

**Decision:** When editing a Movimentação, the new Fonte (Saldo, Envelope or Receita) must be valid:
- **Existent** — the item must exist in the repository
- **Not archived** — if the item is archived and its id differs from the persisted one, the edit is rejected

**Exception:** An archived item is accepted when the id sent matches the persisted id. This rule is symmetric to create, where an archived reference is always rejected regardless of context.

The decision lives in the service layer, comparing ids before rejecting an archived reference.

**Considered Options:**
- Reject all edits that reference archived items (rejected: prevents editing historical movements linked to now-archived items)
- Allow any source, no validation (rejected: breaks the invariant that new references must be active)
- Check archiving state in the UI (rejected: validation belongs in the service; the UI can't be trusted)

**Consequences:**
- An item that was active when the movement was created, but is now archived, can still be edited as long as the reference doesn't change
- Changing to an archived reference fails with a clear error message
- The ADR-0006 rule (positive amounts) is preserved; the new validation is additive
