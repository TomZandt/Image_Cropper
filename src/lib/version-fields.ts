// Validation for the version panel's editable fields. Version names become
// folder names on export, so they follow the safe-name rules in CONTRIBUTING.md.

export type FieldResult<T> = { ok: true; value: T } | { ok: false; error: string };

const MAX_NAME_LENGTH = 64;
const MAX_LONG_EDGE = 16384;
// A colon is allowed (preset names like "Instagram 1:1"): export swaps it for "_".
const FORBIDDEN_CHARS = /[*?"<>|/\\\u0000-\u001f]/;
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i;

export function validateName(input: string, otherNames: string[]): FieldResult<string> {
  const name = input.trim();
  if (name === "") return { ok: false, error: "Name can't be empty." };
  if (name.length > MAX_NAME_LENGTH) {
    return { ok: false, error: `Name can be at most ${MAX_NAME_LENGTH} characters.` };
  }
  if (FORBIDDEN_CHARS.test(name)) {
    return { ok: false, error: 'Name can\'t contain * ? " < > | / \\' };
  }
  if (name === "." || name === ".." || name.endsWith(".") || WINDOWS_RESERVED.test(name)) {
    return { ok: false, error: "That name can't be used as a folder name." };
  }
  const lower = name.toLowerCase();
  if (otherNames.some((n) => n.toLowerCase() === lower)) {
    return { ok: false, error: "Another version already has that name." };
  }
  return { ok: true, value: name };
}

function wholeNumber(input: string, min: number, max: number, label: string): FieldResult<number> {
  const text = input.trim();
  if (!/^\d+$/.test(text)) return { ok: false, error: `${label} must be a whole number.` };
  const value = Number(text);
  if (value < min || value > max) {
    return { ok: false, error: `${label} must be between ${min} and ${max}.` };
  }
  return { ok: true, value };
}

export function validateJpegQuality(input: string): FieldResult<number> {
  return wholeNumber(input, 1, 100, "JPEG quality");
}

export function validateLongEdge(input: string): FieldResult<number> {
  return wholeNumber(input, 1, MAX_LONG_EDGE, "Long edge");
}

export type ExportFormat = "jpeg" | "png";

/** `"same"` means "keep the source image's format" and maps to `undefined`. */
export function validateFormat(input: string): FieldResult<ExportFormat | undefined> {
  if (input === "same") return { ok: true, value: undefined };
  if (input === "png" || input === "jpeg") return { ok: true, value: input };
  return { ok: false, error: "Format must be PNG, JPEG or same as source." };
}
