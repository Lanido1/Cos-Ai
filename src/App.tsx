import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Settings2, AlertCircle } from 'lucide-react';
import type {
  ApiSettings,
  NodeId,
  NodeResult,
  NormalizedRect,
  StudioControls,
  SupplementalPrompts,
  UploadedPhoto,
} from './types/studio';
import {
  checkGeminiServerStatus,
  callNodeApi,
  loadApiSettings,
  saveApiSettings,
} from './services/apiClient';
import {
  exportAllPngsZip,
  exportMultilayerPsd,
  downloadSinglePng,
} from './services/psdExporter';
import { getNodeAspectRatio } from './utils/aspectRatio';
import {
  createDefaultFaceBox,
  expandAndClampFaceBox,
  projectNormalizedRectToPixels,
} from './utils/coordinates';
import {
  blendFacePatchOntoComposite,
  createEllipticalFeatheredPatch,
  cropNormalizedRectToPng,
  floodFillEdgeBackgroundRemoval,
  inspectPngAlpha,
  loadImageElement,
  processUploadedPhoto,
} from './utils/imageProcessing';
import {
  createInitialNodeResults,
  estimatePipelineCost,
} from './utils/pipelineState';
import { buildNodePrompt, getNodeResolution } from './utils/prompts';
import { ApiSettingsDrawer } from './components/ApiSettingsDrawer';
import { UploadPanel } from './components/UploadPanel';
import { ControlPanel } from './components/ControlPanel';
import { PipelineBoard } from './components/PipelineBoard';
import { ComparisonViewer } from './components/ComparisonViewer';

