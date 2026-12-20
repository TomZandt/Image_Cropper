import { create } from 'zustand';
import { addRecent, loadRecent, removeRecent, saveRecent } from '../lib/recent';

interface RecentState {
  /** Folders opened before, newest first. Kept between runs. */
  folders: string[];
  remember: (path: string) => void;
  forget: (path: string) => void;
}

export const useRecentStore = create<RecentState>((set) => ({
  folders: loadRecent(),
  remember: (path) =>
    set((s) => {
      const folders = addRecent(s.folders, path);
      saveRecent(folders);
      return { folders };
    }),
  forget: (path) =>
    set((s) => {
      const folders = removeRecent(s.folders, path);
      saveRecent(folders);
      return { folders };
    }),
}));
