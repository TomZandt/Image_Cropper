import React from 'react';
import { useImageStore } from '../stores/imageStore';
import { ImageFile } from '../types';

const ImageList: React.FC = () => {
  const { images, currentImageIndex, setCurrentImageIndex } = useImageStore();

  return (
    <nav aria-label="Images" className="flex w-44 shrink-0 min-[1100px]:w-52 flex-col border-r border-line bg-panel">
      <div className="flex h-9 shrink-0 items-center border-b border-line px-3 text-xs text-smoke">Images</div>
      {images.length === 0 ? (
        <p className="p-3 text-xs text-smoke">Open a folder to see its JPEG and PNG images here.</p>
      ) : (
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {images.map((image: ImageFile, index: number) => {
            const on = index === currentImageIndex;
            return (
              <li key={image.path}>
                <button
                  type="button"
                  aria-current={on}
                  onClick={() => setCurrentImageIndex(index)}
                  className={`flex w-full items-center gap-2.5 border-l-2 px-3 py-1.5 text-left transition-colors ${
                    on ? 'border-lime bg-[#1e1e1e] text-lime' : 'border-transparent text-paper/80 hover:bg-[#1e1e1e] hover:text-white'
                  }`}
                >
                  <span className="flex h-9 w-12 shrink-0 items-center justify-center overflow-hidden bg-stage">
                    {image.thumbnail && <img src={image.thumbnail} alt="" className="h-full w-full object-cover" />}
                  </span>
                  <span className="truncate text-xs">{image.name}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </nav>
  );
};

export default ImageList;
