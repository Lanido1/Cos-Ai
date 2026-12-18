import type { NormalizedRect, PixelRect } from '../types/studio';

export interface RenderedImageBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Computes the true rendered rectangle of an image inside an `object-contain`
 * container (accounting for letterbox/pillarbox margins).
 */
export function computeContainedImageRect(
  containerWidth: number,
  containerHeight: number,
  naturalWidth: number,
  naturalHeight: number
): RenderedImageBox {
  if (
    containerWidth <= 0 ||
    containerHeight <= 0 ||
    naturalWidth <= 0 ||
    naturalHeight <= 0
  ) {
    return { left: 0, top: 0, width: containerWidth, height: containerHeight };
  }

  const containerAspect = containerWidth / containerHeight;
  const imageAspect = naturalWidth / naturalHeight;

  if (imageAspect > containerAspect) {
    const width = containerWidth;
    const height = width / imageAspect;
    return {
      left: 0,
      top: (containerHeight - height) / 2,
      width,
      height,
    };
  }

  const height = containerHeight;
  const width = height * imageAspect;
  return {
    left: (containerWidth - width) / 2,
    top: 0,
    width,
    height,
  };
}

/**
 * Clamps a normalized square face box within [0, 1] while strictly preserving
 * square geometry in actual natural image pixels (`width * naturalW === height * naturalH`).
 */
export function clampNormalizedSquareBox(
  box: NormalizedRect,
  naturalWidth: number,
  naturalHeight: number,
  minPixels = 64
): NormalizedRect {
  if (naturalWidth <= 0 || naturalHeight <= 0) {
    return { x: 0.35, y: 0.15, width: 0.3, height: 0.3 };
  }

  const maxSidePx = Math.min(naturalWidth, naturalHeight);
  const effectiveMinPx = Math.min(minPixels, maxSidePx);
  const desiredSidePx = Math.max(
    effectiveMinPx,
    Math.min(maxSidePx, box.width * naturalWidth)
  );

  const normW = desiredSidePx / naturalWidth;
  const normH = desiredSidePx / naturalHeight;

  const clampedX = Math.max(0, Math.min(1 - normW, box.x));
  const clampedY = Math.max(0, Math.min(1 - normH, box.y));

  return {
    x: clampedX,
    y: clampedY,
    width: normW,
    height: normH,
  };
}

/**
 * Creates a default centered upper-portrait square face box in image pixels.
 */
export function createDefaultFaceBox(
  naturalWidth: number,
  naturalHeight: number
): NormalizedRect {
  if (naturalWidth <= 0 || naturalHeight <= 0) {
    return { x: 0.35, y: 0.12, width: 0.3, height: 0.3 };
  }
  const sidePx = Math.min(naturalWidth, naturalHeight) * 0.28;
  const normW = sidePx / naturalWidth;
  const normH = sidePx / naturalHeight;
  return clampNormalizedSquareBox(
    {
      x: 0.5 - normW / 2,
      y: Math.max(0.06, 0.24 - normH / 2),
      width: normW,
      height: normH,
    },
    naturalWidth,
    naturalHeight
  );
}

/**
 * Expands the normalized square face box by `paddingRatio` (15% on all sides => 1.30x size)
 * to capture chin/neck transition, strictly clamped inside image bounds while remaining square.
 */
export function expandAndClampFaceBox(
  box: NormalizedRect,
  naturalWidth: number,
  naturalHeight: number,
  paddingRatio = 0.15
): { clampedNormRect: NormalizedRect; pixelRect: PixelRect } {
  const baseSidePx = box.width * naturalWidth;
  const baseCxPx = (box.x + box.width / 2) * naturalWidth;
  const baseCyPx = (box.y + box.height / 2) * naturalHeight;

  const maxSidePx = Math.min(naturalWidth, naturalHeight);
  const expandedSidePx = Math.min(
    maxSidePx,
    Math.max(32, Math.round(baseSidePx * (1 + paddingRatio * 2)))
  );

  const half = expandedSidePx / 2;
  let leftPx = Math.round(baseCxPx - half);
  let topPx = Math.round(baseCyPx - half);

  leftPx = Math.max(0, Math.min(naturalWidth - expandedSidePx, leftPx));
  topPx = Math.max(0, Math.min(naturalHeight - expandedSidePx, topPx));

  const clampedNormRect: NormalizedRect = {
    x: leftPx / naturalWidth,
    y: topPx / naturalHeight,
    width: expandedSidePx / naturalWidth,
    height: expandedSidePx / naturalHeight,
  };

  return {
    clampedNormRect,
    pixelRect: {
      x: leftPx,
      y: topPx,
      width: expandedSidePx,
      height: expandedSidePx,
    },
  };
}

/**
 * Projects a normalized rectangle onto any target canvas/image resolution
 * (e.g., full-resolution Original Photo, Node 4 output, or Master PSD canvas).
 */
export function projectNormalizedRectToPixels(
  normRect: NormalizedRect,
  targetWidth: number,
  targetHeight: number
): PixelRect {
  const x = Math.max(0, Math.min(targetWidth - 1, Math.round(normRect.x * targetWidth)));
  const y = Math.max(0, Math.min(targetHeight - 1, Math.round(normRect.y * targetHeight)));
  const width = Math.max(
    1,
    Math.min(targetWidth - x, Math.round(normRect.width * targetWidth))
  );
  const height = Math.max(
    1,
    Math.min(targetHeight - y, Math.round(normRect.height * targetHeight))
  );
  return { x, y, width, height };
}
