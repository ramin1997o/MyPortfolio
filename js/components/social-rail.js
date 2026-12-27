/*
 * Social rail: a frosted-glass pill (vertical, or a row with `direction: 'row'`)
 * holding round glass icon buttons (LinkedIn, Behance, GitHub, Telegram, WhatsApp,
 * Call). Vanilla port of the Framer code component.
 * Each button pops in when scrolled into view, squashes/stretches toward the
 * pointer on a spring, fills with a neon gradient + spinning conic ring on hover,
 * shows a glass label pill, and sprays dust particles on a small canvas.
 */
import { css, h, dprCap, prefersReducedMotion, makeDustSprite } from './shared/fx.js';

const CANVAS_PAD = 26; // particle canvas overflow around each button (px)
const SPRING_EASE = 'cubic-bezier(0.34, 1.56, 0.64, 1)';
const RING_WIDTH = 1.5;

const LABELS = { linkedin: 'LinkedIn', behance: 'Behance', github: 'GitHub', telegram: 'Telegram', whatsapp: 'WhatsApp', call: 'Call' };

// Icon shapes (24x24 viewBox), kept exactly as in the original.
const ICONS = {
  linkedin: [
    ['circle', { cx: '5.6', cy: '5.4', r: '2' }],
    ['rect', { x: '3.9', y: '8.8', width: '3.4', height: '11.4', rx: '0.6' }],
    ['path', { d: 'M10.2 8.8h3.2v1.6c.6-1 1.8-1.9 3.6-1.9 3.4 0 4 2.2 4 5.1v6.6h-3.3v-5.8c0-1.4 0-3.1-1.9-3.1-1.9 0-2.2 1.5-2.2 3v5.9h-3.4z' }],
  ],
  behance: [
    ['path', { 'fill-rule': 'evenodd', d: 'M2 6h5.6c2.3 0 3.8 1.1 3.8 3 0 1.2-.6 2.1-1.7 2.5 1.5.4 2.3 1.5 2.3 3 0 2.3-1.8 3.5-4.3 3.5H2zm2.7 2.3v2.6h2.5c.9 0 1.5-.5 1.5-1.3s-.6-1.3-1.5-1.3zm0 4.8v2.9h2.8c1 0 1.7-.5 1.7-1.5s-.7-1.4-1.7-1.4z' }],
    ['path', { 'fill-rule': 'evenodd', d: 'M17.9 9.4c-2.5 0-4.2 1.8-4.2 4.4 0 2.7 1.7 4.4 4.3 4.4 2 0 3.4-1 3.9-2.7h-2.3c-.2.5-.8.9-1.5.9-1.1 0-1.8-.7-1.9-1.9h5.8c.2-3-1.5-5.1-4.1-5.1zm-1.6 3.5c.1-1 .7-1.6 1.6-1.6s1.5.6 1.5 1.6z' }],
    ['rect', { x: '15', y: '6.5', width: '5.6', height: '1.5', rx: '0.4' }],
  ],
  // GitHub mark; it fills the whole 24px box, so it is scaled down to sit like the others.
  github: [
    ['path', { transform: 'translate(1.6 1.6) scale(0.867)', d: 'M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12' }],
  ],
  telegram: [
    ['path', { d: 'M21.4 3.6 2.9 10.8c-1.3.5-1.2 1.3-.2 1.6l4.7 1.5 1.8 5.5c.2.6.4.9 1 .9.4 0 .7-.2 1-.5l2.4-2.3 4.8 3.6c.9.5 1.5.2 1.8-.8l3.2-15.1c.3-1.4-.5-2-1.4-1.6zM9.3 13.6l8.9-5.6c.4-.3.8-.1.5.2l-7.4 6.7-.3 3.4z' }],
  ],
  whatsapp: [
    ['path', { 'fill-rule': 'evenodd', d: 'M12 2.2a9.8 9.8 0 0 0-8.5 14.7L2.2 21.8l5-1.3A9.8 9.8 0 1 0 12 2.2zm0 1.9a7.9 7.9 0 1 1-4 14.7l-.4-.2-2.9.8.8-2.8-.2-.4A7.9 7.9 0 0 1 12 4.1z' }],
    ['path', { d: 'M9.1 7.4c-.2-.4-.4-.5-.6-.5h-.5c-.2 0-.5.1-.7.3-.3.3-.9.9-.9 2.2s1 2.6 1.1 2.8c.1.2 1.9 3 4.7 4.1 2.3.9 2.8.7 3.3.7.5-.1 1.6-.7 1.8-1.3.2-.6.2-1.2.2-1.3-.1-.1-.3-.2-.5-.3l-1.9-.9c-.3-.1-.4-.1-.6.1l-.8 1c-.2.2-.3.2-.6.1-.3-.1-1.1-.4-2.1-1.3-.8-.7-1.3-1.6-1.5-1.8-.2-.3 0-.4.1-.6l.4-.5.3-.5c.1-.2 0-.4 0-.5z' }],
  ],
  call: [
    ['path', { d: 'M6.6 10.8a15.2 15.2 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z' }],
  ],
};

