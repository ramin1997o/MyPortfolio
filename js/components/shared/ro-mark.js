/*
 * The hand-written "Ro." signature mark shared by the header brand (brand.js)
 * and the CTA panel logo (cta.js). Path data, geometry and the "write" animation
 * are copied verbatim from the Framer code components.
 */

// Single-stroke "Ro" path (drawn with pathLength=1 so dash offset 1 -> 0 writes it).
export const MARK_PATH =
  'M6 31 C8 29.2 9.6 25 10.2 20 C10.8 15 10.8 12.4 10.6 10.4 C15.6 8.6 21.6 9.6 21.2 14.4 C20.8 18.4 15.8 20.2 11.4 19.8 C15 21.6 17.4 27 20.6 29.6 C22.4 31 24.6 30.6 25.6 28.6 C24.6 23.4 27.2 19.4 31 19.6 C34.6 19.8 36 23.4 35.2 26.4 C34.4 29.4 31.4 31.2 28.8 30.4 C26.4 29.6 26 26.4 27.6 24 C29.6 21 33.6 21.4 38.6 19.8';
// Slight italic slant applied to the stroke.
export const MARK_TRANSFORM = 'translate(2.2 0) skewX(-6)';
// The gradient "." dot.
export const MARK_DOT = { cx: 41.6, cy: 30.2, r: 2.2 };
// viewBox of the mark.
export const MARK_BOX = { x: 3, y: 8, w: 41.5, h: 24.5 };

export const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Returns `write(duration)`: draws the stroke over `duration` ms, then pops the dot
 * in (520ms, starting at 92% of the stroke). Ignored while a write is running or
 * when WAAPI is unavailable. Returns the running animations (for cancellation).
 */
export function createWriter(path, dot) {
  let busy = false;
  const running = [];
  const write = (duration) => {
    if (!path || !dot || busy || !path.animate) return;
    busy = true;
    running.length = 0;
    running.push(
      path.animate(
        [{ strokeDashoffset: 1, easing: 'cubic-bezier(0.45, 0.05, 0.35, 1)' }, { strokeDashoffset: 0 }],
        { duration, fill: 'both' }
      )
    );
    const pop = dot.animate(
      [
        { transform: 'translateY(-5px) scale(0)', opacity: 0 },
        { transform: 'translateY(0.6px) scale(1.25)', opacity: 1, offset: 0.6 },
        { transform: 'translateY(0) scale(1)', opacity: 1 },
      ],
      { duration: 520, delay: duration * 0.92, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)', fill: 'both' }
    );
    running.push(pop);
    pop.onfinish = () => {
      busy = false;
    };
  };
  write.cancel = () => {
    for (const a of running) a.cancel();
    running.length = 0;
    busy = false;
  };
  return write;
}
