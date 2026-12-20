// Remembering where the user was: recent folders and the last export folder.
export const MAX_RECENT = 5;

/** `path` moved to the front of `list` (no duplicates, newest first), capped at MAX_RECENT. */
export function addRecent(list: string[], path: string): string[] {
  return [path, ...list.filter((p) => p !== path)].slice(0, MAX_RECENT);
}

export function removeRecent(list: string[], path: string): string[] {
  return list.filter((p) => p !== path);
}

/** The folder that holds `path`, for either kind of separator. Null at a root. */
export function parentDir(path: string): string | null {
  const trimmed = path.replace(/[\\/]+$/, "");
  const cut = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
  if (cut < 0) return null;
  const parent = trimmed.slice(0, cut);
  if (parent === "") return trimmed.startsWith("/") ? "/" : null;
  if (/^\\\\[^\\]*$/.test(parent)) return null; // a network share root has no parent folder to open
  return /^[A-Za-z]:$/.test(parent) ? `${parent}\\` : parent;
}

/** The last part of a folder path, for showing in a list. */
export function folderLabel(path: string): string {
  const trimmed = path.replace(/[\\/]+$/, "");
  return trimmed.slice(Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\")) + 1) || path;
}

const RECENT_KEY = "recentFolders";
const EXPORT_KEY = "lastExportFolder";

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // storage can be unavailable; remembering is a nicety, never a requirement
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* see read() */
  }
}

export function loadRecent(): string[] {
  try {
    const parsed: unknown = JSON.parse(read(RECENT_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((p): p is string => typeof p === "string").slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

export function saveRecent(list: string[]): void {
  write(RECENT_KEY, JSON.stringify(list));
}

export function loadLastExportFolder(): string | null {
  return read(EXPORT_KEY);
}

export function saveLastExportFolder(path: string): void {
  write(EXPORT_KEY, path);
}

export type ExportLayout = "folders" | "together";
export type ExportScope = "image" | "all";

/** One image: a single folder reads best. A whole folder of images: a folder per version, so each size is a ready set. */
export function defaultLayout(scope: ExportScope): ExportLayout {
  return scope === "image" ? "together" : "folders";
}

export function loadExportLayout(scope: ExportScope): ExportLayout {
  const saved = read(`exportLayout:${scope}`);
  return saved === "folders" || saved === "together" ? saved : defaultLayout(scope);
}

export function saveExportLayout(scope: ExportScope, layout: ExportLayout): void {
  write(`exportLayout:${scope}`, layout);
}
