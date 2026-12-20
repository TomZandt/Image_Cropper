import React, { useCallback, useEffect, useState } from 'react';
import { stepIndex, keyToStep } from '../lib/navigation';
import { invoke } from '@tauri-apps/api/core';
import { downloadDir } from '@tauri-apps/api/path';
import { useImageStore } from '../stores/imageStore';
import { withDefaultVersion } from '../lib/autosave';
import { ImageFile, ScanResult, VersionResult, ImageResult } from '../types';
import { v4 as uuidv4 } from 'uuid';
import { Button } from '../components/ui/button';

const Toolbar: React.FC = () => {
  const { images, currentImageIndex, setImages, setCurrentImageIndex, skippedEntries, setSkippedEntries, addNotice, clearNotices, notices, folderMessage, setFolderMessage } = useImageStore();
  const [exportResults, setExportResults] = useState<VersionResult[]>([]);

  const handleOpenFolder = async () => {
    try {
      const selectedPath: string | null = await invoke('select_folder');
      if (selectedPath) {
        // Use the new load_folder command
        const scan: ScanResult = await invoke('load_folder', { path: selectedPath });
        setSkippedEntries(scan.skipped);
        const loadedImages: ImageFile[] = scan.images.map((img) => ({
          path: img.path,
          name: img.name,
          data: withDefaultVersion(img.data, uuidv4),
          thumbnail: '', // Thumbnail will be loaded separately
        }));
        clearNotices();
        setFolderMessage(scan.images.length === 0 ? 'No supported images (JPEG or PNG) in this folder.' : null);
        for (const img of scan.images) {
          if (img.warning) addNotice(img.warning);
        }
        setImages(loadedImages);
      }
    } catch (error) {
      console.error('Error opening folder or reading images:', error);
    }
  };

  const handleExport = async () => {
    const currentImage = currentImageIndex !== null ? images[currentImageIndex] : undefined;
    if (!currentImage) return;
    try {
      const outputDir: string | null = await invoke('select_folder');
      if (!outputDir) return;
      const results: VersionResult[] = await invoke('export_versions', {
        imagePath: currentImage.path,
        versions: currentImage.data.versions,
        outputDir,
      });
      setExportResults(results);
    } catch (error) {
      console.error('Error during export:', error);
      setExportResults([
        { versionId: '', versionName: 'Export', folder: '', path: '', ok: false, error: String(error) },
      ]);
    }
  };

  // Export All: every image, every version, into a folder the user picks (Downloads by default).
  const handleExportAll = async () => {
    if (images.length === 0) return;
    try {
      const outputDir: string | null = await invoke('select_folder', { defaultPath: await downloadDir() });
      if (!outputDir) return;
      const perImage: ImageResult[] = await invoke('export_all', {
        images: images.map((i) => ({ path: i.path, versions: i.data.versions })),
        outputDir,
      });
      const names = new Map(images.map((i) => [i.path, i.name]));
      setExportResults(
        perImage.flatMap((img) =>
          img.results.map((r) => ({ ...r, versionName: `${names.get(img.path) ?? img.path} / ${r.versionName}` })),
        ),
      );
    } catch (error) {
      console.error('Error during export all:', error);
      setExportResults([
        { versionId: '', versionName: 'Export All', folder: '', path: '', ok: false, error: String(error) },
      ]);
    }
  };

  const step = useCallback(
    (delta: 1 | -1) => {
      const next = stepIndex(currentImageIndex, images.length, delta);
      if (next !== null) setCurrentImageIndex(next);
    },
    [currentImageIndex, images.length, setCurrentImageIndex],
  );

  const handleNextImage = () => step(1);
  const handlePreviousImage = () => step(-1);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const delta = keyToStep(e as unknown as Parameters<typeof keyToStep>[0]);
      if (delta !== null) {
        e.preventDefault();
        step(delta);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [step]);

  return (
    <>
    <div className="flex items-center justify-between p-4 bg-gray-800 text-white">
      <h1 className="text-xl font-bold">Image Cropper</h1>
      <div className="flex space-x-4">
        <Button onClick={handleOpenFolder}>
          Open Folder
        </Button>
        <Button onClick={handlePreviousImage} disabled={images.length === 0}>
          Previous
        </Button>
        <Button onClick={handleNextImage} disabled={images.length === 0}>
          Next
        </Button>
        <Button onClick={handleExport} disabled={currentImageIndex === null}>
          Export
        </Button>
        <Button onClick={handleExportAll} disabled={images.length === 0}>
          Export All
        </Button>
      </div>
      {exportResults.length > 0 && (
        <ul className="text-sm" aria-label="Export results">
          {exportResults.map((r, i) => (
            <li key={`${r.versionId}-${i}`} className={r.ok ? 'text-green-400' : 'text-red-400'}>
              {r.versionName}: {r.ok ? `exported to ${r.path || r.folder}` : `failed (${r.error})`}
            </li>
          ))}
        </ul>
      )}
    </div>
    {notices.length > 0 && (
      <ul role="alert" className="px-4 py-2 text-sm bg-red-100 text-red-900 list-disc pl-8">
        {notices.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
    )}
    {folderMessage && (
      <p role="status" className="px-4 py-2 text-sm bg-gray-700 text-gray-100">
        {folderMessage}
      </p>
    )}
    {skippedEntries.length > 0 && (
      <details className="px-4 py-2 text-sm bg-amber-100 text-amber-900">
        <summary>
          {skippedEntries.length} file{skippedEntries.length === 1 ? '' : 's'} skipped
        </summary>
        <ul className="list-disc pl-6">
          {skippedEntries.map((e) => (
            <li key={e.name}>
              {e.name}: {e.reason}
            </li>
          ))}
        </ul>
      </details>
    )}
    </>
  );
};

export default Toolbar;
