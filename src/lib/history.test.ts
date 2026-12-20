import test from "node:test";
import assert from "node:assert/strict";
import { emptyHistory, record, undo, redo, MAX_HISTORY } from "./history.ts";

test("undo returns the recorded state and keeps the present for redo", () => {
  const h = record(emptyHistory<number>(), 1);
  const u = undo(h, 2)!;
  assert.equal(u.value, 1);
  assert.deepEqual(u.history, { past: [], future: [2] });
});

test("redo returns what undo stepped away from", () => {
  const u = undo(record(emptyHistory<number>(), 1), 2)!;
  const r = redo(u.history, 1)!;
  assert.equal(r.value, 2);
  assert.deepEqual(r.history, { past: [1], future: [] });
});

test("undo and redo do nothing when there is nothing to step to", () => {
  assert.equal(undo(emptyHistory<number>(), 1), null);
  assert.equal(redo(emptyHistory<number>(), 1), null);
});

test("a new edit after an undo forgets the redo list", () => {
  const u = undo(record(emptyHistory<number>(), 1), 2)!;
  assert.deepEqual(record(u.history, 1).future, []);
});

test("history is capped, dropping the oldest states", () => {
  let h = emptyHistory<number>();
  for (let i = 0; i < MAX_HISTORY + 20; i++) h = record(h, i);
  assert.equal(h.past.length, MAX_HISTORY);
  assert.equal(h.past[0], 20);
});
