import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NODE_BACKGROUND_MODE,
  buildNodePrompt,
  getNodeResolution,
} from './prompts';
import type { NodeId, StudioControls } from '../types/studio';

const DEFAULT_CONTROLS: StudioControls = {
  liquifyIntensity: 'standard_pear',
  preservePearThighs: true,
  lockOriginalFaceShape: false,
  backgroundStrategy: 'match_reference',
  removeFloorProps: false,
  skinPreset: 'reference_adaptive',
  runMode: 'auto',
  resolutionMode: 'tiered_4k',
  enableFacePatch: true,
};

test('NODE_BACKGROUND_MODE enforces TRANSPARENT strictly on 1B, 2, 3A, 5-FX', () => {
  const transparentNodes: NodeId[] = ['1B', '2', '3A', '5-FX'];
  const autoNodes: NodeId[] = ['1A', '3B', '4', '4B', '5-8K'];

  for (const id of transparentNodes) {
    assert.equal(NODE_BACKGROUND_MODE[id], 'TRANSPARENT');
  }
  for (const id of autoNodes) {
    assert.equal(NODE_BACKGROUND_MODE[id], 'AUTO');
  }
});

test('all node prompts forbid checkerboard, white background, and solid background', () => {
  const allNodes: NodeId[] = ['1A', '1B', '2', '3A', '3B', '4', '4B', '5-8K', '5-FX'];
  for (const id of allNodes) {
    const prompt = buildNodePrompt(id, {
      ...DEFAULT_CONTROLS,
      lockOriginalFaceShape: true,
      removeFloorProps: true,
    }).toLowerCase();

    assert.equal(prompt.includes('checkerboard'), false, `${id} should not mention checkerboard`);
    assert.equal(prompt.includes('white background'), false, `${id} should not mention white background`);
    assert.equal(prompt.includes('solid background'), false, `${id} should not mention solid background`);
  }
});

test('prompt isolation scopes supplemental instructions to target node only', () => {
  const p2 = buildNodePrompt('2', DEFAULT_CONTROLS, '额外要求：把袖口拉平');
  const p3a = buildNodePrompt('3A', DEFAULT_CONTROLS, '');

  assert.ok(p2.includes('额外要求：把袖口拉平'));
  assert.equal(p3a.includes('额外要求：把袖口拉平'), false);
});

test('getNodeResolution maps tiered_4k and preview_1k accurately', () => {
  assert.equal(getNodeResolution('1A', 'tiered_4k'), '2K');
  assert.equal(getNodeResolution('3A', 'tiered_4k'), '4K');
  assert.equal(getNodeResolution('4', 'tiered_4k'), '4K');
  assert.equal(getNodeResolution('4B', 'tiered_4k'), '2K');
  assert.equal(getNodeResolution('5-8K', 'tiered_4k'), '8K');
  assert.equal(getNodeResolution('5-FX', 'tiered_4k'), '4K');

  assert.equal(getNodeResolution('3A', 'preview_1k'), '1K');
  assert.equal(getNodeResolution('4', 'preview_1k'), '1K');
  assert.equal(getNodeResolution('4B', 'preview_1k'), '2K');
});
