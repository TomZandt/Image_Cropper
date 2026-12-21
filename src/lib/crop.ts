// Pure Crop module: converts rectangles between view space (what is drawn on
// screen) and source pixels (the original file's pixel grid). See GLOSSARY.md.
import type { Crop } from "../types.ts";

export interface Size {
  width: number;
  height: number;
}
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Rounding rule: the left/top and right/bottom edges are each rounded to the
 * nearest source pixel, and width/height are the difference of the rounded
 * edges. The result is clamped to the source, so it is always whole pixels
 * inside the image.
 */
export function viewToSource(rect: Rect, view: Size, source: Size): Crop {
  const sx = source.width / view.width;
  const sy = source.height / view.height;
  const left = clamp(Math.round(rect.x * sx), 0, source.width);
  const top = clamp(Math.round(rect.y * sy), 0, source.height);
  const right = clamp(Math.round((rect.x + rect.width) * sx), left, source.width);
  const bottom = clamp(Math.round((rect.y + rect.height) * sy), top, source.height);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** Exact (unrounded) inverse of the scale used by viewToSource. */
export function sourceToView(crop: Crop, view: Size, source: Size): Rect {
  const sx = view.width / source.width;
  const sy = view.height / source.height;
  return { x: crop.x * sx, y: crop.y * sy, width: crop.width * sx, height: crop.height * sy };
}

/** Shrink a rect to fit in `bounds` (origin 0,0), then shift it inside. */
export function clampToBounds(rect: Rect, bounds: Size): Rect {
  const width = Math.min(rect.width, bounds.width);
  const height = Math.min(rect.height, bounds.height);
  return {
    x: clamp(rect.x, 0, bounds.width - width),
    y: clamp(rect.y, 0, bounds.height - height),
    width,
    height,
  };
}

/**
 * Force a rect to `ratio` (width / height), anchored at its top-left corner:
 * keep the width, derive the height, and if that does not fit shrink both so
 * it does.
 */
export function applyAspect(rect: Rect, ratio: number, bounds: Size): Rect {
  const maxW = Math.max(0, bounds.width - rect.x);
  const maxH = Math.max(0, bounds.height - rect.y);
  let width = Math.min(rect.width, maxW, maxH * ratio);
  let height = width / ratio;
  return { x: rect.x, y: rect.y, width, height };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(Math.max(v, lo), hi);
}

/** Largest size with the source's aspect ratio that fits inside the container. */
export function fitToContainer(source: Size, container: Size): Size {
  if (container.width <= 0 || container.height <= 0 || source.width <= 0 || source.height <= 0) {
    return { width: 0, height: 0 };
  }
  const scale = Math.min(container.width / source.width, container.height / source.height);
  return { width: source.width * scale, height: source.height * scale };
}

/** A new version starts as the full image. */
export function fullCrop(source: Size): Crop {
  return { x: 0, y: 0, width: source.width, height: source.height };
}

/**
 * The one rule for an Image with no Crop version yet: it was never opened, so
 * none of its Crop versions has a crop (a crop with no width or no height is
 * the "not set" value). An image opened but left at the whole picture does
 * have a crop, so it is not counted here. An image with no Crop versions at
 * all also counts as no crop yet (it has no crop to show), which keeps the
 * Export All count as it was. See GLOSSARY.md.
 */
export function hasNoCropYet(versions: { crop: Crop }[]): boolean {
  return versions.every((v) => v.crop.width === 0 || v.crop.height === 0);
}

/** The images, in their order, that have no crop yet (see hasNoCropYet). */
export function imagesWithNoCropYet<T extends { data: { versions: { crop: Crop }[] } }>(images: T[]): T[] {
  return images.filter((i) => hasNoCropYet(i.data.versions));
}

/**
 * Zoom/pan view transform: screen = local * zoom + (x, y), where local is the
 * fitted view space used by viewToSource. It only changes how the image is
 * shown; the stored crop (source pixels) is never affected.
 */
export interface ViewTransform {
  zoom: number;
  x: number;
  y: number;
}
export const MIN_ZOOM = 1;
export const MAX_ZOOM = 20;

/** Zoom 1 with the fitted image centred in the container (also "reset view"). */
export function centeredView(view: Size, container: Size): ViewTransform {
  return { zoom: 1, x: (container.width - view.width) / 2, y: (container.height - view.height) / 2 };
}

/** Multiply the zoom by `factor`, keeping the screen point `pointer` over the same image point. */
export function zoomAt(t: ViewTransform, pointer: { x: number; y: number }, factor: number): ViewTransform {
  const zoom = clamp(t.zoom * factor, MIN_ZOOM, MAX_ZOOM);
  const k = zoom / t.zoom;
  return { zoom, x: pointer.x - (pointer.x - t.x) * k, y: pointer.y - (pointer.y - t.y) * k };
}

/** The aspect presets a Crop version can be locked to, in display order. */
export const ASPECT_PRESETS = ["Freeform", "1:1", "4:5", "4:3", "3:2", "16:9", "9:16"] as const;

/** Width / height for a preset, or null for Freeform (no lock) or an unknown name. */
export function aspectRatio(aspect: string): number | null {
  const m = /^(\d+):(\d+)$/.exec(aspect);
  if (!m) return null;
  const [w, h] = [Number(m[1]), Number(m[2])];
  return w > 0 && h > 0 ? w / h : null;
}
