import type { NormalizedRect, UploadedPhoto } from '../types/studio';
import { mapToNearestAspectRatio } from './aspectRatio';
import { projectNormalizedRectToPixels } from './coordinates';

export class CorsBlockedError extends Error {
  public readonly remoteUrl: string;

  constructor(remoteUrl: string, message: string) {
    super(message);
    this.name = 'CorsBlockedError';
    this.remoteUrl = remoteUrl;
  }
}

export function loadImageElement(
  src: string,
  crossOrigin?: 'anonymous' | 'use-credentials'
): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) {
      img.crossOrigin = crossOrigin;
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片加载失败'));
    img.src = src;
  });
}

function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

/**
 * Downscales an image to max 2048px on its longest edge as PNG, preserving aspect ratio.
 */
export async function downscaleToWorkingPng(
  img: HTMLImageElement,
  maxEdge = 2048
): Promise<{ dataUrl: string; width: number; height: number }> {
  const natW = img.naturalWidth;
  const natH = img.naturalHeight;
  const longest = Math.max(natW, natH);
  const scale = longest > maxEdge ? maxEdge / longest : 1;
  const targetW = Math.max(1, Math.round(natW * scale));
  const targetH = Math.max(1, Math.round(natH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    releaseCanvas(canvas);
    throw new Error('无法创建离屏 Canvas 上下文');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const dataUrl = canvas.toDataURL('image/png');
  releaseCanvas(canvas);
  return { dataUrl, width: targetW, height: targetH };
}

/**
 * Processes a user-uploaded File into an UploadedPhoto record:
 * keeps full-resolution ObjectURL for PSD backup & Node 4B crops,
 * and creates a <= 2048px PNG working copy for API payloads.
 */
export async function processUploadedPhoto(file: File): Promise<UploadedPhoto> {
  const fullResObjectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(fullResObjectUrl);
    const naturalWidth = img.naturalWidth;
    const naturalHeight = img.naturalHeight;
    const mappedAspectRatio = mapToNearestAspectRatio(naturalWidth, naturalHeight);
    const working = await downscaleToWorkingPng(img, 2048);

    return {
      name: file.name,
      naturalWidth,
      naturalHeight,
      mappedAspectRatio,
      fullResObjectUrl,
      workingPngDataUrl: working.dataUrl,
      workingWidth: working.width,
      workingHeight: working.height,
      fileSizeBytes: file.size,
    };
  } catch (err) {
    URL.revokeObjectURL(fullResObjectUrl);
    throw err;
  }
}

/**
 * Inspects actual RGBA buffer of a PNG data URL to detect whether
 * a third-party relay stripped native alpha transparency (all alpha === 255).
 */
export async function inspectPngAlpha(
  dataUrl: string
): Promise<{ width: number; height: number; hasAlpha: boolean }> {
  const img = await loadImageElement(dataUrl);
  const width = img.naturalWidth;
  const height = img.naturalHeight;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    releaseCanvas(canvas);
    return { width, height, hasAlpha: false };
  }

  ctx.drawImage(img, 0, 0);
  const imageData = ctx.getImageData(0, 0, width, height);
  const pixels = imageData.data;

  let hasAlpha = false;
  for (let i = 3; i < pixels.length; i += 4) {
    if (pixels[i] < 250) {
      hasAlpha = true;
      break;
    }
  }

  releaseCanvas(canvas);
  return { width, height, hasAlpha };
}

/**
 * Corner-sampled BFS flood-fill edge background removal with gentle edge feathering
 * for third-party OpenAI-compatible relays that strip native alpha channels.
 */
