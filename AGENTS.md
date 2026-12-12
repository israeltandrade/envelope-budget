## Agent skills

### Issue tracker

Issues and specs for this repo live as GitHub issues, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Five canonical triage roles mapped to GitHub labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one root `GLOSSARY.md` plus `docs/adr/`. See `docs/agents/domain.md`.

### Coding standards

`CODING_STANDARDS.md` at the repo root: judgement rules for the Standards axis of `/code-review` (mechanical rules live in checks, not there). Read it during a standards review, or when answering a coding question no check settles.

### Spec

`especificacao-app.md` at the repo root is the product & engineering spec (data model, calculation rules, screen flows) features implement against; `especificacao-planilha.md` is the spreadsheet spec it derives from. Read the section you are implementing before coding, and amend the app spec in the same PR when behavior changes.

### Process

- **Spec-check before commit**: before finishing a feature, re-read the originating issue's acceptance criteria and run a spec-axis review (`/code-review`) against the fixed point — catches missed requirements that the happy path skips.
- **PR bodies**: open PRs with `gh pr create --body-file <md>` for rich text (tables, file trees). An inline `--body "..."` with backticks/box-drawing chars gets mangled by shell escaping.
