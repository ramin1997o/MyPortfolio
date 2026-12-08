/*
 * Gradient "Let's Talk" jelly button.
 * Vanilla port of the Framer code component: a gradient pill + label is pre-rendered
 * to an offscreen bitmap, then warped every frame by a spring mesh that the pointer
 * drags around, with a soft white hover highlight.
 *
 * The <a> fills the root (width/height 100%), so size the root like the Framer
 * container: shrink-to-fit on desktop, `width: 100%` on mobile for a full-width button.
 */
import { PAD, css, h, dprCap, createPointer, bindJellyPointer, updatePointerVelocity, roundRectPath, WarpMesh } from './shared/fx.js';

const FONT = {
  fontFamily: '"Inter", "Inter Placeholder", sans-serif',
  fontSize: '16px',
  fontStyle: 'normal',
  fontWeight: 500,
  letterSpacing: '0em',
  lineHeight: '1em',
};

export const GRADIENT_BUTTON_DEFAULTS = {
  label: "Let's Talk",
  link: '',
  newTab: false,
  font: FONT,
  textColor: 'rgb(255, 255, 255)',
  fillA: 'rgb(10, 86, 245)',
  fillB: 'rgb(90, 60, 240)',
  borderRadius: 100,
  padding: '24px 50px 24px 50px',
  pull: 1,
  wobble: 1,
  style: null,
};

