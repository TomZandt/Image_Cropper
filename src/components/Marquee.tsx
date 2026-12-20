import React, { useEffect, useRef, useState } from 'react';

const SPEED = 55; // pixels per second
const PAUSE_MS = 450; // a beat at each end so the start and end can be read

interface MarqueeProps {
  text: string;
  /** Characters of the end of the name kept visible while it is clipped, so similar names stay apart. */
  tail?: number;
  className?: string;
}

/**
 * One line of text that shows an ellipsis when it does not fit and slides along to be read in full
 * while its row (the nearest `data-marquee-host`, else the text itself) is hovered or focused.
 * It stays still for people who ask for reduced motion; the full text is in the tooltip.
 */
const Marquee: React.FC<MarqueeProps> = ({ text, tail = 0, className = '' }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const host = el.closest<HTMLElement>('[data-marquee-host]') ?? el;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const start = () => !reduced.matches && setPlaying(true);
    const stop = () => setPlaying(false);
    host.addEventListener('pointerenter', start);
    host.addEventListener('focusin', start);
    host.addEventListener('pointerleave', stop);
    host.addEventListener('focusout', stop);
    return () => {
      host.removeEventListener('pointerenter', start);
      host.removeEventListener('focusin', start);
      host.removeEventListener('pointerleave', stop);
      host.removeEventListener('focusout', stop);
    };
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || !playing) return;
    const max = el.scrollWidth - el.clientWidth;
    if (max <= 0) return; // it fits, nothing to read
    let frame = 0;
    const began = performance.now();
    const travel = (max / SPEED) * 1000;
    const tick = (now: number) => {
      const t = now - began - PAUSE_MS;
      const progress = Math.min(Math.max(t / travel, 0), 1);
      el.scrollLeft = progress * max;
      if (t < travel + PAUSE_MS) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      el.scrollLeft = 0;
    };
  }, [playing, text]);

  const split = tail > 0 && text.length > tail && !playing;
  return (
    <span ref={ref} className={`flex min-w-0 overflow-hidden whitespace-nowrap ${className}`} title={text}>
      {/* Read out whole, however the visible text is split or clipped. */}
      <span className="sr-only">{text}</span>
      {split ? (
        <>
          <span className="truncate" aria-hidden="true">{text.slice(0, -tail)}</span>
          <span className="shrink-0" aria-hidden="true">{text.slice(-tail)}</span>
        </>
      ) : (
        <span className={playing ? 'shrink-0' : 'truncate'} aria-hidden="true">{text}</span>
      )}
    </span>
  );
};

export default Marquee;
