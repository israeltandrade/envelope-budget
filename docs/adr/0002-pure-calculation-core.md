# Pure calculation core separated from the UI

All business calculations (balances, spending, realized income, occurrences, percentages, totals, allocation deviations) live in a framework-agnostic TypeScript module with no React and no persistence. The UI and storage call into it. We did this so the money logic is deeply testable in isolation, portable (it could back a mobile or CLI client later), and so derived values are always computed from base records rather than stored.

**Consequences**: the core must not import UI or Dexie; adapters feed it data and render its output.
