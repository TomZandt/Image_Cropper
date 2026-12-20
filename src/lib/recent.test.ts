import test from "node:test";
import assert from "node:assert/strict";
import { addRecent, removeRecent, parentDir, folderLabel, defaultLayout, MAX_RECENT } from "./recent.ts";

test("the newest folder goes first and is never listed twice", () => {
  assert.deepEqual(addRecent(["/a", "/b"], "/b"), ["/b", "/a"]);
  assert.deepEqual(addRecent(["/a"], "/c"), ["/c", "/a"]);
});

test("only the most recent folders are kept", () => {
  let list: string[] = [];
  for (let i = 0; i < MAX_RECENT + 3; i++) list = addRecent(list, `/f${i}`);
  assert.equal(list.length, MAX_RECENT);
  assert.equal(list[0], `/f${MAX_RECENT + 2}`);
});

test("a folder can be taken off the list", () => {
  assert.deepEqual(removeRecent(["/a", "/b"], "/a"), ["/b"]);
});

test("parentDir works for Linux, macOS and Windows paths", () => {
  assert.equal(parentDir("/home/tom/Pictures/Shoot"), "/home/tom/Pictures");
  assert.equal(parentDir("/home/tom/Pictures/Shoot/"), "/home/tom/Pictures");
  assert.equal(parentDir("C:\\Users\\tom\\Pictures\\Shoot"), "C:\\Users\\tom\\Pictures");
  assert.equal(parentDir("C:\\Shoot"), "C:\\");
  assert.equal(parentDir("/Shoot"), "/");
  assert.equal(parentDir("Shoot"), null);
});

test("folderLabel is the last part of the path", () => {
  assert.equal(folderLabel("/home/tom/Pictures/Shoot"), "Shoot");
  assert.equal(folderLabel("C:\\Users\\tom\\Shoot\\"), "Shoot");
  assert.equal(folderLabel("/"), "/");
});

test("a network share root has no parent to start a dialog in", () => {
  assert.equal(parentDir("\\\\server\\share"), null);
  assert.equal(parentDir("\\\\server\\share\\Shoot"), "\\\\server\\share");
});

test("one image exports to a single folder by default, a whole folder to a folder per version", () => {
  assert.equal(defaultLayout("image"), "together");
  assert.equal(defaultLayout("all"), "folders");
});
