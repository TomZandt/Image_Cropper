import { test } from "node:test";
import assert from "node:assert/strict";
import { validateCropFields } from "./crop-fields.ts";

const src = { width: 1000, height: 500 };
const t = (x: string, y: string, width: string, height: string) => ({ x, y, width, height });

test("accepts a crop inside the picture", () => {
  assert.deepEqual(validateCropFields(t("10", "20", "300", "200"), src), {
    ok: true,
    value: { x: 10, y: 20, width: 300, height: 200 },
  });
});

test("accepts a crop that touches the edges", () => {
  assert.equal(validateCropFields(t("0", "0", "1000", "500"), src).ok, true);
});

test("rejects a crop that runs past the picture", () => {
  assert.equal(validateCropFields(t("800", "0", "300", "100"), src).ok, false);
  assert.equal(validateCropFields(t("0", "450", "100", "100"), src).ok, false);
});

test("rejects empty, decimal, negative and zero-size values", () => {
  assert.equal(validateCropFields(t("", "0", "10", "10"), src).ok, false);
  assert.equal(validateCropFields(t("1.5", "0", "10", "10"), src).ok, false);
  assert.equal(validateCropFields(t("-1", "0", "10", "10"), src).ok, false);
  assert.equal(validateCropFields(t("0", "0", "0", "10"), src).ok, false);
});
