// Composition grid geometry, in whatever space the rectangle is given (view space when drawing).
export interface Rect { x: number; y: number; width: number; height: number }
export interface Line { x1: number; y1: number; x2: number; y2: number }
export interface GridOptions { thirds: boolean; golden: boolean }

const PHI = (1 + Math.sqrt(5)) / 2;
const THIRDS = [1 / 3, 2 / 3];
const GOLDEN = [1 / PHI ** 2, 1 / PHI];

function linesAt(rect: Rect, fractions: number[]): Line[] {
  const { x, y, width, height } = rect;
  return [
    ...fractions.map((f) => ({ x1: x + width * f, y1: y, x2: x + width * f, y2: y + height })),
    ...fractions.map((f) => ({ x1: x, y1: y + height * f, x2: x + width, y2: y + height * f })),
  ];
}

export function gridLines(rect: Rect, options: GridOptions): Line[] {
  return [
    ...(options.thirds ? linesAt(rect, THIRDS) : []),
    ...(options.golden ? linesAt(rect, GOLDEN) : []),
  ];
}
