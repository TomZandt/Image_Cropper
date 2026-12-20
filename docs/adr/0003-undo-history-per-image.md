# 0003. Undo and redo are per image, capped at 100 steps

Status: accepted

## Decision
Each image has its own history of crop-data snapshots (`src/lib/history.ts`), recorded by the store actions that change crops. Ctrl/Cmd+Z undoes, Ctrl+Shift+Z or Ctrl+Y redoes. History is cleared when a new folder opens and is not saved to disk.

## Why
Cropping is trial and error, so users need a cheap way back. Per-image history stops one image's undo from touching another.

## Open question
On macOS the native Edit menu may intercept Cmd+Z. Not verified, as no Mac was available.
