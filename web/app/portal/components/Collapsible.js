'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * Animated collapsible wrapper.
 * Renders children always (so they can transition), but collapses to height 0
 * when `open` is false. Uses ref-measured scrollHeight so animation is smooth
 * for any content size — no magic max-height needed.
 */
export default function Collapsible({ open, children, duration = 240 }) {
  const innerRef = useRef(null);
  const [height, setHeight] = useState(open ? 'auto' : 0);

  useEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    if (open) {
      // animate from 0 → measured → auto
      const target = el.scrollHeight;
      setHeight(target);
      const t = setTimeout(() => setHeight('auto'), duration);
      return () => clearTimeout(t);
    } else {
      // animate from current (auto or number) → 0
      const target = el.scrollHeight;
      setHeight(target);
      // force reflow then animate to 0
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setHeight(0));
      });
    }
  }, [open, duration]);

  return (
    <div
      style={{
        height,
        overflow: 'hidden',
        opacity: open ? 1 : 0,
        transition: `height ${duration}ms ease, opacity ${Math.round(duration * 0.8)}ms ease`,
        pointerEvents: open ? 'auto' : 'none',
      }}
      aria-hidden={!open}
    >
      <div ref={innerRef}>{children}</div>
    </div>
  );
}
