import { useEffect } from "react";
import "./App.css";
import Toolbar from "./components/Toolbar";
import ImageList from "./components/ImageList";
import ImageCanvas from "./components/ImageCanvas";
import VersionPanel from "./components/VersionPanel";
import { useImageStore, getActiveVersion } from "./stores/imageStore";
import { invoke } from "@tauri-apps/api/core";
import type { ThumbnailResult } from "./types";

function App() {
  const { images, currentImageIndex, setActiveCrop, setImageThumbnail } = useImageStore();
  const currentImage = currentImageIndex !== null ? images[currentImageIndex] : undefined;

  // Effect to load thumbnail for the current image
  useEffect(() => {
    async function loadThumbnail() {
      if (currentImage && !currentImage.thumbnail) {
        try {
          const thumb = await invoke<ThumbnailResult>("get_image_base64", {
            path: currentImage.path,
            maxDimension: 200, // Smaller dimension for thumbnail
          });
          setImageThumbnail(currentImage.path, thumb.dataUrl, thumb.originalWidth, thumb.originalHeight);
        } catch (error) {
          console.error("Failed to load thumbnail as base64:", error);
        }
      }
    }
    loadThumbnail();
  }, [currentImage, setImageThumbnail]);

  // Effect to update the crop data in the store when the image dimensions are known
  useEffect(() => {
    if (currentImage && currentImage.thumbnail) {
      const img: HTMLImageElement = new window.Image();
      img.src = currentImage.thumbnail;
      img.onload = () => {
        const activeVersion = getActiveVersion(currentImage.data);
        if (activeVersion && activeVersion.crop.width === 0 && activeVersion.crop.height === 0) {
          // Initialize crop to full image if not set
          setActiveCrop(currentImage.path, { x: 0, y: 0, width: img.width, height: img.height });
        }
      };
    }
  }, [currentImage, setActiveCrop]);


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
