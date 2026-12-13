import React, { useState, useRef, useEffect, useCallback } from 'react';
import { VideoPlayer } from './components/VideoPlayer';
import { Playlist, PlaylistItem } from './components/Playlist';
import { Send, Instagram, MessageSquare, X, ListVideo } from './components/icons';
import { registerMediaSource } from './lib/mediaRegistry';
import { cn } from './lib/utils';

export type ActivePanel = 'none' | 'about' | 'playlist' | 'settings';

export default function App() {
  const [videoUrl, setVideoUrl] = useState('');
  const [currentUrl, setCurrentUrl] = useState('');
  const [currentTitle, setCurrentTitle] = useState('');
  const [activePanel, setActivePanel] = useState<ActivePanel>('none');
  const [playlist, setPlaylist] = useState<PlaylistItem[]>([]);
  const [playlistIndex, setPlaylistIndex] = useState(-1);
  const [pendingUrl, setPendingUrl] = useState('');
  const [pendingName, setPendingName] = useState('');
  const [showPrompt, setShowPrompt] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const playlistButtonRef = useRef<HTMLButtonElement>(null);
  const notificationTimeoutRef = useRef<NodeJS.Timeout>();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingFileRef = useRef<File | null>(null);

  const showTemporaryNotification = (msg: string) => {
    if (notificationTimeoutRef.current) clearTimeout(notificationTimeoutRef.current);
    setNotification(msg);
    notificationTimeoutRef.current = setTimeout(() => {
      setNotification(null);
    }, 4500);
  };

  useEffect(() => {
    const handleClickOutside = (event: PointerEvent) => {
      if (activePanel === 'about' && menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setActivePanel('none');
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActivePanel('none');
      }
    };
    document.addEventListener('pointerdown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
      if (notificationTimeoutRef.current) clearTimeout(notificationTimeoutRef.current);
    };
  }, [activePanel]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (videoUrl.trim()) {
      const isDuplicate = playlist.some(item => item.url === videoUrl.trim());
      if (isDuplicate) {
        showTemporaryNotification("This video link is already in the playlist!");
        setVideoUrl('');
        return;
      }
      (document.activeElement as HTMLElement)?.blur();
      window.scrollTo(0, 0);
      setPendingUrl(videoUrl.trim());
      setPendingName(`Video ${playlist.length + 1}`);
      setShowPrompt(true);
    } else {
      fileInputRef.current?.click();
    }
  };

  const processFiles = (files: File[]) => {
    if (files.length === 0) return;

    // 1. Deduplicate files within the selected batch itself (by name)
    const uniqueBatchFiles: File[] = [];
    const seenNamesInBatch = new Set<string>();
    for (const file of files) {
      if (!seenNamesInBatch.has(file.name)) {
        seenNamesInBatch.add(file.name);
        uniqueBatchFiles.push(file);
      }
    }

    // 2. Filter out items that are already inside the existing playlist (by name)
    const existingNames = new Set(playlist.map(item => item.name.toLowerCase()));
    const nonDuplicateFiles = uniqueBatchFiles.filter(f => !existingNames.has(f.name.toLowerCase()));

    const totalDuplicates = files.length - nonDuplicateFiles.length;

    if (nonDuplicateFiles.length === 0) {
      if (totalDuplicates > 0) {
        showTemporaryNotification("The selected video is already in your playlist!");
      }
      return;
    }

    if (nonDuplicateFiles.length === 1) {
      const file = nonDuplicateFiles[0];
      const url = URL.createObjectURL(file);
      registerMediaSource(url, file);
      pendingFileRef.current = file;
      setPendingUrl(url);
      setPendingName(file.name);
      setShowPrompt(true);
      if (totalDuplicates > 0) {
        showTemporaryNotification(`Skipped ${totalDuplicates} duplicate(s)!`);
      }
    } else {
      // Multiple non-duplicate files being batch-added directly
      const newItems = nonDuplicateFiles.map(f => {
        const url = URL.createObjectURL(f);
        registerMediaSource(url, f);
        return {
          id: Math.random().toString(36).substr(2, 9),
          name: f.name,
          url,
          file: f
        };
      });

      setPlaylist(prev => {
        const nextPlaylist = [...prev, ...newItems];
        if (playlistIndex === -1 && !currentUrl) {
          setTimeout(() => {
            setPlaylistIndex(prev.length);
            setCurrentUrl(newItems[0].url);
          }, 0);
        }
        return nextPlaylist;
      });

      if (totalDuplicates > 0) {
        showTemporaryNotification(`Added ${newItems.length} new. Skipped ${totalDuplicates} duplicate(s)!`);
      } else {
        showTemporaryNotification(`Added ${newItems.length} videos to playlist!`);
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    processFiles(Array.from(e.target.files || []) as File[]);
    if (e.target) e.target.value = '';
  };
  
  const playlistIndexRef = useRef(playlistIndex);
  playlistIndexRef.current = playlistIndex;
  const playlistRef = useRef(playlist);
  playlistRef.current = playlist;

  const handleVideoEnded = useCallback(() => {
    const list = playlistRef.current;
    const idx = playlistIndexRef.current;
    if (list.length > 0 && idx >= 0 && idx < list.length - 1) {
      const nextIndex = idx + 1;
      setPlaylistIndex(nextIndex);
      setCurrentUrl(list[nextIndex].url);
    }
  }, []);

  const handlePlayItem = useCallback((index: number) => {
    if (index === playlistIndexRef.current) {
      setActivePanel('none');
      return;
    }
    const item = playlistRef.current[index];
    if (item) {
      setPlaylistIndex(index);
      setCurrentUrl(item.url);
    }
  }, []);
  
  const handleRemoveItem = useCallback((index: number) => {
    const list = [...playlistRef.current];
    const currentIdx = playlistIndexRef.current;
    list.splice(index, 1);
    setPlaylist(list);
    if (index === currentIdx) {
      if (list.length > 0) {
        const nextIdx = Math.min(index, list.length - 1);
        setPlaylistIndex(nextIdx);
        setCurrentUrl(list[nextIdx].url);
      } else {
        setPlaylistIndex(-1);
        setCurrentUrl('');
      }
    } else if (index < currentIdx) {
      setPlaylistIndex(currentIdx - 1);
    }
  }, []);

  const playPendingDirectly = () => {
    (document.activeElement as HTMLElement)?.blur();
    window.scrollTo(0, 0);
    setCurrentUrl(pendingUrl);
    setCurrentTitle(pendingName);
    setPlaylistIndex(-1);
    setVideoUrl('');
    setShowPrompt(false);
  };

  const addToPlaylistOnly = () => {
    (document.activeElement as HTMLElement)?.blur();
    window.scrollTo(0, 0);
    const isDuplicate = playlist.some(item => 
      item.name.toLowerCase() === pendingName.trim().toLowerCase() ||
      (pendingUrl && !pendingUrl.startsWith('blob:') && item.url === pendingUrl)
    );

    if (isDuplicate) {
      showTemporaryNotification("This video is already in the playlist!");
      setVideoUrl('');
      setShowPrompt(false);
      return;
    }

    const newItems = [...playlist, { 
      id: Math.random().toString(36).substr(2, 9), 
      name: pendingName.trim() || 'Untitled Video', 
      url: pendingUrl,
      file: pendingFileRef.current || undefined
    }];
    setPlaylist(newItems);
    setVideoUrl('');
    setShowPrompt(false);
    showTemporaryNotification("Video added to playlist!");
  };

  const addToPlaylistAndPlay = () => {
    (document.activeElement as HTMLElement)?.blur();
    window.scrollTo(0, 0);
    const isDuplicate = playlist.some(item => 
      item.name.toLowerCase() === pendingName.trim().toLowerCase() ||
      (pendingUrl && !pendingUrl.startsWith('blob:') && item.url === pendingUrl)
    );

    if (isDuplicate) {
      showTemporaryNotification("This video is already in the playlist!");
      setVideoUrl('');
      setShowPrompt(false);
      return;
    }

    const newItems = [...playlist, { 
      id: Math.random().toString(36).substr(2, 9), 
      name: pendingName.trim() || 'Untitled Video', 
      url: pendingUrl,
      file: pendingFileRef.current || undefined
    }];
    setPlaylist(newItems);
    setPlaylistIndex(newItems.length - 1);
    setCurrentUrl(pendingUrl);
    setVideoUrl('');
    setShowPrompt(false);
  };

  const playingTitle = playlistIndex >= 0 && playlistIndex < playlist.length 
    ? playlist[playlistIndex].name 
    : currentTitle;

  return (
    <div className="fixed inset-0 w-full h-full overflow-hidden bg-black text-white font-sans flex flex-col select-none">
      <header className="relative pl-[max(0.625rem,env(safe-area-inset-left))] pr-[max(0.625rem,env(safe-area-inset-right))] h-12 sm:h-13 border-b border-white/10 flex flex-row items-center gap-2 sm:gap-3 z-50 shrink-0 bg-black select-none">
        <div 
          ref={menuRef} 
          className="relative shrink-0 flex items-center"
        >
          <button
            type="button"
            onClick={(e) => {
              (e.currentTarget as HTMLButtonElement).blur();
              setActivePanel(p => p === 'about' ? 'none' : 'about');
            }}
            className="h-9 px-2 rounded-lg [@media(hover:hover)]:hover:bg-white/10 active:scale-95 transition-transform outline-none flex flex-col justify-center cursor-pointer group"
          >
            <span className="text-xs sm:text-sm font-bold tracking-wider leading-none text-white">LytsoPlay</span>
            <span className="text-[7px] font-semibold text-zinc-500 [@media(hover:hover)]:group-hover:text-zinc-300 transition-colors uppercase tracking-widest leading-none mt-0.5">about</span>
          </button>
          
          {activePanel === 'about' && (
            <div className="absolute top-[calc(100%+8px)] left-0 w-52 bg-zinc-950/95 border border-white/15 rounded-xl p-2 shadow-[0_12px_32px_rgba(0,0,0,0.9)] flex flex-col gap-0.5 z-[80] select-none">
              <span className="text-[9px] text-zinc-400 font-bold uppercase tracking-widest px-2.5 py-1">Social Networks</span>
              <a href="https://t.me/itslytso" target="_blank" rel="noopener noreferrer" className="flex items-center justify-between px-2.5 py-1.5 text-[11px] text-zinc-300 hover:text-white hover:bg-white/10 rounded-lg transition-all outline-none">
                <span className="flex items-center gap-2"><Send size={13} /> Telegram</span>
                <span className="font-mono text-[9px] text-zinc-500">@itslytso</span>
              </a>
              <a href="https://instagram.com/itslytso" target="_blank" rel="noopener noreferrer" className="flex items-center justify-between px-2.5 py-1.5 text-[11px] text-zinc-300 hover:text-white hover:bg-white/10 rounded-lg transition-all outline-none">
                <span className="flex items-center gap-2"><Instagram size={13} /> Instagram</span>
                <span className="font-mono text-[9px] text-zinc-500">@itslytso</span>
              </a>
              <a href="https://discord.com/users/itslytso" target="_blank" rel="noopener noreferrer" className="flex items-center justify-between px-2.5 py-1.5 text-[11px] text-zinc-300 hover:text-white hover:bg-white/10 rounded-lg transition-all outline-none">
                <span className="flex items-center gap-2"><MessageSquare size={13} /> Discord</span>
                <span className="font-mono text-[9px] text-zinc-500">itslytso</span>
              </a>
            </div>
          )}
        </div>
        <div className="flex flex-row gap-1.5 sm:gap-2 min-w-0 flex-1">
          <form onSubmit={handleSubmit} className="flex gap-1.5 sm:gap-2 min-w-0 flex-1 relative items-center">
            <input
              type="text"
              placeholder="VIDEO URL OR STREAM"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              className="flex-1 min-w-0 bg-black border border-white/20 rounded-lg px-2.5 h-9 outline-none focus:border-white/50 [@media(hover:hover)]:hover:border-white/40 transition-colors placeholder:text-zinc-600 font-mono text-[11px] sm:text-xs shadow-inner"
            />
            <button
              ref={playlistButtonRef}
              type="button"
              onClick={(e) => {
                (e.currentTarget as HTMLButtonElement).blur();
                setActivePanel(p => p === 'playlist' ? 'none' : 'playlist');
              }}
              className={cn(
                "w-9 h-9 flex items-center justify-center shrink-0 border rounded-lg transition-transform duration-150 group relative cursor-pointer active:scale-95 outline-none",
                activePanel === 'playlist'
                  ? "border-white/60 bg-white/15 text-white" 
                  : "border-white/20 text-zinc-300 [@media(hover:hover)]:hover:border-white/50 [@media(hover:hover)]:hover:text-white [@media(hover:hover)]:hover:bg-white/10"
              )}
              title="Playlist"
            >
              <ListVideo size={16} />
              {playlist.length > 0 && (
                <span className="absolute -top-1 -right-1 bg-white text-black text-[8px] font-bold w-3.5 h-3.5 rounded-full flex items-center justify-center border border-black font-mono">
                  {playlist.length}
                </span>
              )}
            </button>
            <button
              type={videoUrl.trim() ? "submit" : "button"}
              onClick={!videoUrl.trim() ? (e) => {
                (e.currentTarget as HTMLButtonElement).blur();
                fileInputRef.current?.click();
              } : undefined}
              className="px-3 h-9 bg-transparent border border-white/20 rounded-lg [@media(hover:hover)]:hover:bg-white/10 [@media(hover:hover)]:hover:border-white/50 active:scale-95 active:bg-white/15 transition-transform font-mono uppercase text-[11px] font-bold tracking-wider shrink-0 text-white cursor-pointer outline-none"
            >
              {videoUrl.trim() ? "Play" : "File"}
            </button>
            {currentUrl && (
              <button
                type="button"
                onClick={(e) => {
                  (e.currentTarget as HTMLButtonElement).blur();
                  setCurrentUrl('');
                  setPlaylistIndex(-1);
                }}
                className="w-9 h-9 flex items-center justify-center shrink-0 border border-red-500/40 [@media(hover:hover)]:hover:border-red-500 bg-red-500/10 [@media(hover:hover)]:hover:bg-red-500/25 active:scale-95 text-red-400 rounded-lg transition-transform cursor-pointer group outline-none"
                title="Close Video"
              >
                <X size={16} />
              </button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="video/*, .mkv"
              multiple
              onChange={handleFileChange}
              className="hidden"
            />
          </form>
        </div>
      </header>

      <Playlist 
        items={playlist} 
        currentIndex={playlistIndex}
        onItemsChange={(newItems, newIndex) => {
          setPlaylist(newItems);
          if (newIndex !== undefined) {
            setPlaylistIndex(newIndex);
          }
        }}
        onPlayItem={handlePlayItem}
        onRemoveItem={handleRemoveItem}
        isMinimized={activePanel !== 'playlist'}
        setIsMinimized={(min) => setActivePanel(min ? 'none' : 'playlist')}
        toggleButtonRef={playlistButtonRef}
      />

      <main 
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const files = Array.from(e.dataTransfer.files || []) as File[];
          if (files.length > 0) {
            processFiles(files);
          }
        }}
        className="flex-1 min-h-0 min-w-0 w-full bg-black flex items-center justify-center overflow-hidden relative"
      >
        {currentUrl ? (
          <div className="absolute inset-0 w-full h-full bg-black overflow-hidden">
            <VideoPlayer 
              src={currentUrl} 
              title={playingTitle} 
              onEnded={handleVideoEnded}
              isSettingsOpen={activePanel === 'settings'}
              onToggleSettings={() => setActivePanel(p => p === 'settings' ? 'none' : 'settings')}
              onCloseSettings={() => setActivePanel('none')}
            />
          </div>
        ) : (
          <div className="text-zinc-400 max-w-xs sm:max-w-sm mx-4 border border-white/15 rounded-xl p-5 sm:p-6 text-center flex flex-col items-center gap-2 bg-zinc-950/60 shadow-2xl">
            <span className="font-mono uppercase tracking-[0.2em] font-bold text-white text-xs">Ready to Play</span>
            <span className="text-[11px] sm:text-xs text-zinc-400 font-sans leading-relaxed">Paste a video link, an M3U8 stream, or select a local file to get started.</span>
          </div>
        )}
      </main>

      {showPrompt && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-3">
          <div className="bg-zinc-950 border border-white/20 rounded-xl max-w-[280px] sm:max-w-xs w-full p-4 flex flex-col gap-3.5 shadow-2xl relative">
            <button
              type="button"
              onClick={() => setShowPrompt(false)} 
              className="absolute top-3 right-3 w-6 h-6 flex items-center justify-center rounded-md text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer outline-none"
            >
              <X size={14} />
            </button>
            
            <h3 className="text-white font-bold tracking-widest uppercase text-[10px]">Play Video</h3>
            
            <div className="flex flex-col gap-1.5">
              <label className="text-[9px] uppercase tracking-widest text-zinc-400 font-bold">Name (Optional)</label>
              <input 
                 type="text" 
                 value={pendingName}
                 onChange={(e) => setPendingName(e.target.value)}
                 className="w-full bg-black border border-white/20 rounded-lg px-2.5 py-2 text-xs text-white outline-none focus:border-white/50 font-mono"
                 placeholder="e.g. Episode 1"
              />
            </div>
            
            <div className="flex flex-col gap-2">
               <button
                 type="button"
                 onClick={addToPlaylistAndPlay} 
                 className="w-full py-2 bg-white/10 hover:bg-white/15 active:scale-98 text-white border border-white/25 rounded-lg text-[9px] font-bold uppercase tracking-widest transition-all flex justify-center items-center gap-2 cursor-pointer outline-none"
               >
                  Add to Playlist & Play
               </button>
               <div className="grid grid-cols-2 gap-2">
                 <button
                   type="button"
                   onClick={playPendingDirectly} 
                   className="w-full py-2 bg-transparent hover:bg-white/10 active:scale-98 text-white border border-white/20 rounded-lg text-[9px] font-bold uppercase tracking-widest transition-all cursor-pointer outline-none"
                 >
                    Just Play
                 </button>
                 <button
                   type="button"
                   onClick={addToPlaylistOnly} 
                   className="w-full py-2 bg-transparent hover:bg-white/10 active:scale-98 text-white border border-white/20 rounded-lg text-[9px] font-bold uppercase tracking-widest transition-all cursor-pointer outline-none"
                 >
                    Only Add
                 </button>
               </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating Alert Toast */}
      {notification && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[10000] px-3.5 py-2 bg-zinc-950/95 border border-white/10 shadow-[0_8px_24px_rgba(0,0,0,0.7)] rounded-lg flex items-center gap-2 font-sans transition-all">
          <div className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse shrink-0" />
          <span className="text-[10px] font-bold text-zinc-100 tracking-wide select-none whitespace-nowrap">
            {notification}
          </span>
        </div>
      )}
    </div>
  );
}
