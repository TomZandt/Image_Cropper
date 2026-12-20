// Choose a folder, scan it, and load its images and saved crops into the store.
import { useCallback } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { v4 as uuidv4 } from 'uuid';
import { useImageStore } from '../stores/imageStore';
import { withDefaultVersion } from './autosave';
import type { ImageFile, ScanResult } from '../types';

// Scan a folder by path and load it. Shared by the picker and drag and drop.
export function useLoadFolder() {
  const { setImages, setSkippedEntries, addNotice, clearNotices, setFolderMessage } = useImageStore();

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
    } catch (error) {
      console.error('Error opening folder or reading images:', error);
    }
  }, [setImages, setSkippedEntries, addNotice, clearNotices, setFolderMessage]);
}

export function useOpenFolder() {
  const loadFolder = useLoadFolder();

  return useCallback(async () => {
    const selectedPath: string | null = await invoke('select_folder');
    if (selectedPath) await loadFolder(selectedPath);
  }, [loadFolder]);
}
