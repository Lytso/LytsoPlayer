import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Play, ChevronUp, ChevronDown, GripVertical, X } from './icons';
import { HoldToDeleteButton } from './HoldToDeleteButton';
import { cn } from '../lib/utils';

export interface PlaylistItem {
  id: string;
  name: string;
  url: string;
  file?: File;
}

interface PlaylistProps {
  items: PlaylistItem[];
  currentIndex: number;
  onItemsChange: (items: PlaylistItem[], newIndex?: number) => void;
  onPlayItem: (index: number) => void;
  onRemoveItem: (index: number) => void;
  isMinimized: boolean;
  setIsMinimized: (isMinimized: boolean) => void;
  toggleButtonRef?: React.RefObject<HTMLButtonElement | null>;
}

export function Playlist({ 
  items, 
  currentIndex, 
  onItemsChange, 
  onPlayItem, 
  onRemoveItem,
  isMinimized,
  setIsMinimized,
  toggleButtonRef
}: PlaylistProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  // Close playlist when clicking anywhere outside or pressing Escape
  useEffect(() => {
    if (isMinimized) return;

    const handleClickOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (containerRef.current && containerRef.current.contains(target)) {
        return;
      }
      if (toggleButtonRef?.current && toggleButtonRef.current.contains(target)) {
        return;
      }
      setIsMinimized(true);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMinimized(true);
      }
    };

    document.addEventListener('pointerdown', handleClickOutside, true);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handleClickOutside, true);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMinimized, setIsMinimized, toggleButtonRef]);

  const moveItem = useCallback((fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= items.length || fromIndex === toIndex) return;
    const newItems = [...items];
    const [moved] = newItems.splice(fromIndex, 1);
    newItems.splice(toIndex, 0, moved);

    let newCurrentIndex = currentIndex;
    if (currentIndex === fromIndex) {
      newCurrentIndex = toIndex;
    } else if (fromIndex < currentIndex && toIndex >= currentIndex) {
      newCurrentIndex = currentIndex - 1;
    } else if (fromIndex > currentIndex && toIndex <= currentIndex) {
      newCurrentIndex = currentIndex + 1;
    }

    onItemsChange(newItems, newCurrentIndex);
  }, [items, currentIndex, onItemsChange]);

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', index.toString());
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    if (draggedIndex !== null && draggedIndex !== targetIndex) {
      moveItem(draggedIndex, targetIndex);
    }
    setDraggedIndex(null);
  };

  if (isMinimized) return null;

  return (
    <div 
      ref={containerRef}
      className="fixed top-[3.25rem] sm:top-14 right-[max(0.625rem,env(safe-area-inset-right))] z-[80] w-64 sm:w-72 max-w-[calc(100vw-1.25rem)] max-h-[min(300px,calc(100dvh-4rem))] border border-white/15 bg-zinc-950/95 rounded-xl shadow-[0_12px_32px_rgba(0,0,0,0.9)] flex flex-col overflow-hidden text-white font-sans transition-all duration-150 select-none"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-white/10 shrink-0 bg-transparent">
        <div className="flex items-center gap-1.5">
          <span className="font-bold tracking-widest uppercase text-[9px] text-zinc-300">Playlist</span>
          {items.length > 0 && (
            <span className="bg-white/10 text-white text-[8px] px-1.5 py-0.2 rounded font-mono">{items.length}</span>
          )}
        </div>
        <button 
          onClick={(e) => {
            e.stopPropagation();
            setIsMinimized(true);
          }} 
          className="w-5 h-5 flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 rounded-md transition-colors outline-none cursor-pointer"
          title="Close Playlist"
        >
          <X size={13} />
        </button>
      </div>

      {/* Items Container */}
      <div 
        ref={scrollContainerRef} 
        className="flex-1 overflow-y-auto overscroll-contain p-1.5 flex flex-col gap-1 min-h-[72px] [scrollbar-gutter:stable] [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-white/10 [&::-webkit-scrollbar-thumb]:rounded-full hover:[&::-webkit-scrollbar-thumb]:bg-white/20"
      >
        {items.length === 0 ? (
          <div className="text-center text-[10px] text-zinc-400 py-8 uppercase tracking-widest font-mono">
            Empty Playlist
          </div>
        ) : (
          items.map((item, index) => {
            const isPlaying = index === currentIndex;
            const isBeingDragged = draggedIndex === index;

            return (
              <div 
                key={item.id}
                draggable
                onDragStart={(e) => handleDragStart(e, index)}
                onDragOver={(e) => handleDragOver(e, index)}
                onDrop={(e) => handleDrop(e, index)}
                onDragEnd={() => setDraggedIndex(null)}
                className={cn(
                  "flex items-center gap-2 p-2 rounded-lg border group relative transition-all duration-150 select-none",
                  isPlaying 
                    ? "border-white/30 bg-white/15 shadow-sm" 
                    : "bg-white/5 border-transparent hover:border-white/10 hover:bg-white/10",
                  isBeingDragged ? "opacity-40 border-dashed border-white/40" : ""
                )}
              >
                {/* Drag handle */}
                <div 
                  className="text-zinc-500 hover:text-zinc-300 transition-colors shrink-0 cursor-grab active:cursor-grabbing px-0.5 py-1"
                  title="Drag to reorder"
                >
                  <GripVertical size={13} />
                </div>

                {/* Content - Click to Play */}
                <div 
                  className="flex-1 min-w-0 pr-1 cursor-pointer"
                  onClick={() => onPlayItem(index)}
                  title="Play video"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <p className={cn("text-xs font-bold truncate tracking-wide hover:text-white transition-colors", isPlaying ? "text-white" : "text-zinc-200")}>
                      {item.name}
                    </p>
                    {isPlaying && (
                      <span className="shrink-0 inline-flex items-center px-1.5 py-0.2 rounded border border-white/20 text-[7px] font-bold uppercase tracking-wider text-white bg-white/15">
                        Playing
                      </span>
                    )}
                  </div>
                  <p className="text-[9px] text-zinc-400 truncate font-mono mt-0.5">
                    {item.url.startsWith('blob:') ? 'Local File' : item.url}
                  </p>
                </div>

                {/* Quick Reorder Controls (Move Up / Down) */}
                {items.length > 1 && (
                  <div className="flex flex-col gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        moveItem(index, index - 1);
                      }}
                      className={cn(
                        "p-0.5 rounded transition-colors",
                        index === 0 ? "text-zinc-600 cursor-not-allowed" : "text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
                      )}
                      title="Move up"
                    >
                      <ChevronUp size={11} />
                    </button>
                    <button
                      type="button"
                      disabled={index === items.length - 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        moveItem(index, index + 1);
                      }}
                      className={cn(
                        "p-0.5 rounded transition-colors",
                        index === items.length - 1 ? "text-zinc-600 cursor-not-allowed" : "text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
                      )}
                      title="Move down"
                    >
                      <ChevronDown size={11} />
                    </button>
                  </div>
                )}

                {/* Actions: Play and Delete */}
                <div className="flex items-center gap-1 shrink-0">
                  <button 
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onPlayItem(index);
                    }}
                    className={cn(
                      "p-1.5 rounded-full transition-all duration-150 active:scale-90 cursor-pointer", 
                      isPlaying 
                        ? "text-white bg-white/25 hover:bg-white/35" 
                        : "text-zinc-400 hover:text-white hover:bg-white/10"
                    )}
                    title={isPlaying ? "Now Playing" : "Play"}
                  >
                    <Play size={13} className={isPlaying ? "fill-white" : ""} />
                  </button>
                  <HoldToDeleteButton onConfirm={() => onRemoveItem(index)} />
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
