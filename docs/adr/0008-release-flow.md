# 0008. Development on main, releases through release-please

Status: accepted

## Decision
Everyone, people and agents, works on branches and squash-merges pull requests into `main` (merge and rebase merges are off; branches delete on merge). Merging to `main` never releases. To try a build, run it locally or run the manual **Test build** workflow on any branch, tag or commit; it attaches unsigned installers to the run for 14 days.

release-please keeps one open release pull request, with the next version worked out from Conventional Commits. Merging it is the "ready to release" step: it tags, creates the GitHub release and the workflow attaches Linux, macOS (arm64 and x64) and Windows installers. Version numbers are never edited by hand.

## Why
It gives a deliberate release gate without manual tagging or changelog writing. The repo setting "Allow GitHub Actions to create and approve pull requests" must stay on for release-please to open its pull request.

## Branch protection
`main` requires three CI checks (lint, docs, ubuntu-latest). macOS and Windows are tested by the release workflow instead, so a slow or stuck macOS runner does not block merging to pass before a pull request merges, and blocks force pushes and deletion. No approvals are required, and repository admins can override. Released versions were found to need this when a pull request was merged while its checks were failing.

The release pull request is opened by GitHub Actions, and pull requests opened that way do not start CI, so its checks never run. An admin merges it with `gh pr merge --admin` or the "merge without waiting" option on GitHub.

## Not done
Installers are unsigned (see `docs/INSTALL.md`).
