import { removeVersion } from '../lib/versions';
import { create } from 'zustand';
import { SkippedEntry, ImageFile, ImageCropData, CropVersion, Crop, ExportSettings } from '../types';
import { immer } from 'zustand/middleware/immer';
import { current } from 'immer';
import { emptyHistory, record, undo, redo, History } from '../lib/history';

interface ImageStore {
  images: ImageFile[];
  currentImageIndex: number | null;
  skippedEntries: SkippedEntry[];
  setSkippedEntries: (entries: SkippedEntry[]) => void;
  /** Bumped each time a folder is opened, so auto-save can tell "folder loaded" from "user edited". */
  folderGeneration: number;
  /** Messages to show the user: ignored sidecars, failed saves, empty folder. */
  notices: string[];
  /** Neutral, non-error message about the opened folder (e.g. it has no images); kept until the next folder open. */
  folderMessage: string | null;
  setFolderMessage: (message: string | null) => void;
  addNotice: (message: string) => void;
  clearNotices: () => void;

  /** The long job running now, so a drop or a shortcut cannot start another mid-way. */
  busy: 'open' | 'export' | null;
  setBusy: (busy: 'open' | 'export' | null) => void;
  /** How many images an export of many has finished, or null when none is running. */
  exportProgress: { done: number; total: number } | null;
  setExportProgress: (progress: { done: number; total: number } | null) => void;
  /** Whether the latest edits have reached the disk. */
  saveState: 'idle' | 'pending' | 'saved' | 'error';
  setSaveState: (state: 'idle' | 'pending' | 'saved' | 'error') => void;
  /** Undo and redo lists per image path. Cleared when a folder is opened. */
  history: Record<string, History<ImageCropData>>;
  undo: (imagePath: string) => void;
  redo: (imagePath: string) => void;

  // Actions
  setImages: (images: ImageFile[]) => void;
  setCurrentImageIndex: (index: number) => void;
  updateImageCropData: (imagePath: string, newCropData: ImageCropData) => void;
  addCropVersion: (imagePath: string, version: CropVersion) => void;
  updateCropVersion: (imagePath: string, versionId: string, newCrop: Crop, newExport: ExportSettings) => void;
  updateVersionFields: (
    imagePath: string,
    versionId: string,
    fields: { name?: string; longEdge?: number; jpegQuality?: number; format?: 'jpeg' | 'png' | null }
  ) => void;
  setActiveVersion: (imagePath: string, versionId: string) => void;
  deleteCropVersion: (imagePath: string, versionId: string) => void;
  setActiveCrop: (imagePath: string, crop: Crop, aspect?: string) => void;
  setImageThumbnail: (imagePath: string, dataUrl: string, width: number, height: number) => void;
  setImagePreview: (imagePath: string, dataUrl: string, width: number, height: number) => void;
}

/** Remember an image's crop data before an edit, so the edit can be undone. */
const remember = (state: ImageStore, image: ImageFile) => {
  state.history[image.path] = record(state.history[image.path] ?? emptyHistory(), current(image.data));
};

const findImage = (images: ImageFile[], path: string) => images.find((img) => img.path === path);

/** The version currently selected for an image, if any. */
export const getActiveVersion = (data: ImageCropData) =>
  data.versions.find((v: CropVersion) => v.id === data.activeVersionId);

