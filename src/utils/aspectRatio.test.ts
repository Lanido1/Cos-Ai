import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mapToNearestAspectRatio,
  getNodeAspectRatio,
  VALID_ASPECT_RATIOS,
} from './aspectRatio';

test('mapToNearestAspectRatio maps camera resolutions to exact/closest Nano Banana 3 ratios', () => {
  assert.equal(mapToNearestAspectRatio(4000, 6000), '2:3');
  assert.equal(mapToNearestAspectRatio(6000, 4000), '3:2');
  assert.equal(mapToNearestAspectRatio(3000, 4000), '3:4');
  assert.equal(mapToNearestAspectRatio(4000, 4000), '1:1');
  assert.equal(mapToNearestAspectRatio(1920, 1080), '16:9');
  assert.equal(mapToNearestAspectRatio(1080, 1920), '9:16');
  assert.equal(mapToNearestAspectRatio(3440, 1440), '21:9');
  assert.ok(VALID_ASPECT_RATIOS.includes(mapToNearestAspectRatio(4500, 5600)));
});

test('getNodeAspectRatio locks Node 4B to 1:1 and all full-frame nodes to source ratio', () => {
  assert.equal(getNodeAspectRatio('4B', '2:3'), '1:1');
  assert.equal(getNodeAspectRatio('1A', '2:3'), '2:3');
  assert.equal(getNodeAspectRatio('1B', '2:3'), '2:3');
  assert.equal(getNodeAspectRatio('3A', '2:3'), '2:3');
  assert.equal(getNodeAspectRatio('5-8K', '2:3'), '2:3');
  assert.equal(getNodeAspectRatio('5-FX', '2:3'), '2:3');
});
