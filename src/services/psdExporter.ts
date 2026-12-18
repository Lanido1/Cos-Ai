import { writePsd, type Layer, type Psd } from 'ag-psd';
import JSZip from 'jszip';
import type { NodeId, NodeResult, UploadedPhoto } from '../types/studio';
import { projectNormalizedRectToPixels } from '../utils/coordinates';
import { dataUrlToPngBlob, loadImageElement } from '../utils/imageProcessing';

function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  // Revoke promptly on next macrotask after browser starts download
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);
}

async function resampleToCanvas(
  sourceUrl: string,
  targetWidth: number,
  targetHeight: number
): Promise<HTMLCanvasElement> {
  const img = await loadImageElement(sourceUrl);
  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    releaseCanvas(canvas);
    throw new Error('无法分配 PSD 图层重采样 Canvas');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
  return canvas;
}

function createSolidBlackMaskCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    releaseCanvas(canvas);
    throw new Error('无法创建 Photoshop 黑蒙版 Canvas');
  }
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, width, height);
  return canvas;
}

export interface PsdExportInput {
  sourcePhoto: UploadedPhoto;
  outputs: Record<NodeId, NodeResult>;
}

/**
 * Exports a true multi-layer Adobe Photoshop .psd file in the browser using `ag-psd`.
 * All full-frame layers are resampled 1:1 to masterWidth x masterHeight,
 * Node 4B is positioned at exact master-scaled (left, top),
 * and layer 06 carries a real all-black Photoshop layer mask (`defaultColor: 0`).
 */
export async function exportMultilayerPsd({
  sourcePhoto,
  outputs,
}: PsdExportInput): Promise<void> {
  const node4 = outputs['4'];
  const node5_8k = outputs['5-8K'];
  const node3A = outputs['3A'];
  const node3B = outputs['3B'];
  const node4B = outputs['4B'];
  const node5Fx = outputs['5-FX'];

  const masterSource = node5_8k?.dataUrl ? node5_8k : node4;
  if (!masterSource?.dataUrl || masterSource.width <= 0 || masterSource.height <= 0) {
    throw new Error('至少需要完成 Node 4 主流程合图后才能导出多层 PSD。');
  }

  const masterWidth = masterSource.width;
  const masterHeight = masterSource.height;
  const canvasesToRelease: HTMLCanvasElement[] = [];

  try {
    const layers: Layer[] = [];

    // 00_原片参考层
    const origRefCanvas = await resampleToCanvas(
      sourcePhoto.fullResObjectUrl,
      masterWidth,
      masterHeight
    );
    canvasesToRelease.push(origRefCanvas);
    layers.push({
      name: '00_原片参考层',
      left: 0,
      top: 0,
      canvas: origRefCanvas,
      opacity: 1,
      hidden: false,
    });

    // 01_背景抽色精修层
    if (node3B?.dataUrl) {
      const bgCanvas = await resampleToCanvas(
        node3B.dataUrl,
        masterWidth,
        masterHeight
      );
      canvasesToRelease.push(bgCanvas);
      layers.push({
        name: '01_背景抽色精修层',
        left: 0,
        top: 0,
        canvas: bgCanvas,
        opacity: 1,
        hidden: false,
      });
    }

    // 02_4K透明精修人物层
    if (node3A?.dataUrl) {
      const subjCanvas = await resampleToCanvas(
        node3A.dataUrl,
        masterWidth,
        masterHeight
      );
      canvasesToRelease.push(subjCanvas);
      layers.push({
        name: '02_4K透明精修人物层',
        left: 0,
        top: 0,
        canvas: subjCanvas,
        opacity: 1,
        hidden: false,
      });
    }

    // 03_4K合图融光成片
    if (node4?.dataUrl) {
      const comp4Canvas = await resampleToCanvas(
        node4.dataUrl,
        masterWidth,
        masterHeight
      );
      canvasesToRelease.push(comp4Canvas);
      layers.push({
        name: '03_4K合图融光成片',
        left: 0,
        top: 0,
        canvas: comp4Canvas,
        opacity: 1,
        hidden: false,
      });
    }

    // 04_8K终稿成片 (only if generated)
    if (node5_8k?.dataUrl) {
      const comp8kCanvas = await resampleToCanvas(
        node5_8k.dataUrl,
        masterWidth,
        masterHeight
      );
      canvasesToRelease.push(comp8kCanvas);
      layers.push({
        name: '04_8K终稿成片',
        left: 0,
        top: 0,
        canvas: comp8kCanvas,
        opacity: 1,
        hidden: false,
      });
    }

    // 05_高清特写精修脸层 (feathered Node 4B patch at exact master-scaled coordinates)
    if (node4B?.facePatchMeta?.featheredPatchDataUrl) {
      const meta = node4B.facePatchMeta;
      const masterPatchRect = projectNormalizedRectToPixels(
        meta.clampedNormRect,
        masterWidth,
        masterHeight
      );
      const faceCanvas = await resampleToCanvas(
        meta.featheredPatchDataUrl,
        masterPatchRect.width,
        masterPatchRect.height
      );
      canvasesToRelease.push(faceCanvas);
      layers.push({
        name: '05_高清特写精修脸层',
        left: masterPatchRect.x,
        top: masterPatchRect.y,
        canvas: faceCanvas,
        opacity: 1,
        hidden: false,
      });
    }

    // 06_原片五官保底层_黑蒙版擦回 (REAL all-black Photoshop layer mask, never hidden/opacity=0)
    const origBackupCanvas = await resampleToCanvas(
      sourcePhoto.fullResObjectUrl,
      masterWidth,
      masterHeight
    );
    const blackMaskCanvas = createSolidBlackMaskCanvas(masterWidth, masterHeight);
    canvasesToRelease.push(origBackupCanvas, blackMaskCanvas);
    layers.push({
      name: '06_原片五官保底层_黑蒙版擦回',
      left: 0,
      top: 0,
      canvas: origBackupCanvas,
      opacity: 1,
      hidden: false,
      mask: {
        top: 0,
        left: 0,
        right: masterWidth,
        bottom: masterHeight,
        defaultColor: 0,
        disabled: false,
        canvas: blackMaskCanvas,
      },
    });

    // 07_前景柔光氛围层 (only if generated, blendMode: 'screen')
    if (node5Fx?.dataUrl) {
      const fxCanvas = await resampleToCanvas(
        node5Fx.dataUrl,
        masterWidth,
        masterHeight
      );
      canvasesToRelease.push(fxCanvas);
      layers.push({
        name: '07_前景柔光氛围层',
        left: 0,
        top: 0,
        canvas: fxCanvas,
        blendMode: 'screen',
        opacity: 1,
        hidden: false,
      });
    }

    const psd: Psd = {
      width: masterWidth,
      height: masterHeight,
      channels: 4,
      bitsPerChannel: 8,
      colorMode: 3, // RGB
      children: layers,
    };

    const arrayBuffer = writePsd(psd, { generateThumbnail: false });
    const blob = new Blob([arrayBuffer], { type: 'application/octet-stream' });
    const baseName = sourcePhoto.name.replace(/\.[^.]+$/, '') || 'cospro_retouch';
    triggerBlobDownload(blob, `${baseName}_CosPro_分层精修.psd`);
  } finally {
    for (const c of canvasesToRelease) {
      releaseCanvas(c);
    }
  }
}

