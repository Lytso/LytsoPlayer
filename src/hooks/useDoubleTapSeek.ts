import React, { useState, useRef, useCallback, useEffect } from 'react';
import { QuickSeekState } from '../components/QuickSeekOverlay';

interface UseDoubleTapSeekProps {
  onSeekRelative: (deltaSeconds: number) => void;
  onSingleTap: () => void;
  wasDraggingRef: React.MutableRefObject<boolean>;
}

const DOUBLE_TAP_THRESHOLD_MS = 220;
const CONSECUTIVE_TAP_EXTEND_MS = 600;
const OVERLAY_HIDE_DELAY_MS = 500;

export function useDoubleTapSeek({
  onSeekRelative,
  onSingleTap,
  wasDraggingRef
}: UseDoubleTapSeekProps) {
  const [quickSeekState, setQuickSeekState] = useState<QuickSeekState | null>(null);

  const singleTapTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const overlayTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastTapRef = useRef<{ time: number; side: 'left' | 'right' } | null>(null);
  const isMultiTappingRef = useRef<boolean>(false);
  const accumulatedSecondsRef = useRef<number>(0);

  // Clean up all pending timers on unmount
  useEffect(() => {
    return () => {
      if (singleTapTimeoutRef.current) clearTimeout(singleTapTimeoutRef.current);
      if (overlayTimeoutRef.current) clearTimeout(overlayTimeoutRef.current);
    };
  }, []);

  const handleTap = useCallback((
    clientX: number,
    container: HTMLElement | null
  ) => {
    if (!container) return;

    // If a vertical drag (volume or brightness) just took place, ignore the tap
    if (wasDraggingRef.current) {
      wasDraggingRef.current = false;
      return;
    }

    const rect = container.getBoundingClientRect();
    const clickX = clientX - rect.left;
    const isLeftSide = clickX < rect.width * 0.5;
    const side: 'left' | 'right' = isLeftSide ? 'left' : 'right';
    const now = performance.now();

    const allowedWindow = isMultiTappingRef.current
      ? CONSECUTIVE_TAP_EXTEND_MS
      : DOUBLE_TAP_THRESHOLD_MS;

    const isDoubleOrMultiTap =
      lastTapRef.current !== null &&
      lastTapRef.current.side === side &&
      now - lastTapRef.current.time < allowedWindow;

    if (isDoubleOrMultiTap) {
      // Confirmed Double Tap or Rapid Consecutive Tap!
      // 1. Cancel pending single tap toggle action
      if (singleTapTimeoutRef.current) {
        clearTimeout(singleTapTimeoutRef.current);
        singleTapTimeoutRef.current = null;
      }

      isMultiTappingRef.current = true;
      lastTapRef.current = { time: now, side };

      // 2. Accumulate seconds (10s on 2nd tap, +10s on 3rd, +10s on 4th...)
      accumulatedSecondsRef.current += 10;
      const totalAccumulated = accumulatedSecondsRef.current;
      const delta = side === 'left' ? -10 : 10;

      // 3. Perform the actual video seek
      onSeekRelative(delta);

      // 4. Update the visual feedback overlay state
      setQuickSeekState({
        side,
        seconds: totalAccumulated,
        key: Date.now()
      });

      // 5. Reset dismissal timer
      if (overlayTimeoutRef.current) {
        clearTimeout(overlayTimeoutRef.current);
      }
      overlayTimeoutRef.current = setTimeout(() => {
        setQuickSeekState(null);
        accumulatedSecondsRef.current = 0;
        isMultiTappingRef.current = false;
        lastTapRef.current = null;
      }, OVERLAY_HIDE_DELAY_MS);

    } else {
      // First tap or tap on the other side
      if (isMultiTappingRef.current) {
        if (overlayTimeoutRef.current) clearTimeout(overlayTimeoutRef.current);
        setQuickSeekState(null);
        accumulatedSecondsRef.current = 0;
        isMultiTappingRef.current = false;
      }

      lastTapRef.current = { time: now, side };
      accumulatedSecondsRef.current = 0;

      // Schedule single tap execution if no second tap arrives
      if (singleTapTimeoutRef.current) {
        clearTimeout(singleTapTimeoutRef.current);
      }

      singleTapTimeoutRef.current = setTimeout(() => {
        singleTapTimeoutRef.current = null;
        lastTapRef.current = null;
        isMultiTappingRef.current = false;
        accumulatedSecondsRef.current = 0;

        // Perform the single tap action
        onSingleTap();
      }, DOUBLE_TAP_THRESHOLD_MS);
    }
  }, [onSeekRelative, onSingleTap, wasDraggingRef]);

  const cancelPendingTap = useCallback(() => {
    if (singleTapTimeoutRef.current) {
      clearTimeout(singleTapTimeoutRef.current);
      singleTapTimeoutRef.current = null;
    }
    lastTapRef.current = null;
  }, []);

  return {
    quickSeekState,
    handleTap,
    cancelPendingTap
  };
}
