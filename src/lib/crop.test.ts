import test from "node:test";
import assert from "node:assert/strict";
import { viewToSource, sourceToView, clampToBounds, applyAspect, aspectRatio, ASPECT_PRESETS, fitToContainer, fullCrop } from "./crop.ts";

const sizes = [
  { view: { width: 200, height: 133 }, source: { width: 6000, height: 4000 } },
  { view: { width: 133, height: 200 }, source: { width: 4000, height: 6000 } }, // portrait
  { view: { width: 800, height: 600 }, source: { width: 800, height: 600 } }, // 1:1 scale
  { view: { width: 1600, height: 1200 }, source: { width: 800, height: 600 } }, // display-scale up (HiDPI)
];

test("source -> view -> source is exact at every size", () => {
  for (const { view, source } of sizes) {
    const crop = { x: 17, y: 33, width: Math.floor(source.width / 3), height: Math.floor(source.height / 2) };
    assert.deepEqual(viewToSource(sourceToView(crop, view, source), view, source), crop);
  }
});

test("view -> source -> view lands within half a source pixel of the original", () => {
  for (const { view, source } of sizes) {
    const rect = { x: 10.3, y: 7.7, width: 50.2, height: 40.9 };
    const back = sourceToView(viewToSource(rect, view, source), view, source);
    const tol = 0.5 * (view.width / source.width) + 1e-9;
    for (const k of ["x", "y"] as const) assert.ok(Math.abs(back[k] - rect[k]) <= tol, k);
    assert.ok(Math.abs(back.x + back.width - (rect.x + rect.width)) <= tol);
    assert.ok(Math.abs(back.y + back.height - (rect.y + rect.height)) <= tol);
  }
});

test("rounding rule: edges round to nearest source pixel, size is edge difference", () => {
  const out = viewToSource({ x: 1.2, y: 0, width: 1.2, height: 10 }, { width: 10, height: 10 }, { width: 100, height: 100 });
  // left 12, right 24
  assert.deepEqual(out, { x: 12, y: 0, width: 12, height: 100 });
});

test("results are integers inside the source bounds", () => {
  const out = viewToSource({ x: -5, y: -5, width: 500, height: 500 }, { width: 200, height: 133 }, { width: 6000, height: 4000 });
  assert.deepEqual(out, { x: 0, y: 0, width: 6000, height: 4000 });
});

test("clamping shifts a rect back inside and shrinks one that is too big", () => {
  const b = { width: 100, height: 50 };
  assert.deepEqual(clampToBounds({ x: 90, y: -4, width: 20, height: 10 }, b), { x: 80, y: 0, width: 20, height: 10 });
  assert.deepEqual(clampToBounds({ x: 10, y: 10, width: 300, height: 300 }, b), { x: 0, y: 0, width: 100, height: 50 });
});

test("aspect lock keeps the width and shrinks height to the ratio", () => {
  const r = applyAspect({ x: 0, y: 0, width: 160, height: 160 }, 16 / 9, { width: 1000, height: 1000 });
  assert.deepEqual(r, { x: 0, y: 0, width: 160, height: 90 });
});

test("aspect lock fits inside bounds when the rect touches an edge", () => {
  const r = applyAspect({ x: 900, y: 0, width: 100, height: 100 }, 1 / 2, { width: 1000, height: 1000 });
  assert.equal(r.width / r.height, 0.5);
  assert.ok(r.x + r.width <= 1000 && r.y + r.height <= 1000);
});

test("aspect lock that cannot fit at the width is shrunk to fit the bounds", () => {
  const r = applyAspect({ x: 0, y: 0, width: 100, height: 10 }, 0.5, { width: 100, height: 50 });
  assert.deepEqual(r, { x: 0, y: 0, width: 25, height: 50 });
});

test("fitToContainer scales the image to fit, keeping its aspect, at any container size", () => {
  const src = { width: 6000, height: 4000 };
  assert.deepEqual(fitToContainer(src, { width: 600, height: 600 }), { width: 600, height: 400 });
  assert.deepEqual(fitToContainer(src, { width: 3000, height: 1000 }), { width: 1500, height: 1000 });
  assert.deepEqual(fitToContainer(src, { width: 0, height: 0 }), { width: 0, height: 0 });
});

test("fullCrop is the whole source image in source pixels", () => {
  assert.deepEqual(fullCrop({ width: 6000, height: 4000 }), { x: 0, y: 0, width: 6000, height: 4000 });
});

test("each aspect preset has its ratio and Freeform has none", () => {
  assert.deepEqual(ASPECT_PRESETS, ["Freeform", "1:1", "4:3", "16:9", "9:16"]);
  assert.equal(aspectRatio("1:1"), 1);
  assert.equal(aspectRatio("4:3"), 4 / 3);
  assert.equal(aspectRatio("16:9"), 16 / 9);
  assert.equal(aspectRatio("9:16"), 9 / 16);
  assert.equal(aspectRatio("Freeform"), null);
  assert.equal(aspectRatio("nonsense"), null);
});
