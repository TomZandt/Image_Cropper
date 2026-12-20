// Choose a folder, scan it, and load its images and saved crops into the store.
import { useCallback } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { v4 as uuidv4 } from 'uuid';
import { useImageStore } from '../stores/imageStore';
import { withDefaultVersion } from './autosave';
import { useRecentStore } from '../stores/recentStore';
import { parentDir } from './recent';
import type { ImageFile, ScanResult } from '../types';

// Scan a folder by path and load it. Shared by the picker and drag and drop.
export function useLoadFolder() {
  const { setImages, setSkippedEntries, addNotice, clearNotices, setFolderMessage } = useImageStore();
  const { remember, forget } = useRecentStore();

  return useCallback(async (folderPath: string) => {
    try {
      const scan: ScanResult = await invoke('load_folder', { path: folderPath });
      setSkippedEntries(scan.skipped);
      const loadedImages: ImageFile[] = scan.images.map((img) => ({
        path: img.path,
        name: img.name,
        data: withDefaultVersion(img.data, uuidv4),
        thumbnail: '',
      }));
      clearNotices();
      setFolderMessage(scan.images.length === 0 ? 'No supported images (JPEG or PNG) in this folder.' : null);
      for (const img of scan.images) {
        if (img.warning) addNotice(img.warning);
      }
      setImages(loadedImages);
      remember(folderPath);
    } catch (error) {
      console.error('Error opening folder or reading images:', error);
      // A folder that moved or was deleted should not stay in the list.
      forget(folderPath);
      addNotice(`Could not open ${folderPath}: ${String(error)}`);
    }
  }, [setImages, setSkippedEntries, addNotice, clearNotices, setFolderMessage, remember, forget]);
}

export function useOpenFolder() {
  const loadFolder = useLoadFolder();

  const lastFolder = useRecentStore((s) => s.folders[0]);

  return useCallback(async () => {
    // Start beside the last folder, so the next shoot (usually a sibling) is one click away.
    const start = lastFolder ? parentDir(lastFolder) : null;
    const selectedPath: string | null = await invoke('select_folder', { defaultPath: start });
    if (selectedPath) await loadFolder(selectedPath);
  }, [loadFolder, lastFolder]);
}
