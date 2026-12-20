import test from "node:test";
import assert from "node:assert/strict";
import { PRESETS, versionFromPreset, uniquePresetName, fitCrop } from "./presets.ts";
import { validateName } from "./version-fields.ts";

const byName = (n: string) => PRESETS.find((p) => p.name === n)!;

test("the presets cover the common shapes", () => {
  assert.deepEqual(byName("Square 1:1"), { name: "Square 1:1", aspect: "1:1", longEdge: 1080, jpegQuality: 90 });
  assert.deepEqual(byName("Widescreen 16:9"), { name: "Widescreen 16:9", aspect: "16:9", longEdge: 1920, jpegQuality: 90 });
  assert.deepEqual(PRESETS.map((p) => p.aspect), ["1:1", "4:5", "9:16", "16:9", "3:2", "40:21"]);
});

test("every preset aspect is a whole-number ratio, so it is stored exactly", () => {
  for (const p of PRESETS) assert.match(p.aspect, /^\d+:\d+$/, p.name);
});

test("every preset name passes the version name validation", () => {
  for (const p of PRESETS) assert.equal(validateName(p.name, []).ok, true, p.name);
});

test("a 1:1 preset gives the largest centred square in a landscape image", () => {
  const v = versionFromPreset(byName("Square 1:1"), { width: 4000, height: 3000 }, "id1", "Square 1:1");
  assert.deepEqual(v.crop, { x: 500, y: 0, width: 3000, height: 3000 });
  assert.equal(v.aspect, "1:1");
  assert.deepEqual(v.export, { longEdge: 1080, jpegQuality: 90 });
  assert.equal(v.id, "id1");
});

test("a 16:9 preset in a portrait image is centred vertically", () => {
  const v = versionFromPreset(byName("Widescreen 16:9"), { width: 900, height: 1600 }, "id2", "Widescreen 16:9");
  assert.deepEqual(v.crop, { x: 0, y: 547, width: 900, height: 506 });
});

test("an unknown image size gives a zero crop rather than NaN", () => {
  const v = versionFromPreset(byName("Square 1:1"), { width: 0, height: 0 }, "i", "n");
  assert.deepEqual(v.crop, { x: 0, y: 0, width: 0, height: 0 });
});

test("a repeated preset gets a numbered, case-insensitively unique name", () => {
  assert.equal(uniquePresetName("Square 1:1", []), "Square 1:1");
  assert.equal(uniquePresetName("Square 1:1", ["square 1:1"]), "Square 1:1 (2)");
  assert.equal(uniquePresetName("Square 1:1", ["Square 1:1", "Square 1:1 (2)"]), "Square 1:1 (3)");
});

test("fitCrop gives the largest centred crop of an aspect, or the whole image for Freeform", () => {
  assert.deepEqual(fitCrop("4:3", { width: 4000, height: 4000 }), { x: 0, y: 500, width: 4000, height: 3000 });
  assert.deepEqual(fitCrop("Freeform", { width: 800, height: 600 }), { x: 0, y: 0, width: 800, height: 600 });
});
