# Glossary

**Image** — a JPEG or PNG file in the opened folder. Never modified.

**Folder scan** — listing the images directly inside the opened folder (not recursive): natural, case-insensitive order, the same on every OS. Hidden and `._` files are ignored; image-like files that cannot be used are reported as skipped, with a reason.

**Crop version** — one named crop of an image (aspect ratio, crop rectangle, export settings). An image has one or more. Not "preset", not "variant".

**No crop yet** — an Image that was never opened, so none of its Crop versions has a crop. An image opened but left at the whole picture is not "no crop yet". One rule decides it (`hasNoCropYet` in the Crop module); it is not the same as the image list's "cropped" label, which means a crop that differs from the whole picture.

**Version preset** — a ready-made starting point for a Crop version, named by use (Square, Portrait, Story, Widescreen, Photo, Link card), never by brand. It sets aspect, long edge and quality and produces an ordinary Crop version. See [ADR 0006](docs/adr/0006-guides-and-presets.md).

**Crop** — a rectangle in **source pixels** (the original file's pixel grid). Anything drawn on screen is in **view space** and must be converted before it is stored or exported.

**Crop module** — the pure TypeScript code that converts between view space and source pixels, and handles zoom, pan and aspect locking.

**Sidecar** — the `<full image filename>.crop.json` file next to an image holding its crop versions. It is saved automatically on change and read when the folder is opened. A sidecar that cannot be read is copied to `<sidecar>.bak` before being replaced.

**Export** — writing each crop version of one image out as a cropped, resized file. The **export layout** is either a folder per version (named after it) holding files with the original names, or one folder with the version in each file name. The export panel lists the files before anything is written.

**Export All** — Export for every image in the folder, into one destination folder.

**Long edge** — the target size, in pixels, of the longer side of an exported file.

**Output format** — JPEG or PNG for an exported file; by default the same as the source image.

**Image jobs** — the backend commands that decode, scan or write files. They run on a worker thread, never the main thread, so the window stays responsive.

## How we work

**Agent workspace** — the folder an agent works in: a git worktree under `.claude/worktrees/<name>`, on its own branch, started from fresh `main`. It always lives inside the repo folder, never elsewhere on the machine. Not "checkout", not "clone".

**In-flight branch** — a branch whose work is not on `main` yet. Tidy never deletes it, however old it is.

**Finished branch** — a branch whose work is provably on `main`: its pull request was merged at exactly that commit, or its remote copy is gone and its files equal `main`. Only a finished branch may be cleaned up.

**Tidy** (`npm run tidy`) — bringing the clone back in line with GitHub: fetch and prune, delete Finished branches (local and remote) with their agent workspaces, and fast-forward `main`. It never deletes an In-flight branch, an agent workspace with uncommitted changes or git-ignored notes, or a brand-new branch with no commits yet. Not "prune", not "garbage collect".

**Self-contained repo** — everything an agent makes (workspaces, scratch, screenshots, build output) lives inside the repo folder, so copying or moving that one folder takes it all with it. See "Several agents at once" in `CONTRIBUTING.md`.

**Auto-merge** — an agent queues its pull request with `gh pr merge --auto --squash`, and GitHub merges it once the required checks pass. Never used on the Release PR.

**Release PR** — the open "chore(main): release X.Y.Z" pull request that release-please keeps up to date. Merging it starts the release: it tags the version and creates a **draft** release, then the workflow tests and builds everything. Only the owner merges it.

**Release approval** — the final click that publishes a release. After every test and installer build has passed, the workflow waits on the `release` environment; the owner approves it in GitHub Actions (Review deployments). Until then the release is a draft that users cannot see. Agents never approve it.

