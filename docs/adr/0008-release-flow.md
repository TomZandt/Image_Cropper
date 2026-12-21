# 0008. Development on main, releases through release-please

Status: accepted

## Decision
Everyone, people and agents, works on branches and squash-merges pull requests into `main` (merge and rebase merges are off; branches delete on merge). Merging to `main` never releases. To try a build, run it locally or run the manual **Test build** workflow on any branch, tag or commit; it attaches unsigned installers to the run for 14 days.

release-please keeps one open release pull request, with the next version worked out from Conventional Commits. Merging it is the "ready to release" step: it tags, creates the GitHub release and the workflow attaches Linux, macOS (arm64 and x64) and Windows installers. Version numbers are never edited by hand.

## Why
It gives a deliberate release gate without manual tagging or changelog writing. The repo setting "Allow GitHub Actions to create and approve pull requests" must stay on for release-please to open its pull request.

## Branch protection
`main` requires three CI checks (lint, docs, ubuntu-latest) to pass before a pull request merges, and blocks force pushes and deletion. No approvals are required. macOS and Windows are tested by the release workflow instead, so a slow or stuck macOS runner does not block merging. Released versions were found to need this when a pull request was merged while its checks were failing.

## The release gate
Merging the release pull request tags the version and creates a **draft** release; nothing is public yet. The workflow then tests the tagged code (typecheck, frontend tests, clippy, and the Rust tests on all three systems) and builds every installer, stopping at the first failure. Only when all of that passes does the `publish` job run, and it waits for the owner's approval through the `release` environment in GitHub (Actions, the run, Review deployments). Approving publishes the draft. A failed build or test leaves only an unpublished draft that users never see.

The release pull request is opened with the `RELEASE_PLEASE_TOKEN` secret (a fine-grained personal access token) instead of the built-in token, because pull requests and pushes made with the built-in token never start CI. With it, the three required checks run on the release pull request like any other, so it merges normally and nobody needs admin override. The token expires; renew it before then (run `tools/release-token-wizard.sh`, it walks through it) or the release pull request goes back to having no checks.

## Not done
Installers are unsigned (see `docs/INSTALL.md`).
