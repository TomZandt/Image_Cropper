import React, { useCallback, useEffect, useState } from 'react';
import { stepIndex, keyToStep } from '../lib/navigation';
import { invoke } from '@tauri-apps/api/core';
import { downloadDir } from '@tauri-apps/api/path';
import { useImageStore } from '../stores/imageStore';
import { ImageFile, ImageCropData, ScanResult, VersionResult, ImageResult } from '../types';
import { v4 as uuidv4 } from 'uuid';
import { Button } from '../components/ui/button';

const Toolbar: React.FC = () => {
  const { images, currentImageIndex, setImages, setCurrentImageIndex, skippedEntries, setSkippedEntries } = useImageStore();
  const [exportResults, setExportResults] = useState<VersionResult[]>([]);

  const handleOpenFolder = async () => {
    try {
      const selectedPath: string | null = await invoke('select_folder');
      if (selectedPath) {
        // Use the new load_folder command
        const scan: ScanResult = await invoke('load_folder', { path: selectedPath });
        setSkippedEntries(scan.skipped);
        const imagePaths = scan.images.map((i) => i.path);
        
        const loadedImages: ImageFile[] = imagePaths.map((path) => {
          const name = path.split(/[\\/]/).pop() || '';
          // Initialize with default crop data
          const defaultCropData: ImageCropData = {
            versions: [
              {
                id: uuidv4(),
                name: 'Original',
                aspect: 'Freeform',
                crop: { x: 0, y: 0, width: 0, height: 0 }, // Will be updated after image loads
                export: { longEdge: 1080, jpegQuality: 90 },
              },
            ],
            activeVersionId: '', // Will be set to the first version's ID
          };
          defaultCropData.activeVersionId = defaultCropData.versions[0].id;

          return {
            path,
            name,
            data: defaultCropData,
            thumbnail: '', // Thumbnail will be loaded separately
          };
        });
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
        { versionId: '', versionName: 'Export', folder: '', ok: false, error: String(error) },
      ]);
    }
  };

  // Export All: every image, every version, into the OS Downloads folder.
  const handleExportAll = async () => {
    if (images.length === 0) return;
    try {
      const outputDir = await downloadDir();
      const perImage: ImageResult[] = await invoke('export_all', {
        images: images.map((i) => ({ path: i.path, versions: i.data.versions })),
        outputDir,
      });
      setExportResults(
        perImage.flatMap((img) =>
          img.results.map((r) => ({ ...r, versionName: `${img.path.split(/[\\/]/).pop()} / ${r.versionName}` })),
        ),
      );
    } catch (error) {
      console.error('Error during export all:', error);
      setExportResults([
        { versionId: '', versionName: 'Export All', folder: '', ok: false, error: String(error) },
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
              {r.versionName}: {r.ok ? `exported to ${r.folder}` : `failed (${r.error})`}
            </li>
          ))}
        </ul>
      )}
    </div>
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
