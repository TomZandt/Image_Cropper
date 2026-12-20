import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { ImageCropData } from '../types.ts';

// The same fixture is round-tripped by the Rust Sidecar tests, so both shapes must match it.
const fixture = JSON.parse(
  readFileSync(new URL('./sidecar-fixture.json', import.meta.url), 'utf8'),
) as ImageCropData & { formatVersion: number };

test('the TypeScript shape uses the same camelCase field names as the Rust sidecar', () => {
  assert.deepEqual(Object.keys(fixture).sort(), ['activeVersionId', 'formatVersion', 'versions']);
  const version = fixture.versions[0];
  assert.deepEqual(Object.keys(version).sort(), ['aspect', 'crop', 'export', 'id', 'name']);
  assert.deepEqual(Object.keys(version.export).sort(), ['jpegQuality', 'longEdge']);
  assert.deepEqual(Object.keys(version.crop).sort(), ['height', 'width', 'x', 'y']);
});
