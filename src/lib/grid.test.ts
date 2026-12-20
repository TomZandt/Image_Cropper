import test from "node:test";
import assert from "node:assert/strict";
import { gridLines } from "./grid.ts";

const rect = { x: 10, y: 20, width: 300, height: 150 };

test("no overlays enabled gives no lines", () => {
  assert.deepEqual(gridLines(rect, { thirds: false, golden: false }), []);
});

test("rule of thirds: two vertical and two horizontal lines inside the rectangle", () => {
  const lines = gridLines(rect, { thirds: true, golden: false });
  assert.deepEqual(lines, [
    { x1: 110, y1: 20, x2: 110, y2: 170 },
    { x1: 210, y1: 20, x2: 210, y2: 170 },
    { x1: 10, y1: 70, x2: 310, y2: 70 },
    { x1: 10, y1: 120, x2: 310, y2: 120 },
  ]);
});

test("golden ratio: lines at 0.382 and 0.618 of each side", () => {
  const lines = gridLines({ x: 0, y: 0, width: 1000, height: 1000 }, { thirds: false, golden: true });
  const xs = lines.filter((l) => l.x1 === l.x2).map((l) => l.x1);
  const ys = lines.filter((l) => l.y1 === l.y2).map((l) => l.y1);
  for (const [got, want] of [[xs[0], 381.966], [xs[1], 618.034], [ys[0], 381.966], [ys[1], 618.034]]) {
    assert.ok(Math.abs(got - want) < 0.001);
  }
  assert.equal(lines.length, 4);
});

test("both overlays together give both sets, and lines follow a moved/resized rectangle", () => {
  assert.equal(gridLines(rect, { thirds: true, golden: true }).length, 8);
  const moved = gridLines({ x: 0, y: 0, width: 90, height: 90 }, { thirds: true, golden: false });
  assert.equal(moved[0].x1, 30);
  assert.equal(moved[2].y1, 30);
});
