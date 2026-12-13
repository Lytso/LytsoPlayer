import React from 'react';
import { Sun, Volume2, VolumeX } from './icons';
import { cn } from '../lib/utils';

interface PlayerHudProps {
  showBrightness: boolean;
  showVolume: boolean;
  brightness: number;
  volume: number;
  isMuted: boolean;
}

export function PlayerHud({
  showBrightness,
  showVolume,
  brightness,
  volume,
  isMuted
}: PlayerHudProps) {
  const isVisible = showBrightness || showVolume;

  return (
    <div
      className={cn(
        "absolute top-4 left-1/2 -translate-x-1/2 h-8 px-3.5 rounded-full bg-black/75 border border-white/10 flex items-center gap-2.5 text-white shadow-md z-45 transition-all duration-300 pointer-events-none select-none",
        isVisible ? "opacity-100 scale-100 translate-y-0" : "opacity-0 scale-95 -translate-y-1"
      )}
    >
      {showBrightness && (
        <>
          <Sun size={14} className="text-yellow-400 shrink-0" />
          <div className="w-16 sm:w-20 h-[3px] bg-white/20 rounded-full relative overflow-hidden">
            <div 
              className="absolute left-0 top-0 h-full bg-white rounded-full transition-all duration-75"
              style={{ width: `${brightness}%` }}
            />
          </div>
          <span className="font-mono text-[10px] sm:text-xs font-bold text-zinc-100 min-w-[28px] text-right">
            {Math.round(brightness)}%
          </span>
        </>
      )}
      {!showBrightness && showVolume && (
        <>
          {isMuted || volume === 0 ? (
            <VolumeX size={14} className="text-red-400 shrink-0 animate-pulse" />
          ) : (
            <Volume2 size={14} className="text-white shrink-0" />
          )}
          <div className="w-16 sm:w-20 h-[3px] bg-white/20 rounded-full relative overflow-hidden">
            <div 
              className="absolute left-0 top-0 h-full bg-white rounded-full transition-all duration-75"
              style={{ width: `${volume * 100}%` }}
            />
          </div>
          <span className="font-mono text-[10px] sm:text-xs font-bold text-zinc-100 min-w-[28px] text-right">
            {Math.round(volume * 100)}%
          </span>
        </>
      )}
    </div>
  );
}
