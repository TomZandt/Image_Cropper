// Choose a folder, scan it, and load its images and saved crops into the store.
import { useCallback } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { v4 as uuidv4 } from 'uuid';
import { useImageStore } from '../stores/imageStore';
import { withDefaultVersion } from './autosave';
import type { ImageFile, ScanResult } from '../types';

export function useOpenFolder() {
  const { setImages, setSkippedEntries, addNotice, clearNotices, setFolderMessage } = useImageStore();

  return useCallback(async () => {
    try {
      const selectedPath: string | null = await invoke('select_folder');
      if (!selectedPath) return;
      const scan: ScanResult = await invoke('load_folder', { path: selectedPath });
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
