## Agent skills

### Issue tracker

Issues live in GitHub Issues (TomZandt/Image_Cropper), via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Workflow

This repo follows the mattpocock / aihero.dev workflow. Specs and tickets live in GitHub Issues (see `docs/agents/issue-tracker.md`).

- **Spec** (`/to-spec`): one issue per feature or problem area. Title starts `Spec: `. Written from the user's perspective, no file paths or code snippets, uses `GLOSSARY.md` terms. Labelled `ready-for-agent` plus `bug` or `enhancement`.
- **Ticket** (`/to-tickets`): one tracer-bullet vertical slice of a spec. Title starts `Ticket: `. A sub-issue of its spec, with GitHub's native "blocked by" links, labelled `ready-for-agent` (or `ready-for-human` for work only a person can do). Always show the proposed breakdown (title, blocked by, what it delivers) and get approval before publishing.
- **Test seams** (agreed): test only at the seams listed in `CONTRIBUTING.md` and prefer them over adding new ones.
- **Docs:** each fact has one owning document (map in `CONTRIBUTING.md`). A change in behaviour updates the owning document in the same PR; run `npm run check:docs`.
- **Commits and PRs:** Conventional Commits; squash-merge with the PR title as the commit (CI lints it). Versions are SemVer and automatic via release-please, so never edit version numbers by hand. See `CONTRIBUTING.md`.
- **Merging:** queue it with `gh pr merge --auto --squash` once the PR is ready. Never merge the "chore(main): release" PR (branch `release-please--...`); that is the owner's release button, and never approve its "release" deployment.
- **Parallel agents:** work in your own worktree and branch, never touch another agent's, and run `npm run tidy` after merging. See "Several agents at once" in `CONTRIBUTING.md`.
- **Multi-OS:** every change must work on Linux, macOS and Windows; follow the rules in `CONTRIBUTING.md` (safe paths and names, case-insensitive file systems, async commands, committed lockfiles).
- Reference the ticket in the commit or PR (`Closes #n`).
