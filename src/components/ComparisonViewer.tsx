import { useRef, useState } from 'react';
import { Move, ZoomIn, ZoomOut } from 'lucide-react';

interface ComparisonViewerProps {
  beforeUrl: string | null;
  afterUrl: string | null;
  afterLabel: string;
}

export function ComparisonViewer({
  beforeUrl,
  afterUrl,
  afterLabel,
}: ComparisonViewerProps) {
  const [splitPercent, setSplitPercent] = useState(50);
  const [zoom, setZoom] = useState<1 | 2>(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragModeRef = useRef<'split' | 'pan' | null>(null);
  const panStartRef = useRef({ clientX: 0, clientY: 0, startX: 0, startY: 0 });

  const updateSplitFromClientX = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
    setSplitPercent(Math.max(0, Math.min(100, pct)));
  };

  const handlePointerDown = (e: React.PointerEvent, mode: 'split' | 'pan') => {
    if (mode === 'pan' && zoom === 1) return;
    e.preventDefault();
    e.stopPropagation();
    dragModeRef.current = mode;
    if (mode === 'pan') {
      panStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        startX: pan.x,
        startY: pan.y,
      };
    } else {
      updateSplitFromClientX(e.clientX);
    }

    const onMove = (ev: PointerEvent) => {
      if (dragModeRef.current === 'split') {
        updateSplitFromClientX(ev.clientX);
      } else if (dragModeRef.current === 'pan') {
        const dx = ev.clientX - panStartRef.current.clientX;
        const dy = ev.clientY - panStartRef.current.clientY;
        setPan({
          x: Math.max(-420, Math.min(420, panStartRef.current.startX + dx)),
          y: Math.max(-420, Math.min(420, panStartRef.current.startY + dy)),
        });
      }
    };

    const onUp = () => {
      dragModeRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const toggleZoom = (next: 1 | 2) => {
    setZoom(next);
    if (next === 1) {
      setPan({ x: 0, y: 0 });
    }
  };

  return (
    <section
      id="inspection-section"
      aria-labelledby="inspection-heading"
      className="rounded-xl border border-white/10 bg-[#13151B] p-5"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="inspection-heading" className="text-base font-semibold text-zinc-100">
            04. 原片 / 成片卷帘精检对比视图
          </h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            拖动中间卷帘分割线对比原片与 {afterLabel} · 200% 放大模式下支持按住拖拽平移检视睫毛与皮肤纹理
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#0B0C10] p-1">
            <button
              type="button"
              onClick={() => toggleZoom(1)}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                zoom === 1 ? 'bg-[#E2B75B] text-[#0B0C10]' : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <ZoomOut className="h-3.5 w-3.5" />
              100%
            </button>
            <button
              type="button"
              onClick={() => toggleZoom(2)}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                zoom === 2 ? 'bg-[#E2B75B] text-[#0B0C10]' : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <ZoomIn className="h-3.5 w-3.5" />
              200%
            </button>
          </div>

          {zoom === 2 && (
            <button
              type="button"
              onClick={() => setPan({ x: 0, y: 0 })}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-white/10"
            >
              <Move className="h-3.5 w-3.5" />
              居中视野
            </button>
          )}
        </div>
      </div>

      {beforeUrl && afterUrl ? (
        <div className="space-y-3">
          <div
            ref={containerRef}
            onPointerDown={(e) => handlePointerDown(e, zoom === 2 ? 'pan' : 'split')}
            className={`relative h-[520px] w-full overflow-hidden rounded-xl border border-white/10 bg-[#08090C] select-none ${
              zoom === 2 ? 'cursor-grab active:cursor-grabbing' : 'cursor-ew-resize'
            }`}
          >
            {/* After image (bottom full layer) */}
            <img
              src={afterUrl}
              alt="精修成片"
              referrerPolicy="no-referrer"
              draggable={false}
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: 'center center',
              }}
              className="pointer-events-none absolute inset-0 h-full w-full object-contain transition-transform duration-75"
            />

            {/* Before image (clipped on the left side) */}
            <div
              style={{
                clipPath: `inset(0 ${100 - splitPercent}% 0 0)`,
              }}
              className="pointer-events-none absolute inset-0"
            >
              <img
                src={beforeUrl}
                alt="原始照片"
                referrerPolicy="no-referrer"
                draggable={false}
                style={{
                  transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                  transformOrigin: 'center center',
                }}
                className="h-full w-full object-contain transition-transform duration-75"
              />
            </div>

            {/* Corner labels */}
            <div className="pointer-events-none absolute top-3 left-3 rounded bg-black/75 px-2 py-1 text-[11px] font-medium text-zinc-200">
              原片 Before
            </div>
            <div className="pointer-events-none absolute top-3 right-3 rounded bg-black/75 px-2 py-1 text-[11px] font-medium text-[#FDE68A]">
              成片 {afterLabel}
            </div>

            {/* Split Curtain Line */}
            <div
              role="slider"
              aria-label="原片与成片对比分割线"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(splitPercent)}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft') setSplitPercent((v) => Math.max(0, v - 2));
                if (e.key === 'ArrowRight') setSplitPercent((v) => Math.min(100, v + 2));
              }}
              onPointerDown={(e) => handlePointerDown(e, 'split')}
              style={{ left: `${splitPercent}%` }}
              className="absolute inset-y-0 z-10 w-0.5 -translate-x-1/2 cursor-ew-resize bg-[#E2B75B]"
            >
              <div className="absolute top-1/2 left-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[#0B0C10] bg-[#E2B75B] text-xs font-bold text-[#0B0C10] shadow-lg">
                ⇄
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs text-zinc-400">
            <span>卷帘位置</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(splitPercent)}
              onChange={(e) => setSplitPercent(Number(e.target.value))}
              aria-label="卷帘对比百分比"
              className="flex-1 accent-[#E2B75B]"
            />
            <span className="w-12 text-right font-mono tabular-nums">
              {Math.round(splitPercent)}%
            </span>
          </div>
        </div>
      ) : (
        <div className="flex h-64 w-full flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-[#0B0C10]/60 text-center">
          <p className="text-sm text-zinc-300">完成 Node 4 主流程合图后，此处将自动激活原片 / 成片卷帘精检器</p>
          <p className="mt-1 text-xs text-zinc-500">
            支持 100% / 200% 局部放大平移检视五官瞳孔、睫毛与皮肤肌理
          </p>
        </div>
      )}
    </section>
  );
}
