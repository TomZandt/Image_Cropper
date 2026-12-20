import React from 'react';
import { useGridStore } from '../stores/gridStore';

const GridToggles: React.FC = () => {
  const { thirds, golden, toggle } = useGridStore();
  return (
    <div className="absolute top-2 left-2 z-10 flex gap-3 rounded bg-black/60 px-2 py-1 text-xs text-white">
      <label className="flex items-center gap-1">
        <input type="checkbox" checked={thirds} onChange={() => toggle('thirds')} /> Rule of thirds
      </label>
      <label className="flex items-center gap-1">
        <input type="checkbox" checked={golden} onChange={() => toggle('golden')} /> Golden ratio
      </label>
    </div>
  );
};

export default GridToggles;
