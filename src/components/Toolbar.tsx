import React, { useCallback, useEffect, useState } from 'react';
import { stepIndex, keyToStep, keyToCommand } from '../lib/navigation';
import { invoke } from '@tauri-apps/api/core';
import { downloadDir } from '@tauri-apps/api/path';
import { useImageStore } from '../stores/imageStore';
import { VersionResult, ImageResult } from '../types';
import { Button } from '../components/ui/button';
import { useOpenFolder } from '../lib/useOpenFolder';

const Toolbar: React.FC = () => {
  const { images, currentImageIndex, setCurrentImageIndex, skippedEntries, notices, folderMessage, undo, redo } = useImageStore();
  const [exportResults, setExportResults] = useState<VersionResult[]>([]);

  const openFolder = useOpenFolder();
  // One long job at a time: the buttons say what is running and stay off until it finishes.
  const [busy, setBusy] = useState<'open' | 'export' | null>(null);
  const run = async (kind: 'open' | 'export', job: () => Promise<void>) => {
    if (busy) return;
    setBusy(kind);
    try {
      await job();
    } finally {
      setBusy(null);
    }
  };
  const handleOpenFolder = () => run('open', openFolder);
  const current = currentImageIndex !== null ? images[currentImageIndex] : undefined;
  // Exporting needs at least one version to write.
  const canExport = !!current && current.data.versions.length > 0;

  const exportCurrent = async () => {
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
  const exportEverything = async () => {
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

  const handleExport = () => run('export', exportCurrent);
  const handleExportAll = () => run('export', exportEverything);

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
      const command = keyToCommand(e as unknown as Parameters<typeof keyToCommand>[0]);
      if (command) {
        e.preventDefault();
        if (command === 'open') void handleOpenFolder();
        else if (command === 'export' && canExport) void handleExport();
        else if (command === 'exportAll' && images.length > 0) void handleExportAll();
        else if (command === 'undo' && current) undo(current.path);
        else if (command === 'redo' && current) redo(current.path);
        return;
      }
      const delta = keyToStep(e as unknown as Parameters<typeof keyToStep>[0]);
      if (delta !== null) {
        e.preventDefault();
        step(delta);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  return (
    <>
      <header className="flex h-12 shrink-0 items-center gap-4 border-b border-line px-4">
        <h1 className="font-display text-xl uppercase leading-none tracking-wide">Image Cropper</h1>
        <div className="min-w-0 flex-1 truncate text-center text-xs text-smoke" aria-live="polite">
          {busy === 'open' ? (
            'Opening folder...'
          ) : busy === 'export' ? (
            'Exporting...'
          ) : current ? (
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
          <Button onClick={handleOpenFolder} disabled={busy !== null} title="Open a folder of images (Ctrl+O)">
            Open folder
          </Button>
          <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
          <Button onClick={handlePreviousImage} disabled={images.length === 0} aria-label="Previous image" title="Previous image (Left arrow)">
            Previous
          </Button>
          <Button onClick={handleNextImage} disabled={images.length === 0} aria-label="Next image" title="Next image (Right arrow)">
            Next
          </Button>
          <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
          <Button
            onClick={handleExport}
            disabled={!canExport || busy !== null}
            title="Export every version of this image into a folder you choose (Ctrl+E)"
          >
            Export
          </Button>
          <Button
            onClick={handleExportAll}
            disabled={images.length === 0 || busy !== null}
            title="Export every version of every image into a folder you choose (Ctrl+Shift+E)"
          >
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
