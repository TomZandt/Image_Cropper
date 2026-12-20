import React from 'react';
import { useImageStore } from '../stores/imageStore';
import { ImageFile } from '../types';
import { fullCrop } from '../lib/crop';

// An image counts as cropped once any version differs from the whole picture.
function isCropped(image: ImageFile): boolean {
  if (!image.originalWidth || !image.originalHeight) return false;
  const full = fullCrop({ width: image.originalWidth, height: image.originalHeight });
  return image.data.versions.some(
    (v) => v.crop.width > 0 && (v.crop.x !== full.x || v.crop.y !== full.y || v.crop.width !== full.width || v.crop.height !== full.height),
  );
}

// A left rail in wide windows; a filmstrip under the stage in tall ones (the `portrait` variant).
const ImageList: React.FC = () => {
  const { images, currentImageIndex, setCurrentImageIndex } = useImageStore();

  return (
    <nav
      aria-label="Images"
      className="order-1 flex w-44 shrink-0 flex-col border-r border-line bg-panel min-[1100px]:w-56 portrait:order-2 portrait:h-28 portrait:w-full portrait:border-r-0 portrait:border-t"
    >
      <div className="flex h-9 shrink-0 items-center border-b border-line px-3 text-xs text-smoke portrait:hidden">Images</div>
      {images.length === 0 ? (
        <p className="p-3 text-xs text-smoke">Open a folder to see its JPEG and PNG images here.</p>
      ) : (
        <ul className="flex min-h-0 flex-1 flex-col overflow-y-auto portrait:flex-row portrait:overflow-x-auto portrait:overflow-y-hidden">
          {images.map((image: ImageFile, index: number) => {
            const on = index === currentImageIndex;
            return (
              <li key={image.path} className="portrait:shrink-0">
                <button
                  type="button"
                  aria-current={on}
                  onClick={() => setCurrentImageIndex(index)}
                  className={`flex w-full items-center gap-2.5 border-l-2 px-3 py-1.5 text-left transition-colors portrait:h-full portrait:w-28 portrait:flex-col portrait:items-stretch portrait:gap-1 portrait:border-b-2 portrait:border-l-0 portrait:px-2 portrait:py-2 ${
                    on ? 'border-lime bg-[#1e1e1e] text-lime' : 'border-transparent text-paper/80 hover:bg-[#1e1e1e] hover:text-white'
                  }`}
                >
                  <span className="flex h-10 w-12 shrink-0 items-center justify-center overflow-hidden bg-stage portrait:h-14 portrait:w-full">
                    {image.thumbnail && <img src={image.thumbnail} alt="" className="h-full w-full object-cover" />}
                  </span>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="flex min-w-0 text-xs" title={image.name}>
                      {/* Keep the end of the name visible: long names often differ only there. */}
                      <span className="truncate">{image.name.slice(0, -TAIL)}</span>
                      <span className="shrink-0">{image.name.slice(-TAIL)}</span>
                    </span>
                    <span className="truncate text-[11px] text-smoke">
                      {image.data.versions.length} {image.data.versions.length === 1 ? 'version' : 'versions'}
                      {isCropped(image) && <span className="text-paper/80"> | cropped</span>}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </nav>
  );
};

const TAIL = 14;

export default ImageList;
