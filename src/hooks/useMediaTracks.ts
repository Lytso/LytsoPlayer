import React, { useState, useRef, useEffect, useCallback } from 'react';
import Hls from 'hls.js';
import { SubtitleColor, SubtitleBgStyle, AudioTrackItem, SubtitleTrackItem } from '../components/PlayerSettings';
import { inspectMediaSource, extractAllSubtitleCues, SubtitleCue, getFriendlyLanguage, cleanSubText } from '../lib/containerParser';

interface UseMediaTracksProps {
  src: string;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  hlsRef: React.RefObject<Hls | null>;
  onSwitchRemuxAudio?: (audioTrackIndex: number) => void;
  onProbeDuration?: (durationSec: number) => void;
}

function parseTimestampToSeconds(raw: string): number {
  const clean = raw.trim().replace(',', '.');
  const parts = clean.split(':');
  if (parts.length === 3) {
    return parseFloat(parts[0]) * 3600 + parseFloat(parts[1]) * 60 + parseFloat(parts[2]);
  }
  if (parts.length === 2) {
    return parseFloat(parts[0]) * 60 + parseFloat(parts[1]);
  }
  return parseFloat(clean) || 0;
}

export function parseVttOrSrtToCues(content: string, trackNumber: number): SubtitleCue[] {
  const cues: SubtitleCue[] = [];
  const normalized = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  // Check if it's raw ASS/SSA content
  if (normalized.includes('[Events]') || normalized.includes('Dialogue:')) {
    const lines = normalized.split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('Dialogue:')) {
        const parts = trimmed.split(',');
        if (parts.length >= 10) {
          const start = parseTimestampToSeconds(parts[1]);
          const end = parseTimestampToSeconds(parts[2]);
          const text = cleanSubText(parts.slice(9).join(','));
          if (text && end > start) {
            cues.push({ start, end, text, trackNumber });
          }
        }
      }
    }
    if (cues.length > 0) return cues;
  }

  const blocks = normalized.split(/\n\s*\n/);
  for (const block of blocks) {
    const lines = block.trim().split('\n');
    if (lines.length === 0) continue;

    let timeLineIdx = -1;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].includes('-->')) {
        timeLineIdx = i;
        break;
      }
    }
    if (timeLineIdx === -1) continue;

    const timeParts = lines[timeLineIdx].split('-->');
    if (timeParts.length < 2) continue;

    const startStr = timeParts[0].trim().split(/\s+/)[0];
    const endStr = timeParts[1].trim().split(/\s+/)[0];
    const start = parseTimestampToSeconds(startStr);
    const end = parseTimestampToSeconds(endStr);

    const rawText = lines.slice(timeLineIdx + 1).join('\n');
    const text = cleanSubText(rawText);
    if (text && end > start) {
      cues.push({ start, end, text, trackNumber });
    }
  }
  return cues;
}