export const useImageStore = create<ImageStore>()(
  immer((set) => ({
    images: [],
    currentImageIndex: null,
    skippedEntries: [],
    folderGeneration: 0,
    notices: [],
    folderMessage: null,
    history: {},
    busy: null,
    setBusy: (busy) =>
      set((state) => {
        state.busy = busy;
      }),
    exportProgress: null,
    setExportProgress: (progress) =>
      set((state) => {
        state.exportProgress = progress;
      }),
    saveState: 'idle',
    setSaveState: (saveState) =>
      set((state) => {
        state.saveState = saveState;
      }),

    undo: (imagePath) =>
      set((state) => {
        const image = findImage(state.images, imagePath);
        const step = image && undo(state.history[imagePath] ?? emptyHistory(), current(image.data));
        if (image && step) {
          image.data = step.value;
          state.history[imagePath] = step.history;
        }
      }),

    redo: (imagePath) =>
      set((state) => {
        const image = findImage(state.images, imagePath);
        const step = image && redo(state.history[imagePath] ?? emptyHistory(), current(image.data));
        if (image && step) {
          image.data = step.value;
          state.history[imagePath] = step.history;
        }
      }),

    setFolderMessage: (message) =>
      set((state) => {
        state.folderMessage = message;
      }),

    addNotice: (message) =>
      set((state) => {
        if (!state.notices.includes(message)) state.notices.push(message);
      }),

    clearNotices: () =>
      set((state) => {
        state.notices = [];
      }),

    setSkippedEntries: (entries) =>
      set((state) => {
        state.skippedEntries = entries;
      }),

    setImages: (images) =>
      set((state) => {
        state.images = images;
        state.folderGeneration += 1;
        state.history = {};
        state.currentImageIndex = images.length > 0 ? 0 : null;
      }),

    setCurrentImageIndex: (index) =>
      set((state) => {
        if (index >= 0 && index < state.images.length) {
          state.currentImageIndex = index;
        }
      }),

    updateImageCropData: (imagePath, newCropData) =>
      set((state) => {
        const image = findImage(state.images, imagePath);
        if (image) {
          image.data = newCropData;
        }
      }),

    addCropVersion: (imagePath, version) =>
      set((state) => {
        const image = findImage(state.images, imagePath);
        if (image) {
          remember(state, image);
          image.data.versions.push(version);
          image.data.activeVersionId = version.id; // Set new version as active
        }
      }),

    updateCropVersion: (imagePath, versionId, newCrop, newExport) =>
      set((state) => {
        const image = findImage(state.images, imagePath);
        if (image) {
          const version = image.data.versions.find((v: CropVersion) => v.id === versionId);
          if (version) {
            remember(state, image);
            version.crop = newCrop;
            version.export = newExport;
          }
        }
      }),

    updateVersionFields: (imagePath, versionId, fields) =>
      set((state) => {
        const image = state.images.find((img: ImageFile) => img.path === imagePath);
        const version = image?.data.versions.find((v: CropVersion) => v.id === versionId);
        if (!image || !version) return;
        const e = version.export;
        const unchanged =
          (fields.name === undefined || fields.name === version.name) &&
          (fields.longEdge === undefined || fields.longEdge === e.longEdge) &&
          (fields.jpegQuality === undefined || fields.jpegQuality === e.jpegQuality) &&
          (fields.format === undefined || (fields.format ?? undefined) === e.format);
        if (unchanged) return; // tabbing through a field must not add an undo step or rewrite the file
        remember(state, image);
        if (fields.name !== undefined) version.name = fields.name;
        if (fields.longEdge !== undefined) version.export.longEdge = fields.longEdge;
        if (fields.jpegQuality !== undefined) version.export.jpegQuality = fields.jpegQuality;
        if (fields.format === null) delete version.export.format; // null = same as source
        else if (fields.format !== undefined) version.export.format = fields.format;
      }),

    setActiveVersion: (imagePath, versionId) =>
      set((state) => {
        const image = findImage(state.images, imagePath);
        if (image) {
          image.data.activeVersionId = versionId;
        }
      }),

    deleteCropVersion: (imagePath, versionId) =>
      set((state) => {
        const image = findImage(state.images, imagePath);
        if (image) {
          remember(state, image);
          image.data = removeVersion(image.data, versionId);
        }
      }),

    setActiveCrop: (imagePath, crop, aspect) =>
      set((state) => {
        const image = findImage(state.images, imagePath);
        const version = image && getActiveVersion(image.data);
        if (image && version) {
          const c = version.crop;
          const same = c.x === crop.x && c.y === crop.y && c.width === crop.width && c.height === crop.height;
          if (same && (aspect === undefined || aspect === version.aspect)) return; // nothing changed
          remember(state, image);
          version.crop = crop;
          if (aspect !== undefined) version.aspect = aspect;
        }
      }),

    setImageThumbnail: (imagePath, dataUrl, width, height) =>
      set((state) => {
        const image = findImage(state.images, imagePath);
        if (image) {
          image.thumbnail = dataUrl;
          image.originalWidth = width;
          image.originalHeight = height;
        }
      }),
    setImagePreview: (imagePath, dataUrl, width, height) =>
      set((state) => {
        const image = findImage(state.images, imagePath);
        if (image) {
          image.preview = dataUrl;
          image.originalWidth = width;
          image.originalHeight = height;
        }
      }),
  }))
);
