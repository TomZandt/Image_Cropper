import React from 'react';
import { useImageStore } from '../stores/imageStore';
import { ImageFile } from '../types';
import { fullCrop } from '../lib/crop';
import { useOpenFolder } from '../lib/useOpenFolder';
import { Button } from './ui/button';
import { middleEllipsis } from '../lib/display-name';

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
  const openFolder = useOpenFolder();

  return (
    <nav
      aria-label="Images"
      className="order-1 flex w-44 shrink-0 flex-col border-r border-line bg-panel min-[1100px]:w-56 portrait:order-2 portrait:h-36 portrait:w-full portrait:border-r-0 portrait:border-t"
    >
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-line pl-3 pr-1.5 text-xs text-smoke portrait:h-8">
        <span title="Left and Right arrow keys move between images">
          Images
          {currentImageIndex !== null && <span className="ml-2 whitespace-nowrap tabular-nums">{currentImageIndex + 1} of {images.length}</span>}
        </span>
        {images.length > 0 && (
          <Button variant="ghost" size="sm" className="hidden portrait:inline-flex" onClick={openFolder} title="Open a different folder (Ctrl+O)">
            Open folder
          </Button>
        )}
      </div>
      {images.length === 0 ? (
        <p className="p-3 text-xs text-smoke">Images from the folder you open appear here.</p>
      ) : (
        <ul className="grid min-h-0 flex-1 grid-cols-2 content-start gap-1.5 overflow-y-auto p-1.5 portrait:flex portrait:grid-cols-none portrait:overflow-x-auto portrait:overflow-y-hidden">
          {images.map((image: ImageFile, index: number) => {
            const on = index === currentImageIndex;
            return (
              <li key={image.path} className="min-w-0 portrait:w-28 portrait:shrink-0">
                <button
                  type="button"
                  aria-current={on}
                  aria-label={`${image.name}, ${image.data.versions.length} ${image.data.versions.length === 1 ? 'version' : 'versions'}${isCropped(image) ? ', cropped' : ''}`}
                  data-marquee-host
                  onClick={() => setCurrentImageIndex(index)}
                  className={`flex w-full flex-col gap-1 border-b-2 p-1.5 text-left transition-colors ${
                    on ? 'border-lime bg-[#1e1e1e] text-lime' : 'border-transparent text-paper/80 hover:bg-[#1e1e1e] hover:text-white'
                  }`}
                >
                  {/* The whole picture, not a crop of it: the shape matters when you are cropping. */}
                  <span className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden bg-stage">
                    {image.thumbnail && <img src={image.thumbnail} alt="" className="max-h-full max-w-full" />}
                  </span>
                  <span className="break-all text-[11px] leading-snug" title={image.name}>
                    {middleEllipsis(image.name, NAME_CHARS)}
                  </span>
                  {(image.data.versions.length > 1 || isCropped(image)) && (
                    <span className="flex flex-wrap gap-x-2 text-[11px] leading-snug text-smoke">
                      {image.data.versions.length > 1 && <span>{image.data.versions.length} versions</span>}
                      {isCropped(image) && <span className="text-paper/80">cropped</span>}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {images.length > 0 && (
        <Button variant="ghost" className="m-1.5 shrink-0 portrait:hidden" onClick={openFolder} title="Open a different folder (Ctrl+O)">
          Open another folder
        </Button>
      )}
    </nav>
  );
};

// Two lines of a thumbnail cell hold about this many characters of a file name.
const NAME_CHARS = 20;

export default ImageList;
