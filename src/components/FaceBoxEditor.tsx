import { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { NormalizedRect } from '../types/studio';
import {
  clampNormalizedSquareBox,
  computeContainedImageRect,
  createDefaultFaceBox,
  type RenderedImageBox,
} from '../utils/coordinates';

interface FaceBoxEditorProps {
  imageUrl: string;
  alt: string;
  naturalWidth: number;
  naturalHeight: number;
  faceBox: NormalizedRect;
  onChange: (next: NormalizedRect) => void;
  enabled?: boolean;
  compact?: boolean;
}

type DragMode = 'move' | 'resize_br' | 'resize_tl' | null;

export function FaceBoxEditor({
  imageUrl,
  alt,
  naturalWidth,
  naturalHeight,
  faceBox,
  onChange,
  enabled = true,
  compact = false,
}: FaceBoxEditorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [renderedBox, setRenderedBox] = useState<RenderedImageBox>({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
  });

  const dragRef = useRef<{
    mode: DragMode;
    startClientX: number;
    startClientY: number;
    startBox: NormalizedRect;
    rendered: RenderedImageBox;
  } | null>(null);

  const measureImageBox = () => {
    const el = containerRef.current;
    if (!el || naturalWidth <= 0 || naturalHeight <= 0) return;
    const rect = el.getBoundingClientRect();
    setRenderedBox(
      computeContainedImageRect(rect.width, rect.height, naturalWidth, naturalHeight)
    );
  };

  useEffect(() => {
    measureImageBox();
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => measureImageBox());
    ro.observe(el);
    return () => ro.disconnect();
  }, [naturalWidth, naturalHeight, imageUrl]);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || !drag.mode || drag.rendered.width <= 0 || drag.rendered.height <= 0) {
        return;
      }

      const dxCss = e.clientX - drag.startClientX;
      const dyCss = e.clientY - drag.startClientY;

      // Convert CSS pixel deltas strictly into natural image pixels using actual rendered box scale
      const scaleX = naturalWidth / drag.rendered.width;
      const scaleY = naturalHeight / drag.rendered.height;
      const dxNat = dxCss * scaleX;
      const dyNat = dyCss * scaleY;

      const startXNat = drag.startBox.x * naturalWidth;
      const startYNat = drag.startBox.y * naturalHeight;
      const startSideNat = drag.startBox.width * naturalWidth;

      if (drag.mode === 'move') {
        const nextBox = clampNormalizedSquareBox(
          {
            x: (startXNat + dxNat) / naturalWidth,
            y: (startYNat + dyNat) / naturalHeight,
            width: startSideNat / naturalWidth,
            height: startSideNat / naturalHeight,
          },
          naturalWidth,
          naturalHeight
        );
        onChange(nextBox);
      } else if (drag.mode === 'resize_br') {
        const deltaSide = Math.abs(dxNat) >= Math.abs(dyNat) ? dxNat : dyNat;
        const maxAllowedSide = Math.min(
          naturalWidth - startXNat,
          naturalHeight - startYNat
        );
        const nextSideNat = Math.max(64, Math.min(maxAllowedSide, startSideNat + deltaSide));
        const nextBox = clampNormalizedSquareBox(
          {
            x: startXNat / naturalWidth,
            y: startYNat / naturalHeight,
            width: nextSideNat / naturalWidth,
            height: nextSideNat / naturalHeight,
          },
          naturalWidth,
          naturalHeight
        );
        onChange(nextBox);
      } else if (drag.mode === 'resize_tl') {
        const deltaSide = Math.abs(dxNat) >= Math.abs(dyNat) ? -dxNat : -dyNat;
        const brXNat = startXNat + startSideNat;
        const brYNat = startYNat + startSideNat;
        const maxAllowedSide = Math.min(brXNat, brYNat);
        const nextSideNat = Math.max(64, Math.min(maxAllowedSide, startSideNat + deltaSide));
        const nextBox = clampNormalizedSquareBox(
          {
            x: (brXNat - nextSideNat) / naturalWidth,
            y: (brYNat - nextSideNat) / naturalHeight,
            width: nextSideNat / naturalWidth,
            height: nextSideNat / naturalHeight,
          },
          naturalWidth,
          naturalHeight
        );
        onChange(nextBox);
      }
    };

    const handlePointerUp = () => {
      dragRef.current = null;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [naturalWidth, naturalHeight, onChange]);

  const startDrag = (e: React.PointerEvent, mode: DragMode) => {
    if (!enabled) return;
    e.preventDefault();
    e.stopPropagation();
    dragRef.current = {
      mode,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startBox: faceBox,
      rendered: renderedBox,
    };
  };

  const boxLeftCss = renderedBox.left + faceBox.x * renderedBox.width;
  const boxTopCss = renderedBox.top + faceBox.y * renderedBox.height;
  const boxWidthCss = faceBox.width * renderedBox.width;
  const boxHeightCss = faceBox.height * renderedBox.height;

  const pixelSide = Math.round(faceBox.width * naturalWidth);

  return (
    <div className="relative flex flex-col">
      <div
        ref={containerRef}
        className={`relative w-full overflow-hidden rounded-lg bg-[#08090C] ${
          compact ? 'h-64' : 'h-80'
        }`}
      >
        <img
          src={imageUrl}
          alt={alt}
          onLoad={measureImageBox}
          referrerPolicy="no-referrer"
          className="h-full w-full select-none object-contain"
          draggable={false}
        />

        {enabled && renderedBox.width > 0 && (
          <div
            data-testid="face-crop-box"
            role="region"
            aria-label="脸部特写精修框"
            onPointerDown={(e) => startDrag(e, 'move')}
            style={{
              left: `${boxLeftCss}px`,
              top: `${boxTopCss}px`,
              width: `${boxWidthCss}px`,
              height: `${boxHeightCss}px`,
            }}
            className="absolute cursor-move border-2 border-[#E2B75B] bg-[#E2B75B]/10 shadow-[0_0_0_9999px_rgba(0,0,0,0.42)] select-none"
          >
            <div className="pointer-events-none absolute -top-6 left-0 flex items-center gap-1.5 rounded bg-[#E2B75B] px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap text-[#0B0C10]">
              <span>脸部特写精修框</span>
              <span className="font-mono tabular-nums">{pixelSide}px</span>
            </div>

            {/* Top-left resize handle */}
            <button
              type="button"
              aria-label="调整脸部框左上角大小"
              onPointerDown={(e) => startDrag(e, 'resize_tl')}
              className="absolute -top-1.5 -left-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-xs border border-[#0B0C10] bg-[#E2B75B]"
            />

            {/* Bottom-right resize handle */}
            <button
              type="button"
              aria-label="调整脸部框右下角大小"
              onPointerDown={(e) => startDrag(e, 'resize_br')}
              className="absolute -right-1.5 -bottom-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-xs border border-[#0B0C10] bg-[#E2B75B]"
            />
          </div>
        )}
      </div>

      {enabled && (
        <div className="mt-2 flex items-center justify-between text-[11px] text-zinc-400">
          <span className="font-mono tabular-nums">
            归一化坐标 ({(faceBox.x * 100).toFixed(1)}%, {(faceBox.y * 100).toFixed(1)}%) · 边长{' '}
            {pixelSide}×{pixelSide}px（+15% 羽化扩边）
          </span>
          <button
            type="button"
            onClick={() => onChange(createDefaultFaceBox(naturalWidth, naturalHeight))}
            className="inline-flex items-center gap-1 text-zinc-300 transition-colors hover:text-[#E2B75B]"
          >
            <RotateCcw className="h-3 w-3" />
            重置选框
          </button>
        </div>
      )}
    </div>
  );
}
