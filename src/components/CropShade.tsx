// Dims everything outside the crop rectangle so the framed area reads clearly.
import React from 'react';
import { Shape } from 'react-konva';
import Konva from 'konva';
import type { Rect } from '../lib/grid';
import { useLiveRect } from '../lib/useLiveRect';

interface Props {
  rectRef: React.RefObject<Konva.Rect | null>;
  cropRect: Rect;
  view: { width: number; height: number };
}

const CropShade: React.FC<Props> = ({ rectRef, cropRect, view }) => {
  const live = useLiveRect(rectRef, cropRect);
  return (
    <Shape
      listening={false}
      sceneFunc={(ctx, shape) => {
        ctx.beginPath();
        ctx.rect(0, 0, view.width, view.height);
        ctx.rect(live.x, live.y, live.width, live.height);
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fill('evenodd');
        ctx.fillStrokeShape(shape);
      }}
    />
  );
};

export default CropShade;
