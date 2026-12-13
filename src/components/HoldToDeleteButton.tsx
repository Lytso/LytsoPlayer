import React, { useState, useRef, useEffect } from 'react';
import { Trash2 } from './icons';
import { cn } from '../lib/utils';

interface HoldToDeleteButtonProps {
  onConfirm: () => void;
  title?: string;
}

export function HoldToDeleteButton({ onConfirm, title = "Hold to delete" }: HoldToDeleteButtonProps) {
  const [progress, setProgress] = useState(0); // 0 to 1
  const [isPressing, setIsPressing] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const animationRef = useRef<number | null>(null);
  const startTimeRef = useRef<number | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  
  const HOLD_DURATION = 1000; // 1 second to confirm delete

  const startHolding = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (startTimeRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    
    pointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}

    setIsPressing(true);
    startTimeRef.current = performance.now();
    setProgress(0);

    const animate = (now: number) => {
      if (!startTimeRef.current) return;
      const elapsed = now - startTimeRef.current;
      const nextProgress = Math.min(elapsed / HOLD_DURATION, 1);
      setProgress(nextProgress);

      if (nextProgress < 1) {
        animationRef.current = requestAnimationFrame(animate);
      } else {
        // Trigger fully held delete!
        onConfirm();
        if (navigator.vibrate) {
          navigator.vibrate(50);
        }
        resetPressState();
      }
    };

    animationRef.current = requestAnimationFrame(animate);
  };

  const resetPressState = (e?: React.PointerEvent<HTMLButtonElement>) => {
    if (pointerIdRef.current !== null && buttonRef.current) {
      try {
        buttonRef.current.releasePointerCapture(pointerIdRef.current);
      } catch {}
      pointerIdRef.current = null;
    }
    startTimeRef.current = null;
    setIsPressing(false);
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }
    // Animate resetting progress back to 0 smoothly
    let currentProgress = progress;
    const shrink = () => {
      currentProgress -= 0.15;
      if (currentProgress > 0) {
        setProgress(currentProgress);
        animationRef.current = requestAnimationFrame(shrink);
      } else {
        setProgress(0);
      }
    };
    animationRef.current = requestAnimationFrame(shrink);
  };

  useEffect(() => {
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, []);

  // Calculate high contrast background color based on progress
  // Starts as subtle transparent zinc/gray, turns bright neon red
  const buttonStyle = {
    backgroundColor: progress > 0 
      ? `rgba(239, 68, 68, ${0.15 + progress * 0.7})` 
      : 'transparent',
    borderColor: progress > 0 
      ? `rgba(239, 68, 68, ${0.3 + progress * 0.7})` 
      : 'transparent',
    boxShadow: 'none'
  };

  return (
    <div 
      className="relative flex items-center justify-center"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => {
        setIsHovered(false);
        if (isPressing) resetPressState();
      }}
    >
      {/* Dynamic fofa information badge saying "Segure para apagar..." */}
      <div 
        className={cn(
          "absolute right-full mr-2 px-2 py-1 bg-zinc-900 border border-white/10 text-[9px] font-bold text-white uppercase tracking-widest rounded-lg pointer-events-none transition-all duration-200 whitespace-nowrap z-50 shadow-xl",
          isHovered || isPressing
            ? "opacity-100 translate-x-0 scale-100" 
            : "opacity-0 translate-x-1 scale-95"
        )}
      >
        {isPressing 
          ? `Deleting... ${Math.round(progress * 100)}%` 
          : title
        }
        {/* Little anchor arrow */}
        <div className="absolute top-1/2 -right-1 -translate-y-1/2 w-1.5 h-1.5 bg-zinc-900 border-r border-t border-white/10 rotate-45" />
      </div>

      <button
        ref={buttonRef}
        onPointerDown={startHolding}
        onPointerUp={(e) => resetPressState(e)}
        onPointerCancel={(e) => resetPressState(e)}
        onDragStart={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        draggable={false}
        style={buttonStyle}
        className={cn(
          "w-9 h-9 flex items-center justify-center rounded-full border transition-transform duration-150 active:scale-95 text-zinc-400 select-none relative overflow-hidden bg-transparent border-transparent",
          isPressing ? "text-red-100 scale-110" : "hover:text-red-400 hover:bg-red-400/10"
        )}
        title={title}
      >
        {/* Circular progress path inside the button outline for beautiful feedback */}
        {progress > 0 && (
          <svg className={cn("absolute inset-0 w-full h-full -rotate-90 pointer-events-none", isPressing && "animate-spin")} viewBox="0 0 36 36">
            <path
              className="text-red-500/30"
              strokeWidth="2"
              stroke="currentColor"
              fill="none"
              d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
            />
            <path
              className="text-red-500 transition-all duration-75"
              strokeDasharray={`${progress * 100}, 100`}
              strokeWidth="2.5"
              strokeLinecap="round"
              stroke="currentColor"
              fill="none"
              d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
            />
          </svg>
        )}
        <Trash2 size={14} className={cn("relative z-10 transition-transform", isPressing && "scale-105 animate-pulse")} />
      </button>
    </div>
  );
}