const INITIAL_CONTROLS: StudioControls = {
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

const INITIAL_SUPPLEMENTAL_PROMPTS: SupplementalPrompts = {
  '1A': '',
  '1B': '',
  '2': '',
  '3A': '',
  '3B': '',
  '4': '',
  '4B': '',
  '5-8K': '',
  '5-FX': '',
};

const TRANSPARENT_NODES = new Set<NodeId>(['1B', '2', '3A', '5-FX']);

export default function App() {
  const [apiSettings, setApiSettings] = useState<ApiSettings>(() => loadApiSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [geminiServerConfigured, setGeminiServerConfigured] = useState(false);

  const [sourcePhoto, setSourcePhoto] = useState<UploadedPhoto | null>(null);
  const [referencePhoto, setReferencePhoto] = useState<UploadedPhoto | null>(null);
  const [isProcessingUpload, setIsProcessingUpload] = useState(false);

  const [faceBox, setFaceBox] = useState<NormalizedRect>({
    x: 0.36,
    y: 0.1,
    width: 0.28,
    height: 0.28,
  });

  const [controls, setControls] = useState<StudioControls>(INITIAL_CONTROLS);
  const [supplementalPrompts, setSupplementalPrompts] = useState<SupplementalPrompts>(
    INITIAL_SUPPLEMENTAL_PROMPTS
  );
  const [outputs, setOutputs] = useState<Record<NodeId, NodeResult>>(createInitialNodeResults);

  const [isRunning, setIsRunning] = useState(false);
  const [isPausedAfterNode2, setIsPausedAfterNode2] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [isExportingPsd, setIsExportingPsd] = useState(false);
  const [isExportingZip, setIsExportingZip] = useState(false);

  // Mutable ref mirrors so async pipeline execution NEVER reads stale closures
  const apiSettingsRef = useRef(apiSettings);
  const sourcePhotoRef = useRef(sourcePhoto);
  const referencePhotoRef = useRef(referencePhoto);
  const faceBoxRef = useRef(faceBox);
  const controlsRef = useRef(controls);
  const supplementalPromptsRef = useRef(supplementalPrompts);
  const outputsRef = useRef(outputs);
  // Keep raw unpatched Node 4 PNG so re-running Node 4B never double-blends
  const rawNode4DataUrlRef = useRef<string | null>(null);

  apiSettingsRef.current = apiSettings;
  sourcePhotoRef.current = sourcePhoto;
  referencePhotoRef.current = referencePhoto;
  faceBoxRef.current = faceBox;
  controlsRef.current = controls;
  supplementalPromptsRef.current = supplementalPrompts;
  outputsRef.current = outputs;

  useEffect(() => {
    checkGeminiServerStatus().then((status) => {
      setGeminiServerConfigured(status.configured);
    });
  }, []);

  // Revoke ObjectURLs cleanly on unmount
  useEffect(() => {
    return () => {
      if (sourcePhotoRef.current?.fullResObjectUrl) {
        URL.revokeObjectURL(sourcePhotoRef.current.fullResObjectUrl);
      }
      if (referencePhotoRef.current?.fullResObjectUrl) {
        URL.revokeObjectURL(referencePhotoRef.current.fullResObjectUrl);
      }
    };
  }, []);

  const updateApiSettings = useCallback((next: ApiSettings) => {
    apiSettingsRef.current = next;
    setApiSettings(next);
    saveApiSettings(next);
  }, []);

  const updateControls = useCallback((next: StudioControls) => {
    controlsRef.current = next;
    setControls(next);
  }, []);

  const updateFaceBox = useCallback((next: NormalizedRect) => {
    faceBoxRef.current = next;
    setFaceBox(next);
  }, []);

  const updateSupplementalPrompt = useCallback((nodeId: NodeId, value: string) => {
    const next = { ...supplementalPromptsRef.current, [nodeId]: value };
    supplementalPromptsRef.current = next;
    setSupplementalPrompts(next);
  }, []);

  const setNodeOutput = useCallback((nodeId: NodeId, patch: Partial<NodeResult>) => {
    const prev = outputsRef.current[nodeId];
    const updated: NodeResult = {
      ...prev,
      ...patch,
      nodeId,
      updatedAt: Date.now(),
    };
    const nextOutputs = { ...outputsRef.current, [nodeId]: updated };
    outputsRef.current = nextOutputs;
    setOutputs(nextOutputs);
    return updated;
  }, []);

  const handleSelectSourceFile = useCallback(async (file: File) => {
    setIsProcessingUpload(true);
    setGlobalError(null);
    try {
      const processed = await processUploadedPhoto(file);
      if (sourcePhotoRef.current?.fullResObjectUrl) {
        URL.revokeObjectURL(sourcePhotoRef.current.fullResObjectUrl);
      }
      sourcePhotoRef.current = processed;
      setSourcePhoto(processed);

      const defaultBox = createDefaultFaceBox(
        processed.naturalWidth,
        processed.naturalHeight
      );
      faceBoxRef.current = defaultBox;
      setFaceBox(defaultBox);

      // Reset cached outputs for new source photo
      const reset = createInitialNodeResults();
      outputsRef.current = reset;
      rawNode4DataUrlRef.current = null;
      setOutputs(reset);
      setIsPausedAfterNode2(false);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '原片读取失败');
    } finally {
      setIsProcessingUpload(false);
    }
  }, []);

  const handleSelectReferenceFile = useCallback(async (file: File) => {
    setIsProcessingUpload(true);
    setGlobalError(null);
    try {
      const processed = await processUploadedPhoto(file);
      if (referencePhotoRef.current?.fullResObjectUrl) {
        URL.revokeObjectURL(referencePhotoRef.current.fullResObjectUrl);
      }
      referencePhotoRef.current = processed;
      setReferencePhoto(processed);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '质感参考图读取失败');
    } finally {
      setIsProcessingUpload(false);
    }
  }, []);

  /**
   * Executes a single node reading strictly from current ref mirrors.
   * Returns true on success, false if stopped on error or CORS manual intervention.
   */
  const executeSingleNode = useCallback(
    async (nodeId: NodeId): Promise<boolean> => {
      const src = sourcePhotoRef.current;
      const ref = referencePhotoRef.current;
      const ctrl = controlsRef.current;
      const settings = apiSettingsRef.current;
      const currentOutputs = outputsRef.current;
      const extraInstruction = supplementalPromptsRef.current[nodeId] || '';

      if (!src) {
        setNodeOutput(nodeId, { status: 'error', error: '请先上传原片。' });
        return false;
      }

      const startMs = performance.now();
      setNodeOutput(nodeId, {
        status: 'running',
        error: undefined,
        remoteUrlForCorsFallback: undefined,
      });

      try {
        const aspectRatio = getNodeAspectRatio(nodeId, src.mappedAspectRatio);
        const imageSize = getNodeResolution(nodeId, ctrl.resolutionMode);
        const prompt = buildNodePrompt(nodeId, ctrl, extraInstruction);

        let inputImages: string[] = [];
        let pendingFaceNormRect: NormalizedRect | null = null;

        switch (nodeId) {
          case '1A':
          case '1B':
            inputImages = [src.workingPngDataUrl];
            break;
          case '2': {
            const node1B = currentOutputs['1B']?.dataUrl;
            if (!node1B) throw new Error('缺少 Node 1B 透明人物输出。');
            inputImages = [node1B];
            break;
          }
          case '3A': {
            const node2 = currentOutputs['2']?.dataUrl;
            if (!node2) throw new Error('缺少 Node 2 初修人物输出。');
            if (!ref) throw new Error('请先上传质感参考图。');
            inputImages = [node2, ref.workingPngDataUrl];
            break;
          }
          case '3B': {
            const node1A = currentOutputs['1A']?.dataUrl;
            if (!node1A) throw new Error('缺少 Node 1A 背景板输出。');
            if (ctrl.backgroundStrategy === 'match_reference') {
              if (!ref) throw new Error('跟随参考图抽色策略需上传参考图。');
              inputImages = [node1A, ref.workingPngDataUrl];
            } else {
              inputImages = [node1A];
            }
            break;
          }
          case '4': {
            const node3A = currentOutputs['3A']?.dataUrl;
            const node3B = currentOutputs['3B']?.dataUrl;
            if (!node3A || !node3B) throw new Error('需先完成 Node 3A 与 Node 3B。');
            if (!ref) throw new Error('请先上传质感参考图。');
            inputImages = [node3A, node3B, ref.workingPngDataUrl];
            break;
          }
          case '4B': {
            const baseNode4Url =
              rawNode4DataUrlRef.current || currentOutputs['4']?.dataUrl;
            if (!baseNode4Url) throw new Error('需先完成 Node 4 合图。');
            if (!ref) throw new Error('请先上传质感参考图。');

            const { clampedNormRect } = expandAndClampFaceBox(
              faceBoxRef.current,
              src.naturalWidth,
              src.naturalHeight,
              0.15
            );
            pendingFaceNormRect = clampedNormRect;

            const [origCrop, node4Crop] = await Promise.all([
              cropNormalizedRectToPng(src.fullResObjectUrl, clampedNormRect),
              cropNormalizedRectToPng(baseNode4Url, clampedNormRect),
            ]);

            inputImages = [origCrop.dataUrl, node4Crop.dataUrl, ref.workingPngDataUrl];
            break;
          }
          case '5-8K': {
            const finalBase = currentOutputs['4']?.dataUrl;
            if (!finalBase) throw new Error('请先完成 Node 4 主流程合图。');
            inputImages = [finalBase];
            break;
          }
          case '5-FX': {
            const finalBase = currentOutputs['4']?.dataUrl;
            if (!finalBase) throw new Error('请先完成 Node 4 主流程合图。');
            inputImages = [finalBase];
            break;
          }
        }

        const response = await callNodeApi({
          settings,
          nodeId,
          prompt,
          images: inputImages,
          aspectRatio,
          imageSize,
        });

        if (response.kind === 'cors_blocked') {
          setNodeOutput(nodeId, {
            status: 'cors_manual_needed',
            remoteUrlForCorsFallback: response.remoteUrl,
            error: response.message,
            elapsedMs: performance.now() - startMs,
          });
          return false;
        }

        const dataUrl = response.dataUrl;
        const { width, height, hasAlpha } = await inspectPngAlpha(dataUrl);
        const isTransparentExpected = TRANSPARENT_NODES.has(nodeId);
        const needsAlphaWarning =
          isTransparentExpected && settings.provider === 'openai_relay' && !hasAlpha;

        if (nodeId === '4') {
          rawNode4DataUrlRef.current = dataUrl;
        }

        if (nodeId === '4B' && pendingFaceNormRect) {
          const baseNode4Url =
            rawNode4DataUrlRef.current || outputsRef.current['4']?.dataUrl;
          const node4Width = outputsRef.current['4']?.width || width;
          const node4Height = outputsRef.current['4']?.height || height;

          if (baseNode4Url) {
            const targetPatchPx = projectNormalizedRectToPixels(
              pendingFaceNormRect,
              node4Width,
              node4Height
            );
            const featheredPatchDataUrl = await createEllipticalFeatheredPatch(
              dataUrl,
              targetPatchPx.width,
              targetPatchPx.height
            );
            const blended = await blendFacePatchOntoComposite(
              baseNode4Url,
              featheredPatchDataUrl,
              pendingFaceNormRect
            );

            setNodeOutput('4', {
              dataUrl: blended.dataUrl,
              width: blended.width,
              height: blended.height,
            });

            setNodeOutput('4B', {
              status: 'completed',
              dataUrl,
              width,
              height,
              elapsedMs: performance.now() - startMs,
              hasAlpha: false,
              needsAlphaWarning: false,
              floodFillApplied: false,
              facePatchMeta: {
                clampedNormRect: pendingFaceNormRect,
                featheredPatchDataUrl,
                featheredPatchWidth: targetPatchPx.width,
                featheredPatchHeight: targetPatchPx.height,
                rawPatchDataUrl: dataUrl,
              },
            });
            return true;
          }
        }

        setNodeOutput(nodeId, {
          status: 'completed',
          dataUrl,
          width,
          height,
          elapsedMs: performance.now() - startMs,
          hasAlpha,
          needsAlphaWarning,
          floodFillApplied: false,
          originalDataUrlBeforeAlphaFix: undefined,
        });
        return true;
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : '节点执行失败';
        setNodeOutput(nodeId, {
          status: 'error',
          error: message,
          elapsedMs: performance.now() - startMs,
        });
        return false;
      }
    },
    [setNodeOutput]
  );

  const runStage3And4 = useCallback(async () => {
    const [ok3A, ok3B] = await Promise.all([
      executeSingleNode('3A'),
      executeSingleNode('3B'),
    ]);
    if (!ok3A || !ok3B) return;

    const ok4 = await executeSingleNode('4');
    if (!ok4) return;

    if (controlsRef.current.enableFacePatch) {
      await executeSingleNode('4B');
    }
  }, [executeSingleNode]);

  const handleRunFullPipeline = useCallback(async () => {
    if (!sourcePhotoRef.current || !referencePhotoRef.current) {
      setGlobalError('请先上传原片和质感参考图。');
      return;
    }
    setGlobalError(null);
    setIsRunning(true);
    setIsPausedAfterNode2(false);

    try {
      // Node 1A & 1B run concurrently
      const [ok1A, ok1B] = await Promise.all([
        executeSingleNode('1A'),
        executeSingleNode('1B'),
      ]);
      if (!ok1A || !ok1B) return;

      // Node 2
      const ok2 = await executeSingleNode('2');
      if (!ok2) return;

      if (controlsRef.current.runMode === 'pause_after_node2') {
        setNodeOutput('2', { status: 'paused' });
        setIsPausedAfterNode2(true);
        return;
      }

      await runStage3And4();
    } finally {
      setIsRunning(false);
    }
  }, [executeSingleNode, runStage3And4, setNodeOutput]);

  const handleResumeAfterNode2 = useCallback(async () => {
    setGlobalError(null);
    setIsRunning(true);
    setIsPausedAfterNode2(false);
    if (outputsRef.current['2']?.dataUrl) {
      setNodeOutput('2', { status: 'completed' });
    }
    try {
      await runStage3And4();
    } finally {
      setIsRunning(false);
    }
  }, [runStage3And4, setNodeOutput]);

  const handleRerunSingleNode = useCallback(
    async (nodeId: NodeId) => {
      setGlobalError(null);
      setIsRunning(true);
      try {
        const ok = await executeSingleNode(nodeId);
        if (ok && nodeId === '2' && isPausedAfterNode2) {
          setNodeOutput('2', { status: 'paused' });
        }
      } finally {
        setIsRunning(false);
      }
    },
    [executeSingleNode, isPausedAfterNode2, setNodeOutput]
  );

  const handleToggleFloodFillAlpha = useCallback(
    async (nodeId: NodeId) => {
      const current = outputsRef.current[nodeId];
      if (!current?.dataUrl) return;

      if (current.floodFillApplied && current.originalDataUrlBeforeAlphaFix) {
        const restored = current.originalDataUrlBeforeAlphaFix;
        const info = await inspectPngAlpha(restored);
        setNodeOutput(nodeId, {
          dataUrl: restored,
          width: info.width,
          height: info.height,
          hasAlpha: info.hasAlpha,
          floodFillApplied: false,
          originalDataUrlBeforeAlphaFix: undefined,
        });
        return;
      }

      const originalUrl = current.dataUrl;
      const fixed = await floodFillEdgeBackgroundRemoval(originalUrl, 32);
      setNodeOutput(nodeId, {
        dataUrl: fixed.dataUrl,
        width: fixed.width,
        height: fixed.height,
        hasAlpha: true,
        floodFillApplied: true,
        originalDataUrlBeforeAlphaFix: originalUrl,
      });
    },
    [setNodeOutput]
  );

  const handleManualUploadNodeResult = useCallback(
    async (nodeId: NodeId, file: File) => {
      const objectUrl = URL.createObjectURL(file);
      try {
        const img = await loadImageElement(objectUrl);
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 初始化失败');
        ctx.drawImage(img, 0, 0);
        const pngDataUrl = canvas.toDataURL('image/png');
        canvas.width = 0;
        canvas.height = 0;

        const { width, height, hasAlpha } = await inspectPngAlpha(pngDataUrl);
        if (nodeId === '4') {
          rawNode4DataUrlRef.current = pngDataUrl;
        }
        setNodeOutput(nodeId, {
          status: 'completed',
          dataUrl: pngDataUrl,
          width,
          height,
          hasAlpha,
          needsAlphaWarning:
            TRANSPARENT_NODES.has(nodeId) &&
            apiSettingsRef.current.provider === 'openai_relay' &&
            !hasAlpha,
          remoteUrlForCorsFallback: undefined,
          error: undefined,
        });
      } catch (err) {
        setGlobalError(err instanceof Error ? err.message : '回填图片失败');
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    },
    [setNodeOutput]
  );

  const handleDownloadNodePng = useCallback(async (nodeId: NodeId) => {
    const result = outputsRef.current[nodeId];
    if (!result?.dataUrl) return;
    const base = sourcePhotoRef.current?.name.replace(/\.[^.]+$/, '') || 'cospro';
    await downloadSinglePng(result.dataUrl, `${base}_Node${nodeId}.png`);
  }, []);

  const handleExportPsd = useCallback(async () => {
    if (!sourcePhotoRef.current) return;
    setIsExportingPsd(true);
    setGlobalError(null);
    try {
      await exportMultilayerPsd({
        sourcePhoto: sourcePhotoRef.current,
        outputs: outputsRef.current,
      });
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '导出多层 PSD 失败');
    } finally {
      setIsExportingPsd(false);
    }
  }, []);

  const handleExportZip = useCallback(async () => {
    if (!sourcePhotoRef.current) return;
    setIsExportingZip(true);
    setGlobalError(null);
    try {
      await exportAllPngsZip({
        sourcePhoto: sourcePhotoRef.current,
        outputs: outputsRef.current,
      });
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '打包 ZIP 下载失败');
    } finally {
      setIsExportingZip(false);
    }
  }, []);

  const costEstimate = useMemo(
    () =>
      estimatePipelineCost(
        controls.resolutionMode,
        controls.enableFacePatch,
        Boolean(outputs['5-8K']?.dataUrl),
        Boolean(outputs['5-FX']?.dataUrl),
        apiSettings.provider
      ),
    [
      controls.resolutionMode,
      controls.enableFacePatch,
      outputs,
      apiSettings.provider,
    ]
  );

  const finalCompareUrl =
    outputs['5-8K']?.dataUrl || outputs['4']?.dataUrl || null;
  const finalCompareLabel = outputs['5-8K']?.dataUrl
    ? 'Node 5 8K 终稿'
    : controls.enableFacePatch && outputs['4B']?.dataUrl
      ? 'Node 4 + 4B 脸部精修合图'
      : 'Node 4 4K 合图';

  return (
    <div className="min-h-screen bg-[#0B0C10] text-zinc-100">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0B0C10]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-3.5">
          <a
            href="#top"
            className="text-base font-bold tracking-tight text-zinc-100 whitespace-nowrap shrink-0"
          >
            CosPro Studio
          </a>

          <nav
            aria-label="主工作区导航"
            className="hidden items-center gap-6 text-xs font-medium text-zinc-400 md:flex"
          >
            <a
              href="#upload-section"
              className="transition-colors hover:text-zinc-100 whitespace-nowrap shrink-0"
            >
              素材导入
            </a>
            <a
              href="#controls-section"
              className="transition-colors hover:text-zinc-100 whitespace-nowrap shrink-0"
            >
              精修控制台
            </a>
            <a
              href="#pipeline-section"
              className="transition-colors hover:text-zinc-100 whitespace-nowrap shrink-0"
            >
              流水线节点
            </a>
            <a
              href="#inspection-section"
              className="transition-colors hover:text-zinc-100 whitespace-nowrap shrink-0"
            >
              成片对比
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#13151B] px-3.5 py-2 text-xs font-medium text-zinc-100 transition-colors hover:border-[#E2B75B]/50 hover:bg-[#1A1D26] whitespace-nowrap shrink-0"
            >
              <Settings2 className="h-3.5 w-3.5 text-[#E2B75B]" />
              API 设置
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="mx-auto max-w-7xl space-y-6 px-6 py-6">
        {/* Studio Title & Live Provider / Cost Summary Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-zinc-100 sm:text-2xl">
              CosPro Studio — 全流程 Cosplay 分层精修与质感迁移
            </h1>
            <p className="mt-1 text-xs text-zinc-400">
              商业级 5 节点分层拆解、中性灰立体塑形、2K 脸部羽化拼回与真·黑蒙版多层 PSD 工作台
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-300">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="text-left transition-colors hover:text-[#E2B75B]"
            >
              当前引擎：
              <span className="font-mono font-medium text-zinc-100">
                {apiSettings.provider === 'gemini'
                  ? 'Google 官方 Gemini API (gemini-nano-banana-3)'
                  : `第三方中转 (${apiSettings.relay.modelId || '未设模型'})`}
              </span>
            </button>
            <span aria-hidden="true" className="text-zinc-600">
              |
            </span>
            <span className="font-mono tabular-nums text-zinc-300">
              预估单次开销：<span className="text-[#E2B75B]">{costEstimate.summaryLabel}</span>
            </span>
          </div>
        </div>

        {globalError && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{globalError}</span>
            </div>
            <button
              type="button"
              onClick={() => setGlobalError(null)}
              className="text-rose-300 hover:text-white"
            >
              关闭
            </button>
          </div>
        )}

        <UploadPanel
          sourcePhoto={sourcePhoto}
          referencePhoto={referencePhoto}
          faceBox={faceBox}
          enableFacePatch={controls.enableFacePatch}
          onToggleFacePatch={(enabled) =>
            updateControls({ ...controls, enableFacePatch: enabled })
          }
          onChangeFaceBox={updateFaceBox}
          onSelectSourceFile={handleSelectSourceFile}
          onSelectReferenceFile={handleSelectReferenceFile}
          isProcessingUpload={isProcessingUpload}
        />

        <ControlPanel
          controls={controls}
          onChange={updateControls}
          onRunPipeline={handleRunFullPipeline}
          onResumeAfterNode2={handleResumeAfterNode2}
          onRerunNode2={() => handleRerunSingleNode('2')}
          isRunning={isRunning}
          isPausedAfterNode2={isPausedAfterNode2}
          canStartPipeline={Boolean(sourcePhoto && referencePhoto)}
        />

        <PipelineBoard
          sourcePhoto={sourcePhoto}
          referencePhoto={referencePhoto}
          controls={controls}
          outputs={outputs}
          supplementalPrompts={supplementalPrompts}
          faceBox={faceBox}
          onChangeFaceBox={updateFaceBox}
          onChangeSupplementalPrompt={updateSupplementalPrompt}
          onRerunNode={handleRerunSingleNode}
          onToggleFloodFillAlpha={handleToggleFloodFillAlpha}
          onManualUploadNodeResult={handleManualUploadNodeResult}
          onDownloadNodePng={handleDownloadNodePng}
          onExportPsd={handleExportPsd}
          onExportZip={handleExportZip}
          isExportingPsd={isExportingPsd}
          isExportingZip={isExportingZip}
          isPipelineRunning={isRunning}
        />

        <ComparisonViewer
          beforeUrl={sourcePhoto?.fullResObjectUrl || null}
          afterUrl={finalCompareUrl}
          afterLabel={finalCompareLabel}
        />
      </main>

      <ApiSettingsDrawer
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={apiSettings}
        onChange={updateApiSettings}
        geminiServerConfigured={geminiServerConfigured}
      />
    </div>
  );
}
