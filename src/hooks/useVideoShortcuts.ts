import { useEffect } from 'react';

interface UseVideoShortcutsProps {
  onTogglePlay: () => void;
  onSeekRelative: (deltaSeconds: number) => void;
  onToggleFullscreen: () => void;
  onToggleMute: () => void;
  disabled?: boolean;
}

export function useVideoShortcuts({
  onTogglePlay,
  onSeekRelative,
  onToggleFullscreen,
  onToggleMute,
  disabled = false
}: UseVideoShortcutsProps) {
  useEffect(() => {
    if (disabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')) return;

      switch (e.key) {
        case ' ':
          e.preventDefault();
          onTogglePlay();
          break;
        case 'ArrowLeft':
          e.preventDefault();
          onSeekRelative(-5);
          break;
        case 'ArrowRight':
          e.preventDefault();
          onSeekRelative(5);
          break;
        case 'j':
        case 'J':
          e.preventDefault();
          onSeekRelative(-10);
          break;
        case 'l':
        case 'L':
          e.preventDefault();
          onSeekRelative(10);
          break;
        case 'f':
        case 'F':
          e.preventDefault();
          onToggleFullscreen();
          break;
        case 'm':
        case 'M':
          e.preventDefault();
          onToggleMute();
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [disabled, onTogglePlay, onSeekRelative, onToggleFullscreen, onToggleMute]);
}
