// Konva drawing of the chosen composition guide. Follows the crop rectangle live while it is dragged
// or resized. The guides are paper-coloured hairlines: the accent never goes over the picture.
import React from 'react';
import { Line, Rect as KonvaRect } from 'react-konva';
import Konva from 'konva';
import { guideLines, safeRect, spiralPoints, Rect } from '../lib/grid';
import { useGridStore } from '../stores/gridStore';
import { useLiveRect } from '../lib/useLiveRect';

interface Props {
  rectRef: React.RefObject<Konva.Rect | null>;
  cropRect: Rect;
}

// Each guide is drawn twice, a dark line under a pale one, so it shows on both light and dark pictures.
const PALE = 'rgba(237,237,230,0.85)';
const DARK = 'rgba(0,0,0,0.5)';
const common = { strokeScaleEnabled: false, listening: false } as const;

const GridOverlay: React.FC<Props> = ({ rectRef, cropRect }) => {
  const { guide, spiralFlip } = useGridStore();
  const live = useLiveRect(rectRef, cropRect);

  if (guide === 'off') return null;

  if (guide === 'spiral') {
    const points = spiralPoints(live, spiralFlip);
    return (
      <>
        <Line points={points} stroke={DARK} strokeWidth={3} lineJoin="round" {...common} />
        <Line points={points} stroke={PALE} strokeWidth={1.25} lineJoin="round" {...common} />
      </>
    );
  }

  if (guide === 'safe') {
    const r = safeRect(live);
    return (
      <>
        <KonvaRect {...r} stroke={DARK} strokeWidth={3} {...common} />
        <KonvaRect {...r} stroke={PALE} dash={[6, 4]} strokeWidth={1} {...common} />
      </>
    );
  }

  return (
    <>
      {guideLines(live, guide).map((l, i) => (
        <React.Fragment key={i}>
          <Line points={[l.x1, l.y1, l.x2, l.y2]} stroke={DARK} strokeWidth={3} {...common} />
          <Line points={[l.x1, l.y1, l.x2, l.y2]} stroke={PALE} strokeWidth={1} {...common} />
        </React.Fragment>
      ))}
    </>
  );
};

export default GridOverlay;
