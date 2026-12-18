import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialNodeResults,
  canRunSingleNode,
  estimatePipelineCost,
} from './pipelineState';
import type { StudioControls } from '../types/studio';

const CONTROLS: StudioControls = {
  liquifyIntensity: 'standard_pear',
  preservePearThighs: true,
  lockOriginalFaceShape: false,
  backgroundStrategy: 'match_reference',
  removeFloorProps: false,
  skinPreset: 'reference_adaptive',
  runMode: 'pause_after_node2',
  resolutionMode: 'tiered_4k',
  enableFacePatch: true,
};

test('canRunSingleNode enforces upstream dependencies cleanly', () => {
  const outputs = createInitialNodeResults();
  assert.equal(canRunSingleNode('1A', outputs, false, false, CONTROLS).ok, false);
  assert.equal(canRunSingleNode('1A', outputs, true, false, CONTROLS).ok, true);
  assert.equal(canRunSingleNode('2', outputs, true, true, CONTROLS).ok, false);

  outputs['1B'].dataUrl = 'data:image/png;base64,AAA';
  assert.equal(canRunSingleNode('2', outputs, true, true, CONTROLS).ok, true);
  assert.equal(canRunSingleNode('3A', outputs, true, true, CONTROLS).ok, false);

  outputs['2'].dataUrl = 'data:image/png;base64,BBB';
  assert.equal(canRunSingleNode('3A', outputs, true, true, CONTROLS).ok, true);
  assert.equal(canRunSingleNode('4', outputs, true, true, CONTROLS).ok, false);
});

test('estimatePipelineCost reflects 1K vs 4K and optional Node 4B / 5-8K / 5-FX', () => {
  const preview = estimatePipelineCost('preview_1k', false, false, false, 'gemini');
  const full4k = estimatePipelineCost('tiered_4k', true, true, true, 'gemini');
  assert.ok(preview.estimatedUsd < full4k.estimatedUsd);
  assert.equal(preview.callCount, 6);
  assert.equal(full4k.callCount, 9);
});
