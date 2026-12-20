// Crop data that changed without the user doing anything (a new image getting its full-picture crop).
// Auto-save skips these, so merely looking at a photo never writes a file beside it.
const quiet = new WeakSet<object>();

export function markQuiet<T extends object>(data: T): T {
  quiet.add(data);
  return data;
}

export function isQuiet(data: object): boolean {
  return quiet.has(data);
}
