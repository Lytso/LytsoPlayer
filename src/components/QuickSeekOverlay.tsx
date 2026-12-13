import React from 'react';
import { cn } from '../lib/utils';

export interface QuickSeekState {
  side: 'left' | 'right';
  seconds: number;
  key: number;
}

interface QuickSeekOverlayProps {
  state: QuickSeekState | null;
}

/**
 * Animated Chevron Arrow Pair (<< or >>)
 * High-precision SVG vectors with staggered glow pulse for tactile direction cues
 */
function ChevronGroup({ direction }: { direction: 'left' | 'right' }) {
  const isRight = direction === 'right';

  return (
    <div
      className={cn(
        "flex items-center text-white/90",
        isRight ? "flex-row -space-x-1" : "flex-row-reverse -space-x-1"
      )}
    >
      {/* Outer Chevron */}
      <svg
        className={cn(
          "w-5 h-5 sm:w-6 sm:h-6 transition-all duration-150",
          isRight ? "animate-seek-arrow-1" : "animate-seek-arrow-1-rev"
        )}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <polyline points={isRight ? "9 18 15 12 9 6" : "15 18 9 12 15 6"} />
      </svg>

      {/* Middle / Peak Chevron */}
      <svg
        className={cn(
          "w-5 h-5 sm:w-6 sm:h-6 transition-all duration-150",
          isRight ? "animate-seek-arrow-2" : "animate-seek-arrow-2-rev"
        )}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <polyline points={isRight ? "9 18 15 12 9 6" : "15 18 9 12 15 6"} />
      </svg>

      {/* Leading Tip Chevron */}
      <svg
        className={cn(
          "w-5 h-5 sm:w-6 sm:h-6 transition-all duration-150",
          isRight ? "animate-seek-arrow-3" : "animate-seek-arrow-3-rev"
        )}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <polyline points={isRight ? "9 18 15 12 9 6" : "15 18 9 12 15 6"} />
      </svg>
    </div>
  );
}

export function QuickSeekOverlay({ state }: QuickSeekOverlayProps) {
  if (!state) return null;

  const isRight = state.side === 'right';

  return (
    <div
      key={state.key}
      className={cn(
        "absolute top-0 bottom-0 w-1/3 pointer-events-none z-30 flex items-center select-none bg-transparent",
        isRight ? "right-0 justify-center" : "left-0 justify-center"
      )}
      style={{
        animation: 'quickSeekFade 0.6s ease-out forwards'
      }}
    >
      {/* Minimalist Floating Pill Indicator - Zero lateral gradient or bloom */}
      <div
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/75 border border-white/10 shadow-sm scale-100 transition-transform"
        style={{
          animation: 'quickSeekBadgePop 0.18s cubic-bezier(0.16, 1, 0.3, 1) forwards'
        }}
      >
        {!isRight && <ChevronGroup direction="left" />}
        <span className="font-mono text-xs sm:text-sm font-semibold tracking-wide text-white">
          {isRight ? `+${state.seconds}s` : `-${state.seconds}s`}
        </span>
        {isRight && <ChevronGroup direction="right" />}
      </div>
    </div>
  );
}
