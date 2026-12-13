import React, { useRef, useState, useCallback } from 'react';
import { cn } from '../lib/utils';

interface SolidSliderProps {
  value: number;
  max?: number;
  onChange: (val: number) => void;
  onDragStart?: () => void;
  onDragEnd?: (finalVal: number) => void;
  className?: string;
  formatTooltip?: (val: number) => string;
}

export function SolidSlider({
  value,
  max = 100,
  onChange,
  onDragStart,
  onDragEnd,
  className,
  formatTooltip
}: SolidSliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isHovering, setIsHovering] = useState(false);
  const [hoverValue, setHoverValue] = useState(0);

  const isDraggingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const lastComputedValRef = useRef<number>(value);

  // Always keep latest callbacks in a ref so pointer events never invoke stale closures
  const callbacksRef = useRef({ onChange, onDragStart, onDragEnd, max });
  callbacksRef.current = { onChange, onDragStart, onDragEnd, max };

  const calculateValueFromClientX = useCallback((clientX: number) => {
    const track = trackRef.current;
    if (!track) return lastComputedValRef.current;
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return lastComputedValRef.current;
    const x = clientX - rect.left;
    const ratio = Math.max(0, Math.min(1, x / rect.width));
    const computed = ratio * callbacksRef.current.max;
    lastComputedValRef.current = computed;
    return computed;
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();

    const targetEl = e.currentTarget;
    activePointerIdRef.current = e.pointerId;
    try {
      targetEl.setPointerCapture(e.pointerId);
    } catch {}

    isDraggingRef.current = true;
    setIsDragging(true);
    callbacksRef.current.onDragStart?.();

    const initialVal = calculateValueFromClientX(e.clientX);
    setHoverValue(initialVal);
    callbacksRef.current.onChange(initialVal);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const nextVal = calculateValueFromClientX(e.clientX);
    setHoverValue(nextVal);
    if (isDraggingRef.current) {
      callbacksRef.current.onChange(nextVal);
    }
  };

  const finishDrag = (clientX?: number) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    activePointerIdRef.current = null;
    setIsDragging(false);
    const finalVal =
      clientX !== undefined && isFinite(clientX)
        ? calculateValueFromClientX(clientX)
        : lastComputedValRef.current;
    callbacksRef.current.onChange(finalVal);
    callbacksRef.current.onDragEnd?.(finalVal);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}
    finishDrag(e.clientX);
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    finishDrag();
  };

  const handleLostPointerCapture = () => {
    finishDrag();
  };

  const safeValue = isFinite(value) && !isNaN(value) ? value : 0;
  const percentage = max > 0 ? Math.max(0, Math.min(100, (safeValue / max) * 100)) : 0;
  const activeTooltipVal = isDragging ? safeValue : hoverValue;
  const tooltipPercentage = max > 0 ? Math.max(0, Math.min(100, (activeTooltipVal / max) * 100)) : 0;

  return (
    <div
      role="slider"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.round(safeValue * 100) / 100}
      className={cn(
        "relative h-9 flex items-center group/slider cursor-pointer px-1.5 touch-none select-none no-gesture",
        className
      )}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onLostPointerCapture={handleLostPointerCapture}
      onPointerEnter={() => setIsHovering(true)}
      onPointerLeave={() => setIsHovering(false)}
    >
      {/* Floating Scrubber Tooltip */}
      {(isDragging || isHovering) && formatTooltip && (
        <div
          className="absolute -top-8 -translate-x-1/2 px-2.5 py-1 bg-zinc-950/95 text-white font-mono text-[11px] font-bold rounded-lg border border-white/20 shadow-lg pointer-events-none z-30 flex items-center justify-center whitespace-nowrap"
          style={{ left: `${tooltipPercentage}%` }}
        >
          <span>{formatTooltip(activeTooltipVal)}</span>
        </div>
      )}

      {/* Track */}
      <div
        ref={trackRef}
        className="w-full h-2 bg-white/20 rounded-full relative pointer-events-none overflow-visible"
      >
        {/* Filled Progress */}
        <div
          className="absolute top-0 left-0 h-full bg-white rounded-full pointer-events-none"
          style={{ width: `${percentage}%` }}
        />
        {/* Ergonomic Thumb */}
        <div
          className={cn(
            "absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_8px_rgba(0,0,0,0.6)] pointer-events-none transition-transform duration-75",
            isDragging
              ? "w-4 h-4 scale-125 ring-4 ring-white/25"
              : "w-3.5 h-3.5 scale-100 [@media(hover:hover)]:group-hover/slider:scale-115"
          )}
          style={{ left: `${percentage}%` }}
        />
      </div>
    </div>
  );
}
