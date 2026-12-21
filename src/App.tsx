import { fullCrop } from "./lib/crop";
import { useEffect } from "react";
import "./App.css";
import Toolbar from "./components/Toolbar";
import ImageList from "./components/ImageList";
import ImageCanvas from "./components/ImageCanvas";
import VersionPanel from "./components/VersionPanel";
import { useImageStore } from "./stores/imageStore";
import { invoke } from "@tauri-apps/api/core";
import { useDropFolder } from "./lib/useDropFolder";
import { useLoadFolder } from "./lib/useOpenFolder";
import { useRecentStore } from "./stores/recentStore";
import type { ThumbnailResult } from "./types";
import { createAutosaver } from "./lib/autosave";
import { isQuiet, markQuiet } from "./lib/quiet";
import { getCurrentWindow } from "@tauri-apps/api/window";

// Longest edge, in pixels, of the stage preview and of the rail thumbnails.
const PREVIEW_EDGE = 1600;
const THUMB_EDGE = 160;

const autosaver = createAutosaver({
  delayMs: 500,
  save: (path, data) => invoke<void>("save_crop_data", { path, data }),
  onIdle: () => useImageStore.getState().setSaveState("saved"),
  onError: (path, error) => {
    const { addNotice, setSaveState } = useImageStore.getState();
    setSaveState("error");
    addNotice(`Could not save crop data for ${path.split(/[\\/]/).pop()}: ${String(error)}`);
  },
});

function App() {
  const dragging = useDropFolder();
  const loadFolder = useLoadFolder();

  // A returning user lands in the folder they were last working in, if it is still there.
  useEffect(() => {
    const last = useRecentStore.getState().folders[0];
    if (last && useImageStore.getState().images.length === 0) {
      useImageStore.getState().setBusy("open");
      void loadFolder(last).finally(() => useImageStore.getState().setBusy(null));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { images, currentImageIndex, updateImageCropData, setImageThumbnail, setImagePreview } = useImageStore();
  const currentImage = currentImageIndex !== null ? images[currentImageIndex] : undefined;

  // Auto-save: when an image's crop data changes (not when a folder is loaded), save it next to the image
  useEffect(() => {
    const unsubscribe = useImageStore.subscribe((state, prev) => {
      if (state.images === prev.images || state.folderGeneration !== prev.folderGeneration) return;
      const before = new Map(prev.images.map((img) => [img.path, img.data]));
      for (const img of state.images) {
        if (before.has(img.path) && before.get(img.path) !== img.data && !isQuiet(img.data)) {
          state.setSaveState("pending");
          autosaver.schedule(img.path, img.data);
        }
      }
    });
    return () => {
      unsubscribe();
      void autosaver.flush();
    };
  }, []);

  // Flush pending debounced saves when the window is closed (unmount alone never runs on close)
  useEffect(() => {
    const onBeforeUnload = () => void autosaver.flush();
    window.addEventListener("beforeunload", onBeforeUnload);
    let unlisten: (() => void) | undefined;
    let disposed = false;
    getCurrentWindow()
      .onCloseRequested(async (event) => {
        event.preventDefault();
        try {
          await autosaver.flush();
        } finally {
          await getCurrentWindow().destroy();
        }
      })
      .then((fn) => (disposed ? fn() : (unlisten = fn)))
      .catch(() => {});
    return () => {
      disposed = true;
      window.removeEventListener("beforeunload", onBeforeUnload);
      unlisten?.();
    };
  }, []);

  // The image being edited gets a sharp preview for the stage.
  useEffect(() => {
    if (!currentImage || currentImage.preview) return;
    let cancelled = false;
    invoke<ThumbnailResult>("get_thumbnail", { path: currentImage.path, maxDimension: PREVIEW_EDGE })
      .then((r) => {
        if (!cancelled) setImagePreview(currentImage.path, r.dataUrl, r.originalWidth, r.originalHeight);
      })
      .catch((error) => console.error("Failed to load preview:", error));
    return () => {
      cancelled = true;
    };
  }, [currentImage?.path, currentImage?.preview, setImagePreview]);

  // Every image gets a small thumbnail for the rail, one at a time so the window stays responsive.
  const folderGeneration = useImageStore((s) => s.folderGeneration);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (const img of useImageStore.getState().images) {
        if (cancelled) return;
        if (img.thumbnail) continue;
        try {
          const r = await invoke<ThumbnailResult>("get_thumbnail", { path: img.path, maxDimension: THUMB_EDGE });
          if (!cancelled) setImageThumbnail(img.path, r.dataUrl, r.originalWidth, r.originalHeight);
        } catch (error) {
          console.error("Failed to load thumbnail:", error);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [folderGeneration, setImageThumbnail]);

  // A version with no crop yet starts as the full image, in source pixels
  useEffect(() => {
    if (!currentImage || !currentImage.originalWidth || !currentImage.originalHeight) return;
    const full = fullCrop({ width: currentImage.originalWidth, height: currentImage.originalHeight });
    let changed = false;
    const versions = currentImage.data.versions.map((v) => {
      if (v.crop.width === 0 && v.crop.height === 0) {
        changed = true;
        return { ...v, crop: full };
      }
      return v;
    });
    if (changed) updateImageCropData(currentImage.path, markQuiet({ ...currentImage.data, versions }));
  }, [currentImage, updateImageCropData]);

  return (
    <div className="flex h-screen flex-col bg-panel text-paper">
      <Toolbar />
      {dragging && (
        <div
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center border border-lime bg-stage/80"
          role="status"
        >
          <p className="font-display text-4xl uppercase tracking-wide text-lime">Drop a folder to open it</p>
        </div>
      )}
      <div className="flex min-h-0 flex-1 portrait:flex-col">
        <ImageList />
        <ImageCanvas />
        <VersionPanel />
      </div>
    </div>
  );
}

export default App;
