// Version presets: a platform's aspect ratio, long edge and quality in one click.
// A preset produces a normal Crop version, editable like any other.
import type { CropVersion, Crop } from "../types.ts";
import type { Size } from "./crop.ts";

export interface Preset {
  name: string;
  /** "W:H", stored as the version's aspect. */
  aspect: string;
  longEdge: number;
  jpegQuality: number;
}

export const PRESETS: Preset[] = [
  { name: "Square 1:1", aspect: "1:1", longEdge: 1080, jpegQuality: 90 },
  { name: "Portrait 4:5", aspect: "4:5", longEdge: 1350, jpegQuality: 90 },
  { name: "Story 9:16", aspect: "9:16", longEdge: 1920, jpegQuality: 90 },
  { name: "Widescreen 16:9", aspect: "16:9", longEdge: 1920, jpegQuality: 90 },
  { name: "Photo 3:2", aspect: "3:2", longEdge: 3000, jpegQuality: 90 },
  { name: "Link card 1.91:1", aspect: "40:21", longEdge: 1200, jpegQuality: 90 },
];

function ratioOf(aspect: string): number | null {
  const m = /^(\d+):(\d+)$/.exec(aspect);
  return m && Number(m[1]) > 0 && Number(m[2]) > 0 ? Number(m[1]) / Number(m[2]) : null;
}

/** The largest crop of an aspect, centred on the image. Freeform (or unknown) is the whole image. */
export function fitCrop(aspect: string, source: Size): Crop {
  const ratio = ratioOf(aspect);
  if (ratio === null) return { x: 0, y: 0, width: source.width, height: source.height };
  let width = Math.min(source.width, source.height * ratio);
  let height = width / ratio;
  width = Math.round(width);
  height = Math.round(Math.min(height, source.height));
  return {
    x: Math.round((source.width - width) / 2),
    y: Math.round((source.height - height) / 2),
    width,
    height,
  };
}

/** Build a version: the largest crop of the preset's ratio, centred on the image. */
export function versionFromPreset(preset: Preset, source: Size, id: string, name: string): CropVersion {
  return {
    id,
    name,
    aspect: preset.aspect,
    crop: fitCrop(preset.aspect, source),
    export: { longEdge: preset.longEdge, jpegQuality: preset.jpegQuality },
  };
}

/** The preset's name, numbered "(2)", "(3)"... if a version already has it (case-insensitive). */
export function uniquePresetName(base: string, existing: string[]): string {
  const used = new Set(existing.map((n) => n.toLowerCase()));
  let candidate = base;
  for (let i = 2; used.has(candidate.toLowerCase()); i++) candidate = `${base} (${i})`;
  return candidate;
}
