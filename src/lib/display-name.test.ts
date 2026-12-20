import test from "node:test";
import assert from "node:assert/strict";
import { middleEllipsis } from "./display-name.ts";

test("a name that fits is left alone", () => {
  assert.equal(middleEllipsis("IMG_0001.jpg", 24), "IMG_0001.jpg");
});

test("a long name keeps its start and its end, and is exactly max characters", () => {
  const out = middleEllipsis("screencapture-tomzandtvalentine-co-uk-photography.png", 24);
  assert.equal(out.length, 24);
  assert.ok(out.startsWith("screenc"));
  assert.ok(out.endsWith("raphy.png"));
  assert.ok(out.includes("\u2026"));
});

test("a tiny budget returns the name rather than something unreadable", () => {
  assert.equal(middleEllipsis("abcdefghij", 3), "abcdefghij");
});
