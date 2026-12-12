/*
 * Cursor — custom neon cursor: a dot that tracks the pointer exactly, a glass
 * ring that follows with spring physics (stretching along its velocity), a
 * link-hover glow/scale, a text-caret over editable fields, and a click wave.
 * Hides the native cursor. Only active on devices with (hover: hover) and
 * (pointer: fine); mounts/unmounts live when that media query changes.
 * Ported from the Framer code component `je` (vanilla JS, no dependencies).
 *
 * Like the original (a React portal), the cursor elements are appended to
 * document.body with position:fixed; `root` is left empty.
 */

const DEFAULTS = {
  dotSize: 8,
  ringSize: 38,
  hoverScale: 1.8,
  follow: 1,
  stretch: 1,
  glass: true,
  clickWave: true,
  hideNative: true,
  neonA: 'rgb(47, 123, 255)',
  neonB: 'rgb(155, 92, 255)',
};

const LINK_SELECTOR =
  'a, button, [role="button"], [role="link"], summary, label, select, input[type="submit"], input[type="button"], input[type="checkbox"], input[type="radio"], [data-highlight="true"], [data-cursor="link"]';
const TEXT_SELECTOR =
  'input:not([type="submit"]):not([type="button"]):not([type="checkbox"]):not([type="radio"]):not([type="range"]), textarea, [contenteditable="true"], [data-cursor="text"]';

let instanceCounter = 0;

