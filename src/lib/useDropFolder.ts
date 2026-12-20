// Open a folder by dropping it (or an image from it) onto the window.
import { useEffect, useState } from 'react';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { dirname } from '@tauri-apps/api/path';
import { invoke } from '@tauri-apps/api/core';
import { useLoadFolder } from './useOpenFolder';
import { useImageStore } from '../stores/imageStore';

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
          // Not while a folder is opening or an export is running: the list would change under it.
          const { busy, addNotice } = useImageStore.getState();
          if (!first || busy) return;
          try {
            // A dropped folder opens as it is. A dropped file opens the folder it lives in.
            const isFolder = await invoke<boolean>('is_folder', { path: first });
            await loadFolder(isFolder ? first : await dirname(first));
          } catch (error) {
            addNotice(`Could not open what you dropped: ${String(error)}`);
          }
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
