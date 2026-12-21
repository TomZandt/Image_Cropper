// The image stays still; the user drags and resizes a crop rectangle over it.
// The Transformer is attached to the crop rectangle. The store only ever holds
// source-pixel crops (see src/lib/crop.ts); view space exists only while drawing.
import React, { useRef, useEffect, useState } from 'react';
import { Stage, Layer, Image, Rect, Transformer } from 'react-konva';
import Konva from 'konva';
import useImage from 'use-image';
import { useImageStore, getActiveVersion } from '../stores/imageStore';
import { ImageFile } from '../types';
import { applyAspect, ASPECT_PRESETS, aspectRatio, centeredView, clampToBounds, fitToContainer, sourceToView, viewToSource, zoomAt, MIN_ZOOM, MAX_ZOOM, ViewTransform } from '../lib/crop';
import { Button } from './ui/button';
import GridOverlay from './GridOverlay';
import GuidePicker from './GuidePicker';
import CropShade from './CropShade';
import { Chip } from './ui/chip';
import { fitCrop } from '../lib/presets';
import { useOpenFolder, useLoadFolder } from '../lib/useOpenFolder';
import { useRecentStore } from '../stores/recentStore';
import { folderLabel } from '../lib/recent';

const MIN_SIZE = 5; // view pixels
const zoomButton = 'h-8 w-8 text-paper/80 transition-colors hover:bg-[#2c2c2c] hover:text-white disabled:pointer-events-none disabled:opacity-30';

