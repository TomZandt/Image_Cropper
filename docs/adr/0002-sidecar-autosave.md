# 0002. Edits autosave to a sidecar file; viewing writes nothing

Status: accepted

## Decision
Crops and versions save automatically next to the images, with no Save button. Merely opening or looking at an image must not write anything (`src/lib/quiet.ts` marks the automatic fill-the-picture crop as quiet). The header shows Saving, All changes saved or Could not save.

## Why
Users expect cropping to be effortless and never lose work. A tool that rewrites files when you only look at them is untrustworthy, and noisy for synced folders.

## Consequences
Store actions skip no-op changes so they neither add undo steps nor rewrite sidecars. Autosave tracks in-flight writes so the status is truthful.
