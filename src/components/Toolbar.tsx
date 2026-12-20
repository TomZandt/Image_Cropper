import React, { useCallback, useEffect } from 'react';
import { stepIndex, keyToStep } from '../lib/navigation';
import { invoke } from '@tauri-apps/api/core';
import { useImageStore } from '../stores/imageStore';
import { ImageFile, ImageCropData, ScanResult } from '../types';
import { v4 as uuidv4 } from 'uuid';
import { Button } from '../components/ui/button';

const Toolbar: React.FC = () => {
  const { images, currentImageIndex, setImages, setCurrentImageIndex, skippedEntries, setSkippedEntries } = useImageStore();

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
                export: { long_edge: 1080, jpeg_quality: 90 },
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
    if (images.length === 0) {
      console.warn('No images to export.');
      return;
    }
    // Implement actual export logic using export_versions
    const currentImage = currentImageIndex !== null ? images[currentImageIndex] : undefined;
    if (currentImage) {
      try {
        // For simplicity, let's assume output_dir is a fixed "exports" folder in the user's documents directory
        // In a real app, you'd let the user select this.
        const outputDir = await invoke('path_to_resource', { path: 'DOWNLOADS' }); // Example: using a Tauri path plugin
        await invoke('export_versions', {
          imagePath: currentImage.path,
          versions: currentImage.data.versions,
          outputDir: `${outputDir}/ImageCropperExports`,
        });
        console.log('Export completed!');
      } catch (error) {
        console.error('Error during export:', error);
      }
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
        <Button onClick={handleExport} disabled={images.length === 0}>
          Export All
        </Button>
      </div>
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
