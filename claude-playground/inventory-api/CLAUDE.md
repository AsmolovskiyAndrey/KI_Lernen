# inventory-api

## Agent skills

### Issue tracker

Issues are local markdown files under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

Archived features: a feature whose `spec.md` has `Status: archived` is closed. Read its spec and tickets only when the user asks for them; take facts from the code, `GLOSSARY.md` and `docs/adr/` instead.

### Triage labels

Default five roles (needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix), recorded as a `Status:` line. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the project root. See `docs/agents/domain.md`.

## Ticket workflow

- After you implement a ticket, the ticket waits for the user's review. Do not mark it done yet.
- Mark a ticket done only when the user says the review passed.
- Then do these steps in this order:
  1. Commit all uncommitted changes of the ticket.
  2. Markdown ticket: set `Status: done` in the ticket file, commit this change, then push the commits.
  3. GitHub issue: push the commits first, then close the issue.
- Write commit messages in English, in Conventional Commits format.
- In every commit of a ticket, name the ticket:
  - Markdown ticket: its number and slug, for example `01-register`.
  - GitHub issue: the issue number, for example `#12`.
