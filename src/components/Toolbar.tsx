import React, { useCallback, useEffect, useState } from 'react';
import { stepIndex, keyToStep } from '../lib/navigation';
import { invoke } from '@tauri-apps/api/core';
import { downloadDir } from '@tauri-apps/api/path';
import { useImageStore } from '../stores/imageStore';
import { VersionResult, ImageResult } from '../types';
import { Button } from '../components/ui/button';
import { useOpenFolder } from '../lib/useOpenFolder';

const Toolbar: React.FC = () => {
  const { images, currentImageIndex, setCurrentImageIndex, skippedEntries, notices, folderMessage } = useImageStore();
  const [exportResults, setExportResults] = useState<VersionResult[]>([]);

  const handleOpenFolder = useOpenFolder();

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

  const current = currentImageIndex !== null ? images[currentImageIndex] : undefined;

  return (
    <>
      <header className="flex h-12 shrink-0 items-center gap-4 border-b border-line px-4">
        <h1 className="font-display text-xl uppercase leading-none tracking-wide">Image Cropper</h1>
        <div className="min-w-0 flex-1 truncate text-center text-xs text-smoke" aria-live="polite">
          {current ? (
            <>
              <span className="text-paper">{current.name}</span>
              <span className="ml-3">
                {(currentImageIndex ?? 0) + 1} of {images.length}
              </span>
            </>
          ) : (
            'No folder open'
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <Button onClick={handleOpenFolder}>Open folder</Button>
          <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
          <Button onClick={handlePreviousImage} disabled={images.length === 0} aria-label="Previous image">
            Previous
          </Button>
          <Button onClick={handleNextImage} disabled={images.length === 0} aria-label="Next image">
            Next
          </Button>
          <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
          <Button onClick={handleExport} disabled={currentImageIndex === null}>
            Export
          </Button>
          <Button onClick={handleExportAll} disabled={images.length === 0}>
            Export all
          </Button>
        </div>
      </header>
      {exportResults.length > 0 && (
        <section aria-label="Export results" className="shrink-0 border-b border-line bg-panel px-4 py-2 text-xs">
          <div className="mb-1 flex items-center justify-between text-smoke">
            <span>
              {exportResults.filter((r) => r.ok).length} of {exportResults.length} exported
            </span>
            <button type="button" className="text-smoke hover:text-white" onClick={() => setExportResults([])}>
              Dismiss
            </button>
          </div>
          <ul className="max-h-24 space-y-0.5 overflow-y-auto">
            {exportResults.map((r, i) => (
              <li key={`${r.versionId}-${i}`} className={r.ok ? 'text-paper' : 'text-danger'}>
                {r.versionName}
                <span className="ml-2 text-smoke">{r.ok ? r.path || r.folder : r.error}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {notices.length > 0 && (
        <ul role="alert" className="shrink-0 space-y-0.5 border-b border-line bg-panel px-4 py-2 text-xs text-danger">
          {notices.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      {folderMessage && (
        <p role="status" className="shrink-0 border-b border-line bg-panel px-4 py-2 text-xs text-smoke">
          {folderMessage}
        </p>
      )}
      {skippedEntries.length > 0 && (
        <details className="shrink-0 border-b border-line bg-panel px-4 py-2 text-xs text-smoke">
          <summary className="cursor-pointer hover:text-white">
            {skippedEntries.length} file{skippedEntries.length === 1 ? '' : 's'} skipped
          </summary>
          <ul className="mt-1 space-y-0.5">
            {skippedEntries.map((e) => (
              <li key={e.name}>
                <span className="text-paper">{e.name}</span> {e.reason}
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
};

export default Toolbar;
