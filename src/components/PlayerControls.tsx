import React from 'react';
import { Play, Pause, Volume2, VolumeX, Maximize, Minimize2, Settings } from './icons';
import { cn } from '../lib/utils';
import { SolidSlider } from './SolidSlider';

interface PlayerControlsProps {
  showControls: boolean;
  isPlaying: boolean;
  onTogglePlay: (e?: React.MouseEvent) => void;
  progress: number;
  onProgressChange: (val: number) => void;
  onDragStart: () => void;
  onDragEnd: (finalVal?: number) => void;
  isMuted: boolean;
  volume: number;
  onToggleMute: (e?: React.MouseEvent) => void;
  onVolumeChange: (val: number) => void;
  currentTime: number;
  duration: number;
  formatTime: (seconds: number) => string;
  isSettingsOpen: boolean;
  onToggleSettings: (e: React.MouseEvent) => void;
  isFullscreen?: boolean;
  onToggleFullscreen: (e?: React.MouseEvent) => void;
  onInteract?: () => void;
}

export function PlayerControls({
  showControls,
  isPlaying,
  onTogglePlay,
  progress,
  onProgressChange,
  onDragStart,
  onDragEnd,
  isMuted,
  volume,
  onToggleMute,
  onVolumeChange,
  currentTime,
  duration,
  formatTime,
  isSettingsOpen,
  onToggleSettings,
  isFullscreen = false,
  onToggleFullscreen,
  onInteract
}: PlayerControlsProps) {
  return (
    <div
      className={cn(
        'controls-overlay no-gesture absolute bottom-0 left-0 right-0 pl-[max(0.625rem,env(safe-area-inset-left))] pr-[max(0.625rem,env(safe-area-inset-right))] pb-[max(0.625rem,env(safe-area-inset-bottom))] pt-6 bg-gradient-to-t from-black via-black/85 to-transparent transition-opacity duration-200 z-30 select-none',
        showControls ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      )}
      onClick={(e) => {
        e.stopPropagation();
        onInteract?.();
      }}
      onPointerDown={(e) => {
        e.stopPropagation();
        onInteract?.();
      }}
    >
      <div className="w-full flex flex-col gap-1.5">
        <SolidSlider
          max={100}
          value={isNaN(progress) ? 0 : progress}
          onChange={onProgressChange}
          onDragStart={onDragStart}
          onDragEnd={onDragEnd}
          formatTooltip={(val) => {
            const total = duration > 0 ? duration : 0;
            const targetSec = (val / 100) * total;
            return formatTime(targetSec);
          }}
          className="w-full h-7"
        />

        <div className="flex items-center justify-between gap-2 text-white w-full min-w-0">
          {/* Left Action Strip */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            {/* Play / Pause */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                (e.currentTarget as HTMLButtonElement).blur();
                onInteract?.();
                onTogglePlay(e);
              }}
              className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center shrink-0 border border-white/20 bg-black/40 text-white rounded-lg [@media(hover:hover)]:hover:border-white/50 [@media(hover:hover)]:hover:bg-white/10 active:scale-95 active:bg-white/15 transition-transform outline-none cursor-pointer"
              title={isPlaying ? "Pause (Space)" : "Play (Space)"}
            >
              {isPlaying ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
            </button>

            {/* Volume & Slider */}
            <div className="flex items-center group/volume relative shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  (e.currentTarget as HTMLButtonElement).blur();
                  onInteract?.();
                  onToggleMute(e);
                }}
                className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center shrink-0 border border-white/20 bg-black/40 text-white rounded-lg [@media(hover:hover)]:hover:border-white/50 [@media(hover:hover)]:hover:bg-white/10 active:scale-95 active:bg-white/15 transition-transform outline-none relative z-10 cursor-pointer"
                title={isMuted || volume === 0 ? "Unmute (M)" : "Mute (M)"}
              >
                {isMuted || volume === 0 ? <VolumeX size={17} /> : <Volume2 size={17} />}
              </button>

              <div className="hidden sm:flex overflow-hidden w-0 opacity-0 group-hover/volume:w-24 group-hover/volume:opacity-100 transition-all duration-200 items-center flex-row h-full">
                <div className="w-20 ml-2 mr-1.5 shrink-0 flex items-center no-gesture">
                  <SolidSlider
                    max={1}
                    value={isMuted ? 0 : volume}
                    onChange={(val) => {
                      onInteract?.();
                      onVolumeChange(val);
                    }}
                    className="w-full h-6"
                  />
                </div>
              </div>
            </div>

            {/* Time Stamp */}
            <div className="font-mono text-[11px] sm:text-xs px-1 text-zinc-300 font-semibold select-none whitespace-nowrap truncate">
              {formatTime(currentTime)} / {formatTime(duration)}
            </div>
          </div>

          {/* Right Action Strip */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                (e.currentTarget as HTMLButtonElement).blur();
                onInteract?.();
                onToggleSettings(e);
              }}
              className={cn(
                "settings-toggle-btn w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center shrink-0 border border-white/20 bg-black/40 text-white rounded-lg [@media(hover:hover)]:hover:border-white/50 [@media(hover:hover)]:hover:bg-white/10 active:scale-95 active:bg-white/15 transition-transform outline-none cursor-pointer",
                isSettingsOpen && "border-white/60 bg-white/15"
              )}
              title="Settings"
            >
              <Settings size={17} className={isSettingsOpen ? "rotate-45 transition-transform duration-200" : "transition-transform duration-200"} />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                (e.currentTarget as HTMLButtonElement).blur();
                onInteract?.();
                onToggleFullscreen(e);
              }}
              className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center shrink-0 border border-white/20 bg-black/40 text-white rounded-lg [@media(hover:hover)]:hover:border-white/50 [@media(hover:hover)]:hover:bg-white/10 active:scale-95 active:bg-white/15 transition-transform outline-none cursor-pointer"
              title={isFullscreen ? "Exit Fullscreen (F)" : "Fullscreen (F)"}
            >
              {isFullscreen ? <Minimize2 size={17} /> : <Maximize size={17} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
