/** Index after moving `delta` steps through `count` images, wrapping at both ends. */
export function stepIndex(current: number | null, count: number, delta: 1 | -1): number | null {
  if (current === null || count <= 0) return null;
  return (((current + delta) % count) + count) % count;
}

interface KeyLike {
  key: string;
  target: { tagName?: string; isContentEditable?: boolean } | null;
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
}

const TYPING_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

/** Maps a key press to a navigation step, or null when it should be ignored. */
export function keyToStep(e: KeyLike): 1 | -1 | null {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return null;
  if (e.target && (TYPING_TAGS.has(e.target.tagName ?? "") || e.target.isContentEditable)) {
    return null;
  }
  if (e.key === "ArrowRight") return 1;
  if (e.key === "ArrowLeft") return -1;
  return null;
}

export type ShortcutCommand = "open" | "export" | "exportAll";

/**
 * Maps Ctrl (or Cmd on macOS) shortcuts to commands: O opens a folder, E exports the current image,
 * Shift+E exports all. They work while typing in a field, since they need a modifier key.
 */
export function keyToCommand(e: KeyLike): ShortcutCommand | null {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return null;
  const key = e.key.toLowerCase();
  if (key === "o" && !e.shiftKey) return "open";
  if (key === "e") return e.shiftKey ? "exportAll" : "export";
  return null;
}
