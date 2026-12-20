import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAutosaver, withDefaultVersion } from './autosave.ts';
import type { ImageCropData } from '../types.ts';

const data = (n: number): ImageCropData => ({ versions: [], activeVersionId: String(n) });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('rapid changes to one image save once, with the latest data', async () => {
  const saved: [string, ImageCropData][] = [];
  const s = createAutosaver({ delayMs: 20, save: async (p, d) => void saved.push([p, d]), onError: () => {} });
  s.schedule('/a.jpg', data(1));
  s.schedule('/a.jpg', data(2));
  s.schedule('/b.jpg', data(3));
  await wait(60);
  assert.equal(saved.length, 2);
  assert.deepEqual(saved.find(([p]) => p === '/a.jpg')![1], data(2));
});

test('a failed save is reported, not swallowed', async () => {
  const errors: string[] = [];
  const s = createAutosaver({
    delayMs: 5,
    save: async () => { throw 'disk full'; },
    onError: (p, e) => errors.push(`${p}: ${e}`),
  });
  s.schedule('/a.jpg', data(1));
  await wait(40);
  assert.deepEqual(errors, ['/a.jpg: disk full']);
});

test('flush saves pending changes immediately', async () => {
  const saved: string[] = [];
  const s = createAutosaver({ delayMs: 10_000, save: async (p) => void saved.push(p), onError: () => {} });
  s.schedule('/a.jpg', data(1));
  await s.flush();
  assert.deepEqual(saved, ['/a.jpg']);
});

test('an image with no saved versions gets one default version; saved ones are kept', () => {
  const made = withDefaultVersion({ versions: [], activeVersionId: '' }, () => 'new-id');
  assert.equal(made.versions.length, 1);
  assert.equal(made.activeVersionId, 'new-id');
  const kept = withDefaultVersion({ ...made }, () => 'other');
  assert.equal(kept.activeVersionId, 'new-id');
});

test("onIdle fires once after the last save lands, and not after a failure", async () => {
  let idle = 0;
  const saver = createAutosaver({
    delayMs: 0,
    save: async (path) => {
      if (path === "bad") throw new Error("disk full");
    },
    onError: () => {},
    onIdle: () => idle++,
  });
  const data = { versions: [], activeVersionId: "" };
  saver.schedule("a", data);
  saver.schedule("b", data);
  await saver.flush();
  assert.equal(idle, 1);
  saver.schedule("bad", data);
  await saver.flush();
  assert.equal(idle, 1);
});
