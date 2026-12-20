// Composition guide geometry, in whatever space the rectangle is given (view space when drawing).
export interface Rect { x: number; y: number; width: number; height: number }
export interface Line { x1: number; y1: number; x2: number; y2: number }

/** The guides, in the order the G key cycles through them. */
export const GUIDES = [
  { kind: "off", label: "Off" },
  { kind: "thirds", label: "Rule of thirds" },
  { kind: "centre", label: "Centre cross" },
  { kind: "grid", label: "Fine grid" },
  { kind: "diagonals", label: "Diagonals" },
  { kind: "spiral", label: "Golden spiral" },
  { kind: "safe", label: "Safe margin" },
] as const;

export type GuideKind = (typeof GUIDES)[number]["kind"];

/** The guide after `kind`, wrapping back to Off. */
export function nextGuide(kind: GuideKind): GuideKind {
  const i = GUIDES.findIndex((g) => g.kind === kind);
  return GUIDES[(i + 1) % GUIDES.length].kind;
}

const PHI = (1 + Math.sqrt(5)) / 2;
/** Fine-grid cells are squares; the shorter side holds this many. */
const GRID_CELLS = 6;
/** The safe margin keeps text and logos this far in from every edge. */
export const SAFE_INSET = 0.05;

function linesAt(rect: Rect, fractions: number[]): Line[] {
  const { x, y, width, height } = rect;
  return [
    ...fractions.map((f) => ({ x1: x + width * f, y1: y, x2: x + width * f, y2: y + height })),
    ...fractions.map((f) => ({ x1: x, y1: y + height * f, x2: x + width, y2: y + height * f })),
  ];
}

/** Straight-line guides: thirds, centre cross, fine grid and diagonals. Other kinds give none. */
export function guideLines(rect: Rect, kind: GuideKind): Line[] {
  const { x, y, width, height } = rect;
  switch (kind) {
    case "thirds":
      return linesAt(rect, [1 / 3, 2 / 3]);
    case "centre":
      return linesAt(rect, [1 / 2]);
    case "grid": {
      const step = Math.min(width, height) / GRID_CELLS;
      const lines: Line[] = [];
      for (let dx = step; dx < width - 0.5; dx += step) lines.push({ x1: x + dx, y1: y, x2: x + dx, y2: y + height });
      for (let dy = step; dy < height - 0.5; dy += step) lines.push({ x1: x, y1: y + dy, x2: x + width, y2: y + dy });
      return lines;
    }
    case "diagonals":
      return [
        { x1: x, y1: y, x2: x + width, y2: y + height },
        { x1: x + width, y1: y, x2: x, y2: y + height },
      ];
    default:
      return [];
  }
}

/** The inner rectangle that stays clear of the edges. */
export function safeRect(rect: Rect): Rect {
  const dx = rect.width * SAFE_INSET;
  const dy = rect.height * SAFE_INSET;
  return { x: rect.x + dx, y: rect.y + dy, width: rect.width - 2 * dx, height: rect.height - 2 * dy };
}

/** The four ways the golden spiral can face: mirrored left to right and/or top to bottom. */
export const SPIRAL_FLIPS = 4;

/**
 * The golden spiral as a polyline, stretched to fill `rect`. It is built from quarter circles inside
 * nested golden rectangles, so it narrows towards one corner area; `flip` (0 to 3) mirrors it.
 */
export function spiralPoints(rect: Rect, flip: number): number[] {
  // Work in a golden rectangle PHI wide and 1 tall, then stretch it to the crop.
  let box = { x: 0, y: 0, w: PHI, h: 1 };
  const pts: [number, number][] = [];
  for (let step = 0; step < 9; step++) {
    const { x, y, w, h } = box;
    let s: number;
    let from: [number, number];
    let to: [number, number];
    let centre: [number, number];
    switch (step % 4) {
      case 0: // square on the left
        s = h;
        from = [x, y + h]; to = [x + s, y]; centre = [x + s, y + s];
        box = { x: x + s, y, w: w - s, h };
        break;
      case 1: // square on top
        s = w;
        from = [x, y]; to = [x + w, y + s]; centre = [x, y + s];
        box = { x, y: y + s, w, h: h - s };
        break;
      case 2: // square on the right
        s = h;
        from = [x + w, y]; to = [x + w - s, y + h]; centre = [x + w - s, y];
        box = { x, y, w: w - s, h };
        break;
      default: // square at the bottom
        s = w;
        from = [x + w, y + h]; to = [x, y + h - s]; centre = [x + w, y + h - s];
        box = { x, y, w, h: h - s };
    }
    const a0 = Math.atan2(from[1] - centre[1], from[0] - centre[0]);
    let delta = Math.atan2(to[1] - centre[1], to[0] - centre[0]) - a0;
    while (delta > Math.PI) delta -= 2 * Math.PI;
    while (delta < -Math.PI) delta += 2 * Math.PI;
    for (let i = 0; i <= 12; i++) {
      const a = a0 + (delta * i) / 12;
      pts.push([centre[0] + s * Math.cos(a), centre[1] + s * Math.sin(a)]);
    }
  }
  const flipX = (flip & 1) === 1;
  const flipY = (flip & 2) === 2;
  return pts.flatMap(([px, py]) => {
    const u = flipX ? 1 - px / PHI : px / PHI;
    const v = flipY ? 1 - py : py;
    return [rect.x + u * rect.width, rect.y + v * rect.height];
  });
}
