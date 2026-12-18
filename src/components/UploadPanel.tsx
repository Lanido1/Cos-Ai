import { useRef, useState } from 'react';
import { ImagePlus, Sparkles, Upload } from 'lucide-react';
import type { NormalizedRect, UploadedPhoto } from '../types/studio';
import { FaceBoxEditor } from './FaceBoxEditor';

interface UploadPanelProps {
  sourcePhoto: UploadedPhoto | null;
  referencePhoto: UploadedPhoto | null;
  faceBox: NormalizedRect;
  enableFacePatch: boolean;
  onToggleFacePatch: (enabled: boolean) => void;
  onChangeFaceBox: (next: NormalizedRect) => void;
  onSelectSourceFile: (file: File) => void;
  onSelectReferenceFile: (file: File) => void;
  isProcessingUpload: boolean;
}

export function UploadPanel({
  sourcePhoto,
  referencePhoto,
  faceBox,
  enableFacePatch,
  onToggleFacePatch,
  onChangeFaceBox,
  onSelectSourceFile,
  onSelectReferenceFile,
  isProcessingUpload,
}: UploadPanelProps) {
  const sourceInputRef = useRef<HTMLInputElement | null>(null);
  const refInputRef = useRef<HTMLInputElement | null>(null);
  const [dragTarget, setDragTarget] = useState<'source' | 'ref' | null>(null);

  const handleDrop = (
    e: React.DragEvent,
    target: 'source' | 'ref'
  ) => {
    e.preventDefault();
    setDragTarget(null);
    const file = e.dataTransfer.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    if (target === 'source') {
      onSelectSourceFile(file);
    } else {
      onSelectReferenceFile(file);
    }
  };

  return (
    <section
      id="upload-section"
      aria-labelledby="upload-section-heading"
      className="space-y-3"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="upload-section-heading" className="text-base font-semibold text-zinc-100">
          01. 素材导入与脸部特写锚点
        </h2>
        <span className="text-xs text-zinc-400">
          全分辨率原片仅驻留内存用于 PSD 保底与脸部裁切 · 出图自动降采样至 ≤2048px
        </span>
      </div>

      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
        {/* Card 1: Source Photo */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragTarget('source');
          }}
          onDragLeave={() => setDragTarget(null)}
          onDrop={(e) => handleDrop(e, 'source')}
          className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
            dragTarget === 'source'
              ? 'border-[#E2B75B] bg-[#E2B75B]/5'
              : 'border-white/10 bg-[#13151B]'
          }`}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                原片 (Source Cosplay Photo)
              </h3>
              {sourcePhoto ? (
                <p className="mt-0.5 font-mono text-xs text-zinc-400 tabular-nums">
                  {sourcePhoto.naturalWidth} × {sourcePhoto.naturalHeight}px · 锁定比例{' '}
                  <span className="text-[#E2B75B]">{sourcePhoto.mappedAspectRatio}</span> · 工作图{' '}
                  {sourcePhoto.workingWidth}×{sourcePhoto.workingHeight}
                </p>
              ) : (
                <p className="mt-0.5 text-xs text-zinc-400">
                  支持高像素相机 RAW 转 JPG/PNG，自动检测并锁定画幅比例
                </p>
              )}
            </div>

            <div className="flex items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-zinc-300 select-none">
                <input
                  type="checkbox"
                  checked={enableFacePatch}
                  onChange={(e) => onToggleFacePatch(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#E2B75B]"
                />
                启用脸部高清特写拼回
              </label>

              <button
                type="button"
                onClick={() => sourceInputRef.current?.click()}
                disabled={isProcessingUpload}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/10 whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                {sourcePhoto ? '更换原片' : '选择原片'}
              </button>
              <input
                ref={sourceInputRef}
                type="file"
                accept="image/*"
                aria-label="上传原片"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onSelectSourceFile(file);
                  e.target.value = '';
                }}
              />
            </div>
          </div>

          {sourcePhoto ? (
            <FaceBoxEditor
              imageUrl={sourcePhoto.fullResObjectUrl}
              alt="待精修 Cosplay 原片"
              naturalWidth={sourcePhoto.naturalWidth}
              naturalHeight={sourcePhoto.naturalHeight}
              faceBox={faceBox}
              onChange={onChangeFaceBox}
              enabled={enableFacePatch}
            />
          ) : (
            <button
              type="button"
              onClick={() => sourceInputRef.current?.click()}
              className="flex h-80 w-full flex-col items-center justify-center gap-2.5 rounded-lg border border-dashed border-white/15 bg-[#0B0C10]/60 text-center transition-colors hover:border-[#E2B75B]/50 hover:bg-[#0B0C10]"
            >
              <ImagePlus className="h-8 w-8 text-zinc-500" />
              <div className="text-sm font-medium text-zinc-200">
                点击或拖拽上传 Cosplay 原片
              </div>
              <div className="text-xs text-zinc-500">
                上传后可拖动调整「脸部特写精修框」，用于 2K 脸部精修与无损拼回
              </div>
            </button>
          )}
        </div>

        {/* Card 2: Texture & Grading Reference */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragTarget('ref');
          }}
          onDragLeave={() => setDragTarget(null)}
          onDrop={(e) => handleDrop(e, 'ref')}
          className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
            dragTarget === 'ref'
              ? 'border-[#E2B75B] bg-[#E2B75B]/5'
              : 'border-white/10 bg-[#13151B]'
          }`}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                质感参考图 (Texture &amp; Grading Reference)
              </h3>
              {referencePhoto ? (
                <p className="mt-0.5 font-mono text-xs text-zinc-400 tabular-nums">
                  {referencePhoto.naturalWidth} × {referencePhoto.naturalHeight}px · 仅迁移肤质/中性灰光影/环境抽色
                </p>
              ) : (
                <p className="mt-0.5 text-xs text-zinc-400">
                  提供肤质质感、中性灰 3D 塑形、黑柔光晕与背景色调参考
                </p>
              )}
            </div>

            <div>
              <button
                type="button"
                onClick={() => refInputRef.current?.click()}
                disabled={isProcessingUpload}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/10 whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                {referencePhoto ? '更换参考图' : '选择参考图'}
              </button>
              <input
                ref={refInputRef}
                type="file"
                accept="image/*"
                aria-label="上传质感参考图"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onSelectReferenceFile(file);
                  e.target.value = '';
                }}
              />
            </div>
          </div>

          {referencePhoto ? (
            <div className="flex flex-col">
              <div className="relative h-80 w-full overflow-hidden rounded-lg bg-[#08090C]">
                <img
                  src={referencePhoto.workingPngDataUrl}
                  alt="质感与影调参考图"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-zinc-400">
                <span>防串色锁已启用：绝不把参考图的发色/袜色/服装迁移到原片</span>
                <span className="font-mono tabular-nums">{referencePhoto.name}</span>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => refInputRef.current?.click()}
              className="flex h-80 w-full flex-col items-center justify-center gap-2.5 rounded-lg border border-dashed border-white/15 bg-[#0B0C10]/60 text-center transition-colors hover:border-[#E2B75B]/50 hover:bg-[#0B0C10]"
            >
              <Sparkles className="h-8 w-8 text-zinc-500" />
              <div className="text-sm font-medium text-zinc-200">
                点击或拖拽上传质感参考图
              </div>
              <div className="text-xs text-zinc-500">
                将提取参考图的冷白瓷肤质、双腿立体高光丝带、1/2 黑柔氛围与背景色调
              </div>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
