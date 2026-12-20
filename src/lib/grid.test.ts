import test from "node:test";
import assert from "node:assert/strict";
import { guideLines, nextGuide, safeRect, spiralPoints, GUIDES, type GuideKind } from "./grid.ts";

const rect = { x: 10, y: 20, width: 300, height: 150 };

test("off, spiral and safe margin have no straight lines", () => {
  for (const kind of ["off", "spiral", "safe"] as const) assert.deepEqual(guideLines(rect, kind), []);
});

test("rule of thirds: two vertical and two horizontal lines inside the rectangle", () => {
  assert.deepEqual(guideLines(rect, "thirds"), [
    { x1: 110, y1: 20, x2: 110, y2: 170 },
    { x1: 210, y1: 20, x2: 210, y2: 170 },
    { x1: 10, y1: 70, x2: 310, y2: 70 },
    { x1: 10, y1: 120, x2: 310, y2: 120 },
  ]);
});

test("centre cross: one line each way through the middle", () => {
  assert.deepEqual(guideLines(rect, "centre"), [
    { x1: 160, y1: 20, x2: 160, y2: 170 },
    { x1: 10, y1: 95, x2: 310, y2: 95 },
  ]);
});

test("fine grid: square cells, six across the shorter side", () => {
  const lines = guideLines({ x: 0, y: 0, width: 600, height: 300 }, "grid");
  const horizontal = lines.filter((l) => l.y1 === l.y2);
  const vertical = lines.filter((l) => l.x1 === l.x2);
  assert.equal(horizontal.length, 5); // 300 / 6 = 50, so lines at 50..250
  assert.equal(vertical.length, 11); // 600 / 50 = 12 columns
  assert.equal(vertical[0].x1, 50);
});

test("diagonals join opposite corners and follow the rectangle", () => {
  assert.deepEqual(guideLines(rect, "diagonals"), [
    { x1: 10, y1: 20, x2: 310, y2: 170 },
    { x1: 310, y1: 20, x2: 10, y2: 170 },
  ]);
});

test("the safe margin is inset five percent on every side", () => {
  assert.deepEqual(safeRect({ x: 0, y: 0, width: 200, height: 100 }), { x: 10, y: 5, width: 180, height: 90 });
});

test("the guide key cycles through every guide and back to off", () => {
  let kind: GuideKind = GUIDES[0].kind;
  const seen: GuideKind[] = [kind];
  for (let i = 0; i < GUIDES.length; i++) {
    kind = nextGuide(kind);
    seen.push(kind);
  }
  assert.equal(seen[seen.length - 1], "off");
  assert.equal(new Set(seen).size, GUIDES.length);
});

test("the golden spiral stays inside the rectangle, and flipping mirrors it", () => {
  const box = { x: 0, y: 0, width: 1000, height: 618 };
  const p = spiralPoints(box, 0);
  for (let i = 0; i < p.length; i += 2) {
    assert.ok(p[i] >= -0.01 && p[i] <= 1000.01, `x ${p[i]}`);
    assert.ok(p[i + 1] >= -0.01 && p[i + 1] <= 618.01, `y ${p[i + 1]}`);
  }
  const mirrored = spiralPoints(box, 1);
  assert.ok(Math.abs(mirrored[0] - (1000 - p[0])) < 0.001);
  assert.ok(Math.abs(mirrored[1] - p[1]) < 0.001);
  const upside = spiralPoints(box, 2);
  assert.ok(Math.abs(upside[1] - (618 - p[1])) < 0.001);
});
