import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ChevronDown,
  ChevronUp,
  Download,
  Eraser,
  ExternalLink,
  Focus,
  Layers,
  Loader2,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';
import type {
  NodeId,
  NodeResult,
  NormalizedRect,
  StudioControls,
  SupplementalPrompts,
  UploadedPhoto,
} from '../types/studio';
import { NODE_BACKGROUND_MODE, getNodeResolution } from '../utils/prompts';
import { PIPELINE_NODES, canRunSingleNode } from '../utils/pipelineState';
import { FaceBoxEditor } from './FaceBoxEditor';

interface PipelineBoardProps {
  sourcePhoto: UploadedPhoto | null;
  referencePhoto: UploadedPhoto | null;
  controls: StudioControls;
  outputs: Record<NodeId, NodeResult>;
  supplementalPrompts: SupplementalPrompts;
  faceBox: NormalizedRect;
  onChangeFaceBox: (next: NormalizedRect) => void;
  onChangeSupplementalPrompt: (nodeId: NodeId, value: string) => void;
  onRerunNode: (nodeId: NodeId) => void;
  onToggleFloodFillAlpha: (nodeId: NodeId) => void;
  onManualUploadNodeResult: (nodeId: NodeId, file: File) => void;
  onDownloadNodePng: (nodeId: NodeId) => void;
  onExportPsd: () => void;
  onExportZip: () => void;
  isExportingPsd: boolean;
  isExportingZip: boolean;
  isPipelineRunning: boolean;
}

const TRANSPARENT_SET = new Set<NodeId>(['1B', '2', '3A', '5-FX']);

interface NodeCardProps {
  nodeId: NodeId;
  stageLabel: string;
  title: string;
  subtitle: string;
  result: NodeResult;
  controls: StudioControls;
  supplementalPrompt: string;
  canRun: { ok: boolean; reason?: string };
  isPipelineRunning: boolean;
  onChangePrompt: (value: string) => void;
  onRerun: () => void;
  onToggleAlphaFix: () => void;
  onManualUpload: (file: File) => void;
  onDownload: () => void;
  faceBox?: NormalizedRect;
  onChangeFaceBox?: (next: NormalizedRect) => void;
}