export function mountGradientButton(root, props = {}) {
  const p = { ...GRADIENT_BUTTON_DEFAULTS, ...props };
  const link = p.href ?? p.link;
  const { label, newTab, font, textColor, fillA, fillB, borderRadius, padding, pull, wobble } = p;

  // ---- DOM -----------------------------------------------------------------
  const anchor = h('a', {
    href: link || undefined,
    target: newTab ? '_blank' : undefined,
    rel: newTab ? 'noopener noreferrer' : undefined,
  });
  css(anchor, { width: '100%', height: '100%', ...(p.style || {}), ...font });
  css(anchor, {
    position: 'relative',
    boxSizing: 'border-box',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius,
    padding,
    color: 'transparent',
    textDecoration: 'none',
    whiteSpace: 'nowrap',
    cursor: 'pointer',
    outline: 'none',
    userSelect: 'none',
    WebkitUserSelect: 'none',
    WebkitTapHighlightColor: 'transparent',
    touchAction: 'manipulation',
  });
  const canvas = h('canvas', {}, { position: 'absolute', pointerEvents: 'none' });
  const span = h('span', {}, { position: 'relative', zIndex: 1, color: 'transparent' });
  span.textContent = label;
  anchor.append(canvas, span);
  root.appendChild(anchor);

  const ctx = canvas.getContext('2d');
  if (!ctx) return () => anchor.remove();

  // ---- state -----------------------------------------------------------------
  let alive = true;
  let visible = true;
  let raf = 0;
  let dpr = 1;
  let w = 0; // canvas size in CSS px (button + 2*PAD)
  let hgt = 0;
  let radius = 80; // pointer influence radius
  let source = null; // offscreen bitmap of the resting button
  let settled = false;
  let hover = 0;
  let frameCost = 0;
  let detail = 1;
  let warmup = 60;
  let lastSig = -1;
  const mesh = new WarpMesh();
  const ptr = createPointer();

  // Render the resting button (gradient pill + label) to the offscreen canvas.
  const paintSource = () => {
    const bw = anchor.offsetWidth;
    const bh = anchor.offsetHeight;
    w = bw + 40;
    hgt = bh + 40;
    dpr = dprCap();
    canvas.style.width = `${w}px`;
    canvas.style.height = `${hgt}px`;
    canvas.style.left = '-20px';
    canvas.style.top = '-20px';
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(hgt * dpr);
    source = document.createElement('canvas');
    source.width = canvas.width;
    source.height = canvas.height;
    const g = source.getContext('2d');
    g.scale(dpr, dpr);

    // 135deg gradient spanning the pill's diagonal.
    const ux = Math.SQRT1_2;
    const uy = Math.SQRT1_2;
    const len = Math.abs(bw * ux) + Math.abs(bh * uy);
    const cx = PAD + bw / 2;
    const cy = PAD + bh / 2;
    const grad = g.createLinearGradient(cx - (ux * len) / 2, cy - (uy * len) / 2, cx + (ux * len) / 2, cy + (uy * len) / 2);
    grad.addColorStop(0, fillA);
    grad.addColorStop(1, fillB);
    const r = Math.max(0, Math.min(borderRadius, bh / 2, bw / 2));
    roundRectPath(g, PAD, PAD, PAD + bw, PAD + bh, r);
    g.fillStyle = grad;
    g.fill();

    const cs = getComputedStyle(span);
    g.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    if ('letterSpacing' in g) g.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing;
    g.fillStyle = textColor;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, PAD + span.offsetLeft + span.offsetWidth / 2, PAD + span.offsetTop + span.offsetHeight / 2);
  };

  const buildMesh = () => {
    mesh.build(w, hgt, detail);
    radius = Math.min(110, Math.max(60, anchor.offsetHeight * 1.3));
  };

  const drawRest = () => {
    if (!source) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, hgt);
    ctx.drawImage(source, 0, 0, w, hgt);
  };

  const layout = () => {
    if (anchor.offsetWidth === 0 || anchor.offsetHeight === 0) return;
    paintSource();
    buildMesh();
    drawRest();
    settled = true;
  };

  const unbindPointer = bindJellyPointer(anchor, ptr);

  // ---- frame loop ----------------------------------------------------------
  const frame = () => {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    if (!visible || !source || mesh.cols === 0) return;

    updatePointerVelocity(ptr);
    hover += (+!!ptr.inside - hover) * 0.12;
    const energy = mesh.step(ptr, pull, wobble, radius);

    if (!ptr.inside && energy < 0.5 && hover < 0.01) {
      if (!settled) {
        mesh.reset();
        drawRest();
        settled = true;
        lastSig = -1;
      }
      return;
    }
    settled = false;

    // Skip the redraw when nothing visible changed.
    const sig = energy + hover * 100 + ptr.x * 0.013 + ptr.y * 0.017;
    if (Math.abs(sig - lastSig) < 0.01) return;
    lastSig = sig;

    const t0 = performance.now();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, hgt);
    mesh.draw(ctx, source, dpr, w, hgt, 0.5, 1.12, 0, mesh.cols, 0, mesh.rows);

    if (hover > 0.01) {
      const glow = ctx.createRadialGradient(ptr.x, ptr.y, 0, ptr.x, ptr.y, radius * 0.9);
      glow.addColorStop(0, `rgba(255,255,255,${0.22 * hover})`);
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, hgt);
      ctx.globalCompositeOperation = 'source-over';
    }

    // Adaptive quality: coarsen the mesh if frames get expensive.
    frameCost = frameCost * 0.9 + (performance.now() - t0) * 0.1;
    if (warmup > 0) warmup--;
    else if (frameCost > 6 && detail < 2.2) {
      detail *= 1.25;
      buildMesh();
      settled = false;
      lastSig = -1;
      warmup = 90;
      frameCost = 0;
    }
  };

  layout();
  let resizeRaf = 0;
  const ro = new ResizeObserver(() => {
    resizeRaf ||= requestAnimationFrame(() => {
      resizeRaf = 0;
      if (alive) layout();
    });
  });
  ro.observe(anchor);
  const io = new IntersectionObserver((entries) => {
    visible = entries[0]?.isIntersecting ?? true;
  }, { threshold: 0 });
  io.observe(anchor);
  document.fonts?.ready?.then(() => { if (alive) layout(); });
  raf = requestAnimationFrame(frame);

  return () => {
    alive = false;
    cancelAnimationFrame(raf);
    if (resizeRaf) cancelAnimationFrame(resizeRaf);
    ro.disconnect();
    io.disconnect();
    unbindPointer();
    anchor.remove();
  };
}
