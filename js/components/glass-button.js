/*
 * Glass "Download CV" jelly button.
 * Vanilla port of the Framer code component: a frosted-glass pill (backdrop-filter
 * layer clipped to the warped outline) plus a canvas that draws the tinted glass,
 * a neon pointer trail, sparkling dust and the label, all warped by a spring mesh.
 *
 * The <a> fills the root (width/height 100%), so size the root like the Framer
 * container: shrink-to-fit on desktop, `width: 100%` on mobile for a full-width button.
 */
import { PAD, css, h, dprCap, createPointer, bindJellyPointer, updatePointerVelocity, makeDustSprite, WarpMesh } from './shared/fx.js';

const MAX_DUST = 160;
const MAX_TRAIL = 48;
const TRAIL_STEP = 7;
const TRAIL_DECAY = 0.977;

const FONT = {
  fontFamily: '"Inter", "Inter Placeholder", sans-serif',
  fontSize: '16px',
  fontStyle: 'normal',
  fontWeight: 500,
  letterSpacing: '0em',
  lineHeight: '1em',
};

export const GLASS_BUTTON_DEFAULTS = {
  label: 'Download CV',
  link: '',
  newTab: false,
  download: undefined, // true → bare `download` attribute, string → suggested filename
  font: FONT,
  textColor: 'rgb(255, 255, 255)',
  tint: 'rgba(255, 255, 255, 0.1)',
  borderColor: 'rgba(255, 255, 255, 0.45)',
  blur: 14,
  borderRadius: 100,
  padding: '24px 50px 24px 50px',
  pull: 1,
  wobble: 1,
  neon: 1,
  neonA: 'rgb(47, 123, 255)',
  neonB: 'rgb(155, 92, 255)',
  dust: 1,
  style: null,
};

/** 128px soft neon blob used for the pointer trail. */
function makeGlowSprite(color) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  g.globalCompositeOperation = 'destination-in';
  const mask = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  mask.addColorStop(0, 'rgba(0,0,0,1)');
  mask.addColorStop(0.45, 'rgba(0,0,0,0.7)');
  mask.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = mask;
  g.fillRect(0, 0, 128, 128);
  return c;
}

