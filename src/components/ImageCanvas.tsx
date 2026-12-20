// src/components/ImageCanvas.tsx
// The image stays still; the user drags and resizes a crop rectangle over it.
// The Transformer is attached to the crop rectangle. The store only ever holds
// source-pixel crops (see src/lib/crop.ts); view space exists only while drawing.
import React, { useRef, useEffect, useState } from 'react';
import { Stage, Layer, Image, Rect, Transformer } from 'react-konva';
import Konva from 'konva';
import useImage from 'use-image';
import { useImageStore } from '../stores/imageStore';
import { ImageFile } from '../types';
import { applyAspect, ASPECT_PRESETS, aspectRatio, clampToBounds, fitToContainer, sourceToView, viewToSource } from '../lib/crop';

const MIN_SIZE = 5; // view pixels

const ImageCanvas: React.FC = () => {
  const { images, currentImageIndex, updateImageCropData } = useImageStore();
  const imageFile: ImageFile | undefined =
    currentImageIndex !== null ? images[currentImageIndex] : undefined;

  const [image] = useImage(imageFile?.thumbnail || '');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rectRef = useRef<Konva.Rect | null>(null);
  const trRef = useRef<Konva.Transformer | null>(null);
  const [container, setContainer] = useState({ width: 0, height: 0 });

  // The drawing area follows its container, whatever the window or display scale.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setContainer({ width, height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const source =
    imageFile?.originalWidth && imageFile?.originalHeight
      ? { width: imageFile.originalWidth, height: imageFile.originalHeight }
      : null;
  const view = source ? fitToContainer(source, container) : { width: 0, height: 0 };
  const activeVersion = imageFile?.data.versions.find((v) => v.id === imageFile.data.activeVersionId);
  const cropRect =
    source && activeVersion && view.width > 0 && activeVersion.crop.width > 0
      ? sourceToView(activeVersion.crop, view, source)
      : null;

  useEffect(() => {
    if (trRef.current && rectRef.current && cropRect) {
      trRef.current.nodes([rectRef.current]);
      trRef.current.getLayer()?.batchDraw();
    }
  }, [cropRect !== null, imageFile?.path, activeVersion?.id]);

  const aspect = activeVersion?.aspect ?? 'Freeform';
  const ratio = aspectRatio(aspect);

  // Commit the rectangle as it now sits on screen, as a source-pixel crop,
  // locked to the aspect ratio when one is chosen.
  const commit = (nextAspect: string = aspect) => {
    const node = rectRef.current;
    if (!node || !imageFile || !source || !activeVersion) return;
    let box = clampToBounds(
      {
        x: node.x(),
        y: node.y(),
        width: Math.max(node.width() * node.scaleX(), MIN_SIZE),
        height: Math.max(node.height() * node.scaleY(), MIN_SIZE),
      },
      view,
    );
    const nextRatio = aspectRatio(nextAspect);
    if (nextRatio) box = applyAspect(box, nextRatio, view);
    // Bake the scale back into width/height so the node matches the store.
    node.setAttrs({ ...box, scaleX: 1, scaleY: 1 });
    const crop = viewToSource(box, view, source);
    updateImageCropData(imageFile.path, {
      ...imageFile.data,
      versions: imageFile.data.versions.map((v) =>
        v.id === activeVersion.id ? { ...v, crop, aspect: nextAspect } : v,
      ),
    });
  };

  return (
    <div className="flex-1 min-w-0 bg-gray-900 flex flex-col overflow-hidden">
    {imageFile && cropRect && (
      <div className="flex gap-2 p-2" role="group" aria-label="Aspect ratio">
        {ASPECT_PRESETS.map((a) => (
          <button
            key={a}
            type="button"
            aria-pressed={a === aspect}
            onClick={() => commit(a)}
            className={`px-2 py-1 text-sm rounded ${a === aspect ? 'bg-white text-black' : 'bg-gray-700 text-white'}`}
          >
            {a}
          </button>
        ))}
      </div>
    )}
    <div ref={containerRef} className="flex-1 min-w-0 flex items-center justify-center overflow-hidden">
      {!imageFile || !image || !cropRect ? (
        <div className="text-gray-400">Select an image to start cropping.</div>
      ) : (
        <Stage width={view.width} height={view.height}>
          <Layer>
            <Image image={image} x={0} y={0} width={view.width} height={view.height} />
            <Rect
              ref={rectRef}
              x={cropRect.x}
              y={cropRect.y}
              width={cropRect.width}
              height={cropRect.height}
              stroke="red"
              strokeWidth={2}
              dash={[10, 5]}
              draggable
              dragBoundFunc={(pos) => {
                const w = cropRect.width;
                const h = cropRect.height;
                return {
                  x: Math.min(Math.max(pos.x, 0), view.width - w),
                  y: Math.min(Math.max(pos.y, 0), view.height - h),
                };
              }}
              onDragEnd={() => commit()}
              onTransformEnd={() => commit()}
            />
            <Transformer
              ref={trRef}
              rotateEnabled={false}
              flipEnabled={false}
              keepRatio={ratio !== null}
              enabledAnchors={
                ratio !== null
                  ? ['top-left', 'top-right', 'bottom-left', 'bottom-right']
                  : undefined
              }
              boundBoxFunc={(oldBox, newBox) => {
                const outside =
                  newBox.x < 0 ||
                  newBox.y < 0 ||
                  newBox.x + newBox.width > view.width + 0.5 ||
                  newBox.y + newBox.height > view.height + 0.5;
                if (outside || newBox.width < MIN_SIZE || newBox.height < MIN_SIZE) return oldBox;
                return newBox;
              }}
            />
          </Layer>
        </Stage>
      )}
    </div>
    </div>
  );
};

export default ImageCanvas;
