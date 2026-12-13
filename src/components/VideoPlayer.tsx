import React, { useEffect, useRef, useState, useCallback } from 'react';
import Hls from 'hls.js';
import { cn } from '../lib/utils';
import { PlayerSettings, FitMode } from './PlayerSettings';
import { PlayerControls } from './PlayerControls';
import { PlayerHud } from './PlayerHud';
import { QuickSeekOverlay } from './QuickSeekOverlay';
import { usePlayerGestures } from '../hooks/usePlayerGestures';
import { useVideoShortcuts } from '../hooks/useVideoShortcuts';
import { useMediaTracks } from '../hooks/useMediaTracks';
import { useVideoStream } from '../hooks/useVideoStream';
import { useDoubleTapSeek } from '../hooks/useDoubleTapSeek';

interface VideoPlayerProps {
  src: string;
  onEnded?: () => void;
  title?: string;
  isSettingsOpen?: boolean;
  onToggleSettings?: () => void;
  onCloseSettings?: () => void;
}

function VideoPlayerComponent({
  src,
  onEnded,
  title,
  isSettingsOpen: controlledSettingsOpen,
  onToggleSettings,
  onCloseSettings
}: VideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isDraggingProgressRef = useRef<boolean>(false);
  const previousVolumeRef = useRef<number>(1);
  const remuxSwitcherRef = useRef<(trackId: number) => void>(() => {});
  const probeDurationSetterRef = useRef<(dur: number) => void>(() => {});

  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [fitMode, setFitMode] = useState<FitMode>('fit');
  const [showControls, setShowControls] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  const showControlsRef = useRef<boolean>(true);
  const lastMouseRevealRef = useRef<number>(0);

  const [localSettingsOpen, setLocalSettingsOpen] = useState(false);
  const isSettingsOpen = controlledSettingsOpen !== undefined ? controlledSettingsOpen : localSettingsOpen;

  const toggleSettings = useCallback(() => {
    if (onToggleSettings) onToggleSettings();
    else setLocalSettingsOpen(prev => !prev);
  }, [onToggleSettings]);

  const closeSettings = useCallback(() => {
    if (onCloseSettings) onCloseSettings();
    else setLocalSettingsOpen(false);
  }, [onCloseSettings]);

  const [playbackRate, setPlaybackRate] = useState(1);
  const [saturation, setSaturation] = useState(100);

  const handleVolumeChange = useCallback((val: number, isFromGesture = false) => {
    const clamped = Math.max(0, Math.min(1, val));
    if (videoRef.current) {
      videoRef.current.volume = clamped;
      setVolume(clamped);
      if (clamped > 0.005) {
        videoRef.current.muted = false;
        setIsMuted(false);
        if (!isFromGesture && clamped >= 0.25) {
          previousVolumeRef.current = clamped;
        }
      } else {
        videoRef.current.volume = 0;
        videoRef.current.muted = true;
        setVolume(0);
        setIsMuted(true);
      }
    }
  }, []);

  const handleVolumeGestureEnd = useCallback((finalVol: number) => {
    if (finalVol >= 0.25) {
      previousVolumeRef.current = finalVol;
    }
  }, []);

  const {
    brightness,
    setBrightness,
    showVolumeOverlay,
    showBrightnessOverlay,
    wasDraggingRef,
    handlePointerDown: onGesturePointerDown
  } = usePlayerGestures({
    initialBrightness: 100,
    initialVolume: 1,
    onVolumeChange: handleVolumeChange,
    onVolumeGestureEnd: handleVolumeGestureEnd
  });

  const {
    audioTracks, setAudioTracks, selectedAudioTrack, selectAudioTrack,
    subtitleTracks, setSubtitleTracks, selectedSubtitleTrack, selectSubtitleTrack,
    subtitleColor, setSubtitleColor, subtitleBgStyle, setSubtitleBgStyle,
    activeSubtitleText, isLoadingSubtitles, loadExternalSubtitle,
    syncNativeDomTracks, syncActiveCues, resetTracks
  } = useMediaTracks({
    src,
    videoRef,
    hlsRef,
    onSwitchRemuxAudio: (idx) => remuxSwitcherRef.current(idx),
    onProbeDuration: (dur) => probeDurationSetterRef.current(dur)
  });

  const { switchRemuxAudioTrack, setProbedDuration, performSeek } = useVideoStream({
    src, videoRef, hlsRef, isDraggingProgressRef, onEnded,
    setIsPlaying, setProgress, setCurrentTime, setDuration, setHasError,
    resetTracks, setAudioTracks, setSubtitleTracks, setShowControls, showControlsRef,
    syncNativeDomTracks, syncActiveCues, retryKey
  });

  remuxSwitcherRef.current = switchRemuxAudioTrack;
  probeDurationSetterRef.current = setProbedDuration;

  useEffect(() => {
    showControlsRef.current = showControls;
  }, [showControls]);

  const resetControlsTimeout = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (isPlaying && !isSettingsOpen && !isDraggingProgressRef.current) {
      timeoutRef.current = setTimeout(() => {
        if (!isDraggingProgressRef.current) {
          showControlsRef.current = false;
          setShowControls(false);
        }
      }, 4000);
    }
  }, [isPlaying, isSettingsOpen]);

  useEffect(() => {
    if (showControls) resetControlsTimeout();
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [isPlaying, isSettingsOpen, resetControlsTimeout, showControls]);

  useEffect(() => {
    if (!isSettingsOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeSettings();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSettingsOpen, closeSettings]);

  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onFsChange = () => {
      const fsEl = document.fullscreenElement || (document as any).webkitFullscreenElement;
      setIsFullscreen(Boolean(fsEl));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  const seekTo = useCallback((targetSeconds: number) => {
    performSeek(targetSeconds, duration);
  }, [performSeek, duration]);

  const handleSingleTap = useCallback(() => {
    if (isSettingsOpen) {
      closeSettings();
      return;
    }
    // If a mouse pointer move just revealed the controls moments ago, keep them open on click
    if (showControlsRef.current && performance.now() - lastMouseRevealRef.current < 450) {
      resetControlsTimeout();
      return;
    }
    if (showControlsRef.current) {
      showControlsRef.current = false;
      setShowControls(false);
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    } else {
      showControlsRef.current = true;
      setShowControls(true);
      resetControlsTimeout();
    }
  }, [isSettingsOpen, closeSettings, resetControlsTimeout]);

  const { quickSeekState, handleTap, cancelPendingTap } = useDoubleTapSeek({
    onSeekRelative: (delta) => {
      seekTo(currentTime + delta);
    },
    onSingleTap: handleSingleTap,
    wasDraggingRef
  });

  const handleControlInteract = useCallback(() => {
    cancelPendingTap();
    showControlsRef.current = true;
    setShowControls(true);
    resetControlsTimeout();
  }, [cancelPendingTap, resetControlsTimeout]);

  const togglePlay = useCallback((e?: React.MouseEvent) => {
    e?.stopPropagation();
    cancelPendingTap();
    if (isSettingsOpen) closeSettings();
    if (videoRef.current && !hasError) {
      if (videoRef.current.paused || videoRef.current.ended) {
        videoRef.current.play().catch(() => {});
      } else {
        videoRef.current.pause();
        showControlsRef.current = true;
        setShowControls(true);
      }
    }
  }, [hasError, isSettingsOpen, closeSettings, cancelPendingTap]);

  const toggleFullscreen = useCallback((e?: React.MouseEvent) => {
    e?.stopPropagation();
    cancelPendingTap();
    const el = containerRef.current as any;
    const fsEl = document.fullscreenElement || (document as any).webkitFullscreenElement;
    if (!isFullscreen && !fsEl) {
      setIsFullscreen(true);
      if (el?.requestFullscreen) {
        el.requestFullscreen().catch(() => {});
      } else if (el?.webkitRequestFullscreen) {
        try { el.webkitRequestFullscreen(); } catch {}
      }
    } else {
      setIsFullscreen(false);
      if (fsEl) {
        if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
        else if ((document as any).webkitExitFullscreen) {
          try { (document as any).webkitExitFullscreen(); } catch {}
        }
      }
    }
  }, [isFullscreen, cancelPendingTap]);

  const toggleMute = useCallback((e?: React.MouseEvent) => {
    e?.stopPropagation();
    cancelPendingTap();
    if (videoRef.current) {
      if (isMuted || volume === 0) {
        const restoreVol = previousVolumeRef.current >= 0.25 ? previousVolumeRef.current : 1.0;
        videoRef.current.volume = restoreVol;
        videoRef.current.muted = false;
        setVolume(restoreVol);
        setIsMuted(false);
      } else {
        if (volume >= 0.25) {
          previousVolumeRef.current = volume;
        }
        videoRef.current.volume = 0;
        videoRef.current.muted = true;
        setVolume(0);
        setIsMuted(true);
      }
    }
  }, [isMuted, volume, cancelPendingTap]);

  useVideoShortcuts({
    onTogglePlay: togglePlay,
    onSeekRelative: (delta) => seekTo(currentTime + delta),
    onToggleFullscreen: toggleFullscreen,
    onToggleMute: toggleMute,
    disabled: hasError
  });

  const handleProgressChange = useCallback((val: number) => {
    if (!isFinite(val) || isNaN(val)) return;
    const clampedVal = Math.max(0, Math.min(100, val));
    setProgress(clampedVal);
    if (duration > 0) {
      setCurrentTime((clampedVal / 100) * duration);
    }
  }, [duration]);

  const handleDragStart = useCallback(() => {
    cancelPendingTap();
    isDraggingProgressRef.current = true;
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, [cancelPendingTap]);

  const handleDragEnd = useCallback((finalVal?: number) => {
    isDraggingProgressRef.current = false;
    const clampedVal = Math.max(0, Math.min(100, finalVal !== undefined ? finalVal : progress));
    setProgress(clampedVal);
    if (duration > 0) {
      const targetTime = (clampedVal / 100) * duration;
      performSeek(targetTime, duration);
    }
    resetControlsTimeout();
  }, [duration, progress, performSeek, resetControlsTimeout]);

  const handleSpeedChange = useCallback((sliderVal: number) => {
    const raw = sliderVal <= 50 ? 0.25 + (sliderVal / 50) * 0.75 : 1.0 + ((sliderVal - 50) / 50) * 1.0;
    const mappedSpeed = Math.round(raw * 20) / 20;
    setPlaybackRate(prev => (prev !== mappedSpeed ? mappedSpeed : prev));
    if (videoRef.current && videoRef.current.playbackRate !== mappedSpeed) {
      try {
        videoRef.current.playbackRate = mappedSpeed;
      } catch {}
    }
  }, []);

  const handleSaturationChange = useCallback((val: number) => {
    const rounded = Math.round(Math.max(0, Math.min(200, val)));
    setSaturation(prev => (prev !== rounded ? rounded : prev));
  }, []);

  const handleBrightnessChange = useCallback((val: number) => {
    const rounded = Math.round(Math.max(0, Math.min(100, val)));
    setBrightness(rounded);
  }, [setBrightness]);

  const getSpeedSliderValue = () =>
    playbackRate <= 1
      ? Math.max(0, ((playbackRate - 0.25) / 0.75) * 50)
      : Math.min(100, 50 + ((playbackRate - 1.0) / 1.0) * 50);

  const formatTime = (seconds: number) => {
    if (!seconds || isNaN(seconds)) return '00:00';
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    return h > 0
      ? `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
      : `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const getObjectFitClass = () =>
    fitMode === 'crop' ? 'object-cover' : fitMode === 'stretch' ? 'object-fill' : 'object-contain';

  const effectiveVideoOpacity = brightness < 100 ? 0.35 + (brightness / 100) * 0.65 : undefined;

  return (
    <div
      ref={containerRef}
      className={cn(
        "bg-black flex flex-col items-center justify-center group overflow-hidden select-none",
        isFullscreen ? "fixed inset-0 z-[90] w-full h-full" : "relative w-full h-full",
        !showControls && isPlaying ? "cursor-none" : "cursor-default"
      )}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse') return;
        if (!showControlsRef.current) {
          lastMouseRevealRef.current = performance.now();
          showControlsRef.current = true;
          setShowControls(true);
        }
        resetControlsTimeout();
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== 'mouse') return;
        if (isPlaying && !isSettingsOpen && !isDraggingProgressRef.current) {
          showControlsRef.current = false;
          setShowControls(false);
        }
      }}
    >
      {/* Layer 0: Native Hardware Video Surface */}
      <video
        ref={videoRef}
        className={cn(
          'w-full h-full bg-black pointer-events-none select-none z-0',
          getObjectFitClass(),
          hasError && 'opacity-0'
        )}
        style={{
          filter: saturation !== 100 ? `saturate(${saturation}%)` : undefined,
          opacity: effectiveVideoOpacity
        }}
        preload="auto"
        playsInline
        controls={false}
        {...({ referrerPolicy: 'no-referrer' } as any)}
        disableRemotePlayback
        disablePictureInPicture
        controlsList="nodownload nofullscreen noremoteplayback noplaybackrate"
        onContextMenu={(e) => e.preventDefault()}
      />

      {/* Layer 1: Dedicated Gesture & Tap Surface */}
      {!hasError && (
        <div
          className="absolute inset-0 z-10 touch-none select-none"
          onClick={(e) => {
            e.stopPropagation();
            if (isSettingsOpen) {
              cancelPendingTap();
              closeSettings();
              return;
            }
            handleTap(e.clientX, containerRef.current);
          }}
          onPointerDown={(e) => {
            if (isSettingsOpen) return;
            onGesturePointerDown(e, containerRef.current, isMuted ? 0 : volume);
          }}
        />
      )}

      <QuickSeekOverlay state={quickSeekState} />

      {/* Layer 2: Subtitle Overlay */}
      {activeSubtitleText && selectedSubtitleTrack !== -1 && !hasError && (
        <div className="absolute bottom-16 sm:bottom-20 left-1/2 -translate-x-1/2 max-w-[92%] sm:max-w-[82%] pointer-events-none z-20 text-center select-none transition-all duration-100">
          <span
            className={cn(
              "inline-block px-3 py-1 rounded-lg font-sans text-xs sm:text-sm md:text-lg font-semibold leading-snug tracking-wide transition-all whitespace-pre-line",
              subtitleBgStyle === 'solid-black' && "bg-black shadow-lg",
              subtitleBgStyle === 'translucent-black' && "bg-black/75 backdrop-blur-[2px] shadow-lg",
              subtitleBgStyle === 'none' && "bg-transparent",
              subtitleBgStyle === 'subtle-shadow' && "bg-transparent [text-shadow:0_1px_2px_rgba(0,0,0,0.95),0_2px_4px_rgba(0,0,0,0.9),0_0_6px_rgba(0,0,0,0.7)]"
            )}
            style={{
              color: subtitleColor,
              ...(subtitleBgStyle === 'none' ? { textShadow: '0 1px 2px rgba(0,0,0,0.9)' } : {})
            }}
          >
            {activeSubtitleText}
          </span>
        </div>
      )}

      {/* Compact Error Recovery Screen */}
      {hasError && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black p-4">
          <div className="text-zinc-400 max-w-xs w-full border border-red-500/30 rounded-xl p-4 text-center flex flex-col items-center gap-2.5 bg-zinc-950/95 shadow-2xl">
            <span className="font-mono uppercase tracking-[0.2em] font-bold text-red-400 text-[11px]">Playback Error</span>
            <span className="text-[11px] text-zinc-300 font-sans leading-relaxed">
              Unable to load this video right now. Please verify the stream link.
            </span>
            <button
              type="button"
              onClick={() => {
                setHasError(false);
                setRetryKey(k => k + 1);
              }}
              className="mt-1 px-4 py-1.5 bg-white/10 hover:bg-white/20 active:scale-95 text-white border border-white/20 rounded-lg text-[10px] font-mono uppercase tracking-wider font-bold cursor-pointer outline-none"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* Layer 3: Top Title Bar & Bottom Controls */}
      {!hasError && (
        <>
          <div
            className={cn(
              'absolute top-0 left-0 right-0 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-3 pb-6 bg-gradient-to-b from-black/90 via-black/40 to-transparent transition-opacity duration-200 z-20 pointer-events-none',
              showControls ? 'opacity-100' : 'opacity-0'
            )}
          >
            {title && (
              <h2 className="text-white font-bold tracking-widest uppercase text-[11px] sm:text-xs drop-shadow-md truncate max-w-[80vw]">
                {title}
              </h2>
            )}
          </div>

          <PlayerControls
            showControls={showControls}
            isPlaying={isPlaying}
            onTogglePlay={togglePlay}
            progress={progress}
            onProgressChange={handleProgressChange}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            isMuted={isMuted}
            volume={volume}
            onToggleMute={toggleMute}
            onVolumeChange={handleVolumeChange}
            currentTime={currentTime}
            duration={duration}
            formatTime={formatTime}
            isSettingsOpen={isSettingsOpen}
            onToggleSettings={(e) => {
              e.stopPropagation();
              cancelPendingTap();
              toggleSettings();
            }}
            isFullscreen={isFullscreen}
            onToggleFullscreen={toggleFullscreen}
            onInteract={handleControlInteract}
          />
        </>
      )}

      {/* Layer 4: Compact Settings Panel */}
      {!hasError && isSettingsOpen && (
        <PlayerSettings
          isOpen={true}
          onClose={closeSettings}
          fitMode={fitMode}
          onFitModeChange={setFitMode}
          playbackRate={playbackRate}
          onSpeedChange={handleSpeedChange}
          speedSliderValue={getSpeedSliderValue()}
          saturation={saturation}
          onSaturationChange={handleSaturationChange}
          brightness={brightness}
          onBrightnessChange={handleBrightnessChange}
          audioTracks={audioTracks}
          selectedAudioTrack={selectedAudioTrack}
          onSelectAudioTrack={selectAudioTrack}
          subtitleTracks={subtitleTracks}
          selectedSubtitleTrack={selectedSubtitleTrack}
          onSelectSubtitleTrack={selectSubtitleTrack}
          subtitleColor={subtitleColor}
          onSubtitleColorChange={setSubtitleColor}
          subtitleBgStyle={subtitleBgStyle}
          onSubtitleBgStyleChange={setSubtitleBgStyle}
          onLoadExternalSubtitle={loadExternalSubtitle}
          isLoadingSubtitles={isLoadingSubtitles}
        />
      )}

      {/* Layer 5: Floating HUD Pill */}
      {!hasError && (
        <PlayerHud
          showBrightness={showBrightnessOverlay}
          showVolume={showVolumeOverlay}
          brightness={brightness}
          volume={volume}
          isMuted={isMuted}
        />
      )}
    </div>
  );
}

export const VideoPlayer = React.memo(VideoPlayerComponent);
