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
import { applyAspect, ASPECT_PRESETS, aspectRatio, centeredView, clampToBounds, fitToContainer, sourceToView, viewToSource, zoomAt, ViewTransform } from '../lib/crop';
import { Button } from './ui/button';
import GridOverlay from './GridOverlay';
import GridToggles from './GridToggles';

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
  // Zoom/pan only changes how the image is shown; the crop stays in source pixels.
  const [transform, setTransform] = useState<ViewTransform | null>(null);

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
  const resetView = () => setTransform(centeredView(view, container));
  // A new image or a resized window starts from the fitted, centred view.
  useEffect(() => {
    if (view.width > 0) setTransform(centeredView(view, container));
  }, [imageFile?.path, view.width, view.height, container.width, container.height]);
  const t = transform ?? centeredView(view, container);

  const handleWheel = (e: Konva.KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault();
    const stage = e.target.getStage();
    const pointer = stage?.getPointerPosition();
    if (!pointer) return;
    // Pinch on a trackpad arrives as ctrl+wheel with small deltas; boost it.
    const speed = e.evt.ctrlKey ? 0.01 : 0.002;
    setTransform(zoomAt(t, pointer, Math.exp(-e.evt.deltaY * speed)));
  };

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
    <div ref={containerRef} className="relative flex-1 min-w-0 min-h-0 overflow-hidden">
      {!imageFile || !image || !cropRect ? (
        <div className="text-gray-400">Select an image to start cropping.</div>
      ) : (
        <>
        <GridToggles />
        <Button
          variant="secondary"
          size="sm"
          className="absolute right-2 top-2 z-10"
          onClick={resetView}
        >
          Reset view
        </Button>
        <Stage
          width={container.width}
          height={container.height}
          x={t.x}
          y={t.y}
          scaleX={t.zoom}
          scaleY={t.zoom}
          draggable
          onWheel={handleWheel}
          onDragEnd={(e) => {
            if (e.target === e.target.getStage()) setTransform({ ...t, x: e.target.x(), y: e.target.y() });
          }}
        >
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
              strokeScaleEnabled={false}
              dash={[10, 5]}
              draggable
              onDragMove={(e) => {
                // Local (zoom-independent) coordinates, so zoom/pan never matter here.
                const n = e.target;
                n.position({
                  x: Math.min(Math.max(n.x(), 0), view.width - n.width() * n.scaleX()),
                  y: Math.min(Math.max(n.y(), 0), view.height - n.height() * n.scaleY()),
                });
              }}
              onDragEnd={(e) => {
                e.cancelBubble = true; // do not pan the stage
                commit();
              }}
              onTransformEnd={() => commit()}
            />
            <GridOverlay rectRef={rectRef} cropRect={cropRect} />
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
                // boxes are in screen space; convert to local to compare with the image
                const lx = (newBox.x - t.x) / t.zoom;
                const ly = (newBox.y - t.y) / t.zoom;
                const lw = newBox.width / t.zoom;
                const lh = newBox.height / t.zoom;
                const outside = lx < -0.5 || ly < -0.5 || lx + lw > view.width + 0.5 || ly + lh > view.height + 0.5;
                if (outside || lw < MIN_SIZE || lh < MIN_SIZE) return oldBox;
                return newBox;
              }}
            />
          </Layer>
        </Stage>
        </>
      )}
    </div>
    </div>
  );
};

export default ImageCanvas;
