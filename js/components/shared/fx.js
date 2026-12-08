/*
 * Shared helpers for the jelly buttons and the social rail
 * (gradient-button.js, glass-button.js, social-rail.js).
 * Ported from the Framer code components: DOM/style helpers, the dust sprite,
 * pointer tracking and the spring mesh that warps a pre-rendered bitmap.
 */

// Canvas overflow around the button (px). The canvas is PAD px bigger on every side.
export const PAD = 20;

// CSS properties React treats as unitless (numbers are not suffixed with px).
const UNITLESS = new Set(['opacity', 'zIndex', 'fontWeight', 'lineHeight', 'flex', 'flexGrow', 'flexShrink', 'order']);

const kebab = (k) => (k.startsWith('--') ? k : k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()));

/** Apply a React-style style object (camelCase keys, numbers → px) to an element. */
export function css(el, styles) {
  for (const key in styles) {
    let v = styles[key];
    if (v === undefined || v === null || v === false) continue;
    if (typeof v === 'number' && !UNITLESS.has(key)) v = v + 'px';
    el.style.setProperty(kebab(key), String(v));
  }
  return el;
}

/** Create an element with optional attributes and style object. */
export function h(tag, attrs = {}, styles = {}) {
  const el = tag === 'svg' || attrs.ns === 'svg'
    ? document.createElementNS('http://www.w3.org/2000/svg', tag)
    : document.createElement(tag);
  for (const k in attrs) {
    if (k === 'ns' || attrs[k] === undefined || attrs[k] === null || attrs[k] === false) continue;
    el.setAttribute(k, attrs[k] === true ? '' : String(attrs[k]));
  }
  return css(el, styles);
}

export const prefersReducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

export const dprCap = () => Math.min(window.devicePixelRatio || 1, 2);

/** 32px radial "dust" sprite: white core, coloured halo, soft alpha falloff. */
export function makeDustSprite(color) {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.18, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  g.globalCompositeOperation = 'destination-in';
  const mask = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  mask.addColorStop(0, 'rgba(0,0,0,1)');
  mask.addColorStop(0.3, 'rgba(0,0,0,0.6)');
  mask.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = mask;
  g.fillRect(0, 0, 32, 32);
  return c;
}

/** Pointer state shared by the jelly buttons (coordinates are in canvas space, i.e. +PAD). */
export function createPointer() {
  return { x: 0, y: 0, px: 0, py: 0, pvx: 0, pvy: 0, inside: false, down: false, fresh: true };
}

/**
 * Wire pointer + focus listeners for the jelly buttons. Returns an unbind function.
 * Focus ring is drawn as an inline outline only for :focus-visible.
 */
export function bindJellyPointer(el, ptr) {
  const locate = (e) => {
    const r = el.getBoundingClientRect();
    ptr.x = e.clientX - r.left + PAD;
    ptr.y = e.clientY - r.top + PAD;
  };
  const onEnter = (e) => { locate(e); ptr.px = ptr.x; ptr.py = ptr.y; ptr.fresh = true; ptr.inside = true; };
  const onMove = (e) => { locate(e); ptr.inside = true; };
  const onLeave = () => { ptr.inside = false; ptr.down = false; };
  const onDown = (e) => { locate(e); ptr.inside = true; ptr.down = true; };
  const onUp = () => { ptr.down = false; };
  const onFocus = () => {
    if (el.matches(':focus-visible')) {
      el.style.outline = '2px solid rgba(255,255,255,0.9)';
      el.style.outlineOffset = '3px';
    }
  };
  const onBlur = () => { el.style.outline = 'none'; };
  const map = [
    ['pointerenter', onEnter], ['pointermove', onMove], ['pointerleave', onLeave], ['pointercancel', onLeave],
    ['pointerdown', onDown], ['pointerup', onUp], ['focus', onFocus], ['blur', onBlur],
  ];
  for (const [t, fn] of map) el.addEventListener(t, fn);
  return () => { for (const [t, fn] of map) el.removeEventListener(t, fn); };
}

/** Per-frame pointer velocity update (clamped, smoothed). */
export function updatePointerVelocity(ptr) {
  let dx = 0;
  let dy = 0;
  if (ptr.inside && !ptr.fresh) { dx = ptr.x - ptr.px; dy = ptr.y - ptr.py; }
  ptr.px = ptr.x;
  ptr.py = ptr.y;
  ptr.fresh = false;
  dx = Math.max(-30, Math.min(30, dx));
  dy = Math.max(-30, Math.min(30, dy));
  ptr.pvx = ptr.pvx * 0.6 + dx * 0.4;
  ptr.pvy = ptr.pvy * 0.6 + dy * 0.4;
}

/** Rounded-rect path (arcTo form used by the originals). */
export function roundRectPath(ctx, x0, y0, x1, y1, r) {
  ctx.beginPath();
  ctx.moveTo(x0 + r, y0);
  ctx.arcTo(x1, y0, x1, y1, r);
  ctx.arcTo(x1, y1, x0, y1, r);
  ctx.arcTo(x0, y1, x0, y0, r);
  ctx.arcTo(x0, y0, x1, y0, r);
  ctx.closePath();
}

