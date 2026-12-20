import { create } from 'zustand';
import { GuideKind, nextGuide, SPIRAL_FLIPS } from '../lib/grid';

interface GuideState {
  /** One composition guide at a time, like Lightroom: more at once is just clutter. */
  guide: GuideKind;
  /** Which of the four ways the golden spiral faces. */
  spiralFlip: number;
  setGuide: (guide: GuideKind) => void;
  cycleGuide: () => void;
  flipSpiral: () => void;
}

export const useGridStore = create<GuideState>((set) => ({
  guide: 'off',
  spiralFlip: 0,
  setGuide: (guide) => set({ guide }),
  cycleGuide: () => set((s) => ({ guide: nextGuide(s.guide) })),
  flipSpiral: () => set((s) => ({ spiralFlip: (s.spiralFlip + 1) % SPIRAL_FLIPS })),
}));
