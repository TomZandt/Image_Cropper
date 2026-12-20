// Open a folder by dropping it (or an image from it) onto the window.
import { useEffect, useState } from 'react';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { dirname } from '@tauri-apps/api/path';
import { invoke } from '@tauri-apps/api/core';
import { useLoadFolder } from './useOpenFolder';

export function useDropFolder() {
  const loadFolder = useLoadFolder();
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let cancelled = false;

    getCurrentWebview()
      .onDragDropEvent(async (event) => {
        const { type } = event.payload;
        if (type === 'enter' || type === 'over') {
          setDragging(true);
        } else if (type === 'leave') {
          setDragging(false);
        } else if (type === 'drop') {
          setDragging(false);
          const [first] = event.payload.paths;
          if (!first) return;
          // A dropped folder opens as it is. A dropped file opens the folder it lives in.
          const isFolder = await invoke<boolean>('is_folder', { path: first });
          await loadFolder(isFolder ? first : await dirname(first));
        }
      })
      .then((fn) => (cancelled ? fn() : (unlisten = fn)))
      .catch(() => {
        // Not running inside Tauri (for example a plain browser): no drag and drop.
      });

    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [loadFolder]);

  return dragging;
}