const SPRING = 0.15; // neighbour coupling

/**
 * Spring mesh: a (cols+1) x (rows+1) grid of displacement vectors that the
 * pointer drags around. Cells that moved are redrawn as two affine-mapped
 * triangles; still cells are blitted in horizontal strips.
 */
export class WarpMesh {
  constructor() {
    this.cols = 0; this.rows = 0; this.cw = 0; this.ch = 0;
    this.dx = new Float32Array(); this.dy = new Float32Array();
    this.vx = new Float32Array(); this.vy = new Float32Array();
    this.fx = new Float32Array(); this.fy = new Float32Array();
    this.active = new Uint8Array();
  }

  /** (Re)build the grid for a canvas of w x h CSS px; `detail` > 1 coarsens it. */
  build(w, h, detail) {
    const cell = Math.max(12, Math.sqrt((w * h) / 200)) * detail;
    this.cols = Math.max(2, Math.round(w / cell));
    this.rows = Math.max(2, Math.round(h / cell));
    this.cw = w / this.cols;
    this.ch = h / this.rows;
    const n = (this.cols + 1) * (this.rows + 1);
    this.dx = new Float32Array(n); this.dy = new Float32Array(n);
    this.vx = new Float32Array(n); this.vy = new Float32Array(n);
    this.fx = new Float32Array(n); this.fy = new Float32Array(n);
    this.active = new Uint8Array(n);
  }

  reset() {
    this.dx.fill(0); this.dy.fill(0); this.vx.fill(0); this.vy.fill(0);
  }

  /** Integrate one frame. Returns the total energy (used to decide when to sleep). */
  step(ptr, pull, wobble, radius) {
    const { cols, rows, cw, ch, dx, dy, vx, vy, fx, fy, active } = this;
    const damp = 1 - 0.1 / Math.max(0.3, wobble);
    const force = (ptr.down ? 0.05 : 0.02) * pull;
    const drag = 0.06 * pull;
    const r2 = radius * radius;
    const s = cols + 1;
    for (let row = 0; row <= rows; row++) {
      for (let col = 0; col <= cols; col++) {
        const a = row * s + col;
        let lx = 0;
        let ly = 0;
        if (col > 0) { lx += dx[a - 1] - dx[a]; ly += dy[a - 1] - dy[a]; }
        if (col < cols) { lx += dx[a + 1] - dx[a]; ly += dy[a + 1] - dy[a]; }
        if (row > 0) { lx += dx[a - s] - dx[a]; ly += dy[a - s] - dy[a]; }
        if (row < rows) { lx += dx[a + s] - dx[a]; ly += dy[a + s] - dy[a]; }
        let ax = -0.06 * dx[a] + SPRING * lx;
        let ay = -0.06 * dy[a] + SPRING * ly;
        if (ptr.inside) {
          const ox = ptr.x - (col * cw + dx[a]);
          const oy = ptr.y - (row * ch + dy[a]);
          const d2 = ox * ox + oy * oy;
          if (d2 < r2) {
            let f = 1 - Math.sqrt(d2) / radius;
            f *= f;
            ax += ox * f * force + ptr.pvx * f * drag;
            ay += oy * f * force + ptr.pvy * f * drag;
          }
        }
        fx[a] = ax;
        fy[a] = ay;
      }
    }
    let energy = 0;
    for (let i = 0, n = dx.length; i < n; i++) {
      vx[i] = (vx[i] + fx[i]) * damp;
      vy[i] = (vy[i] + fy[i]) * damp;
      dx[i] += vx[i];
      dy[i] += vy[i];
      const len = Math.sqrt(dx[i] * dx[i] + dy[i] * dy[i]);
      if (len > 16) {
        const k = 16 / len;
        dx[i] *= k;
        dy[i] *= k;
      }
      energy += Math.abs(dx[i]) + Math.abs(dy[i]) + Math.abs(vx[i]) + Math.abs(vy[i]);
      active[i] = +(Math.abs(dx[i]) + Math.abs(dy[i]) > 0.06);
    }
    return energy;
  }

  /** Is any corner of cell (col,row) displaced? */
  cellActive(col, row) {
    const s = this.cols + 1;
    const n = row * s + col;
    const a = this.active;
    return a[n] | a[n + 1] | a[n + s] | a[n + s + 1];
  }

