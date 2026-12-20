// Tracks a Konva rectangle while it is dragged or resized, so overlays that follow it (the grid, the shade)
// stay glued to it between commits.
import { useEffect, useState } from 'react';
import Konva from 'konva';
import type { Rect } from './grid';

export function useLiveRect(rectRef: React.RefObject<Konva.Rect | null>, committed: Rect): Rect {
  const [live, setLive] = useState<Rect | null>(null);

  // Any committed change to the rectangle supersedes the live one.
  useEffect(() => setLive(null), [committed.x, committed.y, committed.width, committed.height]);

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
  }, [rectRef, committed.x, committed.y, committed.width, committed.height]);

  return live ?? committed;
}