export async function exportAllPngsZip({
  sourcePhoto,
  outputs,
}: PsdExportInput): Promise<void> {
  const zip = new JSZip();
  const folder = zip.folder('CosPro_分层输出') ?? zip;

  const entries: Array<{ id: NodeId; filename: string }> = [
    { id: '1A', filename: 'Node1A_纯净背景板.png' },
    { id: '1B', filename: 'Node1B_透明人物抠层.png' },
    { id: '2', filename: 'Node2_结构精雕初修.png' },
    { id: '3A', filename: 'Node3A_4K人像质感迁移.png' },
    { id: '3B', filename: 'Node3B_背景氛围迁移.png' },
    { id: '4', filename: 'Node4_4K合图融光成片.png' },
    { id: '4B', filename: 'Node4B_2K脸部高清特写.png' },
    { id: '5-8K', filename: 'Node5_8K终稿成片.png' },
    { id: '5-FX', filename: 'Node5_透明前景光效层.png' },
  ];

  let added = 0;
  for (const item of entries) {
    const result = outputs[item.id];
    if (result?.dataUrl) {
      const blob = await dataUrlToPngBlob(result.dataUrl);
      folder.file(item.filename, blob);
      added++;
    }
    if (item.id === '4B' && result?.facePatchMeta?.featheredPatchDataUrl) {
      const patchBlob = await dataUrlToPngBlob(
        result.facePatchMeta.featheredPatchDataUrl
      );
      folder.file('Node4B_羽化脸部拼回切片.png', patchBlob);
    }
  }

  if (added === 0) {
    throw new Error('当前暂无可导出的节点成片。');
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  const baseName = sourcePhoto.name.replace(/\.[^.]+$/, '') || 'cospro_export';
  triggerBlobDownload(zipBlob, `${baseName}_CosPro_全节点PNG.zip`);
}

export async function downloadSinglePng(
  dataUrl: string,
  filename: string
): Promise<void> {
  const blob = await dataUrlToPngBlob(dataUrl);
  triggerBlobDownload(blob, filename);
}
