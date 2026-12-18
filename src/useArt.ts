import { useEffect, useState } from 'react';
import { api } from './api';
import { direct } from './runtime';

// Share in-flight work and release each temporary URL at the last unmount.
type Entry = { count: number; promise: Promise<string>; url?: string };
const images = new Map<string, Entry>();
function retain(path: string) {
  let found = images.get(path);
  if (!found) {
    const entry: Entry = {
      count: 0,
      promise: api<Blob>(path.slice(4)).then(blob => {
        if (!entry.count || !(blob instanceof Blob) || !blob.type.startsWith('image/')) return '';
        return entry.url = URL.createObjectURL(blob);
      }).catch(() => ''),
    };
    images.set(path, entry);
    found = entry;
  }
  found.count++;
  return found;
}

export function useArt(path?: string) {
  const local = direct && /^\/api\/(shop|spaces)\//.test(path || '') ? path : undefined;
  const [result, set] = useState<{ path: string; url: string }>();
  useEffect(() => {
    if (!local) return;
    const entry = retain(local);
    let active = true;
    void entry.promise.then(url => { if (active) set({ path: local, url }); });
    return () => {
      active = false;
      if (--entry.count === 0) {
        images.delete(local);
        if (entry.url) URL.revokeObjectURL(entry.url);
      }
    };
  }, [local]);
  return local ? (result?.path === local ? result.url || undefined : undefined) : path;
}