const ImageCanvas: React.FC = () => {
  const { images, currentImageIndex, setActiveCrop, history, undo, redo } = useImageStore();
  const openFolder = useOpenFolder();
  const loadFolder = useLoadFolder();
  const recentFolders = useRecentStore((s) => s.folders);
  const imageFile: ImageFile | undefined =
    currentImageIndex !== null ? images[currentImageIndex] : undefined;

  const [image] = useImage(imageFile?.preview || imageFile?.thumbnail || '');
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
  // Buttons zoom about the middle of the stage.
  const zoomBy = (factor: number) => setTransform(zoomAt(t, { x: container.width / 2, y: container.height / 2 }, factor));

  const handleWheel = (e: Konva.KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault();
    const stage = e.target.getStage();
    const pointer = stage?.getPointerPosition();
    if (!pointer) return;
    // Pinch on a trackpad arrives as ctrl+wheel with small deltas; boost it.
    const speed = e.evt.ctrlKey ? 0.01 : 0.002;
    setTransform(zoomAt(t, pointer, Math.exp(-e.evt.deltaY * speed)));
  };

  const activeVersion = imageFile && getActiveVersion(imageFile.data);
  const cropRect =
    source && activeVersion && view.width > 0 && activeVersion.crop.width > 0
      ? sourceToView(activeVersion.crop, view, source)
      : null;

  useEffect(() => {
    if (trRef.current && rectRef.current && cropRect) {
      trRef.current.nodes([rectRef.current]);
      trRef.current.getLayer()?.batchDraw();
    }
  // The stage only mounts once the image has loaded, so attach again when it arrives.
  }, [cropRect !== null, image !== undefined, imageFile?.path, activeVersion?.id]);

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
    setActiveCrop(imageFile.path, crop, nextAspect);
  };

  return (
    <main className="order-2 flex min-h-0 min-w-0 flex-1 flex-col bg-stage portrait:order-1">
      <div className="flex min-h-9 shrink-0 flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-line bg-panel px-3 py-1.5">
        {imageFile && cropRect ? (
          <>
            <div className="flex items-center gap-1" role="group" aria-label="Aspect ratio">
              {ASPECT_PRESETS.map((a) => (
                <Chip key={a} on={a === aspect} onClick={() => commit(a)}>
                  {a}
                </Chip>
              ))}
            </div>
            <GuidePicker />
          </>
        ) : (
          <span className="text-xs text-smoke">Crop tools appear when an image is open.</span>
        )}
      </div>
      <div ref={containerRef} className="relative min-h-0 min-w-0 flex-1 overflow-hidden p-6">
        {!imageFile || !image || !cropRect ? (
          <div className="flex h-full items-center justify-center">
            <div className="flex max-w-md flex-col items-center gap-3 border border-dashed border-line-strong px-10 py-12 text-center">
              <p className="font-display text-4xl uppercase tracking-wide text-paper/90">
                {images.length === 0 ? 'Open a folder' : 'Select an image'}
              </p>
              <p className="text-xs leading-relaxed text-smoke">
                {images.length === 0
                  ? 'Choose or drop a folder of JPEG or PNG photos. Crops are saved beside each image, so the originals are never touched.'
                  : 'Pick an image on the left to start cropping.'}
              </p>
              {images.length === 0 && (
                <>
                  <Button className="mt-2" variant="outline" onClick={openFolder}>
                    Open folder
                  </Button>
                  <p className="text-xs text-smoke/70">or press Ctrl+O</p>
                  {recentFolders.length > 0 && (
                    <div className="mt-3 w-full border-t border-line pt-3 text-left">
                      <p className="mb-1 text-xs text-smoke">Recent folders</p>
                      <ul>
                        {recentFolders.map((folder) => (
                          <li key={folder}>
                            <button
                              type="button"
                              className="block w-full truncate py-1 text-left text-xs text-paper/80 transition-colors hover:text-white"
                              title={folder}
                              onClick={() => void loadFolder(folder)}
                            >
                              {folderLabel(folder)}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        ) : (
          <div key={imageFile.path} className="image-in h-full w-full">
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
              <CropShade rectRef={rectRef} cropRect={cropRect} view={view} />
              <Rect
                ref={rectRef}
                x={cropRect.x}
                y={cropRect.y}
                width={cropRect.width}
                height={cropRect.height}
                stroke="#edede6"
                strokeWidth={1}
                strokeScaleEnabled={false}
                shadowColor="#000000"
                shadowBlur={3}
                shadowOpacity={0.9}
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
                borderEnabled={false}
                anchorSize={9}
                anchorCornerRadius={0}
                anchorFill="#edede6"
                anchorStroke="#000000"
                anchorStrokeWidth={1}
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
          </div>
        )}
        {imageFile && cropRect && activeVersion && (
          <div className="pointer-events-none absolute inset-x-3 bottom-2 flex flex-wrap items-end justify-between gap-x-3 gap-y-1.5 text-xs">
            <div className="flex items-end gap-2">
              <p className="whitespace-nowrap border border-line-strong bg-stage/85 px-2 py-1 text-paper/90" aria-label="Crop size">
                {Math.round(activeVersion.crop.width)} x {Math.round(activeVersion.crop.height)} px
              </p>
            <div className="pointer-events-auto flex items-center border border-line-strong bg-stage/85" role="group" aria-label="Edit">
              <Button variant="ghost" size="sm" className="h-8 rounded-none" onClick={() => undo(imageFile.path)} disabled={!history[imageFile.path]?.past.length} title="Undo (Ctrl+Z)">
                Undo
              </Button>
              <Button variant="ghost" size="sm" className="h-8 rounded-none" onClick={() => redo(imageFile.path)} disabled={!history[imageFile.path]?.future.length} title="Redo (Ctrl+Shift+Z)">
                Redo
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 rounded-none"
                onClick={() => source && setActiveCrop(imageFile.path, fitCrop(aspect, source))}
                title="Put the crop back to the largest one that fits"
              >
                Reset crop
              </Button>
            </div>
            </div>
            <div className="pointer-events-auto flex items-center gap-2">
              <span className="hidden whitespace-nowrap bg-stage/85 px-2 py-1 text-smoke min-[1500px]:inline">Scroll to zoom, drag to pan</span>
              <div className="flex items-center border border-line-strong bg-stage/85" role="group" aria-label="Zoom" title="Scroll to zoom, drag to pan">
                <button type="button" className={zoomButton} onClick={() => zoomBy(1 / 1.5)} disabled={t.zoom <= MIN_ZOOM} aria-label="Zoom out">
                  -
                </button>
                <span className="min-w-12 px-1 text-center tabular-nums text-paper/90" aria-label="Zoom level">
                  {Math.abs(t.zoom - 1) < 0.005 ? 'Fit' : `${Math.round(t.zoom * 100)}%`}
                </span>
                <button type="button" className={zoomButton} onClick={() => zoomBy(1.5)} disabled={t.zoom >= MAX_ZOOM} aria-label="Zoom in">
                  +
                </button>
{Math.abs(t.zoom - 1) >= 0.005 && (
                  <button type="button" className={`${zoomButton} border-l border-line-strong px-2.5`} onClick={resetView} title="Fit the image to the window">
                    Fit
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
};

export default ImageCanvas;