export async function floodFillEdgeBackgroundRemoval(
  dataUrl: string,
  tolerance = 32
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await loadImageElement(dataUrl);
  const width = img.naturalWidth;
  const height = img.naturalHeight;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    releaseCanvas(canvas);
    throw new Error('无法初始化去底 Canvas');
  }

  ctx.drawImage(img, 0, 0);
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;
  const total = width * height;
  const visited = new Uint8Array(total);
  const cleared = new Uint8Array(total);

  const cornerCoords: Array<[number, number]> = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
  ];

  // Queue using Int32Array to avoid GC pressure on 4K images
  const queue = new Int32Array(total);
  const tolSq = tolerance * tolerance * 3;

  for (const [sx, sy] of cornerCoords) {
    const startIdx = sy * width + sx;
    if (visited[startIdx]) continue;

    const p = startIdx * 4;
    const refR = data[p];
    const refG = data[p + 1];
    const refB = data[p + 2];

    let head = 0;
    let tail = 0;
    queue[tail++] = startIdx;
    visited[startIdx] = 1;

    while (head < tail) {
      const idx = queue[head++];
      const offset = idx * 4;
      const dr = data[offset] - refR;
      const dg = data[offset + 1] - refG;
      const db = data[offset + 2] - refB;
      const distSq = dr * dr + dg * dg + db * db;

      if (distSq <= tolSq) {
        cleared[idx] = 1;
        data[offset + 3] = 0;

        const x = idx % width;
        const y = (idx - x) / width;

        if (x > 0 && !visited[idx - 1]) {
          visited[idx - 1] = 1;
          queue[tail++] = idx - 1;
        }
        if (x < width - 1 && !visited[idx + 1]) {
          visited[idx + 1] = 1;
          queue[tail++] = idx + 1;
        }
        if (y > 0 && !visited[idx - width]) {
          visited[idx - width] = 1;
          queue[tail++] = idx - width;
        }
        if (y < height - 1 && !visited[idx + width]) {
          visited[idx + width] = 1;
          queue[tail++] = idx + width;
        }
      }
    }
  }

  // Gentle 1px boundary feathering for smoother alpha edges
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      if (cleared[idx]) continue;

      const clearedNeighbors =
        cleared[idx - 1] +
        cleared[idx + 1] +
        cleared[idx - width] +
        cleared[idx + width];

      if (clearedNeighbors > 0) {
        const offset = idx * 4;
        const factor = Math.max(0.25, 1 - clearedNeighbors * 0.22);
        data[offset + 3] = Math.round(data[offset + 3] * factor);
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);
  const outDataUrl = canvas.toDataURL('image/png');
  releaseCanvas(canvas);
  return { dataUrl: outDataUrl, width, height };
}

/**
 * Crops a normalized rectangle from a source image (full-res ObjectURL or DataURL)
 * using ImageBitmap when available and explicitly closing it afterwards.
 */
export async function cropNormalizedRectToPng(
  sourceUrl: string,
  normRect: NormalizedRect
): Promise<{ dataUrl: string; width: number; height: number }> {
  let bitmap: ImageBitmap | null = null;
  let fallbackImg: HTMLImageElement | null = null;
  let natW = 0;
  let natH = 0;

  try {
    const resp = await fetch(sourceUrl);
    const blob = await resp.blob();
    if (typeof createImageBitmap === 'function') {
      bitmap = await createImageBitmap(blob);
      natW = bitmap.width;
      natH = bitmap.height;
    } else {
      fallbackImg = await loadImageElement(sourceUrl);
      natW = fallbackImg.naturalWidth;
      natH = fallbackImg.naturalHeight;
    }
  } catch {
    fallbackImg = await loadImageElement(sourceUrl);
    natW = fallbackImg.naturalWidth;
    natH = fallbackImg.naturalHeight;
  }

  const cropPx = projectNormalizedRectToPixels(normRect, natW, natH);
  // Cap crop sent to API at 2048px on longest edge
  const outSize = Math.min(2048, Math.max(cropPx.width, cropPx.height));
  const outW = Math.max(1, Math.round((cropPx.width / Math.max(cropPx.width, cropPx.height)) * outSize));
  const outH = Math.max(1, Math.round((cropPx.height / Math.max(cropPx.width, cropPx.height)) * outSize));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap?.close();
    releaseCanvas(canvas);
    throw new Error('无法创建脸部裁切 Canvas');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (bitmap) {
    ctx.drawImage(
      bitmap,
      cropPx.x,
      cropPx.y,
      cropPx.width,
      cropPx.height,
      0,
      0,
      outW,
      outH
    );
    bitmap.close();
  } else if (fallbackImg) {
    ctx.drawImage(
      fallbackImg,
      cropPx.x,
      cropPx.y,
      cropPx.width,
      cropPx.height,
      0,
      0,
      outW,
      outH
    );
  }

  const dataUrl = canvas.toDataURL('image/png');
  releaseCanvas(canvas);
  return { dataUrl, width: outW, height: outH };
}

