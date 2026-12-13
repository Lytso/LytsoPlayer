import React, { useEffect, useRef, useCallback } from 'react';
import Hls from 'hls.js';
import { AudioTrackItem, SubtitleTrackItem } from '../components/PlayerSettings';
import { getFriendlyLanguage } from '../lib/containerParser';

interface UseVideoStreamProps {
  src: string;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  hlsRef: React.MutableRefObject<Hls | null>;
  isDraggingProgressRef: React.RefObject<boolean>;
  onEnded?: () => void;
  setIsPlaying: (playing: boolean) => void;
  setProgress: (progress: number) => void;
  setCurrentTime: (time: number) => void;
  setDuration: (duration: number) => void;
  setHasError: (err: boolean) => void;
  resetTracks: () => void;
  setAudioTracks: React.Dispatch<React.SetStateAction<AudioTrackItem[]>>;
  setSubtitleTracks: React.Dispatch<React.SetStateAction<SubtitleTrackItem[]>>;
  setShowControls: (show: boolean) => void;
  showControlsRef: React.MutableRefObject<boolean>;
  syncNativeDomTracks?: (video: HTMLVideoElement) => void;
  syncActiveCues?: (overrideTimeSec?: number) => void;
  retryKey?: number;
}

export function useVideoStream({
  src,
  videoRef,
  hlsRef,
  isDraggingProgressRef,
  onEnded,
  setIsPlaying,
  setProgress,
  setCurrentTime,
  setDuration,
  setHasError,
  resetTracks,
  setAudioTracks,
  setSubtitleTracks,
  setShowControls,
  showControlsRef,
  syncNativeDomTracks,
  syncActiveCues,
  retryKey = 0
}: UseVideoStreamProps) {
  const lastUpdateRef = useRef<number>(0);
  const currentLoadedSrcRef = useRef<string>('');
  const hasLoadedMetadataRef = useRef<boolean>(false);
  const lastKnownTimeRef = useRef<number>(0);
  const wasPlayingRef = useRef<boolean>(false);
  const knownDurationRef = useRef<number>(0);
  const streamTimeOffsetRef = useRef<number>(0);
  const isRemuxModeRef = useRef<boolean>(false);
  const activeRemuxAudioRef = useRef<number>(0);

  const cbRef = useRef({
    onEnded,
    setIsPlaying,
    setProgress,
    setCurrentTime,
    setDuration,
    setHasError,
    resetTracks,
    setAudioTracks,
    setSubtitleTracks,
    setShowControls,
    syncNativeDomTracks,
    syncActiveCues
  });

  cbRef.current = {
    onEnded,
    setIsPlaying,
    setProgress,
    setCurrentTime,
    setDuration,
    setHasError,
    resetTracks,
    setAudioTracks,
    setSubtitleTracks,
    setShowControls,
    syncNativeDomTracks,
    syncActiveCues
  };

  const setProbedDuration = useCallback((dur: number) => {
    if (dur && isFinite(dur) && dur > 0) {
      knownDurationRef.current = dur;
      cbRef.current.setDuration(dur);
    }
  }, []);

  // Switch audio track via server-side FFmpeg remux at exact timestamp when native audioTracks is unavailable
  const switchRemuxAudioTrack = useCallback((audioTrackIdx: number) => {
    const video = videoRef.current;
    if (!video || !src || (!src.startsWith('http://') && !src.startsWith('https://'))) return;

    const currentPos = lastKnownTimeRef.current || (streamTimeOffsetRef.current + (video.currentTime || 0));
    const wasPlaying = !video.paused || wasPlayingRef.current;

    activeRemuxAudioRef.current = audioTrackIdx;
    isRemuxModeRef.current = true;
    streamTimeOffsetRef.current = currentPos;
    hasLoadedMetadataRef.current = true;

    const remuxUrl = `/api/remux?url=${encodeURIComponent(src)}&audio=${audioTrackIdx}&start=${currentPos.toFixed(2)}`;
    video.src = remuxUrl;
    video.load();
    if (wasPlaying) {
      video.play().catch(() => {});
    }
  }, [src, videoRef]);

  // Seek handler that works seamlessly in both direct/proxy range mode and FFmpeg live remux mode
  const performSeek = useCallback((targetSeconds: number, fallbackDuration: number) => {
    const video = videoRef.current;
    if (!video || !isFinite(targetSeconds) || isNaN(targetSeconds)) return;

    const effectiveDur =
      knownDurationRef.current > 0
        ? knownDurationRef.current
        : video.duration && isFinite(video.duration) && video.duration > 0
        ? video.duration
        : fallbackDuration || 0;

    const safeTime = Math.max(0, effectiveDur > 0 ? Math.min(effectiveDur, targetSeconds) : targetSeconds);
    lastKnownTimeRef.current = safeTime;
    cbRef.current.setCurrentTime(safeTime);
    if (effectiveDur > 0) {
      cbRef.current.setProgress((safeTime / effectiveDur) * 100);
    }
    cbRef.current.syncActiveCues?.(safeTime);

    if (isRemuxModeRef.current && (src.startsWith('http://') || src.startsWith('https://'))) {
      const wasPlaying = !video.paused || wasPlayingRef.current;
      streamTimeOffsetRef.current = safeTime;
      const remuxUrl = `/api/remux?url=${encodeURIComponent(src)}&audio=${activeRemuxAudioRef.current}&start=${safeTime.toFixed(2)}`;
      video.src = remuxUrl;
      video.load();
      if (wasPlaying) {
        video.play().catch(() => {});
      }
      return;
    }

    try {
      video.currentTime = safeTime;
    } catch {}
  }, [src, videoRef]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;

    // Lock out all native browser overlays, Cast/RemotePlayback daemons, and PiP buttons, and prevent Referer leak
    video.controls = false;
    video.removeAttribute('controls');
    video.removeAttribute('crossorigin');
    video.setAttribute('referrerpolicy', 'no-referrer');
    video.setAttribute('disableRemotePlayback', '');
    video.setAttribute('disablePictureInPicture', '');
    video.setAttribute('controlsList', 'nodownload nofullscreen noremoteplayback noplaybackrate');
    video.setAttribute('x-webkit-airplay', 'deny');
    if ('referrerPolicy' in video) {
      (video as any).referrerPolicy = 'no-referrer';
    }
    if ('disableRemotePlayback' in video) {
      (video as any).disableRemotePlayback = true;
    }
    if ('disablePictureInPicture' in video) {
      (video as any).disablePictureInPicture = true;
    }

    const loadKey = `${src}::${retryKey}`;
    if (currentLoadedSrcRef.current === loadKey) return;
    currentLoadedSrcRef.current = loadKey;

    hasLoadedMetadataRef.current = false;
    lastKnownTimeRef.current = 0;
    wasPlayingRef.current = false;
    knownDurationRef.current = 0;
    streamTimeOffsetRef.current = 0;
    isRemuxModeRef.current = false;
    activeRemuxAudioRef.current = 0;

    let isDisposed = false;
    let hls: Hls | null = null;
    let usingHls = false;
    let hlsUsingProxy = false;
    let pendingResumeTime: number | null = null;

    cbRef.current.setIsPlaying(false);
    cbRef.current.setProgress(0);
    cbRef.current.setCurrentTime(0);
    cbRef.current.setHasError(false);
    cbRef.current.resetTracks();

    const lowerSrc = src.toLowerCase();
    const isBlob = src.startsWith('blob:');
    const isHttpOnly = src.startsWith('http://');
    const isHlsUrl =
      lowerSrc.includes('.m3u8') ||
      lowerSrc.includes('.m3u') ||
      src.startsWith('/api/hls-proxy');

    const startHlsPlayback = (useProxy: boolean) => {
      if (isDisposed) return;
      if (hls) {
        hls.destroy();
        hls = null;
      }

      const targetHlsUrl =
        useProxy && !src.startsWith('/api/') && !isBlob
          ? `/api/hls-proxy?url=${encodeURIComponent(src)}`
          : src;

      if (Hls.isSupported()) {
        usingHls = true;
        hlsUsingProxy = useProxy;
        hls = new Hls({
          enableWorker: true,
          lowLatencyMode: false,
          capLevelToPlayerSize: false,
          maxBufferLength: 30,
          maxMaxBufferLength: 60,
          backBufferLength: 30,
          maxBufferSize: 60 * 1024 * 1024,
          progressive: true,
          appendErrorMaxRetry: 8,
          manifestLoadingMaxRetry: 2,
          levelLoadingMaxRetry: 3,
          fragLoadingMaxRetry: 4
        });
        hlsRef.current = hls;

        hls.loadSource(targetHlsUrl);
        hls.attachMedia(video);

        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (isDisposed) return;
          hasLoadedMetadataRef.current = true;
          cbRef.current.setHasError(false);
          video.play().catch(() => {});
        });

        hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, (_event, data) => {
          if (isDisposed) return;
          const rawTracks = data.audioTracks || hls?.audioTracks || [];
          const tracks: AudioTrackItem[] = rawTracks.map((t: any, idx: number) => {
            const fLang = getFriendlyLanguage(t.lang);
            const name = t.name || '';
            let label = fLang || name || `Audio ${idx + 1}`;
            if (name && fLang && !name.toLowerCase().includes(fLang.toLowerCase())) {
              label = `${fLang} (${name})`;
            }
            return {
              id: t.id !== undefined ? t.id : idx,
              label,
              lang: t.lang
            };
          });
          if (tracks.length > 0) cbRef.current.setAudioTracks(tracks);
        });

        hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, (_event, data) => {
          if (isDisposed) return;
          const rawSubs = data.subtitleTracks || hls?.subtitleTracks || [];
          const tracks: SubtitleTrackItem[] = rawSubs.map((t: any, idx: number) => {
            const fLang = getFriendlyLanguage(t.lang);
            const name = t.name || '';
            let label = fLang || name || `Subtitle ${idx + 1}`;
            if (name && fLang && !name.toLowerCase().includes(fLang.toLowerCase())) {
              label = `${fLang} (${name})`;
            }
            return {
              id: t.id !== undefined ? t.id : idx,
              label,
              lang: t.lang
            };
          });
          if (tracks.length > 0) cbRef.current.setSubtitleTracks(tracks);
        });

        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (isDisposed || !hls) return;
          if (data.fatal) {
            if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
              hls.recoverMediaError();
            } else if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
              if (!hlsUsingProxy && !isBlob) {
                // Seamless fallback from Direct HLS to Proxy HLS
                startHlsPlayback(true);
              } else if (hasLoadedMetadataRef.current) {
                hls.startLoad();
              } else {
                cbRef.current.setHasError(true);
              }
            } else if (!hlsUsingProxy && !isBlob) {
              startHlsPlayback(true);
            } else {
              cbRef.current.setHasError(true);
            }
          }
        });
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = targetHlsUrl;
        video.load();
        video.play().catch(() => {});
      } else {
        cbRef.current.setHasError(true);
      }
    };

    // Progressive Stage Pipeline for non-HLS URLs:
    // Stage 0: Direct (HTTPS or Blob, with no-referrer)
    // Stage 1: Multi-Profile Proxy (/api/proxy)
    // Stage 2: FFmpeg Live Remux (/api/remux - fixes MKV EAC3/AC3/DTS & unsupported containers)
    let fallbackStage = isBlob ? 0 : isHttpOnly ? 1 : 0;

    if (isHlsUrl) {
      startHlsPlayback(isHttpOnly);
    } else {
      const initialUrl =
        fallbackStage === 0
          ? src
          : `/api/proxy?url=${encodeURIComponent(src)}`;
      video.src = initialUrl;
      video.load();
      video.play().catch(() => {});
    }

    const onPlay = () => {
      wasPlayingRef.current = true;
      cbRef.current.setHasError(false);
      cbRef.current.setIsPlaying(true);
    };

    const onPause = () => {
      if (!video.ended && !video.error) {
        wasPlayingRef.current = false;
      }
      cbRef.current.setIsPlaying(false);
    };

    const onTimeUpdate = () => {
      const rawTime = video.currentTime || 0;
      const effectiveTime = streamTimeOffsetRef.current + rawTime;
      if (rawTime > 0 || effectiveTime > 0) {
        lastKnownTimeRef.current = effectiveTime;
        hasLoadedMetadataRef.current = true;
      }

      const now = performance.now();
      if (now - lastUpdateRef.current > 90) {
        const totalDur =
          knownDurationRef.current > 0
            ? knownDurationRef.current
            : video.duration && isFinite(video.duration) && video.duration > 0
            ? video.duration
            : 0;

        if (!isDraggingProgressRef.current) {
          cbRef.current.setCurrentTime(effectiveTime);
          if (totalDur > 0) {
            cbRef.current.setProgress(Math.min(100, (effectiveTime / totalDur) * 100));
          }
        }
        cbRef.current.syncActiveCues?.(effectiveTime);
        lastUpdateRef.current = now;
      }
    };

    const onLoadedMetadata = () => {
      hasLoadedMetadataRef.current = true;
      cbRef.current.setHasError(false);

      if (video.duration && isFinite(video.duration) && video.duration > 0) {
        if (!isRemuxModeRef.current || knownDurationRef.current === 0) {
          knownDurationRef.current = video.duration;
          cbRef.current.setDuration(video.duration);
        }
      }

      if (pendingResumeTime !== null && pendingResumeTime > 0 && !isRemuxModeRef.current) {
        const target = pendingResumeTime;
        pendingResumeTime = null;
        try {
          video.currentTime = target;
        } catch {}
        if (wasPlayingRef.current) {
          video.play().catch(() => {});
        }
      }

      cbRef.current.syncNativeDomTracks?.(video);
    };

    const onError = () => {
      if (isDisposed) return;

      // If Hls.js is active, Hls.Events.ERROR manages recovery
      if (usingHls && hls) return;

      // If already playing and a mid-stream surface/network reset happens (e.g. rotating phone), auto-resume!
      if (hasLoadedMetadataRef.current && !isRemuxModeRef.current) {
        pendingResumeTime = lastKnownTimeRef.current;
        video.load();
        video.play().catch(() => {});
        return;
      }

      // Self-Healing Multi-Stage Fallback for remote URLs
      if (!isBlob && (src.startsWith('http://') || src.startsWith('https://'))) {
        if (fallbackStage === 0) {
          // Stage 0 (Direct) failed -> Try Stage 1 (Multi-Profile Proxy)
          fallbackStage = 1;
          video.src = `/api/proxy?url=${encodeURIComponent(src)}`;
          video.load();
          video.play().catch(() => {});
          return;
        }
        if (fallbackStage === 1) {
          // Stage 1 (Proxy) failed -> Try Stage 2 (FFmpeg Live Remux for MKV/AC3/EAC3/DTS/AVI/TS)
          fallbackStage = 2;
          isRemuxModeRef.current = true;
          streamTimeOffsetRef.current = 0;
          video.src = `/api/remux?url=${encodeURIComponent(src)}&audio=0`;
          video.load();
          video.play().catch(() => {});
          return;
        }
        if (fallbackStage === 2 && !isHlsUrl && Hls.isSupported()) {
          // Stage 2 failed -> Try Stage 3 (Disguised HLS stream without .m3u8 extension)
          fallbackStage = 3;
          isRemuxModeRef.current = false;
          startHlsPlayback(true);
          return;
        }
      }

      cbRef.current.setHasError(true);
    };

    const onVideoEnded = () => {
      wasPlayingRef.current = false;
      showControlsRef.current = true;
      cbRef.current.setShowControls(true);
      cbRef.current.onEnded?.();
    };

    video.addEventListener('play', onPlay);
    video.addEventListener('pause', onPause);
    video.addEventListener('timeupdate', onTimeUpdate);
    video.addEventListener('loadedmetadata', onLoadedMetadata);
    video.addEventListener('error', onError);
    video.addEventListener('ended', onVideoEnded);

    return () => {
      isDisposed = true;
      currentLoadedSrcRef.current = '';
      video.removeEventListener('play', onPlay);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('timeupdate', onTimeUpdate);
      video.removeEventListener('loadedmetadata', onLoadedMetadata);
      video.removeEventListener('error', onError);
      video.removeEventListener('ended', onVideoEnded);
      if (hls) {
        hls.destroy();
        hlsRef.current = null;
      }
    };
  }, [src, retryKey, videoRef, hlsRef, isDraggingProgressRef, showControlsRef]);

  return {
    switchRemuxAudioTrack,
    setProbedDuration,
    performSeek
  };
}
