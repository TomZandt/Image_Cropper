import { fullCrop } from "./lib/crop";
import { useEffect } from "react";
import "./App.css";
import Toolbar from "./components/Toolbar";
import ImageList from "./components/ImageList";
import ImageCanvas from "./components/ImageCanvas";
import VersionPanel from "./components/VersionPanel";
import { useImageStore } from "./stores/imageStore";
import { invoke } from "@tauri-apps/api/core";
import type { ThumbnailResult } from "./types";
import { createAutosaver } from "./lib/autosave";

const autosaver = createAutosaver({
  delayMs: 500,
  save: (path, data) => invoke<void>("save_crop_data", { path, data }),
  onError: (path, error) =>
    useImageStore.getState().addNotice(`Could not save crop data for ${path.split(/[\\/]/).pop()}: ${String(error)}`),
});

function App() {
  const { images, currentImageIndex, updateImageCropData } = useImageStore();
  const currentImage = currentImageIndex !== null ? images[currentImageIndex] : undefined;

  // Auto-save: when an image's crop data changes (not when a folder is loaded), save it next to the image
  useEffect(() => {
    const unsubscribe = useImageStore.subscribe((state, prev) => {
      if (state.images === prev.images || state.folderGeneration !== prev.folderGeneration) return;
      const before = new Map(prev.images.map((img) => [img.path, img.data]));
      for (const img of state.images) {
        if (before.has(img.path) && before.get(img.path) !== img.data) autosaver.schedule(img.path, img.data);
      }
    });
    return () => {
      unsubscribe();
      void autosaver.flush();
    };
  }, []);

  // Effect to load thumbnail for the current image
  useEffect(() => {
    async function loadThumbnail() {
      if (currentImage && !currentImage.thumbnail) {
        try {
          const thumb = await invoke<ThumbnailResult>("get_image_base64", {
            path: currentImage.path,
            maxDimension: 200, // Smaller dimension for thumbnail
          });
          // Update the specific image's thumbnail in the store
          useImageStore.setState((state) => {
            const imageToUpdate = state.images.find((img) => img.path === currentImage.path);
            if (imageToUpdate) {
              imageToUpdate.thumbnail = thumb.dataUrl;
              imageToUpdate.originalWidth = thumb.originalWidth;
              imageToUpdate.originalHeight = thumb.originalHeight;
            }
          });
        } catch (error) {
          console.error("Failed to load thumbnail as base64:", error);
        }
      }
    }
    loadThumbnail();
  }, [currentImage]);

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
    if (changed) updateImageCropData(currentImage.path, { ...currentImage.data, versions });
  }, [currentImage, updateImageCropData]);

  return (
    <div className="flex flex-col h-screen bg-gray-900 text-white">
      <Toolbar />
      <div className="flex flex-1 overflow-hidden">
        <ImageList />
        <ImageCanvas />
        <VersionPanel />
      </div>
    </div>
  );
}

export default App;
