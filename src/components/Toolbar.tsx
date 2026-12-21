import React, { useEffect, useState } from 'react';
import { keyToStep, keyToCommand } from '../lib/navigation';
import { useStepImage } from '../lib/useStepImage';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { useImageStore } from '../stores/imageStore';
import { VersionResult, ImageResult } from '../types';
import { Button } from '../components/ui/button';
import { useOpenFolder } from '../lib/useOpenFolder';
import type { ExportLayout, ExportScope } from '../lib/recent';
import ExportPanel from './ExportPanel';

const Toolbar: React.FC = () => {
  const { images, currentImageIndex, skippedEntries, notices, folderMessage, undo, redo, saveState } = useImageStore();
  const [exportResults, setExportResults] = useState<VersionResult[]>([]);
  const [exportFolder, setExportFolder] = useState<string | null>(null);

  const openFolder = useOpenFolder();
  // One long job at a time: the buttons say what is running and stay off until it finishes.
  const busy = useImageStore((s) => s.busy);
  const setBusy = useImageStore((s) => s.setBusy);
  const run = async (kind: 'open' | 'export', job: () => Promise<void>) => {
    if (busy) return;
    setBusy(kind);
    try {
      await job();
    } finally {
      setBusy(null);
      useImageStore.getState().setExportProgress(null);
    }
  };
  const handleOpenFolder = () => run('open', openFolder);
  const current = currentImageIndex !== null ? images[currentImageIndex] : undefined;
  // Exporting needs at least one version to write.
  const canExport = !!current && current.data.versions.length > 0;

  // Exporting opens a panel that says what will be written and where; the work happens when it is confirmed.
  const [panel, setPanel] = useState<ExportScope | null>(null);

  const runExport = async (scope: ExportScope, outputDir: string, layout: ExportLayout) => {
    // Read the store now, not the values from the last render: a field that was being edited has just committed.
    const { images: latest, currentImageIndex: index } = useImageStore.getState();
    try {
      if (scope === 'image') {
        const currentImage = index !== null ? latest[index] : undefined;
        if (!currentImage) return;
        const results: VersionResult[] = await invoke('export_versions', {
          imagePath: currentImage.path,
          versions: currentImage.data.versions,
          outputDir,
          layout,
        });
        setExportResults(results);
      } else {
        const perImage: ImageResult[] = await invoke('export_all', {
          images: latest.map((i) => ({ path: i.path, versions: i.data.versions })),
          outputDir,
          layout,
        });
        const names = new Map(latest.map((i) => [i.path, i.name]));
        setExportResults(
          perImage.flatMap((img) =>
            img.results.map((r) => ({ ...r, versionName: `${names.get(img.path) ?? img.path} / ${r.versionName}` })),
          ),
        );
      }
      setExportFolder(outputDir);
    } catch (error) {
      console.error('Error during export:', error);
      setExportResults([
        { versionId: '', versionName: 'Export', folder: '', path: '', ok: false, error: String(error) },
      ]);
    }
  };

  const handleExport = () => canExport && busy === null && setPanel('image');
  const handleExportAll = () => images.length > 0 && busy === null && setPanel('all');

  // The backend reports each finished image while a whole folder exports.
  const exportProgress = useImageStore((s) => s.exportProgress);
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    listen<{ done: number; total: number }>('export-progress', (e) => useImageStore.getState().setExportProgress(e.payload))
      .then((fn) => (cancelled ? fn() : (unlisten = fn)))
      .catch(() => {});
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, []);

  const step = useStepImage();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const command = keyToCommand(e as unknown as Parameters<typeof keyToCommand>[0]);
      if (command) {
        e.preventDefault();
        // Let a field being typed in commit its value first, so the action sees it.
        if (command === 'export' || command === 'exportAll') (document.activeElement as HTMLElement | null)?.blur?.();
        if (command === 'open') void handleOpenFolder();
        else if (command === 'export') handleExport();
        else if (command === 'exportAll') handleExportAll();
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
      <header className="relative flex h-12 shrink-0 items-center gap-4 border-b border-line px-4">
        {busy === 'export' && exportProgress && exportProgress.total > 1 && (
          <div
            role="progressbar"
            aria-label="Export progress"
            aria-valuemin={0}
            aria-valuemax={exportProgress.total}
            aria-valuenow={exportProgress.done}
            className="absolute inset-x-0 bottom-[-1px] h-0.5 bg-line"
          >
            <div className="h-full bg-lime transition-[width] duration-200" style={{ width: `${(exportProgress.done / exportProgress.total) * 100}%` }} />
          </div>
        )}
        <h1 className="font-display text-xl uppercase leading-none tracking-wide">Image Cropper</h1>
        <div className="min-w-0 flex-1 truncate text-center text-xs text-smoke" aria-live="polite">
          {busy === 'open' ? (
            'Opening folder...'
          ) : busy === 'export' ? (
            exportProgress && exportProgress.total > 1
              ? `Exporting image ${Math.min(exportProgress.done + 1, exportProgress.total)} of ${exportProgress.total}...`
              : 'Exporting...'
          ) : saveState === 'pending' ? (
            'Saving...'
          ) : saveState === 'saved' ? (
            'All changes saved'
          ) : saveState === 'error' ? (
            <span className="text-danger">Could not save</span>
          ) : null}
        </div>
        <button
          type="button"
          className="text-xs text-smoke hover:text-lime"
          title="Image Cropper is free. If it saves you time, a small tip is always appreciated."
          onClick={() => invoke('open_support_page').catch((e) => console.error(e))}
        >
          Enjoying this? Buy me a coffee
        </button>
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            onClick={handleExportAll}
            disabled={images.length === 0 || busy !== null}
            title="Export every version of every image into a folder you choose (Ctrl+Shift+E)"
          >
            {images.length > 1 ? `Export whole folder (${images.length})` : 'Export whole folder'}
          </Button>
          <Button
            variant="primary"
            onClick={handleExport}
            disabled={!canExport || busy !== null}
            title="Export every version of this image into a folder you choose (Ctrl+E)"
          >
            {current && current.data.versions.length > 1 ? `Export ${current.data.versions.length} versions` : 'Export this image'}
          </Button>
        </div>
      </header>
      {panel && (
        <ExportPanel
          scope={panel}
          onCancel={() => setPanel(null)}
          onExport={(folder, layout) => {
            const scope = panel;
            setPanel(null);
            void run('export', () => runExport(scope, folder, layout));
          }}
        />
      )}
      {exportResults.length > 0 && (
        <section aria-label="Export results" className="shrink-0 border-b border-line bg-panel px-4 py-2 text-xs">
          <div className="mb-1 flex items-center justify-between text-smoke">
            <span>
              {exportResults.every((r) => r.ok)
                ? `Saved ${exportResults.length} file${exportResults.length === 1 ? '' : 's'}`
                : `${exportResults.filter((r) => r.ok).length} of ${exportResults.length} saved`}
              {exportFolder && <span> to {exportFolder}</span>}
            </span>
            <span className="flex items-center gap-3">
              {exportFolder && exportResults.some((r) => r.ok) && (
                <button
                  type="button"
                  className="text-paper hover:text-lime"
                  onClick={() => invoke('reveal_folder', { path: exportFolder }).catch((e) => console.error(e))}
                >
                  Open folder
                </button>
              )}
              <button type="button" className="text-smoke hover:text-white" onClick={() => setExportResults([])}>
                Dismiss
              </button>
            </span>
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