function PipelineNodeCard({
  nodeId,
  stageLabel,
  title,
  subtitle,
  result,
  controls,
  supplementalPrompt,
  canRun,
  isPipelineRunning,
  onChangePrompt,
  onRerun,
  onToggleAlphaFix,
  onManualUpload,
  onDownload,
  faceBox,
  onChangeFaceBox,
}: NodeCardProps) {
  const [promptOpen, setPromptOpen] = useState(false);
  const [editingFaceOnNode4, setEditingFaceOnNode4] = useState(false);
  const manualInputRef = useRef<HTMLInputElement | null>(null);

  const isTransparentNode = TRANSPARENT_SET.has(nodeId);
  const resolution = getNodeResolution(nodeId, controls.resolutionMode);
  const bgMode = NODE_BACKGROUND_MODE[nodeId];

  const statusText =
    result.status === 'running'
      ? '处理中'
      : result.status === 'completed'
        ? '已完成'
        : result.status === 'paused'
          ? '已暂停待确认'
          : result.status === 'cors_manual_needed'
            ? '需手动回填'
            : result.status === 'error'
              ? '失败'
              : '等待运行';

  const statusColor =
    result.status === 'running'
      ? 'text-[#E2B75B]'
      : result.status === 'completed'
        ? 'text-emerald-400'
        : result.status === 'paused'
          ? 'text-sky-400'
          : result.status === 'error' || result.status === 'cors_manual_needed'
            ? 'text-rose-400'
            : 'text-zinc-500';

  return (
    <article
      data-testid={`node-card-${nodeId}`}
      className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#13151B] p-4"
    >
      <div>
        {/* Header */}
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-400">
              <span className="font-mono font-semibold text-[#E2B75B]">{stageLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{resolution}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{bgMode}</span>
              <span aria-hidden="true">·</span>
              <span className={`font-medium ${statusColor}`}>{statusText}</span>
            </div>
            <h3 className="mt-1 text-sm font-semibold text-zinc-100">{title}</h3>
            <p className="mt-0.5 text-xs text-zinc-400">{subtitle}</p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {nodeId === '4' &&
              result.dataUrl &&
              controls.enableFacePatch &&
              faceBox &&
              onChangeFaceBox && (
                <button
                  type="button"
                  onClick={() => setEditingFaceOnNode4((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    editingFaceOnNode4
                      ? 'border-[#E2B75B] bg-[#E2B75B]/15 text-[#FDE68A]'
                      : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10'
                  }`}
                >
                  <Focus className="h-3 w-3" />
                  {editingFaceOnNode4 ? '完成框选' : '调整脸部框'}
                </button>
              )}

            {result.dataUrl && (
              <button
                type="button"
                onClick={onDownload}
                aria-label={`下载 ${stageLabel} PNG`}
                title="下载该节点 PNG"
                className="rounded-md border border-white/10 bg-white/5 p-1.5 text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={onRerun}
              disabled={!canRun.ok || isPipelineRunning || result.status === 'running'}
              title={canRun.ok ? `使用上游缓存单步重跑 ${stageLabel}` : canRun.reason}
              className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
            >
              {result.status === 'running' ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <RotateCcw className="h-3 w-3" />
              )}
              单步重跑
            </button>
          </div>
        </div>

        {/* Preview Stage */}
        {nodeId === '4' && editingFaceOnNode4 && result.dataUrl && faceBox && onChangeFaceBox ? (
          <FaceBoxEditor
            imageUrl={result.dataUrl}
            alt="Node 4 合图脸部特写框微调"
            naturalWidth={result.width}
            naturalHeight={result.height}
            faceBox={faceBox}
            onChange={onChangeFaceBox}
            enabled={true}
            compact={true}
          />
        ) : (
          <div
            className={`relative flex h-60 w-full items-center justify-center overflow-hidden rounded-lg border border-white/10 ${
              isTransparentNode ? 'alpha-studio-grid' : 'bg-[#08090C]'
            }`}
          >
            {result.status === 'running' ? (
              <div className="flex flex-col items-center gap-2 text-xs text-zinc-300">
                <Loader2 className="h-6 w-6 animate-spin text-[#E2B75B]" />
                <span>正在调用模型生成 {resolution} 图层...</span>
              </div>
            ) : result.dataUrl ? (
              <img
                src={result.dataUrl}
                alt={`${stageLabel} ${title} 预览`}
                referrerPolicy="no-referrer"
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="px-4 text-center text-xs text-zinc-500">
                {result.status === 'error'
                  ? '生成失败，请检查错误信息后重试'
                  : '等待上游节点或点击「一键执行全流程」'}
              </div>
            )}
          </div>
        )}

        {/* Metrics & Alpha Warning */}
        {result.dataUrl && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
            <span className="font-mono tabular-nums">
              {result.width}×{result.height}px · {(result.elapsedMs / 1000).toFixed(1)}s
              {isTransparentNode && (
                <>
                  {' '}
                  · {result.hasAlpha ? '真透明 Alpha 通道' : '无透明通道'}
                </>
              )}
            </span>

            {isTransparentNode && result.needsAlphaWarning && (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 text-amber-400">
                  <AlertTriangle className="h-3 w-3" />
                  中转站剥离了透明通道
                </span>
                <button
                  type="button"
                  onClick={onToggleAlphaFix}
                  className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                    result.floodFillApplied
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-amber-500/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                  }`}
                >
                  <Eraser className="h-3 w-3" />
                  {result.floodFillApplied ? '已边缘洪泛去底（点击还原）' : '一键边缘洪泛去底'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* CORS Remote URL Fallback */}
        {result.status === 'cors_manual_needed' && result.remoteUrlForCorsFallback && (
          <div className="mt-3 space-y-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>{result.error}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <a
                href={result.remoteUrlForCorsFallback}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded border border-amber-400/40 bg-black/30 px-2.5 py-1 text-[11px] font-medium text-amber-100 hover:bg-black/50"
              >
                <ExternalLink className="h-3 w-3" />
                打开/下载远程成片
              </a>
              <button
                type="button"
                onClick={() => manualInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded bg-[#E2B75B] px-2.5 py-1 text-[11px] font-semibold text-[#0B0C10] hover:bg-[#ecc776]"
              >
                <Upload className="h-3 w-3" />
                上传回填至本节点
              </button>
              <input
                ref={manualInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onManualUpload(file);
                  e.target.value = '';
                }}
              />
            </div>
          </div>
        )}

        {/* Error Box */}
        {result.status === 'error' && result.error && (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-200">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
            <span>{result.error}</span>
          </div>
        )}
      </div>

      {/* Collapsible Step-Scoped Supplemental Instruction */}
      <div className="mt-3 border-t border-white/10 pt-2.5">
        <button
          type="button"
          onClick={() => setPromptOpen((v) => !v)}
          aria-expanded={promptOpen}
          className="flex w-full items-center justify-between text-left text-xs text-zinc-400 transition-colors hover:text-zinc-200"
        >
          <span>
            本步补充微调指令 (可选)
            {supplementalPrompt.trim() ? ' · 已填写' : ''}
          </span>
          {promptOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>

        {promptOpen && (
          <textarea
            rows={2}
            value={supplementalPrompt}
            onChange={(e) => onChangePrompt(e.target.value)}
            placeholder={`仅作用于 ${stageLabel}，不影响其他节点（例如：发丝再柔顺些 / 减少环境偏青）`}
            className="mt-2 w-full rounded-lg border border-white/10 bg-[#0B0C10] px-2.5 py-2 text-xs text-zinc-100 placeholder-zinc-600 focus:border-[#E2B75B] focus:outline-none"
          />
        )}
      </div>
    </article>
  );
}

export function PipelineBoard({
  sourcePhoto,
  referencePhoto,
  controls,
  outputs,
  supplementalPrompts,
  faceBox,
  onChangeFaceBox,
  onChangeSupplementalPrompt,
  onRerunNode,
  onToggleFloodFillAlpha,
  onManualUploadNodeResult,
  onDownloadNodePng,
  onExportPsd,
  onExportZip,
  isExportingPsd,
  isExportingZip,
  isPipelineRunning,
}: PipelineBoardProps) {
  const hasSource = Boolean(sourcePhoto);
  const hasRef = Boolean(referencePhoto);

  const visibleNodes = PIPELINE_NODES.filter(
    (node) => node.id !== '4B' || controls.enableFacePatch
  );

  const can8K = canRunSingleNode('5-8K', outputs, hasSource, hasRef, controls);
  const canFx = canRunSingleNode('5-FX', outputs, hasSource, hasRef, controls);
  const canExport = Boolean(outputs['4']?.dataUrl && sourcePhoto);

  return (
    <section
      id="pipeline-section"
      aria-labelledby="pipeline-heading"
      className="space-y-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="pipeline-heading" className="text-base font-semibold text-zinc-100">
          03. 5 节点分层精修流水线
        </h2>
        <span className="text-xs text-zinc-400">
          Node 1A/1B 与 Node 3A/3B 均采用 Promise.all 并发执行 · 支持任意节点单步重跑
        </span>
      </div>

      {/* Node 1..4B Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {visibleNodes.map((node) => (
          <PipelineNodeCard
            key={node.id}
            nodeId={node.id}
            stageLabel={node.stageLabel}
            title={node.title}
            subtitle={node.subtitle}
            result={outputs[node.id]}
            controls={controls}
            supplementalPrompt={supplementalPrompts[node.id]}
            canRun={canRunSingleNode(node.id, outputs, hasSource, hasRef, controls)}
            isPipelineRunning={isPipelineRunning}
            onChangePrompt={(val) => onChangeSupplementalPrompt(node.id, val)}
            onRerun={() => onRerunNode(node.id)}
            onToggleAlphaFix={() => onToggleFloodFillAlpha(node.id)}
            onManualUpload={(file) => onManualUploadNodeResult(node.id, file)}
            onDownload={() => onDownloadNodePng(node.id)}
            faceBox={node.id === '4' ? faceBox : undefined}
            onChangeFaceBox={node.id === '4' ? onChangeFaceBox : undefined}
          />
        ))}
      </div>

      {/* Node 5 — On-Demand Final Delivery & Export */}
      <div className="rounded-xl border border-white/10 bg-[#13151B] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              Node 5 — 终稿交付增强与多层 PSD 导出（手动按需触发，不自动消耗额度）
            </h3>
            <p className="mt-0.5 text-xs text-zinc-400">
              PSD 导出自动以最高分辨率对齐重采样全部图层，并包含 Photoshop 原生全黑蒙版「06_原片五官保底层_黑蒙版擦回」
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onRerunNode('5-8K')}
              disabled={!can8K.ok || isPipelineRunning || outputs['5-8K'].status === 'running'}
              title={can8K.ok ? '将 Node 4 终稿升频至 8K 分辨率' : can8K.reason}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-zinc-100 transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
            >
              {outputs['5-8K'].status === 'running' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E2B75B]" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-[#E2B75B]" />
              )}
              一键升频至 8K 终稿
            </button>

            <button
              type="button"
              onClick={() => onRerunNode('5-FX')}
              disabled={!canFx.ok || isPipelineRunning || outputs['5-FX'].status === 'running'}
              title={canFx.ok ? '生成透明前景氛围光效层（Screen 滤色叠加）' : canFx.reason}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-zinc-100 transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
            >
              {outputs['5-FX'].status === 'running' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E2B75B]" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-sky-400" />
              )}
              生成透明前景光效层
            </button>

            <button
              type="button"
              onClick={onExportPsd}
              disabled={!canExport || isExportingPsd}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#E2B75B] px-4 py-2 text-xs font-semibold text-[#0B0C10] transition-colors hover:bg-[#ecc776] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
            >
              {isExportingPsd ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Layers className="h-3.5 w-3.5" />
              )}
              一键导出多层 PSD (含真·黑蒙版原片保底层)
            </button>

            <button
              type="button"
              onClick={onExportZip}
              disabled={!canExport || isExportingZip}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-zinc-100 transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
            >
              {isExportingZip ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Archive className="h-3.5 w-3.5" />
              )}
              打包下载全部 PNG (ZIP)
            </button>
          </div>
        </div>

        {/* Optional Node 5-8K & 5-FX previews */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <PipelineNodeCard
            nodeId="5-8K"
            stageLabel="Node 5-8K"
            title="8K 超清终稿成片（按需生成）"
            subtitle="在 Node 4（及 4B 脸部拼回）基础上进行 8K 商业级微细节升频"
            result={outputs['5-8K']}
            controls={controls}
            supplementalPrompt={supplementalPrompts['5-8K']}
            canRun={can8K}
            isPipelineRunning={isPipelineRunning}
            onChangePrompt={(val) => onChangeSupplementalPrompt('5-8K', val)}
            onRerun={() => onRerunNode('5-8K')}
            onToggleAlphaFix={() => onToggleFloodFillAlpha('5-8K')}
            onManualUpload={(file) => onManualUploadNodeResult('5-8K', file)}
            onDownload={() => onDownloadNodePng('5-8K')}
          />

          <PipelineNodeCard
            nodeId="5-FX"
            stageLabel="Node 5-FX"
            title="透明前景柔光氛围层（按需生成）"
            subtitle="虚化前景光斑、顶光雾霭与空气感流光（PSD 自动设为滤色 Screen 模式）"
            result={outputs['5-FX']}
            controls={controls}
            supplementalPrompt={supplementalPrompts['5-FX']}
            canRun={canFx}
            isPipelineRunning={isPipelineRunning}
            onChangePrompt={(val) => onChangeSupplementalPrompt('5-FX', val)}
            onRerun={() => onRerunNode('5-FX')}
            onToggleAlphaFix={() => onToggleFloodFillAlpha('5-FX')}
            onManualUpload={(file) => onManualUploadNodeResult('5-FX', file)}
            onDownload={() => onDownloadNodePng('5-FX')}
          />
        </div>
      </div>
    </section>
  );
}
