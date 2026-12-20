// Undo and redo for one image's crop data: a list of earlier states and a list of undone ones.
export interface History<T> {
  past: T[];
  future: T[];
}

export const MAX_HISTORY = 100;

export function emptyHistory<T>(): History<T> {
  return { past: [], future: [] };
}

/** Remember `before` as the state to return to. Anything that was undone is forgotten. */
export function record<T>(history: History<T>, before: T): History<T> {
  return { past: [...history.past, before].slice(-MAX_HISTORY), future: [] };
}

/** Step back from `present`. Returns the state to show, or null when there is nothing to undo. */
export function undo<T>(history: History<T>, present: T): { history: History<T>; value: T } | null {
  const value = history.past[history.past.length - 1];
  if (value === undefined) return null;
  return { value, history: { past: history.past.slice(0, -1), future: [present, ...history.future] } };
}

/** Step forward from `present`. Returns the state to show, or null when there is nothing to redo. */
export function redo<T>(history: History<T>, present: T): { history: History<T>; value: T } | null {
  const [value, ...future] = history.future;
  if (value === undefined) return null;
  return { value, history: { past: [...history.past, present], future } };
}
