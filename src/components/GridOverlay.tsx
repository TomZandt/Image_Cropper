// Konva lines for the composition grid. Follows the crop rectangle live while it is dragged or resized.
// The lines are paper-coloured hairlines: the accent never goes over the picture.
import React from 'react';
import { Line } from 'react-konva';
import Konva from 'konva';
import { gridLines, Rect } from '../lib/grid';
import { useGridStore } from '../stores/gridStore';
import { useLiveRect } from '../lib/useLiveRect';

interface Props {
  rectRef: React.RefObject<Konva.Rect | null>;
  cropRect: Rect;
}

const GridOverlay: React.FC<Props> = ({ rectRef, cropRect }) => {
  const { thirds, golden } = useGridStore();
  const live = useLiveRect(rectRef, cropRect);
  const thirdsCount = thirds ? 4 : 0;

  return (
    <>
      {gridLines(live, { thirds, golden }).map((l, i) => (
        <Line
          key={i}
          points={[l.x1, l.y1, l.x2, l.y2]}
          stroke={i < thirdsCount ? 'rgba(237,237,230,0.55)' : 'rgba(237,237,230,0.8)'}
          // Thirds are solid; golden-ratio lines are dashed so the two can be told apart.
          dash={i < thirdsCount ? undefined : [6, 4]}
          strokeWidth={1}
          strokeScaleEnabled={false}
          listening={false}
        />
      ))}
    </>
  );
};

export default GridOverlay;
