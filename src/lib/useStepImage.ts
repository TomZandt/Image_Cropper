// Move to the previous or next image, wrapping at both ends.
import { useCallback } from 'react';
import { useImageStore } from '../stores/imageStore';
import { stepIndex } from './navigation';

export function useStepImage() {
  const { currentImageIndex, images, setCurrentImageIndex } = useImageStore();
  return useCallback(
    (delta: 1 | -1) => {
      const next = stepIndex(currentImageIndex, images.length, delta);
      if (next !== null) setCurrentImageIndex(next);
    },
    [currentImageIndex, images.length, setCurrentImageIndex],
  );
}
