import React, { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { downloadDir } from '@tauri-apps/api/path';
import { imagesWithNoCropYet } from '../lib/crop';
import { useImageStore } from '../stores/imageStore';
import { Button } from './ui/button';
import {
  ExportLayout,
  ExportScope,
  loadExportLayout,
  loadLastExportFolder,
  saveExportLayout,
  saveLastExportFolder,
} from '../lib/recent';

interface PlannedFile {
  versionId: string;
  relativePath: string;
  exists: boolean;
}

interface Props {
  scope: ExportScope;
  onCancel: () => void;
  onExport: (folder: string, layout: ExportLayout) => void;
}

const LAYOUTS: { value: ExportLayout; label: string; example: string }[] = [
  { value: 'folders', label: 'A folder for each version', example: 'Square/IMG_0001.jpg' },
  { value: 'together', label: 'One folder, version in the file name', example: 'IMG_0001 - Square.jpg' },
];

const SHOWN = 4;
/** Rows of the "no crop yet" list shown before it collapses to "+N more". */
const MAX_UNCROPPED_SHOWN = 50;

// Says what an export will write and where, before anything is written.
const ExportPanel: React.FC<Props> = ({ scope, onCancel, onExport }) => {
  const images = useImageStore((s) => s.images);
  const currentImageIndex = useImageStore((s) => s.currentImageIndex);
  const targets = scope === 'image' ? (currentImageIndex !== null ? [images[currentImageIndex]] : []) : images;

  const [folder, setFolder] = useState<string | null>(null);
  const [layout, setLayout] = useState<ExportLayout>(() => loadExportLayout(scope));
  const [plan, setPlan] = useState<PlannedFile[]>([]);

  // The folder used last time, or Downloads the first time.
  useEffect(() => {
    let live = true;
    (async () => setFolder(loadLastExportFolder() ?? (await downloadDir().catch(() => null))))().then(() => live);
    return () => {
      live = false;
    };
  }, []);

  // Ask the backend what would be written, so what is shown is exactly what will happen.
  useEffect(() => {
    if (!folder || targets.length === 0) return;
    let live = true;
    invoke<PlannedFile[]>('plan_export', {
      images: targets.map((i) => ({ path: i.path, versions: i.data.versions })),
      outputDir: folder,
      layout,
    })
      .then((files) => live && setPlan(files))
      .catch(() => live && setPlan([]));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folder, layout, scope]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  const change = async () => {
    const chosen: string | null = await invoke('select_folder', { defaultPath: folder });
    if (chosen) setFolder(chosen);
  };

  const pickLayout = (next: ExportLayout) => {
    setLayout(next);
    saveExportLayout(scope, next);
  };

  const replaced = plan.filter((f) => f.exists).length;
  // Images never opened have no crop yet, so they export as the whole picture.
  const uncroppedImages = scope === 'all' ? imagesWithNoCropYet(targets) : [];
  const uncropped = uncroppedImages.length;
  const versionCount = targets.reduce((n, i) => n + i.data.versions.length, 0);
  const title = scope === 'image' ? `Export ${targets[0]?.name ?? ''}` : `Export all ${targets.length} images`;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-stage/80 p-4" onMouseDown={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-lg border border-line-strong bg-panel p-5"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2 className="font-display text-2xl uppercase tracking-wide">{title}</h2>
        <p className="mt-1 text-xs text-smoke">
          {versionCount} {versionCount === 1 ? 'file' : 'files'}: every version of{' '}
          {scope === 'image' ? 'this image' : 'each image'}. The originals are not changed.
        </p>

        <div className="mt-4 text-xs text-smoke">Save to</div>
        <div className="mt-1 flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate border-b border-line-strong py-1.5 text-[13px] text-paper" title={folder ?? ''}>
            {folder ?? 'Choose a folder'}
          </span>
          <Button size="sm" variant="outline" onClick={change}>
            Change...
          </Button>
        </div>

        <fieldset className="mt-4">
          <legend className="text-xs text-smoke">Arrange as</legend>
          {LAYOUTS.map((l) => (
            <label key={l.value} className="mt-1.5 flex cursor-pointer items-baseline gap-2 text-[13px] text-paper">
              <input type="radio" name="layout" checked={layout === l.value} onChange={() => pickLayout(l.value)} className="accent-[#edede6]" />
              <span>{l.label}</span>
              <span className="ml-auto text-xs text-smoke">{l.example}</span>
            </label>
          ))}
        </fieldset>

        {plan.length > 0 && (
          <div className="mt-4 border border-line p-2 text-xs">
            <ul className="space-y-0.5">
              {plan.slice(0, SHOWN).map((f) => (
                <li key={f.relativePath} className="flex gap-2 text-paper/90">
                  <span className="min-w-0 flex-1 truncate">{f.relativePath}</span>
                  {f.exists && <span className="shrink-0 text-danger">replaces</span>}
                </li>
              ))}
            </ul>
            {plan.length > SHOWN && <p className="mt-1 text-smoke">and {plan.length - SHOWN} more</p>}
          </div>
        )}
        {uncropped > 0 && (
          <>
            <p className="mt-2 text-xs text-smoke" role="status">
              {uncropped} {uncropped === 1 ? 'image has' : 'images have'} not been opened yet, so {uncropped === 1 ? 'it' : 'they'} will be exported whole.
            </p>
            <ul aria-label="Images with no crop yet" className="mt-2 max-h-28 space-y-0.5 overflow-y-auto border border-line p-2 text-xs">
              {uncroppedImages.slice(0, MAX_UNCROPPED_SHOWN).map((i) => (
                <li key={i.path} className="flex items-center gap-2 text-paper/90">
                  <span className="min-w-0 flex-1 truncate">{i.name}</span>
                  <span className="inline-flex shrink-0 items-center gap-1 border border-line-strong px-1.5 py-0.5 text-smoke">
                    <svg aria-hidden="true" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.5">
                      <path d="M4 1v11h11M1 4h11v11" />
                    </svg>
                    No crop yet
                  </span>
                </li>
              ))}
              {uncropped > MAX_UNCROPPED_SHOWN && <li className="text-smoke">+{uncropped - MAX_UNCROPPED_SHOWN} more</li>}
            </ul>
          </>
        )}
        {replaced > 0 && (
          <p className="mt-2 text-xs text-danger" role="status">
            {replaced} {replaced === 1 ? 'file is' : 'files are'} already there and will be replaced.
          </p>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            variant="primary"
            autoFocus
            disabled={!folder || plan.length === 0}
            onClick={() => {
              if (!folder) return;
              saveLastExportFolder(folder);
              onExport(folder, layout);
            }}
          >
            Export
          </Button>
        </div>
      </div>
    </div>
  );
};

export default ExportPanel;
