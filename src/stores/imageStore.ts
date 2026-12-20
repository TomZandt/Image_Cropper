import { create } from 'zustand';
import { SkippedEntry, ImageFile, ImageCropData, CropVersion, Crop, ExportSettings } from '../types';
import { immer } from 'zustand/middleware/immer';

interface ImageStore {
  images: ImageFile[];
  currentImageIndex: number | null;
  skippedEntries: SkippedEntry[];
  setSkippedEntries: (entries: SkippedEntry[]) => void;

  // Actions
  setImages: (images: ImageFile[]) => void;
  setCurrentImageIndex: (index: number) => void;
  updateImageCropData: (imagePath: string, newCropData: ImageCropData) => void;
  addCropVersion: (imagePath: string, version: CropVersion) => void;
  updateCropVersion: (imagePath: string, versionId: string, newCrop: Crop, newExport: ExportSettings) => void;
  setActiveVersion: (imagePath: string, versionId: string) => void;
  deleteCropVersion: (imagePath: string, versionId: string) => void;
  setActiveCrop: (imagePath: string, crop: Crop) => void;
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

    setSkippedEntries: (entries) =>
      set((state) => {
        state.skippedEntries = entries;
      }),

    setImages: (images) =>
      set((state) => {
        state.images = images;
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

    setActiveCrop: (imagePath, crop) =>
      set((state) => {
        const image = findImage(state.images, imagePath);
        const version = image && getActiveVersion(image.data);
        if (version) version.crop = crop;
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
