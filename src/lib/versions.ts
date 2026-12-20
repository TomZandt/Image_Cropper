import type { ImageCropData } from '../types';

/** Crop data after deleting a version; with none left, `activeVersionId` is an explicit null. */
export function removeVersion(data: ImageCropData, versionId: string): ImageCropData {
  const versions = data.versions.filter((v) => v.id !== versionId);
  const activeStillThere = versions.some((v) => v.id === data.activeVersionId);
  return {
    versions,
    activeVersionId: activeStillThere ? data.activeVersionId : (versions[0]?.id ?? null),
  };
}
