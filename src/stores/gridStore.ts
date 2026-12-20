import { create } from 'zustand';
import { GridOptions } from '../lib/grid';

interface GridState extends GridOptions {
  toggle: (key: keyof GridOptions) => void;
}

export const useGridStore = create<GridState>((set) => ({
  thirds: false,
  golden: false,
  toggle: (key) => set((s) => ({ [key]: !s[key] }) as Partial<GridState>),
}));
