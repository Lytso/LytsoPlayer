import React, { useState, useRef } from 'react';
import { X } from './icons';
import { cn } from '../lib/utils';
import { SolidSlider } from './SolidSlider';

export type FitMode = 'fit' | 'crop' | 'stretch';
export type SubtitleColor = '#FACC15' | '#FFFFFF' | '#38BDF8' | '#4ADE80';
export type SubtitleBgStyle = 'translucent-black' | 'solid-black' | 'none' | 'subtle-shadow';

export interface AudioTrackItem {
  id: number;
  label: string;
  lang?: string;
}

export interface SubtitleTrackItem {
  id: number;
  label: string;
  lang?: string;
}

interface PlayerSettingsProps {
  isOpen: boolean;
  onClose: () => void;
  // Video options
  fitMode: FitMode;
  onFitModeChange: (mode: FitMode) => void;
  playbackRate: number;
  onSpeedChange: (sliderVal: number) => void;
  speedSliderValue: number;
  saturation: number;
  onSaturationChange: (val: number) => void;
  brightness: number;
  onBrightnessChange: (val: number) => void;
  // Audio options
  audioTracks: AudioTrackItem[];
  selectedAudioTrack: number;
  onSelectAudioTrack: (id: number) => void;
  // Subtitle options
  subtitleTracks: SubtitleTrackItem[];
  selectedSubtitleTrack: number;
  onSelectSubtitleTrack: (id: number) => void;
  subtitleColor: SubtitleColor;
  onSubtitleColorChange: (color: SubtitleColor) => void;
  subtitleBgStyle: SubtitleBgStyle;
  onSubtitleBgStyleChange: (style: SubtitleBgStyle) => void;
  onLoadExternalSubtitle?: (file: File) => void;
  isLoadingSubtitles?: boolean;
}

