// Konva lines for the composition grid. Follows the crop rectangle live while it is dragged or resized.
import React, { useEffect, useState } from 'react';
import { Line } from 'react-konva';
import Konva from 'konva';
import { gridLines, Rect } from '../lib/grid';
import { useGridStore } from '../stores/gridStore';

interface Props {
  rectRef: React.RefObject<Konva.Rect | null>;
  cropRect: Rect;
}

const GridOverlay: React.FC<Props> = ({ rectRef, cropRect }) => {
  const { thirds, golden } = useGridStore();
  const [live, setLive] = useState<Rect | null>(null);

  // Any committed change to the rectangle supersedes the live one.
  useEffect(() => setLive(null), [cropRect.x, cropRect.y, cropRect.width, cropRect.height]);

  useEffect(() => {
    const node = rectRef.current;
    if (!node) return;
    const update = () =>
      setLive({
        x: node.x(),
        y: node.y(),
        width: node.width() * node.scaleX(),
        height: node.height() * node.scaleY(),
      });
    node.on('dragmove transform', update);
    return () => {
      node.off('dragmove transform', update);
    };
  }, [rectRef, cropRect.x, cropRect.y, cropRect.width, cropRect.height]);

  return (
    <>
      {gridLines(live ?? cropRect, { thirds, golden }).map((l, i) => (
        <Line
          key={i}
          points={[l.x1, l.y1, l.x2, l.y2]}
          stroke={i < (thirds ? 4 : 0) ? 'rgba(255,255,255,0.7)' : 'rgba(255,200,0,0.8)'}
          strokeWidth={1}
          listening={false}
        />
      ))}
    </>
  );
};

export default GridOverlay;
