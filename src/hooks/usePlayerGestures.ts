import React, { useRef, useState, useEffect } from 'react';

interface UsePlayerGesturesProps {
  initialBrightness?: number;
  initialVolume?: number;
  onVolumeChange: (vol: number, isFromGesture?: boolean) => void;
  onVolumeGestureEnd?: (finalVol: number) => void;
}

export function usePlayerGestures({
  initialBrightness = 100,
  onVolumeChange,
  onVolumeGestureEnd
}: UsePlayerGesturesProps) {
  const [brightness, setBrightness] = useState(initialBrightness);
  const [showVolumeOverlay, setShowVolumeOverlay] = useState(false);
  const [showBrightnessOverlay, setShowBrightnessOverlay] = useState(false);

  const brightnessRef = useRef<number>(initialBrightness);
  brightnessRef.current = brightness;

  const dragStartYRef = useRef<number | null>(null);
  const dragStartXRef = useRef<number | null>(null);
  const lastYRef = useRef<number | null>(null);
  const activeValueRef = useRef<number>(0);
  const dragTypeRef = useRef<'volume' | 'brightness' | null>(null);
  const hasDraggedRef = useRef<boolean>(false);
  const wasDraggingRef = useRef<boolean>(false);
  const overlayTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const cbRef = useRef({ onVolumeChange, onVolumeGestureEnd });
  cbRef.current = { onVolumeChange, onVolumeGestureEnd };

  useEffect(() => {
    return () => {
      if (overlayTimeoutRef.current) clearTimeout(overlayTimeoutRef.current);
    };
  }, []);

  const handlePointerDown = (
    e: React.PointerEvent,
    container: HTMLDivElement | null,
    currentEffectiveVolume: number
  ) => {
    if (e.button !== 0 || !container) return;

    const target = e.target as HTMLElement;
    if (
      e.currentTarget !== target &&
      (target.closest('button') ||
        target.closest('.no-gesture') ||
        target.closest('.controls-overlay') ||
        target.closest('.settings-panel'))
    ) {
      return;
    }

    const rect = container.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const isLeftSide = clickX < rect.width / 2;

    dragTypeRef.current = isLeftSide ? 'brightness' : 'volume';
    dragStartXRef.current = e.clientX;
    dragStartYRef.current = e.clientY;
    lastYRef.current = e.clientY;
    activeValueRef.current = isLeftSide ? brightnessRef.current : currentEffectiveVolume;
    hasDraggedRef.current = false;
    wasDraggingRef.current = false;

    const handlePointerMove = (ev: PointerEvent) => {
      if (dragStartYRef.current === null || dragStartXRef.current === null || lastYRef.current === null) return;
      const totalDx = ev.clientX - dragStartXRef.current;
      const totalDy = ev.clientY - dragStartYRef.current;

      if (!hasDraggedRef.current) {
        if (Math.abs(totalDy) > 14 && Math.abs(totalDy) > Math.abs(totalDx) * 1.3) {
          hasDraggedRef.current = true;
          wasDraggingRef.current = true;
          lastYRef.current = ev.clientY;
        }
      }

      if (hasDraggedRef.current) {
        // Incremental delta from lastY so reversing direction (up <-> down) has ZERO dead-zone
        const stepDy = lastYRef.current - ev.clientY;
        lastYRef.current = ev.clientY;

        const dragDistancePixels = Math.max(140, Math.min(220, rect.height * 0.65));
        const deltaNormalized = stepDy / dragDistancePixels;

        if (dragTypeRef.current === 'brightness') {
          const next = Math.max(0, Math.min(100, activeValueRef.current + deltaNormalized * 100));
          activeValueRef.current = next;
          setBrightness(next);
          setShowBrightnessOverlay(true);
          setShowVolumeOverlay(false);
        } else if (dragTypeRef.current === 'volume') {
          const next = Math.max(0, Math.min(1.0, activeValueRef.current + deltaNormalized));
          activeValueRef.current = next;
          cbRef.current.onVolumeChange(next, true);
          setShowVolumeOverlay(true);
          setShowBrightnessOverlay(false);
        }

        if (overlayTimeoutRef.current) clearTimeout(overlayTimeoutRef.current);
      }
    };

    const handlePointerUp = () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);

      if (hasDraggedRef.current) {
        if (dragTypeRef.current === 'volume') {
          cbRef.current.onVolumeGestureEnd?.(activeValueRef.current);
        }

        if (overlayTimeoutRef.current) clearTimeout(overlayTimeoutRef.current);
        overlayTimeoutRef.current = setTimeout(() => {
          setShowBrightnessOverlay(false);
          setShowVolumeOverlay(false);
        }, 1000);

        setTimeout(() => {
          wasDraggingRef.current = false;
        }, 60);
      } else {
        wasDraggingRef.current = false;
      }

      dragStartYRef.current = null;
      dragStartXRef.current = null;
      lastYRef.current = null;
      dragTypeRef.current = null;
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: false });
    window.addEventListener('pointerup', handlePointerUp, { passive: false });
    window.addEventListener('pointercancel', handlePointerUp, { passive: false });
  };

  return {
    brightness,
    setBrightness,
    showVolumeOverlay,
    showBrightnessOverlay,
    wasDraggingRef,
    handlePointerDown
  };
}