export function PlayerSettings({
  isOpen,
  onClose,
  fitMode,
  onFitModeChange,
  playbackRate,
  onSpeedChange,
  speedSliderValue,
  saturation,
  onSaturationChange,
  brightness,
  onBrightnessChange,
  audioTracks,
  selectedAudioTrack,
  onSelectAudioTrack,
  subtitleTracks,
  selectedSubtitleTrack,
  onSelectSubtitleTrack,
  subtitleColor,
  onSubtitleColorChange,
  subtitleBgStyle,
  onSubtitleBgStyleChange,
  onLoadExternalSubtitle,
  isLoadingSubtitles = false
}: PlayerSettingsProps) {
  const [activeTab, setActiveTab] = useState<'video' | 'audio' | 'subtitles'>('video');
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const colorOptions: { color: SubtitleColor; label: string; swatchClass: string }[] = [
    { color: '#FACC15', label: 'Yellow', swatchClass: 'bg-yellow-400' },
    { color: '#FFFFFF', label: 'White', swatchClass: 'bg-white' },
    { color: '#38BDF8', label: 'Cyan', swatchClass: 'bg-sky-400' },
    { color: '#4ADE80', label: 'Green', swatchClass: 'bg-emerald-400' }
  ];

  const bgStyleOptions: { id: SubtitleBgStyle; label: string }[] = [
    { id: 'translucent-black', label: 'Translucent' },
    { id: 'solid-black', label: 'Black' },
    { id: 'subtle-shadow', label: 'Shadow' },
    { id: 'none', label: 'Clean' }
  ];

  const handleSubtitleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && onLoadExternalSubtitle) {
      onLoadExternalSubtitle(file);
    }
    if (e.target) e.target.value = '';
  };

  return (
    <div
      className="settings-panel no-gesture absolute right-[max(0.625rem,env(safe-area-inset-right))] bottom-14 sm:bottom-16 w-64 sm:w-72 max-w-[calc(100vw-1.25rem)] max-h-[min(300px,calc(100%-4.25rem))] bg-zinc-950/95 border border-white/15 rounded-xl p-2.5 sm:p-3 text-white text-xs font-sans z-[70] flex flex-col gap-2 shadow-[0_12px_32px_rgba(0,0,0,0.9)] overflow-y-auto overscroll-contain touch-pan-y select-none"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 pb-1.5 shrink-0">
        <span className="font-bold tracking-widest uppercase text-[9px] text-zinc-300">Settings</span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="w-5 h-5 flex items-center justify-center hover:text-white hover:bg-white/10 active:scale-95 rounded-md transition-all text-zinc-400 cursor-pointer outline-none"
          title="Close"
        >
          <X size={13} />
        </button>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-3 bg-white/5 p-0.5 rounded-lg gap-0.5 font-mono text-[9px] uppercase font-bold tracking-wider shrink-0">
        <button
          type="button"
          onClick={() => setActiveTab('video')}
          className={cn(
            "py-1 rounded-md transition-all text-center cursor-pointer outline-none",
            activeTab === 'video' ? "bg-white/15 text-white font-bold" : "text-zinc-400 hover:text-white"
          )}
        >
          Video
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('audio')}
          className={cn(
            "py-1 rounded-md transition-all text-center cursor-pointer outline-none flex items-center justify-center gap-1",
            activeTab === 'audio' ? "bg-white/15 text-white font-bold" : "text-zinc-400 hover:text-white"
          )}
        >
          <span>Audio</span>
          {audioTracks.length > 1 && (
            <span className="text-[8px] px-1 rounded bg-white/15 text-white">{audioTracks.length}</span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('subtitles')}
          className={cn(
            "py-1 rounded-md transition-all text-center cursor-pointer outline-none flex items-center justify-center gap-1",
            activeTab === 'subtitles' ? "bg-white/15 text-white font-bold" : "text-zinc-400 hover:text-white"
          )}
        >
          <span>Subtitles</span>
          {subtitleTracks.length > 0 && (
            <span className="text-[8px] px-1 rounded bg-white/15 text-white">{subtitleTracks.length}</span>
          )}
        </button>
      </div>

      {/* Video Tab Content */}
      {activeTab === 'video' && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[9px] text-zinc-400 uppercase tracking-wider font-bold shrink-0">Screen</span>
            <div className="grid grid-cols-3 bg-black/50 border border-white/10 rounded-lg p-0.5 gap-0.5 flex-1 max-w-[160px]">
              {(['fit', 'crop', 'stretch'] as FitMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onFitModeChange(mode)}
                  className={cn(
                    "py-0.5 text-[9px] font-mono uppercase rounded transition-all cursor-pointer outline-none",
                    fitMode === mode ? "bg-white/20 text-white font-bold" : "text-zinc-400 hover:text-white"
                  )}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-0.5">
            <div className="flex justify-between items-center text-[9px] text-zinc-400 uppercase tracking-wider font-bold">
              <span>Speed</span>
              <button
                type="button"
                onClick={() => onSpeedChange(50)}
                className="font-mono text-white px-1.5 py-0.2 rounded bg-white/10 hover:bg-white/20 transition-colors cursor-pointer text-[9px]"
                title="Reset (1.00x)"
              >
                {playbackRate.toFixed(2)}x
              </button>
            </div>
            <SolidSlider
              max={100}
              value={speedSliderValue}
              onChange={onSpeedChange}
              className="w-full h-6"
            />
          </div>

          <div className="flex flex-col gap-0.5">
            <div className="flex justify-between items-center text-[9px] text-zinc-400 uppercase tracking-wider font-bold">
              <span>Saturation</span>
              <button
                type="button"
                onClick={() => onSaturationChange(100)}
                className="font-mono text-white px-1.5 py-0.2 rounded bg-white/10 hover:bg-white/20 transition-colors cursor-pointer text-[9px]"
                title="Reset (100%)"
              >
                {Math.round(saturation)}%
              </button>
            </div>
            <SolidSlider
              max={200}
              value={saturation}
              onChange={onSaturationChange}
              className="w-full h-6"
            />
          </div>

          <div className="flex flex-col gap-0.5">
            <div className="flex justify-between items-center text-[9px] text-zinc-400 uppercase tracking-wider font-bold">
              <span>Brightness</span>
              <button
                type="button"
                onClick={() => onBrightnessChange(100)}
                className="font-mono text-white px-1.5 py-0.2 rounded bg-white/10 hover:bg-white/20 transition-colors cursor-pointer text-[9px]"
                title="Reset (100%)"
              >
                {Math.round(brightness)}%
              </button>
            </div>
            <SolidSlider
              max={100}
              value={brightness}
              onChange={onBrightnessChange}
              className="w-full h-6"
            />
          </div>
        </div>
      )}

      {/* Audio Tab Content */}
      {activeTab === 'audio' && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[9px] text-zinc-400 uppercase tracking-wider font-bold">Audio Tracks</span>
            <span className="text-[9px] font-mono text-zinc-400">{audioTracks.length > 0 ? `${audioTracks.length}` : '1'}</span>
          </div>
          {audioTracks.length === 0 ? (
            <div className="p-2.5 bg-black/40 border border-white/10 rounded-lg text-center text-zinc-400 text-[10px] font-mono flex flex-col gap-0.5">
              <span className="text-zinc-200 font-bold">Default Audio Track</span>
              <span className="text-[8px] text-zinc-500">Single audio stream</span>
            </div>
          ) : (
            <div className="flex flex-col gap-1 max-h-36 overflow-y-auto pr-0.5">
              {audioTracks.map((track) => (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => onSelectAudioTrack(track.id)}
                  className={cn(
                    "w-full text-left px-2.5 py-1.5 rounded-lg border text-[10px] font-mono transition-all flex items-center justify-between gap-1.5 cursor-pointer outline-none",
                    selectedAudioTrack === track.id
                      ? "border-emerald-500/50 bg-emerald-500/20 text-white font-bold"
                      : "border-white/10 bg-black/30 text-zinc-300 hover:border-white/20 hover:text-white"
                  )}
                >
                  <span className="truncate">{track.label}</span>
                  {selectedAudioTrack === track.id && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Subtitles Tab Content */}
      {activeTab === 'subtitles' && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="text-[9px] text-zinc-400 uppercase tracking-wider font-bold">
                {isLoadingSubtitles ? 'Extracting Subtitles...' : 'Subtitle Tracks'}
              </span>
              {onLoadExternalSubtitle && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-[9px] font-mono text-zinc-300 hover:text-white bg-white/10 hover:bg-white/15 px-1.5 py-0.5 rounded border border-white/15 cursor-pointer outline-none"
                >
                  + .SRT/.VTT/.ASS
                </button>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept=".srt,.vtt,.ass,.ssa"
                onChange={handleSubtitleFileChange}
                className="hidden"
              />
            </div>

            <div className="flex flex-col gap-1 max-h-24 overflow-y-auto pr-0.5">
              <button
                type="button"
                onClick={() => onSelectSubtitleTrack(-1)}
                className={cn(
                  "w-full text-left px-2.5 py-1 rounded-md border text-[10px] font-mono transition-all flex items-center justify-between cursor-pointer outline-none",
                  selectedSubtitleTrack === -1
                    ? "border-white/40 bg-white/15 text-white font-bold"
                    : "border-white/10 bg-black/30 text-zinc-400 hover:text-white"
                )}
              >
                <span>Off</span>
                {selectedSubtitleTrack === -1 && <span className="w-1.5 h-1.5 rounded-full bg-white/70" />}
              </button>

              {subtitleTracks.map((track) => (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => onSelectSubtitleTrack(track.id)}
                  className={cn(
                    "w-full text-left px-2.5 py-1 rounded-md border text-[10px] font-mono transition-all flex items-center justify-between cursor-pointer outline-none",
                    selectedSubtitleTrack === track.id
                      ? "border-white/40 bg-white/15 text-white font-bold"
                      : "border-white/10 bg-black/30 text-zinc-300 hover:text-white"
                  )}
                >
                  <span className="truncate">{track.label}</span>
                  {selectedSubtitleTrack === track.id && (
                    <span className="w-1.5 h-1.5 rounded-full bg-yellow-400 shrink-0" />
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Subtitle Color & Background */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-[9px] text-zinc-400 uppercase tracking-wider font-bold">Color</span>
            <div className="flex items-center gap-1.5">
              {colorOptions.map((opt) => (
                <button
                  key={opt.color}
                  type="button"
                  onClick={() => onSubtitleColorChange(opt.color)}
                  className={cn(
                    "w-5 h-5 rounded-full border transition-transform cursor-pointer outline-none flex items-center justify-center",
                    opt.swatchClass,
                    subtitleColor === opt.color ? "scale-110 ring-2 ring-white border-black" : "border-black/40 opacity-75 hover:opacity-100"
                  )}
                  title={opt.label}
                />
              ))}
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1 bg-black/40 border border-white/10 rounded-lg p-0.5">
            {bgStyleOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSubtitleBgStyleChange(opt.id)}
                className={cn(
                  "py-1 px-1 text-[8px] font-mono rounded transition-colors text-center truncate cursor-pointer outline-none",
                  subtitleBgStyle === opt.id
                    ? "bg-white/20 text-white font-bold"
                    : "text-zinc-400 hover:text-white"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Footer Credits (Removed redundant LytsoPlay text) */}
      <div className="pt-1.5 border-t border-white/10 flex items-center justify-center text-[8px] text-zinc-400 font-mono tracking-wider shrink-0">
        <span>Made with ♥︎ by Lytso</span>
      </div>
    </div>
  );
}
