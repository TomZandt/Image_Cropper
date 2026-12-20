import test from "node:test";
import assert from "node:assert/strict";
import { stepIndex, keyToStep } from "./navigation.ts";

test("next wraps from the last image to the first", () => {
  assert.equal(stepIndex(2, 3, 1), 0);
});

test("previous wraps from the first image to the last", () => {
  assert.equal(stepIndex(0, 3, -1), 2);
});

test("stepping with no images or no current image does nothing", () => {
  assert.equal(stepIndex(null, 3, 1), null);
  assert.equal(stepIndex(0, 0, 1), null);
});

test("arrow keys map to previous and next", () => {
  assert.equal(keyToStep({ key: "ArrowRight", target: null }), 1);
  assert.equal(keyToStep({ key: "ArrowLeft", target: null }), -1);
  assert.equal(keyToStep({ key: "a", target: null }), null);
});

test("arrow keys are ignored while typing in an input field", () => {
  for (const tagName of ["INPUT", "TEXTAREA", "SELECT"]) {
    assert.equal(keyToStep({ key: "ArrowRight", target: { tagName } }), null);
  }
  assert.equal(
    keyToStep({ key: "ArrowLeft", target: { tagName: "DIV", isContentEditable: true } }),
    null,
  );
  assert.equal(keyToStep({ key: "ArrowLeft", target: { tagName: "BUTTON" } }), -1);
});

test("arrow keys with a modifier are ignored", () => {
  assert.equal(keyToStep({ key: "ArrowRight", target: null, altKey: true }), null);
});
