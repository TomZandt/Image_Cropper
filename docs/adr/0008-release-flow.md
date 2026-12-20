# 0008. Development on main, releases through release-please

Status: accepted

## Decision
Everyone, people and agents, works on branches and squash-merges pull requests into `main` (merge and rebase merges are off; branches delete on merge). Merging to `main` never releases. To try a build, run it locally or run the manual **Test build** workflow on any branch, tag or commit; it attaches unsigned installers to the run for 14 days.

release-please keeps one open release pull request, with the next version worked out from Conventional Commits. Merging it is the "ready to release" step: it tags, creates the GitHub release and the workflow attaches Linux, macOS (arm64 and x64) and Windows installers. Version numbers are never edited by hand.

## Why
It gives a deliberate release gate without manual tagging or changelog writing. The repo setting "Allow GitHub Actions to create and approve pull requests" must stay on for release-please to open its pull request.

## Not done
Installers are unsigned (see `docs/INSTALL.md`). `main` has no branch protection yet; considered requiring a PR and the four CI checks.