/**
 * Generates an elliptical cosine-feathered patch (inner 65% opaque, tapering smoothly
 * to 0% at edges) scaled to exact target pixel dimensions.
 */
export async function createEllipticalFeatheredPatch(
  patchDataUrl: string,
  targetWidth: number,
  targetHeight: number
): Promise<string> {
  const img = await loadImageElement(patchDataUrl);
  const w = Math.max(1, Math.round(targetWidth));
  const h = Math.max(1, Math.round(targetHeight));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    releaseCanvas(canvas);
    throw new Error('无法创建羽化 Canvas');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);

  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;
  const cx = w / 2;
  const cy = h / 2;
  const rx = w / 2;
  const ry = h / 2;
  const innerRadius = 0.65;

  for (let y = 0; y < h; y++) {
    const dy = (y + 0.5 - cy) / ry;
    const dySq = dy * dy;
    for (let x = 0; x < w; x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dist = Math.sqrt(dx * dx + dySq);
      const offset = (y * w + x) * 4;

      if (dist >= 1) {
        data[offset + 3] = 0;
      } else if (dist > innerRadius) {
        const t = (dist - innerRadius) / (1 - innerRadius);
        const weight = 0.5 * (1 + Math.cos(Math.PI * t));
        data[offset + 3] = Math.round(data[offset + 3] * weight);
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);
  const outUrl = canvas.toDataURL('image/png');
  releaseCanvas(canvas);
  return outUrl;
}

/**
 * Composites the feathered 2K face patch onto Node 4 at the exact projected crop rectangle.
 */
export async function blendFacePatchOntoComposite(
  baseDataUrl: string,
  featheredPatchDataUrl: string,
  normRect: NormalizedRect
): Promise<{ dataUrl: string; width: number; height: number }> {
  const [baseImg, patchImg] = await Promise.all([
    loadImageElement(baseDataUrl),
    loadImageElement(featheredPatchDataUrl),
  ]);

  const w = baseImg.naturalWidth;
  const h = baseImg.naturalHeight;
  const targetRect = projectNormalizedRectToPixels(normRect, w, h);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    releaseCanvas(canvas);
    throw new Error('无法创建拼回合成 Canvas');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(baseImg, 0, 0, w, h);
  ctx.drawImage(
    patchImg,
    targetRect.x,
    targetRect.y,
    targetRect.width,
    targetRect.height
  );

  const outUrl = canvas.toDataURL('image/png');
  releaseCanvas(canvas);
  return { dataUrl: outUrl, width: w, height: h };
}

/**
 * Attempts CORS-safe conversion of a remote HTTPS image URL to a PNG data URL.
 * Throws CorsBlockedError if the remote host disallows cross-origin pixel access.
 */
export async function convertRemoteUrlToPngDataUrl(url: string): Promise<string> {
  // Strategy 1: CORS fetch -> Blob -> ImageBitmap/HTMLImageElement -> PNG
  try {
    const response = await fetch(url, { mode: 'cors' });
    if (response.ok) {
      const blob = await response.blob();
      const objUrl = URL.createObjectURL(blob);
      try {
        const img = await loadImageElement(objUrl);
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          releaseCanvas(canvas);
          throw new Error('Canvas unavailable');
        }
        ctx.drawImage(img, 0, 0);
        const pngDataUrl = canvas.toDataURL('image/png');
        releaseCanvas(canvas);
        return pngDataUrl;
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    }
  } catch {
    // Fall through to Strategy 2
  }

  // Strategy 2: <img crossOrigin="anonymous">
  try {
    const img = await loadImageElement(url, 'anonymous');
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      releaseCanvas(canvas);
      throw new Error('Canvas unavailable');
    }
    ctx.drawImage(img, 0, 0);
    const pngDataUrl = canvas.toDataURL('image/png');
    releaseCanvas(canvas);
    return pngDataUrl;
  } catch {
    throw new CorsBlockedError(
      url,
      '远程图片主机拦截了浏览器跨域读取（CORS），无法自动转换为 PNG，请打开原图下载后手动上传回填。'
    );
  }
}

export async function dataUrlToPngBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return await res.blob();
}
