# Permanent deletion is an explicit second step with cascade

**Arquivamento** remains the default removal path: it preserves linked **Movimentações** and keeps history. A user may still need to remove obsolete or mistaken data for good, so **Exclusão permanente** is allowed only for an already archived item, never directly from an active list. Before deleting, the app must show the full cascade — which Movimentações will disappear and the total amount affected — and only then accept an irreversible confirmation.

Cascade rules:

- A **Movimentação** deletes only itself.
- A **Fonte de Saldo** deletes every Movimentação where it is origin or destination, including **Transferências** to other Fontes (so the other side of the transfer also disappears).
- An **Envelope** deletes every **Saída** linked to it.
- A **Receita** deletes every **Entrada** linked to it.
- Target and cascaded Movimentações are deleted atomically.

**Considered Options**: hard delete from any list (rejected: too easy to lose active data); keep archive-only and never delete (rejected: obsolete data would accumulate forever); block deletion while any linked Movimentação exists (rejected: forces row-by-row cleanup and defeats the purpose of the cascade). We deliberately amended the earlier spec rule that forbade physical deletion of items with linked transactions.

**Consequences**: the archive is now a quarantine area with a deliberate second step; `PurgeRepository` owns the atomic adapter delete; the confirmation dialog is mandatory; backups reflect deletions; the archived-only guard lives in `DeletionService`.
