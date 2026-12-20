# Contributing

## Commits: Conventional Commits

Format: `type(optional scope): summary`, imperative, lower-case, no full stop.

| Type | Use for | Version bump |
|------|---------|--------------|
| `feat` | a new user-visible capability | minor |
| `fix` | a bug fix | patch |
| `perf` | a speed or memory improvement | patch |
| `refactor`, `docs`, `test`, `build`, `ci`, `chore`, `style` | no user-visible change | none |

Breaking change: `feat!: ...` or a `BREAKING CHANGE:` footer (major; while the
version is 0.x it bumps minor).

Scopes in use: `app`, `canvas`, `crop`, `editor`, `export`, `jobs`, `scan`, `sidecar`, `tauri`, `ui`, `versions`, `ci`.

Merge PRs by **squash**, with the PR title as the commit message. CI lints the
title.

## Versions: Semantic Versioning

`MAJOR.MINOR.PATCH`. Nobody edits version numbers by hand: release-please
reads the commits on `main`, opens a "release PR" with the bump and
`CHANGELOG.md`, and merging it tags `vX.Y.Z`, publishes the GitHub release and
attaches Linux, macOS and Windows installers (`.github/workflows/release.yml`).
`package.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock` and
`src-tauri/tauri.conf.json` are kept in step by that PR.

## Multi-OS rules

The app ships on Linux, macOS and Windows, and CI builds all three. So:

- Build paths in Rust with `Path::join` or in JS with `@tauri-apps/api/path`;
  never concatenate with `/` or `\`.
- Treat anything user-typed (version names, file names) as untrusted: sanitise
  it before it becomes a file or folder name (Windows forbids `: * ? " < > |`
  and names like `CON`; `..` escapes the folder everywhere).
- Assume case-insensitive file systems (macOS, Windows): two names differing
  only by case are the same file.
- Never sort or depend on `read_dir` order; sort explicitly (the folder scan sorts naturally).
- File names are not always UTF-8; pass paths across the frontend boundary with `path_codec`.
- Tauri commands that do real work or open dialogs must be `async`; a plain
  `fn` runs on the main thread and freezes or deadlocks the window.
- Commit `Cargo.lock` and `package-lock.json`; CI uses `npm ci` and `--locked`.

## Toolchain and dependencies

- Everything builds locally in the repo (`node_modules/`, `src-tauri/target/`); no global installs
  beyond Node and Rust. [.nvmrc](.nvmrc) names the Node version CI uses and
  [rust-toolchain.toml](rust-toolchain.toml) names the Rust one, so your machine matches CI.
- The lockfiles are the version pin. Keep `package.json` and `Cargo.toml` on normal ranges
  (no exact pins) and install with `npm ci`; Dependabot opens weekly update PRs.
- `.gitattributes` keeps LF line endings on Windows, and `.editorconfig` sets indent and encoding.
  Do not change line endings by hand.

## Before you push

```bash
npm run build                          # typecheck + frontend build
npm test                               # TypeScript tests
cd src-tauri && cargo test --locked && cargo clippy --locked -- -D warnings
```