export function useMediaTracks({
  src,
  videoRef,
  hlsRef,
  onSwitchRemuxAudio,
  onProbeDuration
}: UseMediaTracksProps) {
  const [audioTracks, setAudioTracks] = useState<AudioTrackItem[]>([]);
  const [selectedAudioTrack, setSelectedAudioTrack] = useState<number>(0);

  const [subtitleTracks, setSubtitleTracks] = useState<SubtitleTrackItem[]>([]);
  const [selectedSubtitleTrack, setSelectedSubtitleTrack] = useState<number>(-1);
  const selectedSubtitleTrackRef = useRef<number>(-1);

  const [subtitleColor, setSubtitleColor] = useState<SubtitleColor>('#FACC15');
  const [subtitleBgStyle, setSubtitleBgStyle] = useState<SubtitleBgStyle>('translucent-black');
  const [activeSubtitleText, setActiveSubtitleText] = useState<string>('');
  const [isLoadingSubtitles, setIsLoadingSubtitles] = useState<boolean>(false);

  // Cues store: maps trackId -> SubtitleCue[]
  const embeddedCuesRef = useRef<SubtitleCue[]>([]);
  const trackNumMapRef = useRef<Map<number, number>>(new Map());
  const remoteExtractedTracksRef = useRef<Set<number>>(new Set());

  const cbRef = useRef({ onSwitchRemuxAudio, onProbeDuration });
  cbRef.current = { onSwitchRemuxAudio, onProbeDuration };

  useEffect(() => {
    selectedSubtitleTrackRef.current = selectedSubtitleTrack;
  }, [selectedSubtitleTrack]);

  // Helper to fetch remote embedded subtitle track via /api/subtitles (ffmpeg -> WebVTT)
  const fetchRemoteSubtitleTrack = useCallback(async (trackId: number, mediaUrl: string) => {
    if (!mediaUrl.startsWith('http://') && !mediaUrl.startsWith('https://')) return;
    if (remoteExtractedTracksRef.current.has(trackId)) return;

    const syntheticTrackNum = 1000 + trackId;
    trackNumMapRef.current.set(trackId, syntheticTrackNum);
    remoteExtractedTracksRef.current.add(trackId);
    setIsLoadingSubtitles(true);

    try {
      const res = await fetch(`/api/subtitles?url=${encodeURIComponent(mediaUrl)}&track=${trackId}`);
      if (res.ok) {
        const vttText = await res.text();
        const parsedCues = parseVttOrSrtToCues(vttText, syntheticTrackNum);
        if (parsedCues.length > 0) {
          embeddedCuesRef.current = [
            ...embeddedCuesRef.current.filter(c => c.trackNumber !== syntheticTrackNum),
            ...parsedCues
          ].sort((a, b) => a.start - b.start);
        }
      }
    } catch {
      remoteExtractedTracksRef.current.delete(trackId);
    } finally {
      setIsLoadingSubtitles(false);
    }
  }, []);

  // Deep Container Inspection: Combines Server ffprobe (/api/probe) + Client EBML/ISOBMFF Binary Parser
  useEffect(() => {
    let isCancelled = false;

    async function analyzeSource() {
      if (!src) return;
      const isHttp = src.startsWith('http://') || src.startsWith('https://');
      const isHls = src.toLowerCase().includes('.m3u8') || src.toLowerCase().includes('.m3u');

      // 1. For remote HTTP/HTTPS containers (MKV, MP4, WebM, etc.), run server ffprobe first
      if (isHttp && !isHls) {
        try {
          const probeRes = await fetch(`/api/probe?url=${encodeURIComponent(src)}`);
          if (!isCancelled && probeRes.ok) {
            const probeData = await probeRes.json();
            if (probeData.duration && probeData.duration > 0) {
              cbRef.current.onProbeDuration?.(probeData.duration);
            }

            let foundAny = false;
            if (Array.isArray(probeData.audioTracks) && probeData.audioTracks.length > 0) {
              foundAny = true;
              setAudioTracks(probeData.audioTracks.map((t: any, idx: number) => ({
                id: t.id !== undefined ? t.id : idx,
                label: t.label,
                lang: t.lang
              })));
            }

            if (Array.isArray(probeData.subtitleTracks) && probeData.subtitleTracks.length > 0) {
              foundAny = true;
              const subs: SubtitleTrackItem[] = probeData.subtitleTracks.map((t: any, idx: number) => {
                const id = t.id !== undefined ? t.id : idx;
                trackNumMapRef.current.set(id, 1000 + id);
                return {
                  id,
                  label: t.label,
                  lang: t.lang
                };
              });
              setSubtitleTracks(subs);

              // Pre-fetch default or forced subtitle track automatically if present
              const defaultSub = probeData.subtitleTracks.find((t: any) => t.isForced || t.isDefault);
              if (defaultSub) {
                fetchRemoteSubtitleTrack(defaultSub.id, src);
              }
            }

            if (foundAny) return;
          }
        } catch {}
      }

      // 2. Client-side EBML / MP4 binary inspection (for local Files/Blobs or IP-locked remote URLs)
      try {
        const result = await inspectMediaSource(src);
        if (isCancelled) return;

        if (result.audioTracks.length > 0) {
          setAudioTracks(result.audioTracks.map(t => ({
            id: t.id,
            label: t.label,
            lang: t.language
          })));
        }

        if (result.subtitleTracks.length > 0) {
          const subTracks: SubtitleTrackItem[] = [];
          const subTrackNumSet = new Set<number>();

          result.subtitleTracks.forEach((t, idx) => {
            subTracks.push({ id: idx, label: t.label, lang: t.language });
            trackNumMapRef.current.set(idx, t.trackNumber);
            subTrackNumSet.add(t.trackNumber);
          });
          setSubtitleTracks(subTracks);

          if (result.embeddedCues.length > 0) {
            embeddedCuesRef.current = [...result.embeddedCues].sort((a, b) => a.start - b.start);
          }

          extractAllSubtitleCues(src, subTrackNumSet, (newBatch) => {
            if (isCancelled) return;
            const existing = new Set(embeddedCuesRef.current.map(c => `${c.trackNumber}_${c.start.toFixed(2)}`));
            const unique = newBatch.filter(c => !existing.has(`${c.trackNumber}_${c.start.toFixed(2)}`));
            if (unique.length > 0) {
              embeddedCuesRef.current.push(...unique);
              embeddedCuesRef.current.sort((a, b) => a.start - b.start);
            }
          });
        }
      } catch (err) {
        console.warn('Media inspection error:', err);
      }
    }

    analyzeSource();
    return () => {
      isCancelled = true;
    };
  }, [src, fetchRemoteSubtitleTrack]);

  const selectAudioTrack = useCallback((trackId: number) => {
    setSelectedAudioTrack(trackId);

    // 1. HLS multi-audio switching
    if (hlsRef.current && hlsRef.current.audioTracks && hlsRef.current.audioTracks.length > 0) {
      hlsRef.current.audioTrack = trackId;
      return;
    }

    // 2. Native HTML5 video.audioTracks switching (Safari, iOS, Chromium with experimental flag)
    const video = videoRef.current;
    const nativeAudioList = video ? (video as any).audioTracks : null;
    if (nativeAudioList && nativeAudioList.length > 1) {
      for (let i = 0; i < nativeAudioList.length; i++) {
        nativeAudioList[i].enabled = i === trackId;
      }
      return;
    }

    // 3. Server-side real-time FFmpeg remux audio track switching for remote MKV/MP4
    if (src.startsWith('http://') || src.startsWith('https://')) {
      cbRef.current.onSwitchRemuxAudio?.(trackId);
    }
  }, [hlsRef, videoRef, src]);

  const selectSubtitleTrack = useCallback((trackId: number) => {
    setSelectedSubtitleTrack(trackId);
    selectedSubtitleTrackRef.current = trackId;

    if (hlsRef.current) {
      hlsRef.current.subtitleTrack = trackId;
      hlsRef.current.subtitleDisplay = false; // We render with our custom styled overlay
    }

    const video = videoRef.current;
    if (video && video.textTracks) {
      for (let i = 0; i < video.textTracks.length; i++) {
        const t = video.textTracks[i];
        t.mode = trackId !== -1 && i === trackId ? 'hidden' : 'disabled';
      }
    }

    if (trackId === -1) {
      setActiveSubtitleText('');
      return;
    }

    // If this is a remote container track, trigger on-demand WebVTT extraction if not yet cached
    if (src.startsWith('http://') || src.startsWith('https://')) {
      const targetNum = trackNumMapRef.current.get(trackId);
      if (targetNum !== undefined && targetNum >= 1000) {
        fetchRemoteSubtitleTrack(trackId, src);
      }
    }
  }, [hlsRef, videoRef, src, fetchRemoteSubtitleTrack]);

  // Synchronize active subtitle cue at current playback timestamp
  const syncActiveCues = useCallback((overrideTimeSec?: number) => {
    const video = videoRef.current;
    const currentTrackId = selectedSubtitleTrackRef.current;
    if (!video || currentTrackId === -1) {
      setActiveSubtitleText('');
      return;
    }

    const curTime = overrideTimeSec !== undefined ? overrideTimeSec : video.currentTime;

    // 1. Check extracted/embedded cues (MKV / WebM / MP4 / External SRT/VTT)
    const targetTrackNum = trackNumMapRef.current.get(currentTrackId);
    if (targetTrackNum !== undefined && embeddedCuesRef.current.length > 0) {
      const matchingCues = embeddedCuesRef.current.filter(
        c => c.trackNumber === targetTrackNum && c.start <= curTime && curTime <= c.end
      );
      if (matchingCues.length > 0) {
        const combined = matchingCues.map(c => c.text).join('\n');
        setActiveSubtitleText(combined);
        return;
      }
    }

    // 2. Check native HTML5 textTracks (e.g. HLS WebVTT or native MP4 text tracks)
    if (video.textTracks && video.textTracks.length > 0) {
      let text = '';
      for (let i = 0; i < video.textTracks.length; i++) {
        const track = video.textTracks[i];
        if (track.mode === 'hidden' || track.mode === 'showing') {
          if (track.activeCues && track.activeCues.length > 0) {
            const lines: string[] = [];
            for (let j = 0; j < track.activeCues.length; j++) {
              const cue = track.activeCues[j] as VTTCue;
              if (cue && cue.text) lines.push(cleanSubText(cue.text));
            }
            text = lines.filter(Boolean).join('\n');
            break;
          }
        }
      }
      setActiveSubtitleText(text);
      return;
    }

    setActiveSubtitleText('');
  }, [videoRef]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const onUpdate = () => syncActiveCues();

    video.addEventListener('timeupdate', onUpdate);
    video.addEventListener('seeked', onUpdate);

    const attachTrackListeners = () => {
      if (!video.textTracks) return;
      for (let i = 0; i < video.textTracks.length; i++) {
        const track = video.textTracks[i];
        track.removeEventListener('cuechange', onUpdate);
        track.addEventListener('cuechange', onUpdate);
      }
    };

    if (video.textTracks) {
      video.textTracks.addEventListener('change', attachTrackListeners);
      attachTrackListeners();
    }

    return () => {
      video.removeEventListener('timeupdate', onUpdate);
      video.removeEventListener('seeked', onUpdate);
      if (video.textTracks) {
        video.textTracks.removeEventListener('change', attachTrackListeners);
        for (let i = 0; i < video.textTracks.length; i++) {
          video.textTracks[i].removeEventListener('cuechange', onUpdate);
        }
      }
    };
  }, [videoRef, syncActiveCues]);

  // Load external .srt / .vtt / .ass file directly into our high-precision cue engine
  const loadExternalSubtitle = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target?.result as string;
      if (!content) return;

      const label = file.name.replace(/\.[^/.]+$/, '');
      const newTrackId = subtitleTracks.length > 0 ? Math.max(...subtitleTracks.map(t => t.id)) + 1 : 0;
      const customTrackNum = 5000 + newTrackId;

      const parsedCues = parseVttOrSrtToCues(content, customTrackNum);
      trackNumMapRef.current.set(newTrackId, customTrackNum);
      embeddedCuesRef.current = [
        ...embeddedCuesRef.current.filter(c => c.trackNumber !== customTrackNum),
        ...parsedCues
      ].sort((a, b) => a.start - b.start);

      setSubtitleTracks(prev => [...prev, { id: newTrackId, label: `${label} [External]` }]);
      selectSubtitleTrack(newTrackId);
    };
    reader.readAsText(file);
  }, [subtitleTracks, selectSubtitleTrack]);

  // Also inspect native DOM audioTracks/textTracks when loadedmetadata fires
  const syncNativeDomTracks = useCallback((video: HTMLVideoElement) => {
    const domAudio = (video as any).audioTracks;
    if (domAudio && domAudio.length > 0) {
      const list: AudioTrackItem[] = [];
      for (let i = 0; i < domAudio.length; i++) {
        const t = domAudio[i];
        const fLang = getFriendlyLanguage(t.language);
        const label = t.label || fLang || `Audio ${i + 1}`;
        list.push({ id: i, label, lang: t.language });
      }
      setAudioTracks(prev => (prev.length === 0 ? list : prev));
    }

    if (video.textTracks && video.textTracks.length > 0) {
      const nativeSubTracks: SubtitleTrackItem[] = [];
      for (let i = 0; i < video.textTracks.length; i++) {
        const t = video.textTracks[i];
        t.mode = 'hidden';
        const fLang = getFriendlyLanguage(t.language);
        nativeSubTracks.push({
          id: i,
          label: t.label || fLang || `Subtitle ${i + 1}`,
          lang: t.language
        });
      }
      setSubtitleTracks(prev => (prev.length === 0 ? nativeSubTracks : prev));
    }
  }, []);

  const resetTracks = useCallback(() => {
    setAudioTracks([]);
    setSelectedAudioTrack(0);
    setSubtitleTracks([]);
    setSelectedSubtitleTrack(-1);
    selectedSubtitleTrackRef.current = -1;
    setActiveSubtitleText('');
    setIsLoadingSubtitles(false);
    embeddedCuesRef.current = [];
    trackNumMapRef.current.clear();
    remoteExtractedTracksRef.current.clear();
  }, []);

  return {
    audioTracks,
    setAudioTracks,
    selectedAudioTrack,
    selectAudioTrack,
    subtitleTracks,
    setSubtitleTracks,
    selectedSubtitleTrack,
    selectSubtitleTrack,
    subtitleColor,
    setSubtitleColor,
    subtitleBgStyle,
    setSubtitleBgStyle,
    activeSubtitleText,
    isLoadingSubtitles,
    loadExternalSubtitle,
    syncNativeDomTracks,
    syncActiveCues,
    resetTracks
  };
}