/** Normalise a user-entered handle / number / URL into a link for each kind. */
function toHref(kind, value) {
  const v = (value || '').trim();
  if (!v) return '';
  if (kind === 'telegram') {
    return /^https?:\/\//i.test(v) || v.startsWith('tg:') ? v : `https://t.me/${v.replace(/^@/, '')}`;
  }
  if (kind === 'whatsapp') {
    return /^https?:\/\//i.test(v) || v.startsWith('whatsapp:') ? v : `https://wa.me/${v.replace(/\D/g, '')}`;
  }
  if (kind === 'call') return v.startsWith('tel:') ? v : `tel:${v.replace(/[^\d+]/g, '')}`;
  return /^https?:\/\//i.test(v) ? v : `https://${v}`;
}

export const SOCIAL_RAIL_DEFAULTS = {
  linkedin: 'https://www.linkedin.com/in/ramin-orujov-406346218/',
  behance: 'https://www.behance.net/raminorucov',
  github: 'https://github.com/ramin1997o',
  telegram: '@Ramin9779',
  whatsapp: '+994 50 770 35 22',
  phone: '+994 50 770 35 22',
  direction: 'column', // 'column' (vertical rail) or 'row'
  labels: true,
  labelSide: 'left', // 'left' | 'right' beside the button, 'top' | 'bottom' for a row
  labelFont: {
    fontFamily: '"Inter", "Inter Placeholder", sans-serif',
    fontSize: '16px',
    fontStyle: 'normal',
    fontWeight: 400,
    letterSpacing: '0em',
    lineHeight: '1em',
  },
  labelColor: 'rgb(255, 255, 255)',
  size: 48,
  iconSize: 22,
  gap: 14,
  rail: true,
  tint: 'rgba(255, 255, 255, 0.08)',
  borderColor: 'rgba(255, 255, 255, 0.45)',
  blur: 14,
  iconColor: 'rgb(255, 255, 255)',
  iconHoverColor: '#fff',
  pull: 1,
  wobble: 1,
  dust: 1,
  neonA: 'rgb(47, 123, 255)',
  neonB: 'rgb(155, 92, 255)',
  style: null,
};

let uidCounter = 0;

