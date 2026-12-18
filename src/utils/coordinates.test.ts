import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeContainedImageRect,
  clampNormalizedSquareBox,
  expandAndClampFaceBox,
  projectNormalizedRectToPixels,
} from './coordinates';

test('computeContainedImageRect computes accurate letterbox and pillarbox bounds', () => {
  // Portrait image (2:3) inside square container (300x300) => pillarboxed horizontally
  const portrait = computeContainedImageRect(300, 300, 2000, 3000);
  assert.equal(portrait.height, 300);
  assert.equal(portrait.width, 200);
  assert.equal(portrait.left, 50);
  assert.equal(portrait.top, 0);

  // Landscape image (16:9) inside square container (360x360) => letterboxed vertically
  const landscape = computeContainedImageRect(360, 360, 1600, 900);
  assert.equal(landscape.width, 360);
  assert.ok(Math.abs(landscape.height - 202.5) < 0.01);
  assert.equal(landscape.left, 0);
});

test('clampNormalizedSquareBox maintains true square in image pixels', () => {
  const clamped = clampNormalizedSquareBox(
    { x: 0.9, y: 0.9, width: 0.25, height: 0.1 },
    4000,
    6000
  );
  const pxW = clamped.width * 4000;
  const pxH = clamped.height * 6000;
  assert.ok(Math.abs(pxW - pxH) < 0.001);
  assert.ok(clamped.x + clamped.width <= 1.00001);
  assert.ok(clamped.y + clamped.height <= 1.00001);
});

test('expandAndClampFaceBox expands by 15% per side and projects consistently across resolutions', () => {
  const baseBox = clampNormalizedSquareBox(
    { x: 0.4, y: 0.1, width: 0.2, height: 0.2 },
    4000,
    6000
  );
  const { clampedNormRect, pixelRect } = expandAndClampFaceBox(baseBox, 4000, 6000, 0.15);
  // Base width = 800px; 1 + 0.15 * 2 = 1.3x => 1040px square
  assert.equal(pixelRect.width, 1040);
  assert.equal(pixelRect.height, 1040);

  // Project onto a 2K/4K Node 4 image (2730 x 4096)
  const node4Rect = projectNormalizedRectToPixels(clampedNormRect, 2730, 4096);
  assert.ok(node4Rect.x >= 0 && node4Rect.y >= 0);
  assert.ok(node4Rect.x + node4Rect.width <= 2730);
  assert.ok(node4Rect.y + node4Rect.height <= 4096);
  assert.ok(Math.abs(node4Rect.width - node4Rect.height) <= 2);
});
