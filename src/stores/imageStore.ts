import { create } from 'zustand';
import { SkippedEntry, ImageFile, ImageCropData, CropVersion, Crop, ExportSettings } from '../types';
import { immer } from 'zustand/middleware/immer';

interface ImageStore {
  images: ImageFile[];
  currentImageIndex: number | null;
  skippedEntries: SkippedEntry[];
  setSkippedEntries: (entries: SkippedEntry[]) => void;
  /** Bumped each time a folder is opened, so auto-save can tell "folder loaded" from "user edited". */
  folderGeneration: number;
  /** Messages to show the user: ignored sidecars, failed saves, empty folder. */
  notices: string[];
  addNotice: (message: string) => void;
  clearNotices: () => void;

  // Actions
  setImages: (images: ImageFile[]) => void;
  setCurrentImageIndex: (index: number) => void;
  updateImageCropData: (imagePath: string, newCropData: ImageCropData) => void;
  addCropVersion: (imagePath: string, version: CropVersion) => void;
  updateCropVersion: (imagePath: string, versionId: string, newCrop: Crop, newExport: ExportSettings) => void;
  updateVersionFields: (
    imagePath: string,
    versionId: string,
    fields: { name?: string; longEdge?: number; jpegQuality?: number }
  ) => void;
  setActiveVersion: (imagePath: string, versionId: string) => void;
  deleteCropVersion: (imagePath: string, versionId: string) => void;
  setActiveCrop: (imagePath: string, crop: Crop, aspect?: string) => void;
  setImageThumbnail: (imagePath: string, dataUrl: string, width: number, height: number) => void;
}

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
            version.crop = newCrop;
            version.export = newExport;
          }
        }
      }),

    updateVersionFields: (imagePath, versionId, fields) =>
      set((state) => {
        const image = state.images.find((img: ImageFile) => img.path === imagePath);
        const version = image?.data.versions.find((v: CropVersion) => v.id === versionId);
        if (!version) return;
        if (fields.name !== undefined) version.name = fields.name;
        if (fields.longEdge !== undefined) version.export.longEdge = fields.longEdge;
        if (fields.jpegQuality !== undefined) version.export.jpegQuality = fields.jpegQuality;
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
          image.data.versions = image.data.versions.filter((v: CropVersion) => v.id !== versionId);
          // If the deleted version was active, set the first remaining version as active, or null
          if (image.data.activeVersionId === versionId) {
            image.data.activeVersionId = image.data.versions.length > 0 ? image.data.versions[0].id : '';
          }
        }
      }),

    setActiveCrop: (imagePath, crop, aspect) =>
      set((state) => {
        const image = findImage(state.images, imagePath);
        const version = image && getActiveVersion(image.data);
        if (version) {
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
  }))
);
