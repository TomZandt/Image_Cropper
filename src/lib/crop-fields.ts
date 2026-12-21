// Validation for typed crop values (X, Y, width, height in source pixels).
import type { Crop } from "../types.ts";
import type { Size } from "./crop.ts";
import type { FieldResult } from "./version-fields.ts";

export type CropText = { x: string; y: string; width: string; height: string };

const parse = (label: string, text: string): FieldResult<number> => {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return { ok: false, error: `${label} must be a whole number.` };
  return { ok: true, value: Number(trimmed) };
};

/** Turn typed values into a crop that sits inside the picture, or say what is wrong. */
export function validateCropFields(text: CropText, source: Size): FieldResult<Crop> {
  const fields = [
    ["X", text.x],
    ["Y", text.y],
    ["Width", text.width],
    ["Height", text.height],
  ] as const;
  const values: number[] = [];
  for (const [label, raw] of fields) {
    const r = parse(label, raw);
    if (!r.ok) return r;
    values.push(r.value);
  }
  const [x, y, width, height] = values;
  if (width < 1 || height < 1) return { ok: false, error: "Width and height must be at least 1." };
  if (x + width > source.width) return { ok: false, error: `X + width can be at most ${source.width}.` };
  if (y + height > source.height) return { ok: false, error: `Y + height can be at most ${source.height}.` };
  return { ok: true, value: { x, y, width, height } };
}
