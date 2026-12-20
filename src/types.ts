export interface Crop {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ExportSettings {
  longEdge: number;
  jpegQuality: number;
  /** Output format; absent means the same as the source image. */
  format?: 'jpeg' | 'png';
}

export interface CropVersion {
  id: string;
  name: string;
  aspect: string;
  crop: Crop;
  export: ExportSettings;
}

export interface ImageCropData {
  versions: CropVersion[];
  /** The version being edited, or null when there are no versions. */
  activeVersionId: string | null;
}

export interface ImageFile {
  path: string;
  name: string;
  data: ImageCropData;
  /** Small image for the thumbnail rail. */
  thumbnail?: string;
  /** Larger image shown on the stage, so the crop is judged on a sharp picture. */
  preview?: string;
  originalWidth?: number;
  originalHeight?: number;
}

/** Result of the thumbnail call: the preview plus the original size in source pixels. */
export interface ThumbnailResult {
  dataUrl: string;
  originalWidth: number;
  originalHeight: number;
}

export interface SkippedEntry {
  name: string;
  reason: string;
}

export interface ScanResult {
  images: { path: string; name: string; data: ImageCropData; warning: string | null }[];
  skipped: SkippedEntry[];
}

export interface VersionResult {
  versionId: string;
  versionName: string;
  folder: string;
  /** Full path of the file written; empty when nothing was written. */
  path: string;
  ok: boolean;
  error: string | null;
}

export interface ImageResult {
  path: string;
  results: VersionResult[];
}