export function mountSocialRail(root, props = {}) {
  const p = { ...SOCIAL_RAIL_DEFAULTS, ...props };
  const uid = `sb${Date.now().toString(36)}${(uidCounter++).toString(36)}`;
  const items = [
    ['linkedin', p.linkedin],
    ['behance', p.behance],
    ['github', p.github],
    ['telegram', p.telegram],
    ['whatsapp', p.whatsapp],
    ['call', p.phone],
  ].map(([kind, v]) => ({ kind, href: toHref(kind, v) })).filter((it) => it.href);

  const railPad = p.rail ? Math.round(p.size * 0.16) : 0;
  const backdrop = `blur(${p.blur}px) saturate(1.5)`;

  const container = h('div');
  css(container, { ...(p.style || {}) });
  css(container, {
    position: 'relative',
    display: 'inline-flex',
    flexDirection: p.direction === 'row' ? 'row' : 'column',
    alignItems: 'center',
    gap: p.gap,
    padding: railPad,
    boxSizing: 'border-box',
    borderRadius: 999,
  });

  const style = document.createElement('style');
  style.id = `${uid}-style`;
  style.textContent = `@keyframes ${uid}-spin { to { transform: rotate(360deg); } }`;
  container.appendChild(style);

  if (p.rail) {
    const glass = h('div', { 'aria-hidden': 'true' }, {
      position: 'absolute',
      inset: 0,
      borderRadius: 999,
      backgroundColor: p.tint,
      backgroundImage: 'linear-gradient(180deg, rgba(255,255,255,0.10), rgba(255,255,255,0.02) 50%, rgba(255,255,255,0.06))',
      backdropFilter: backdrop,
      WebkitBackdropFilter: backdrop,
      pointerEvents: 'none',
    });
    glass.appendChild(h('div', {}, {
      position: 'absolute',
      inset: 0,
      borderRadius: 999,
      padding: 1,
      background: `linear-gradient(180deg, ${p.borderColor}, rgba(255,255,255,0.06) 50%, ${p.borderColor})`,
      WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
      WebkitMaskComposite: 'xor',
      maskComposite: 'exclude',
    }));
    container.appendChild(glass);
  }

  root.appendChild(container);
  const cleanups = items.map((it, index) => mountSocialButton(container, it.kind, it.href, index, true, p, uid));

  return () => {
    cleanups.forEach((fn) => fn());
    container.remove();
  };
}

