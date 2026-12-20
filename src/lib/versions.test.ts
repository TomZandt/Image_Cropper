import { test } from 'node:test';
import assert from 'node:assert/strict';
import { removeVersion } from './versions.ts';
import type { CropVersion, ImageCropData } from '../types.ts';

const v = (id: string): CropVersion => ({
  id,
  name: id,
  aspect: 'Freeform',
  crop: { x: 0, y: 0, width: 10, height: 10 },
  export: { longEdge: 1080, jpegQuality: 90 },
});

test('deleting the active version activates the first remaining one', () => {
  const data: ImageCropData = { versions: [v('a'), v('b')], activeVersionId: 'a' };
  const next = removeVersion(data, 'a');
  assert.deepEqual(next.versions.map((x) => x.id), ['b']);
  assert.equal(next.activeVersionId, 'b');
});

test('deleting an inactive version keeps the active one', () => {
  const data: ImageCropData = { versions: [v('a'), v('b')], activeVersionId: 'a' };
  assert.equal(removeVersion(data, 'b').activeVersionId, 'a');
});

test('deleting the last version leaves no active version, as an explicit null', () => {
  const data: ImageCropData = { versions: [v('a')], activeVersionId: 'a' };
  const next = removeVersion(data, 'a');
  assert.deepEqual(next.versions, []);
  assert.equal(next.activeVersionId, null);
});
