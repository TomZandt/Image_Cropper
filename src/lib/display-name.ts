/**
 * Shorten a file name from the middle, so the start and the end (usually the part that differs, and
 * the extension) both stay visible. Names that fit in `max` characters are returned unchanged.
 */
export function middleEllipsis(name: string, max: number): string {
  if (max < 5 || name.length <= max) return name;
  const keep = max - 1; // one character for the ellipsis
  const tail = Math.ceil(keep * 0.6);
  return `${name.slice(0, keep - tail)}\u2026${name.slice(name.length - tail)}`;
}