/** One round glass icon button. Returns a cleanup function. */
function mountSocialButton(parent, kind, href, index, animate, p, uid) {
  const {
    labels, labelSide, labelFont, labelColor, size, iconSize, tint, borderColor, blur, iconColor,
    pull, wobble, dust, neonA, neonB,
  } = p;
  const backdrop = `blur(${blur}px) saturate(1.5)`;
  const external = kind !== 'call';

  // ---- DOM -----------------------------------------------------------------
  const a = h('a', {
    href: href || undefined,
    target: external ? '_blank' : undefined,
    rel: external ? 'noopener noreferrer' : undefined,
    'aria-label': LABELS[kind],
  }, {
    position: 'relative',
    display: 'block',
    width: size,
    height: size,
    flex: `0 0 ${size}px`,
    borderRadius: '50%',
    outline: 'none',
    textDecoration: 'none',
    cursor: 'pointer',
    WebkitTapHighlightColor: 'transparent',
    touchAction: 'manipulation',
    transform: animate ? 'scale(0.4)' : 'scale(1)',
    opacity: animate ? 0 : 1,
    transition: animate ? `transform 0.7s ${SPRING_EASE}, opacity 0.4s ease` : 'none',
  });

  const canvas = h('canvas', { 'aria-hidden': 'true' }, {
    position: 'absolute',
    left: -CANVAS_PAD,
    top: -CANVAS_PAD,
    width: size + CANVAS_PAD * 2,
    height: size + CANVAS_PAD * 2,
    pointerEvents: 'none',
    zIndex: 3,
  });

  const body = h('div', { 'aria-hidden': 'true' }, {
    position: 'absolute',
    inset: 0,
    borderRadius: '50%',
    willChange: 'transform',
    pointerEvents: 'none',
  });
  const halo = h('div', {}, {
    position: 'absolute',
    inset: -6,
    borderRadius: '50%',
    background: `radial-gradient(closest-side, color-mix(in srgb, ${neonB} 55%, transparent), transparent)`,
    filter: 'blur(8px)',
    opacity: 0,
    transition: 'opacity 0.4s ease',
  });
  const glass = h('div', {}, {
    position: 'absolute',
    inset: 0,
    borderRadius: '50%',
    backgroundColor: tint,
    backgroundImage: 'linear-gradient(135deg, rgba(255,255,255,0.18), rgba(255,255,255,0.02) 50%, rgba(255,255,255,0.08))',
    // Perf: inside the rail the backdrop is already blurred by the rail itself, so a second
    // (nested) blur per button costs GPU time every frame for almost no visible change.
    ...(p.rail ? {} : { backdropFilter: backdrop, WebkitBackdropFilter: backdrop }),
  });
  const fill = h('div', {}, {
    position: 'absolute',
    inset: 0,
    borderRadius: '50%',
    background: `linear-gradient(135deg, ${neonA}, ${neonB})`,
    opacity: 0,
    transform: 'scale(0.4)',
    transition: `opacity 0.35s ease, transform 0.55s ${SPRING_EASE}`,
  });
  const edge = h('div', {}, {
    position: 'absolute',
    inset: 0,
    borderRadius: '50%',
    padding: 1,
    background: `linear-gradient(135deg, ${borderColor}, rgba(255,255,255,0.08) 50%, ${borderColor})`,
    WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
    WebkitMaskComposite: 'xor',
    maskComposite: 'exclude',
    opacity: 1,
    transition: 'opacity 0.3s ease',
  });
  const ringMask = `radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - ${RING_WIDTH}px))`;
  const ring = h('div', {}, {
    position: 'absolute',
    inset: -2,
    borderRadius: '50%',
    background: `conic-gradient(from 0deg, transparent 0deg, ${neonA} 90deg, #fff 140deg, ${neonB} 200deg, transparent 300deg)`,
    WebkitMask: ringMask,
    mask: ringMask,
    opacity: 0,
    animation: `${uid}-spin 2.2s linear infinite`,
    animationPlayState: 'paused',
    transition: 'opacity 0.35s ease',
    filter: `drop-shadow(0 0 4px ${neonB})`,
  });
  const icon = h('svg', { viewBox: '0 0 24 24', width: iconSize, height: iconSize }, {
    fill: iconColor,
    position: 'absolute',
    left: '50%',
    top: '50%',
    marginLeft: -iconSize / 2,
    marginTop: -iconSize / 2,
    overflow: 'visible',
    filter: 'none',
    transition: 'filter 0.3s ease',
  });
  for (const [tag, attrs] of ICONS[kind]) icon.appendChild(h(tag, { ...attrs, ns: 'svg' }));
  body.append(halo, glass, fill, edge, ring, icon);
  a.append(canvas, body);

  // The label sits beside the button (left/right) or above/below it (top/bottom) and
  // slides the last 10px into place when shown.
  const labelVertical = labelSide === 'top' || labelSide === 'bottom';
  const labelTransform = (shown) => {
    const away = shown ? 0 : labelSide === 'left' || labelSide === 'top' ? 10 : -10;
    return labelVertical
      ? `translateX(-50%) translateY(${away}px)`
      : `translateY(-50%) translateX(${away}px)`;
  };

  let label = null;
  if (labels) {
    label = h('div', { 'aria-hidden': 'true' });
    css(label, {
      position: 'absolute',
      ...(labelVertical
        ? { left: '50%', [labelSide === 'top' ? 'bottom' : 'top']: size + 12 }
        : { top: '50%', [labelSide === 'left' ? 'right' : 'left']: size + 12 }),
      transform: labelTransform(false),
      opacity: 0,
      transition: `opacity 0.3s ease, transform 0.5s ${SPRING_EASE}`,
      pointerEvents: 'none',
      whiteSpace: 'nowrap',
      padding: '7px 13px',
      borderRadius: 100,
      backgroundColor: tint,
      backgroundImage: 'linear-gradient(135deg, rgba(255,255,255,0.16), rgba(255,255,255,0.04))',
      // Perf: blur is switched on only while the label is shown (see setHover).
      backdropFilter: 'none',
      WebkitBackdropFilter: 'none',
      boxShadow: `0 0 0 1px rgba(255,255,255,0.14), 0 6px 24px -8px color-mix(in srgb, ${neonB} 60%, transparent)`,
      ...labelFont,
    });
    css(label, { color: labelColor, zIndex: 4 });
    label.textContent = LABELS[kind];
    a.appendChild(label);
  }
  parent.appendChild(a);

  // ---- hover state (React `active` state → direct style updates) ------------
  let active = false;
  const setActive = (on) => {
    if (on === active) return;
    active = on;
    halo.style.opacity = on ? '0.9' : '0';
    fill.style.opacity = on ? '0.92' : '0';
    fill.style.transform = on ? 'scale(1)' : 'scale(0.4)';
    edge.style.opacity = on ? '0' : '1';
    ring.style.opacity = on ? '1' : '0';
    ring.style.animationPlayState = on ? 'running' : 'paused';
    icon.style.fill = on ? p.iconHoverColor : iconColor;
    icon.style.filter = on ? 'drop-shadow(0 0 6px rgba(255,255,255,0.6))' : 'none';
    if (label) {
      label.style.opacity = on ? '1' : '0';
      label.style.backdropFilter = label.style.webkitBackdropFilter = on ? backdrop : 'none';
      label.style.transform = labelTransform(on);
    }
  };

  // ---- entrance --------------------------------------------------------------
  const show = () => {
    a.style.transform = 'scale(1)';
    a.style.opacity = '1';
  };
  let appearTimer = 0;
  let appearIO = null;
  if (!animate || prefersReducedMotion()) {
    show();
  } else {
    appearIO = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) {
        appearIO.disconnect();
        appearTimer = window.setTimeout(show, index * 110);
      }
    }, { threshold: 0.4 });
    appearIO.observe(a);
  }

  // ---- spring + particles ----------------------------------------------------
  const ctx = canvas.getContext('2d');
  let teardownFx = () => {};
  if (ctx) teardownFx = setupFx();

  function setupFx() {
    let alive = true;
    let raf = 0;
    let running = false;
    let tick = 0;
    const cs = size + CANVAS_PAD * 2;
    const dpr = dprCap();
    canvas.width = Math.round(cs * dpr);
    canvas.height = Math.round(cs * dpr);

    const particles = [];
    const ptr = { x: 0, y: 0, px: 0, py: 0, inside: false, down: false };
    // body offset / velocity, stretch / velocity, stretch angle,
    // icon parallax offset / velocity, press scale / velocity
    let ox = 0, oy = 0, vx = 0, vy = 0;
    let stretch = 0, stretchV = 0, angle = 0;
    let ix = 0, iy = 0, ivx = 0, ivy = 0;
    let scale = 1, scaleV = 0;

    const spriteA = makeDustSprite(neonA);
    const spriteB = makeDustSprite(neonB);

    const burst = (x, y, count, speed) => {
      if (dust <= 0) return;
      const n = Math.round(count * Math.min(2.5, dust));
      for (let i = 0; i < n; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = speed * (0.3 + Math.random() * 0.7);
        particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 1,
          decay: 0.94 + Math.random() * 0.035,
          size: 0.7 + Math.random() * 1.3,
          phase: Math.random() * Math.PI * 2,
          b: Math.random() < 0.5,
        });
      }
      if (particles.length > 120) particles.splice(0, particles.length - 120);
    };

    const frame = () => {
      if (!alive) return;
      tick++;
      const half = size / 2;
      const damp = 1 - 0.16 / Math.max(0.3, wobble);
      let nx = 0;
      let ny = 0;
      if (ptr.inside) {
        nx = (ptr.x - half) / half;
        ny = (ptr.y - half) / half;
        const d = Math.hypot(nx, ny);
        if (d > 1.2) { nx = (nx / d) * 1.2; ny = (ny / d) * 1.2; }
      }
      const reach = Math.hypot(nx, ny);
      vx = (vx + (nx * 5 * pull - ox) * 0.12) * damp;
      vy = (vy + (ny * 5 * pull - oy) * 0.12) * damp;
      ox += vx;
      oy += vy;
      const speed = Math.hypot(vx, vy);
      stretchV = (stretchV + (reach * 0.09 * pull + speed * 0.02 - stretch) * 0.12) * damp;
      stretch += stretchV;
      if (reach > 0.05) angle = Math.atan2(ny, nx);
      ivx = (ivx + (nx * 8 * pull - ix) * 0.1) * damp;
      ivy = (ivy + (ny * 8 * pull - iy) * 0.1) * damp;
      ix += ivx;
      iy += ivy;
      scaleV = (scaleV + ((ptr.down ? 0.9 : 1) - scale) * 0.2) * damp;
      scale += scaleV;

      const deg = (angle * 180) / Math.PI;
      body.style.transform =
        `translate3d(${ox.toFixed(2)}px, ${oy.toFixed(2)}px, 0) rotate(${deg.toFixed(2)}deg) ` +
        `scale(${((1 + stretch) * scale).toFixed(4)}, ${((1 - stretch * 0.55) * scale).toFixed(4)}) rotate(${(-deg).toFixed(2)}deg)`;
      icon.style.transform = `translate3d(${ix.toFixed(2)}px, ${iy.toFixed(2)}px, 0)`;

      if (ptr.inside && Math.hypot(ptr.x - ptr.px, ptr.y - ptr.py) > 3 && Math.random() < 0.6) {
        burst(ptr.x + CANVAS_PAD, ptr.y + CANVAS_PAD, 1, 0.5);
      }
      ptr.px = ptr.x;
      ptr.py = ptr.y;

      for (let i = particles.length - 1; i >= 0; i--) {
        const q = particles[i];
        q.x += q.vx;
        q.y += q.vy;
        q.vx *= 0.94;
        q.vy = q.vy * 0.94 - 0.015;
        q.life *= q.decay;
        if (q.life < 0.03) particles.splice(i, 1);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cs, cs);
      if (particles.length) {
        ctx.globalCompositeOperation = 'lighter';
        for (const q of particles) {
          const twinkle = 0.55 + 0.45 * Math.sin(q.phase + tick * 0.25);
          const s = q.size * 5 * (0.6 + 0.4 * q.life);
          ctx.globalAlpha = Math.min(1, q.life * twinkle);
          ctx.drawImage(q.b ? spriteB : spriteA, q.x - s / 2, q.y - s / 2, s, s);
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }

      const energy = Math.abs(ox) + Math.abs(oy) + Math.abs(vx) + Math.abs(vy) +
        Math.abs(stretch) * 20 + Math.abs(stretchV) * 20 + Math.abs(ix) + Math.abs(iy) +
        Math.abs(scale - 1) * 50 + Math.abs(scaleV) * 50;
      if (!ptr.inside && energy < 0.05 && particles.length === 0) {
        // Settle: clear transforms and stop the loop until the next interaction.
        body.style.transform = '';
        icon.style.transform = '';
        ox = oy = vx = vy = stretch = stretchV = ix = iy = ivx = ivy = scaleV = 0;
        scale = 1;
        running = false;
      } else {
        raf = requestAnimationFrame(frame);
      }
    };

    const wake = () => {
      if (!running && alive) {
        running = true;
        raf = requestAnimationFrame(frame);
      }
    };
    const locate = (e) => {
      const r = a.getBoundingClientRect();
      ptr.x = e.clientX - r.left;
      ptr.y = e.clientY - r.top;
    };
    const onEnter = (e) => {
      locate(e);
      ptr.px = ptr.x;
      ptr.py = ptr.y;
      ptr.inside = true;
      setActive(true);
      burst(ptr.x + CANVAS_PAD, ptr.y + CANVAS_PAD, 6, 1.2);
      wake();
    };
    const onMove = (e) => { locate(e); ptr.inside = true; wake(); };
    const onLeave = () => { ptr.inside = false; ptr.down = false; setActive(false); wake(); };
    const onDown = (e) => { locate(e); ptr.down = true; ptr.inside = true; wake(); };
    const onUp = () => {
      if (ptr.down) burst(CANVAS_PAD + size / 2, CANVAS_PAD + size / 2, 26, 2.6);
      ptr.down = false;
      if (!a.matches(':hover')) { ptr.inside = false; setActive(false); }
      wake();
    };
    const onFocus = () => { if (a.matches(':focus-visible')) setActive(true); };
    const onBlur = () => { if (!ptr.inside) setActive(false); };
    const map = [
      ['pointerenter', onEnter], ['pointermove', onMove], ['pointerleave', onLeave], ['pointercancel', onLeave],
      ['pointerdown', onDown], ['pointerup', onUp], ['focus', onFocus], ['blur', onBlur],
    ];
    for (const [t, fn] of map) a.addEventListener(t, fn);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      body.style.transform = '';
      icon.style.transform = '';
      for (const [t, fn] of map) a.removeEventListener(t, fn);
    };
  }

  return () => {
    appearIO?.disconnect();
    clearTimeout(appearTimer);
    teardownFx();
    a.remove();
  };
}
