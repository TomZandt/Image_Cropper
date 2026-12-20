import test from "node:test";
import assert from "node:assert/strict";
import { stepIndex, keyToStep, keyToCommand, keyToGuideCycle } from "./navigation.ts";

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

test("Ctrl or Cmd plus O, E and Shift+E map to open, export and export all", () => {
  assert.equal(keyToCommand({ key: "o", ctrlKey: true, target: null }), "open");
  assert.equal(keyToCommand({ key: "O", metaKey: true, target: null }), "open");
  assert.equal(keyToCommand({ key: "e", ctrlKey: true, target: null }), "export");
  assert.equal(keyToCommand({ key: "E", ctrlKey: true, shiftKey: true, target: null }), "exportAll");
});

test("shortcut keys without Ctrl or Cmd, or with Alt, do nothing", () => {
  assert.equal(keyToCommand({ key: "o", target: null }), null);
  assert.equal(keyToCommand({ key: "e", shiftKey: true, target: null }), null);
  assert.equal(keyToCommand({ key: "o", ctrlKey: true, altKey: true, target: null }), null);
});

test("shortcuts still work while typing in a field", () => {
  assert.equal(keyToCommand({ key: "o", ctrlKey: true, target: { tagName: "INPUT" } }), "open");
});

test("Ctrl+Z undoes, Ctrl+Shift+Z and Ctrl+Y redo", () => {
  assert.equal(keyToCommand({ key: "z", ctrlKey: true, target: null }), "undo");
  assert.equal(keyToCommand({ key: "Z", ctrlKey: true, shiftKey: true, target: null }), "redo");
  assert.equal(keyToCommand({ key: "y", metaKey: true, target: null }), "redo");
});

test("undo and redo are left to a text field while typing in it", () => {
  assert.equal(keyToCommand({ key: "z", ctrlKey: true, target: { tagName: "INPUT" } }), null);
  assert.equal(keyToCommand({ key: "y", ctrlKey: true, target: { tagName: "INPUT" } }), null);
});

test("G cycles the guide, but not with a modifier or while typing", () => {
  assert.equal(keyToGuideCycle({ key: "g", target: null }), true);
  assert.equal(keyToGuideCycle({ key: "g", ctrlKey: true, target: null }), false);
  assert.equal(keyToGuideCycle({ key: "g", target: { tagName: "INPUT" } }), false);
});
