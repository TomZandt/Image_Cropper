import test from "node:test";
import assert from "node:assert/strict";
import { validateName, validateJpegQuality, validateLongEdge, validateFormat } from "./version-fields.ts";

test("a name is trimmed and accepted", () => {
  assert.deepEqual(validateName("  Square  ", []), { ok: true, value: "Square" });
});

test("an empty name is rejected with a message", () => {
  const r = validateName("   ", []);
  assert.equal(r.ok, false);
  if (!r.ok) assert.match(r.error, /name/i);
});

test("names that cannot be a file or folder name are rejected", () => {
  for (const bad of ["a/b", "a\\b", "a*", "a?", 'a"', "a<", "a>", "a|", "..", "CON", "nul", "com1"]) {
    assert.equal(validateName(bad, []).ok, false, bad);
  }
});

test("a name matching another version is rejected, ignoring case", () => {
  assert.equal(validateName("square", ["Square", "Wide"]).ok, false);
});

test("a very long name is rejected", () => {
  assert.equal(validateName("x".repeat(65), []).ok, false);
});

test("JPEG quality accepts whole numbers from 1 to 100", () => {
  assert.deepEqual(validateJpegQuality("85"), { ok: true, value: 85 });
  assert.deepEqual(validateJpegQuality("1"), { ok: true, value: 1 });
  assert.deepEqual(validateJpegQuality("100"), { ok: true, value: 100 });
});

test("JPEG quality rejects out of range, fractional and non-numeric input", () => {
  for (const bad of ["0", "101", "-5", "85.5", "abc", ""]) {
    assert.equal(validateJpegQuality(bad).ok, false, bad);
  }
});

test("long edge accepts whole numbers from 1 to 16384", () => {
  assert.deepEqual(validateLongEdge("1080"), { ok: true, value: 1080 });
  assert.equal(validateLongEdge("16384").ok, true);
});

test("long edge rejects zero, huge, fractional and non-numeric input", () => {
  for (const bad of ["0", "16385", "-1", "10.5", "wide", ""]) {
    assert.equal(validateLongEdge(bad).ok, false, bad);
  }
});

test("a colon is allowed in a name because export replaces it in the folder name", () => {
  assert.deepEqual(validateName("Instagram 1:1", []), { ok: true, value: "Instagram 1:1" });
});

test("export format accepts same-as-source, PNG and JPEG", () => {
  assert.deepEqual(validateFormat("same"), { ok: true, value: undefined });
  assert.deepEqual(validateFormat("png"), { ok: true, value: "png" });
  assert.deepEqual(validateFormat("jpeg"), { ok: true, value: "jpeg" });
});

test("an unknown export format is rejected", () => {
  assert.equal(validateFormat("gif").ok, false);
  assert.equal(validateFormat("").ok, false);
});
