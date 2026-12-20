// Version presets: a platform's aspect ratio, long edge and quality in one click.
// A preset produces a normal Crop version, editable like any other.
import type { CropVersion } from "../types.ts";
import type { Size } from "./crop.ts";

export interface Preset {
  name: string;
  /** "W:H", stored as the version's aspect. */
  aspect: string;
  longEdge: number;
  jpegQuality: number;
}

export const PRESETS: Preset[] = [
  { name: "Instagram 1:1", aspect: "1:1", longEdge: 1080, jpegQuality: 90 },
  { name: "YouTube 16:9", aspect: "16:9", longEdge: 1920, jpegQuality: 90 },
];

function ratioOf(aspect: string): number {
  const [w, h] = aspect.split(":").map(Number);
  return w / h;
}

/** Build a version: the largest crop of the preset's ratio, centred on the image. */
export function versionFromPreset(preset: Preset, source: Size, id: string, name: string): CropVersion {
  const ratio = ratioOf(preset.aspect);
  let width = Math.min(source.width, source.height * ratio);
  let height = width / ratio;
  width = Math.round(width);
  height = Math.round(Math.min(height, source.height));
  return {
    id,
    name,
    aspect: preset.aspect,
    crop: {
      x: Math.round((source.width - width) / 2),
      y: Math.round((source.height - height) / 2),
      width,
      height,
    },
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
