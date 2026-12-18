import type { AspectRatio, NodeId } from '../types/studio';

export const VALID_ASPECT_RATIOS: readonly AspectRatio[] = [
  '1:1',
  '2:3',
  '3:2',
  '3:4',
  '4:3',
  '4:5',
  '5:4',
  '9:16',
  '16:9',
  '21:9',
] as const;

const ASPECT_RATIO_VALUES: Record<AspectRatio, number> = {
  '1:1': 1 / 1,
  '2:3': 2 / 3,
  '3:2': 3 / 2,
  '3:4': 3 / 4,
  '4:3': 4 / 3,
  '4:5': 4 / 5,
  '5:4': 5 / 4,
  '9:16': 9 / 16,
  '16:9': 16 / 9,
  '21:9': 21 / 9,
};

/**
 * Maps an arbitrary image dimension pair to the closest valid Nano Banana 3
 * aspect ratio using symmetric log-ratio distance.
 */
export function mapToNearestAspectRatio(
  naturalWidth: number,
  naturalHeight: number
): AspectRatio {
  if (naturalWidth <= 0 || naturalHeight <= 0) {
    return '3:4';
  }
  const actual = naturalWidth / naturalHeight;
  let bestRatio: AspectRatio = '1:1';
  let minDistance = Number.POSITIVE_INFINITY;

  for (const ratio of VALID_ASPECT_RATIOS) {
    const candidate = ASPECT_RATIO_VALUES[ratio];
    const dist = Math.abs(Math.log(actual / candidate));
    if (dist < minDistance) {
      minDistance = dist;
      bestRatio = ratio;
    }
  }
  return bestRatio;
}

export function getNodeAspectRatio(
  nodeId: NodeId,
  sourceAspectRatio: AspectRatio
): AspectRatio {
  if (nodeId === '4B') {
    return '1:1';
  }
  return sourceAspectRatio;
}