  /** Bilinearly sample the displacement at (x,y) and write the moved point to out[i], out[i+1]. */
  sample(x, y, out, i) {
    const { cols, rows, cw, ch, dx, dy } = this;
    const s = cols + 1;
    const gx = Math.min(cols - 1e-4, Math.max(0, x / cw));
    const gy = Math.min(rows - 1e-4, Math.max(0, y / ch));
    const c = Math.floor(gx);
    const r = Math.floor(gy);
    const fx = gx - c;
    const fy = gy - r;
    const i00 = r * s + c;
    const i10 = i00 + 1;
    const i01 = i00 + s;
    const i11 = i01 + 1;
    const ox = (dx[i00] * (1 - fx) + dx[i10] * fx) * (1 - fy) + (dx[i01] * (1 - fx) + dx[i11] * fx) * fy;
    const oy = (dy[i00] * (1 - fx) + dy[i10] * fx) * (1 - fy) + (dy[i01] * (1 - fx) + dy[i11] * fx) * fy;
    out[i] = x + ox;
    out[i + 1] = y + oy;
  }

  /**
   * Draw `img` (same pixel size as the target canvas) warped by the mesh over the
   * cell range [c0,c1) x [r0,r1). `pad` overlaps still strips, `scale` grows each
   * triangle's clip about its centroid to hide seams. ctx must have the dpr transform.
   */
  draw(ctx, img, dpr, w, h, pad, scale, c0, c1, r0, r1) {
    const { cols, cw, ch, dx, dy } = this;
    // Still cells: blit contiguous horizontal runs straight from the source.
    for (let row = r0; row < r1; row++) {
      let start = -1;
      for (let col = c0; col <= c1; col++) {
        const still = col < c1 && !this.cellActive(col, row);
        if (still && start < 0) start = col;
        if (!still && start >= 0) {
          const x0 = Math.max(0, start * cw - pad);
          const y0 = Math.max(0, row * ch - pad);
          const x1 = Math.min(w, col * cw + pad);
          const y1 = Math.min(h, (row + 1) * ch + pad);
          ctx.drawImage(img, x0 * dpr, y0 * dpr, (x1 - x0) * dpr, (y1 - y0) * dpr, x0, y0, x1 - x0, y1 - y0);
          start = -1;
        }
      }
    }
    // Moving cells: two textured triangles each.
    const s = cols + 1;
    for (let row = r0; row < r1; row++) {
      for (let col = c0; col < c1; col++) {
        if (!this.cellActive(col, row)) continue;
        const i00 = row * s + col;
        const i10 = i00 + 1;
        const i01 = i00 + s;
        const i11 = i01 + 1;
        const x0 = col * cw;
        const y0 = row * ch;
        const x1 = x0 + cw;
        const y1 = y0 + ch;
        const ax = x0 + dx[i00], ay = y0 + dy[i00];
        const bx = x1 + dx[i10], by = y0 + dy[i10];
        const cx = x0 + dx[i01], cy = y1 + dy[i01];
        const ex = x1 + dx[i11], ey = y1 + dy[i11];
        drawTriangle(ctx, img, dpr, w, h, scale, x0, y0, x1, y0, x0, y1, ax, ay, bx, by, cx, cy);
        drawTriangle(ctx, img, dpr, w, h, scale, x1, y0, x1, y1, x0, y1, bx, by, ex, ey, cx, cy);
      }
    }
  }
}

/** Map source triangle (s*) onto destination triangle (d*) with an affine transform. */
function drawTriangle(ctx, img, dpr, w, h, scale, sx0, sy0, sx1, sy1, sx2, sy2, dx0, dy0, dx1, dy1, dx2, dy2) {
  const ux = sx1 - sx0, uy = sy1 - sy0, vx = sx2 - sx0, vy = sy2 - sy0;
  const det = ux * vy - uy * vx;
  if (Math.abs(det) < 1e-6) return;
  const px = dx1 - dx0, py = dy1 - dy0, qx = dx2 - dx0, qy = dy2 - dy0;
  const a = (px * vy - qx * uy) / det;
  const c = (qx * ux - px * vx) / det;
  const b = (py * vy - qy * uy) / det;
  const d = (qy * ux - py * vx) / det;
  const e = dx0 - a * sx0 - c * sy0;
  const f = dy0 - b * sx0 - d * sy0;
  const mx = (dx0 + dx1 + dx2) / 3;
  const my = (dy0 + dy1 + dy2) / 3;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(mx + (dx0 - mx) * scale, my + (dy0 - my) * scale);
  ctx.lineTo(mx + (dx1 - mx) * scale, my + (dy1 - my) * scale);
  ctx.lineTo(mx + (dx2 - mx) * scale, my + (dy2 - my) * scale);
  ctx.closePath();
  ctx.clip();
  ctx.setTransform(dpr * a, dpr * b, dpr * c, dpr * d, dpr * e, dpr * f);
  const bx0 = Math.max(0, Math.min(sx0, sx1, sx2) - 1);
  const by0 = Math.max(0, Math.min(sy0, sy1, sy2) - 1);
  const bx1 = Math.min(w, Math.max(sx0, sx1, sx2) + 1);
  const by1 = Math.min(h, Math.max(sy0, sy1, sy2) + 1);
  ctx.drawImage(img, bx0 * dpr, by0 * dpr, (bx1 - bx0) * dpr, (by1 - by0) * dpr, bx0, by0, bx1 - bx0, by1 - by0);
  ctx.restore();
}
