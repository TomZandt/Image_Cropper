import React, { useEffect } from 'react';
import { useGridStore } from '../stores/gridStore';
import { GUIDES, GuideKind } from '../lib/grid';
import { keyToGuideCycle } from '../lib/navigation';
import { Chip } from './ui/chip';

// Which composition guide to draw over the crop. G steps through them, as O does in Lightroom.
const GuidePicker: React.FC = () => {
  const { guide, setGuide, cycleGuide, flipSpiral } = useGridStore();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (keyToGuideCycle(e as unknown as Parameters<typeof keyToGuideCycle>[0])) {
        e.preventDefault();
        cycleGuide();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cycleGuide]);

  return (
    <div className="flex items-center gap-1.5">
      <label className="flex items-center gap-1.5 text-xs text-smoke">
        Guides
        <select
          className="h-6 cursor-pointer border-b-2 border-transparent bg-raised px-2 text-xs text-paper/80 outline-none transition-colors hover:bg-[#2c2c2c] hover:text-white focus:border-lime"
          value={guide}
          onChange={(e) => setGuide(e.target.value as GuideKind)}
          title="Composition guide over the crop (G cycles)"
        >
          {GUIDES.map((g) => (
            <option key={g.kind} value={g.kind}>
              {g.label}
            </option>
          ))}
        </select>
      </label>
      {guide === 'spiral' && (
        <Chip onClick={flipSpiral} title="Turn the spiral to face another corner">
          Flip
        </Chip>
      )}
    </div>
  );
};

export default GuidePicker;