export function mountGlassButton(root, props = {}) {
  const p = { ...GLASS_BUTTON_DEFAULTS, ...props };
  const link = p.href ?? p.link;
  const {
    label, newTab, download, font, textColor, tint, borderColor, blur, borderRadius, padding,
    pull, wobble, neon, neonA, neonB, dust,
  } = p;

  // ---- DOM -----------------------------------------------------------------
  const anchor = h('a', {
    href: link || undefined,
    target: newTab ? '_blank' : undefined,
    rel: newTab ? 'noopener noreferrer' : undefined,
    download: download === true ? '' : download || undefined,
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
  const backdrop = `blur(${blur}px) saturate(1.5)`;
  const glass = h('div', { 'aria-hidden': 'true' }, {
    position: 'absolute',
    pointerEvents: 'none',
    background: 'rgba(255,255,255,0.01)',
    backdropFilter: backdrop,
    WebkitBackdropFilter: backdrop,
  });
  const canvas = h('canvas', {}, { position: 'absolute', pointerEvents: 'none' });
  const span = h('span', {}, { position: 'relative', zIndex: 1, color: 'transparent' });
  span.textContent = label;
  anchor.append(glass, canvas, span);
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
  let glassImg = null; // offscreen: tinted glass body + edge
  let textImg = null; // offscreen: label only
  let restClip = '';
  let textC0 = 0, textC1 = 0, textR0 = 0, textR1 = 0; // mesh cells covering the label
  let textBox = { x0: 0, y0: 0, x1: 0, y1: 0 };
  let outline = new Float32Array(); // rounded-rect outline points (rest)
  let warped = new Float32Array(); // same points, displaced by the mesh
  let settled = false;
  let hover = 0;
  let frameCost = 0;
  let detail = 1;
  let warmup = 60;
  let lastSig = -1;
  let trailR = 30;
  const trail = [];
  let trailX = 0, trailY = 0, trailing = false;
  const particles = [];
  let tick = 0;

  const glowA = makeGlowSprite(neonA);
  const glowB = makeGlowSprite(neonB);
  const dustA = makeDustSprite(neonA);
  const dustB = makeDustSprite(neonB);
  const mesh = new WarpMesh();
  const ptr = createPointer();

  const setClip = (v) => {
    glass.style.clipPath = v;
    glass.style.webkitClipPath = v;
  };

  const emitDust = (x, y) => {
    if (dust <= 0) return;
    let n = 2 * dust;
    // Neon B share grows left → right across the button.
    const mix = Math.min(1, Math.max(0, (x - PAD) / Math.max(1, w - 40)));
    while (n > 0 && !(n < 1 && Math.random() > n)) {
      --n;
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.15 + Math.random() * 0.45;
      particles.push({
        x: x + (Math.random() - 0.5) * 10,
        y: y + (Math.random() - 0.5) * 10,
        vx: Math.cos(ang) * spd - ptr.pvx * 0.08,
        vy: Math.sin(ang) * spd - ptr.pvy * 0.08,
        life: 1,
        decay: 0.955 + Math.random() * 0.03,
        size: 0.8 + Math.random() * 1.6,
        phase: Math.random() * Math.PI * 2,
        b: Math.random() < mix,
      });
    }
    if (particles.length > MAX_DUST) particles.splice(0, particles.length - MAX_DUST);
  };

  // Render the resting glass body and the label to offscreen canvases.
  const paintSources = () => {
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
    glass.style.left = '-20px';
    glass.style.top = '-20px';
    glass.style.width = `${w}px`;
    glass.style.height = `${hgt}px`;

    const offscreen = () => {
      const c = document.createElement('canvas');
      c.width = canvas.width;
      c.height = canvas.height;
      const g = c.getContext('2d');
      g.scale(dpr, dpr);
      return { c, g };
    };
    const r = Math.max(0, Math.min(borderRadius, bh / 2, bw / 2));
    restClip = `inset(${PAD}px round ${r}px)`;

    const body = offscreen();
    glassImg = body.c;
    const g = body.g;
    const pill = (inset) => {
      const rr = Math.max(0, r - inset);
      const x0 = PAD + inset, y0 = PAD + inset, x1 = PAD + bw - inset, y1 = PAD + bh - inset;
      g.beginPath();
      g.moveTo(x0 + rr, y0);
      g.arcTo(x1, y0, x1, y1, rr);
      g.arcTo(x1, y1, x0, y1, rr);
      g.arcTo(x0, y1, x0, y0, rr);
      g.arcTo(x0, y0, x1, y0, rr);
      g.closePath();
    };
    const k = Math.SQRT1_2;
    const len = Math.abs(bw * k) + Math.abs(bh * k);
    const cx = PAD + bw / 2;
    const cy = PAD + bh / 2;
    const diag = () => g.createLinearGradient(cx - (k * len) / 2, cy - (k * len) / 2, cx + (k * len) / 2, cy + (k * len) / 2);

    pill(0);
    g.fillStyle = tint;
    g.fill();
    const sheen = diag();
    sheen.addColorStop(0, 'rgba(255,255,255,0.20)');
    sheen.addColorStop(0.45, 'rgba(255,255,255,0.02)');
    sheen.addColorStop(1, 'rgba(255,255,255,0.07)');
    pill(0);
    g.fillStyle = sheen;
    g.fill();
    const edge = diag();
    edge.addColorStop(0, borderColor);
    edge.addColorStop(0.5, 'rgba(255,255,255,0.08)');
    edge.addColorStop(1, borderColor);
    pill(0.5);
    g.lineWidth = 1;
    g.strokeStyle = edge;
    g.stroke();

    const text = offscreen();
    textImg = text.c;
    const tg = text.g;
    const cs = getComputedStyle(span);
    tg.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    if ('letterSpacing' in tg) tg.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing;
    tg.fillStyle = textColor;
    tg.textAlign = 'center';
    tg.textBaseline = 'middle';
    tg.fillText(label, PAD + span.offsetLeft + span.offsetWidth / 2, PAD + span.offsetTop + span.offsetHeight / 2);
    textBox = {
      x0: PAD + span.offsetLeft - 6,
      y0: PAD + span.offsetTop - 6,
      x1: PAD + span.offsetLeft + span.offsetWidth + 6,
      y1: PAD + span.offsetTop + span.offsetHeight + 6,
    };

    // Outline polygon: 13 points per corner arc, clockwise from top-left.
    const pts = [];
    const corners = [
      [PAD + r, PAD + r, Math.PI],
      [PAD + bw - r, PAD + r, 1.5 * Math.PI],
      [PAD + bw - r, PAD + bh - r, 0],
      [PAD + r, PAD + bh - r, 0.5 * Math.PI],
    ];
    for (const [ox, oy, a0] of corners) {
      for (let i = 0; i <= 12; i++) {
        const a = a0 + (i / 12) * (Math.PI / 2);
        pts.push(ox + Math.cos(a) * r, oy + Math.sin(a) * r);
      }
    }
    outline = new Float32Array(pts);
    warped = new Float32Array(pts.length);
  };

  const buildMesh = () => {
    mesh.build(w, hgt, detail);
    radius = Math.min(110, Math.max(60, anchor.offsetHeight * 1.3));
    trailR = Math.max(26, anchor.offsetHeight * 0.7);
    textC0 = Math.max(0, Math.floor(textBox.x0 / mesh.cw));
    textC1 = Math.min(mesh.cols, Math.ceil(textBox.x1 / mesh.cw));
    textR0 = Math.max(0, Math.floor(textBox.y0 / mesh.ch));
    textR1 = Math.min(mesh.rows, Math.ceil(textBox.y1 / mesh.ch));
  };

  const drawRest = () => {
    if (!glassImg || !textImg) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, hgt);
    ctx.drawImage(glassImg, 0, 0, w, hgt);
    ctx.drawImage(textImg, 0, 0, w, hgt);
    setClip(restClip);
  };

  const layout = () => {
    if (anchor.offsetWidth === 0 || anchor.offsetHeight === 0) return;
    paintSources();
    buildMesh();
    drawRest();
    settled = true;
    lastSig = -1;
  };

  const unbindPointer = bindJellyPointer(anchor, ptr);

  // ---- frame loop ----------------------------------------------------------
  const clipToOutline = (n) => {
    ctx.beginPath();
    ctx.moveTo(warped[0], warped[1]);
    for (let i = 1; i < n; i++) ctx.lineTo(warped[i * 2], warped[i * 2 + 1]);
    ctx.closePath();
    ctx.clip();
  };

  const frame = () => {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    if (!visible || !glassImg || !textImg || mesh.cols === 0) return;

    updatePointerVelocity(ptr);
    hover += (+!!ptr.inside - hover) * 0.12;

    // Neon trail + dust emission along the pointer path.
    let fxEnergy = 0;
    if (neon > 0 || dust > 0) {
      if (ptr.inside) {
        if (!trailing) { trailX = ptr.x; trailY = ptr.y; trailing = true; }
        const ddx = ptr.x - trailX;
        const ddy = ptr.y - trailY;
        const dist = Math.sqrt(ddx * ddx + ddy * ddy);
        if (dist >= TRAIL_STEP) {
          const steps = Math.min(6, Math.floor(dist / TRAIL_STEP));
          for (let i = 1; i <= steps; i++) {
            const x = trailX + (ddx * i) / steps;
            const y = trailY + (ddy * i) / steps;
            trail.push({ x, y, life: 1 });
            emitDust(x, y);
          }
          trailX = ptr.x;
          trailY = ptr.y;
          if (trail.length > MAX_TRAIL) trail.splice(0, trail.length - MAX_TRAIL);
        }
      } else {
        trailing = false;
      }
      for (let i = trail.length - 1; i >= 0; i--) {
        trail[i].life *= TRAIL_DECAY;
        if (trail[i].life < 0.02) trail.splice(i, 1);
        else fxEnergy += trail[i].life;
      }
    } else if (trail.length) {
      trail.length = 0;
    }

    tick++;
    for (let i = particles.length - 1; i >= 0; i--) {
      const q = particles[i];
      q.x += q.vx;
      q.y += q.vy;
      q.vx *= 0.95;
      q.vy = q.vy * 0.95 - 0.012;
      q.life *= q.decay;
      if (q.life < 0.03) particles.splice(i, 1);
      else fxEnergy += q.life * 0.2;
    }

    const energy = mesh.step(ptr, pull, wobble, radius);

    if (!ptr.inside && energy < 0.5 && hover < 0.01 && trail.length === 0 && particles.length === 0) {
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
    const sig = energy + hover * 100 + fxEnergy * 3 + ptr.x * 0.013 + ptr.y * 0.017;
    if (Math.abs(sig - lastSig) < 0.01) return;
    lastSig = sig;

    const t0 = performance.now();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, hgt);
    mesh.draw(ctx, glassImg, dpr, w, hgt, 0, 1, 0, mesh.cols, 0, mesh.rows);

    // Warp the outline and clip the backdrop-filter layer to it.
    const n = outline.length / 2;
    let poly = '';
    for (let i = 0; i < n; i++) {
      mesh.sample(outline[i * 2], outline[i * 2 + 1], warped, i * 2);
      poly += (i ? ',' : '') + `${warped[i * 2].toFixed(1)}px ${warped[i * 2 + 1].toFixed(1)}px`;
    }
    setClip(`polygon(${poly})`);

    if (neon > 0 && trail.length) {
      ctx.save();
      clipToOutline(n);
      const size = trailR * 2;
      const base = 0.2 * neon;
      for (let i = 0; i < trail.length; i++) {
        const t = trail[i];
        const mix = Math.min(1, Math.max(0, (t.x - PAD) / (w - 40)));
        const alpha = base * t.life;
        const x = t.x - trailR;
        const y = t.y - trailR;
        if (mix < 0.98) { ctx.globalAlpha = alpha * (1 - mix); ctx.drawImage(glowA, x, y, size, size); }
        if (mix > 0.02) { ctx.globalAlpha = alpha * mix; ctx.drawImage(glowB, x, y, size, size); }
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    if (particles.length) {
      ctx.save();
      clipToOutline(n);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < particles.length; i++) {
        const q = particles[i];
        const twinkle = 0.55 + 0.45 * Math.sin(q.phase + tick * 0.25);
        const s = q.size * 5 * (0.6 + 0.4 * q.life);
        ctx.globalAlpha = Math.min(1, q.life * twinkle * 0.9);
        ctx.drawImage(q.b ? dustB : dustA, q.x - s / 2, q.y - s / 2, s, s);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.restore();
    }

    if (hover > 0.01) {
      ctx.save();
      clipToOutline(n);
      const glow = ctx.createRadialGradient(ptr.x, ptr.y, 0, ptr.x, ptr.y, radius * 0.9);
      glow.addColorStop(0, `rgba(255,255,255,${0.2 * hover})`);
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, hgt);
      ctx.restore();
    }

    // Label on top, warped only over the cells it covers.
    mesh.draw(ctx, textImg, dpr, w, hgt, 0.5, 1.12, textC0, textC1, textR0, textR1);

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
