import type { ImageCropData } from '../types';

export interface AutosaverOptions {
  delayMs: number;
  save: (path: string, data: ImageCropData) => Promise<void>;
  onError: (path: string, error: unknown) => void;
  /** Called each time every scheduled save has finished without error. */
  onIdle?: () => void;
}

/** Debounced per-image saver: the latest data for each image is written after `delayMs` of quiet. */
export function createAutosaver({ delayMs, save, onError, onIdle }: AutosaverOptions) {
  const pending = new Map<string, { data: ImageCropData; timer: ReturnType<typeof setTimeout> }>();

  let inFlight = 0;
  let failed = false;

  const run = async (path: string, data: ImageCropData) => {
    inFlight++;
    try {
      await save(path, data);
    } catch (e) {
      failed = true;
      onError(path, e);
    } finally {
      inFlight--;
      if (pending.size === 0 && inFlight === 0) {
        if (!failed) onIdle?.();
        failed = false;
      }
    }
  };

  return {
    schedule(path: string, data: ImageCropData) {
      const existing = pending.get(path);
      if (existing) clearTimeout(existing.timer);
      const timer = setTimeout(() => {
        pending.delete(path);
        void run(path, data);
      }, delayMs);
      pending.set(path, { data, timer });
    },
    /** Save everything still waiting, now. */
    async flush() {
      const items = [...pending.entries()];
      pending.clear();
      for (const [, { timer }] of items) clearTimeout(timer);
      await Promise.all(items.map(([path, { data }]) => run(path, data)));
    },
  };
}

/** An image with no saved versions starts with one full-image "Original" version. */
export function withDefaultVersion(data: ImageCropData, newId: () => string): ImageCropData {
  if (data.versions.length > 0) return data;
  const id = newId();
  return {
    versions: [
      {
        id,
        name: 'Original',
        aspect: 'Freeform',
        crop: { x: 0, y: 0, width: 0, height: 0 }, // filled with the full image once its size is known
        export: { longEdge: 1080, jpegQuality: 90 },
      },
    ],
    activeVersionId: id,
  };
}
