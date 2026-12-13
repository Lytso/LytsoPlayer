// Centralized media source registry for instantaneous slicing without memory overhead
export const mediaSourceRegistry = new Map<string, File | Blob>();

export function registerMediaSource(url: string, source: File | Blob): void {
  if (url && source) {
    mediaSourceRegistry.set(url, source);
  }
}

export function getRegisteredMediaSource(url: string): File | Blob | undefined {
  return mediaSourceRegistry.get(url);
}

export function unregisterMediaSource(url: string): void {
  mediaSourceRegistry.delete(url);
}

/**
 * Resolves any media source (File, blob URL, or HTTP URL) into a Blob reference
 * without loading the whole file into an ArrayBuffer
 */
export async function resolveMediaBlob(source: string | File | Blob): Promise<Blob | null> {
  if (typeof source !== 'string') {
    return source;
  }

  const registered = getRegisteredMediaSource(source);
  if (registered) {
    return registered;
  }

  if (source.startsWith('blob:')) {
    try {
      const res = await fetch(source);
      return await res.blob();
    } catch (err) {
      console.warn('Failed to resolve blob URL:', err);
      return null;
    }
  }

  return null;
}
