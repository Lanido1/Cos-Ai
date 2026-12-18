import { Loader2, Play, RotateCcw, StepForward } from 'lucide-react';
import type {
  BackgroundStrategy,
  LiquifyIntensity,
  ResolutionMode,
  RunMode,
  SkinPreset,
  StudioControls,
} from '../types/studio';

interface ControlPanelProps {
  controls: StudioControls;
  onChange: (next: StudioControls) => void;
  onRunPipeline: () => void;
  onResumeAfterNode2: () => void;
  onRerunNode2: () => void;
  isRunning: boolean;
  isPausedAfterNode2: boolean;
  canStartPipeline: boolean;
}

export function ControlPanel({
  controls,
  onChange,
  onRunPipeline,
  onResumeAfterNode2,
  onRerunNode2,
  isRunning,
  isPausedAfterNode2,
  canStartPipeline,
}: ControlPanelProps) {
  const patch = (partial: Partial<StudioControls>) =>
    onChange({ ...controls, ...partial });

  const liquifyOptions: Array<{ value: LiquifyIntensity; label: string; hint: string }> = [
    { value: 'gentle', label: '轻微自然', hint: '温和微调仪态与轮廓' },
    { value: 'standard_pear', label: '标准梨形', hint: '7.5头身比例 · 收腰顺斜方肌' },
    { value: 'strong_anime', label: '二次元强塑形', hint: '强化沙漏腰臀比与修长四肢' },
  ];

  const skinOptions: Array<{ value: SkinPreset; label: string }> = [
    { value: 'reference_adaptive', label: '参考图自适应' },
    { value: 'xhs_porcelain_promist', label: '小红书冷白瓷感 + 1/2黑柔' },
    { value: 'film_micrograin', label: '写实微颗粒胶片感' },
  ];

  return (
    <section
      id="controls-section"
      aria-labelledby="controls-heading"
      className="rounded-xl border border-white/10 bg-[#13151B] p-5"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
        <div>
          <h2 id="controls-heading" className="text-base font-semibold text-zinc-100">
            02. 商业精修参数控制台
          </h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            所有预设均内置防串色锁与 4K 阶梯优化，支持运行后单步微调重跑
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isPausedAfterNode2 && (
            <>
              <button
                type="button"
                onClick={onRerunNode2}
                disabled={isRunning}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-zinc-100 transition-colors hover:bg-white/10 disabled:opacity-40 whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                重跑 Node 2
              </button>
              <button
                type="button"
                onClick={onResumeAfterNode2}
                disabled={isRunning}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-[#0B0C10] transition-colors hover:bg-emerald-400 disabled:opacity-40 whitespace-nowrap"
              >
                <StepForward className="h-3.5 w-3.5" />
                继续执行 3A/3B/4
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onRunPipeline}
            disabled={isRunning || !canStartPipeline}
            className="inline-flex items-center gap-2 rounded-lg bg-[#E2B75B] px-5 py-2.5 text-xs font-semibold text-[#0B0C10] transition-colors hover:bg-[#ecc776] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
          >
            {isRunning ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4 fill-current" />
            )}
            {isRunning ? '正在执行全流程迁移...' : '一键执行全流程后期迁移'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {/* 1. Liquify */}
        <div className="space-y-3">
          <div className="text-xs font-medium text-zinc-300">液化力度档位</div>
          <div className="grid grid-cols-3 gap-1 rounded-lg border border-white/10 bg-[#0B0C10] p-1">
            {liquifyOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                title={opt.hint}
                onClick={() => patch({ liquifyIntensity: opt.value })}
                className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  controls.liquifyIntensity === opt.value
                    ? 'bg-[#E2B75B] text-[#0B0C10]'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <div className="space-y-2 pt-0.5 text-xs text-zinc-300">
            <label className="flex cursor-pointer items-center gap-2 select-none">
              <input
                type="checkbox"
                checked={controls.preservePearThighs}
                onChange={(e) => patch({ preservePearThighs: e.target.checked })}
                className="h-3.5 w-3.5 accent-[#E2B75B]"
              />
              <span>保留微梨形腿部肉感</span>
            </label>
            <label className="flex cursor-pointer items-start gap-2 select-none">
              <input
                type="checkbox"
                checked={controls.lockOriginalFaceShape}
                onChange={(e) => patch({ lockOriginalFaceShape: e.target.checked })}
                className="mt-0.5 h-3.5 w-3.5 accent-[#E2B75B]"
              />
              <span>锁定原片脸型 (便于 PS 像素级无损擦回原脸)</span>
            </label>
          </div>
        </div>

        {/* 2. Background Strategy & Skin Preset */}
        <div className="space-y-3">
          <div className="text-xs font-medium text-zinc-300">背景处理策略</div>
          <div className="space-y-2 text-xs text-zinc-300">
            {(
              [
                { value: 'match_reference', label: '跟随参考图抽色虚化' },
                { value: 'preserve_original_bokeh', label: '保留原背景色彩仅做电影感虚化' },
              ] as Array<{ value: BackgroundStrategy; label: string }>
            ).map((item) => (
              <label
                key={item.value}
                className="flex cursor-pointer items-center gap-2 select-none"
              >
                <input
                  type="radio"
                  name="background-strategy"
                  checked={controls.backgroundStrategy === item.value}
                  onChange={() => patch({ backgroundStrategy: item.value })}
                  className="h-3.5 w-3.5 accent-[#E2B75B]"
                />
                <span>{item.label}</span>
              </label>
            ))}

            <label className="flex cursor-pointer items-center gap-2 pt-1 select-none">
              <input
                type="checkbox"
                checked={controls.removeFloorProps}
                onChange={(e) => patch({ removeFloorProps: e.target.checked })}
                className="h-3.5 w-3.5 accent-[#E2B75B]"
              />
              <span>一键移除地面道具 (白地毯/坐箱/灯架)</span>
            </label>
          </div>

          <div className="pt-1">
            <div className="mb-1.5 text-xs font-medium text-zinc-300">肤质与光学质感预设</div>
            <div className="flex flex-wrap gap-1 rounded-lg border border-white/10 bg-[#0B0C10] p-1">
              {skinOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => patch({ skinPreset: opt.value })}
                  className={`flex-1 rounded-md px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    controls.skinPreset === opt.value
                      ? 'bg-[#E2B75B] text-[#0B0C10]'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                  title={opt.label}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 3. Run Mode & Resolution Mode */}
        <div className="space-y-3">
          <div className="text-xs font-medium text-zinc-300">防漂移运行模式</div>
          <div className="space-y-2 text-xs text-zinc-300">
            {(
              [
                { value: 'auto', label: '全自动一跑到底' },
                { value: 'pause_after_node2', label: 'Node 2 液化初修后暂停确认' },
              ] as Array<{ value: RunMode; label: string }>
            ).map((item) => (
              <label
                key={item.value}
                className="flex cursor-pointer items-center gap-2 select-none"
              >
                <input
                  type="radio"
                  name="run-mode"
                  checked={controls.runMode === item.value}
                  onChange={() => patch({ runMode: item.value })}
                  className="h-3.5 w-3.5 accent-[#E2B75B]"
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>

          <div className="pt-1">
            <div className="mb-1.5 text-xs font-medium text-zinc-300">分辨率模式</div>
            <div className="grid grid-cols-1 gap-1 rounded-lg border border-white/10 bg-[#0B0C10] p-1">
              {(
                [
                  { value: 'preview_1k', label: '省额度预览 (全程 1K)' },
                  {
                    value: 'tiered_4k',
                    label: '摄影级阶梯 4K (默认: 2K拆层→2K初修→4K精修合图)',
                  },
                ] as Array<{ value: ResolutionMode; label: string }>
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => patch({ resolutionMode: opt.value })}
                  className={`truncate rounded-md px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors ${
                    controls.resolutionMode === opt.value
                      ? 'bg-[#E2B75B] text-[#0B0C10]'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                  title={opt.label}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