function el(tag, style = {}, attrs = {}) {
  const node = document.createElement(tag);
  Object.assign(node.style, style);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

export function mountCursor(root, props = {}) {
  const {
    dotSize, ringSize, hoverScale, follow, stretch, glass, clickWave,
    hideNative, neonA, neonB,
  } = { ...DEFAULTS, ...props };

  const prefix = `nc-cursor-${++instanceCounter}`;
  const hoverQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
  let teardownActive = null;

  // Builds the DOM and starts the animation loop. Returns a teardown fn.
  const activate = () => {
    const fixedBase = {
      position: 'fixed',
      left: '0',
      top: '0',
      pointerEvents: 'none',
      zIndex: '2147483600',
      willChange: 'transform, opacity',
      opacity: '0',
    };

    const styleTag = document.createElement('style');
    styleTag.id = `${prefix}-style`;
    styleTag.textContent = `
      ${hideNative ? '@media (hover: hover) and (pointer: fine) { html, body, body * { cursor: none !important; } }' : ''}
      @keyframes ${prefix}-wave {
        from { transform: translate(-50%, -50%) scale(0.3); opacity: 0.9; }
        to { transform: translate(-50%, -50%) scale(2.6); opacity: 0; }
      }
      .${prefix}-wave {
        position: fixed;
        width: ${ringSize}px;
        height: ${ringSize}px;
        border-radius: 50%;
        pointer-events: none;
        z-index: 2147483599;
        border: 1.5px solid ${neonB};
        box-shadow: 0 0 14px color-mix(in srgb, ${neonA} 70%, transparent), inset 0 0 10px color-mix(in srgb, ${neonB} 50%, transparent);
        animation: ${prefix}-wave 0.65s cubic-bezier(0.22, 1, 0.36, 1) forwards;
      }
    `;

    const waveLayer = el('div', {}, { 'aria-hidden': 'true' });

    // Ring: glass backdrop + hover glow + gradient border.
    const ring = el('div', { ...fixedBase, width: `${ringSize}px`, height: `${ringSize}px` }, { 'aria-hidden': 'true' });
    const ringGlass = el('div', {
      position: 'absolute',
      inset: '0',
      borderRadius: '50%',
      background: 'rgba(255,255,255,0.04)',
    });
    // Perf: the original used backdrop-filter: blur(2px) here. On a layer that moves
    // every frame that forces the GPU to re-blur whatever is under the cursor on every
    // frame; a 2px blur is barely visible, so a slightly stronger tint stands in for it.
    if (glass) ringGlass.style.background = 'rgba(255,255,255,0.06)';
    const ringHoverFill = el('div', {
      position: 'absolute',
      inset: '0',
      borderRadius: '50%',
      background: `radial-gradient(circle at 35% 30%, color-mix(in srgb, ${neonA} 35%, transparent), color-mix(in srgb, ${neonB} 30%, transparent) 70%)`,
      boxShadow: `0 0 18px color-mix(in srgb, ${neonB} 55%, transparent), inset 0 0 12px color-mix(in srgb, ${neonA} 45%, transparent)`,
      opacity: '0',
    });
    const ringBorder = el('div', {
      position: 'absolute',
      inset: '0',
      borderRadius: '50%',
      padding: '1.5px',
      background: `linear-gradient(135deg, ${neonA}, #ffffff 50%, ${neonB})`,
    });
    ringBorder.style.setProperty('-webkit-mask', 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)');
    ringBorder.style.setProperty('-webkit-mask-composite', 'xor');
    ringBorder.style.setProperty('mask-composite', 'exclude');
    ring.append(ringGlass, ringHoverFill, ringBorder);

    // Text caret (shown over editable fields).
    const caret = el('div', {
      ...fixedBase,
      width: '2.5px',
      height: '26px',
      borderRadius: '2px',
      background: `linear-gradient(180deg, ${neonA}, ${neonB})`,
      boxShadow: `0 0 10px ${neonB}`,
    }, { 'aria-hidden': 'true' });

    // Dot.
    const dot = el('div', { ...fixedBase, width: `${dotSize}px`, height: `${dotSize}px` }, { 'aria-hidden': 'true' });
    dot.appendChild(el('div', {
      width: '100%',
      height: '100%',
      borderRadius: '50%',
      background: `radial-gradient(circle at 35% 35%, #fff 0%, #fff 30%, ${neonA} 70%, ${neonB})`,
      boxShadow: `0 0 8px 2px color-mix(in srgb, ${neonA} 70%, transparent), 0 0 18px 4px color-mix(in srgb, ${neonB} 45%, transparent)`,
    }));

    document.body.append(styleTag, waveLayer, ring, caret, dot);

    // --- Animation state ---
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    let rafId = 0;
    let running = true;
    let inside = false; // pointer is within the window
    let mode = 'default'; // 'default' | 'link' | 'text'
    let pressed = false;
    const mouse = { x: -100, y: -100 };
    const ringPos = { x: -100, y: -100, vx: 0, vy: 0 };
    let ringScale = 1;
    let ringScaleVel = 0;
    let visibility = 0;
    let linkAmount = 0;
    let textAmount = 0;
    const stiffness = Math.max(0.04, Math.min(0.5, 0.18 * follow));
    const damping = 0.72;

    const frame = () => {
      if (!running) return;
      rafId = requestAnimationFrame(frame);

      if (reducedMotion) {
        ringPos.x = mouse.x;
        ringPos.y = mouse.y;
        ringPos.vx = ringPos.vy = 0;
      } else {
        ringPos.vx = (ringPos.vx + (mouse.x - ringPos.x) * stiffness) * damping;
        ringPos.vy = (ringPos.vy + (mouse.y - ringPos.y) * stiffness) * damping;
        ringPos.x += ringPos.vx;
        ringPos.y += ringPos.vy;
      }

      const targetScale = (mode === 'link' ? hoverScale : mode === 'text' ? 0.6 : 1) * (pressed ? 0.78 : 1);
      ringScaleVel = (ringScaleVel + (targetScale - ringScale) * 0.2) * 0.7;
      ringScale += ringScaleVel;
      visibility += (+inside - visibility) * 0.2;
      linkAmount += (+(mode === 'link') - linkAmount) * 0.18;
      textAmount += (+(mode === 'text') - textAmount) * 0.25;

      const speed = Math.hypot(ringPos.vx, ringPos.vy);
      const stretchAmt = reducedMotion ? 0 : Math.min(0.45, speed * 0.018 * stretch);
      const angle = (Math.atan2(ringPos.vy, ringPos.vx) * 180) / Math.PI;

      ring.style.transform =
        `translate3d(${ringPos.x.toFixed(2)}px, ${ringPos.y.toFixed(2)}px, 0) translate(-50%, -50%) rotate(${angle.toFixed(2)}deg) ` +
        `scale(${(ringScale * (1 + stretchAmt)).toFixed(4)}, ${(ringScale * (1 - stretchAmt * 0.45)).toFixed(4)})`;
      ring.style.opacity = (visibility * (1 - textAmount * 0.85)).toFixed(3);
      ringHoverFill.style.opacity = linkAmount.toFixed(3);
      dot.style.transform =
        `translate3d(${mouse.x.toFixed(2)}px, ${mouse.y.toFixed(2)}px, 0) translate(-50%, -50%) ` +
        `scale(${(1 - linkAmount * 0.55) * (1 - textAmount) * (pressed ? 0.7 : 1)})`;
      dot.style.opacity = visibility.toFixed(3);
      caret.style.transform =
        `translate3d(${mouse.x.toFixed(2)}px, ${mouse.y.toFixed(2)}px, 0) translate(-50%, -50%) scaleY(${(0.4 + textAmount * 0.6).toFixed(3)})`;
      caret.style.opacity = (visibility * textAmount).toFixed(3);
    };
    rafId = requestAnimationFrame(frame);

    const modeFor = (target) => {
      if (!target || !target.closest) return 'default';
      if (target.closest(TEXT_SELECTOR)) return 'text';
      if (target.closest(LINK_SELECTOR)) return 'link';
      return 'default';
    };

    const onPointerMove = (e) => {
      if (e.pointerType === 'touch') return;
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      if (!inside) {
        inside = true;
        ringPos.x = mouse.x;
        ringPos.y = mouse.y;
      }
    };
    const onPointerOver = (e) => {
      if (e.pointerType !== 'touch') mode = modeFor(e.target);
    };
    const onPointerDown = (e) => {
      if (e.pointerType === 'touch') return;
      pressed = true;
      if (clickWave && !reducedMotion) {
        const wave = document.createElement('span');
        wave.className = `${prefix}-wave`;
        wave.style.left = `${e.clientX}px`;
        wave.style.top = `${e.clientY}px`;
        waveLayer.appendChild(wave);
        window.setTimeout(() => wave.remove(), 700);
      }
    };
    const onPointerUp = () => { pressed = false; };
    const onMouseOut = (e) => { if (!e.relatedTarget) inside = false; };
    const onMouseEnter = () => { inside = true; };

    const passive = { passive: true };
    window.addEventListener('pointermove', onPointerMove, passive);
    document.addEventListener('pointerover', onPointerOver, passive);
    window.addEventListener('pointerdown', onPointerDown, passive);
    window.addEventListener('pointerup', onPointerUp, passive);
    document.addEventListener('mouseout', onMouseOut);
    document.addEventListener('mouseenter', onMouseEnter);
    window.addEventListener('blur', onPointerUp);

    return () => {
      running = false;
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerover', onPointerOver);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('mouseout', onMouseOut);
      document.removeEventListener('mouseenter', onMouseEnter);
      window.removeEventListener('blur', onPointerUp);
      styleTag.remove();
      waveLayer.remove();
      ring.remove();
      caret.remove();
      dot.remove();
    };
  };

  const sync = () => {
    if (hoverQuery.matches && !teardownActive) {
      teardownActive = activate();
    } else if (!hoverQuery.matches && teardownActive) {
      teardownActive();
      teardownActive = null;
    }
  };
  sync();
  hoverQuery.addEventListener?.('change', sync);

  return () => {
    hoverQuery.removeEventListener?.('change', sync);
    if (teardownActive) teardownActive();
    teardownActive = null;
  };
}
