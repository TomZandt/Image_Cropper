import React from 'react';
import { useGridStore } from '../stores/gridStore';
import { Chip } from './ui/chip';

const GridToggles: React.FC = () => {
  const { thirds, golden, toggle } = useGridStore();
  return (
    <div className="flex items-center gap-1" role="group" aria-label="Grid overlays">
      <Chip on={thirds} onClick={() => toggle('thirds')}>
        Thirds
      </Chip>
      <Chip on={golden} onClick={() => toggle('golden')}>
        Golden ratio
      </Chip>
    </div>
  );
};

export default GridToggles;
