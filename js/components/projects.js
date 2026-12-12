/*
 * Projects grid — vanilla port of the Framer "ProjectsGrid" code component.
 * Responsive CSS grid of 16:9 glass cards: image (or gradient-orb placeholder),
 * glass caption bar with title/subtitle + arrow, scroll-in reveal, and a
 * per-card canvas layer for hover zoom/tilt, jelly border wobble, neon trail
 * and dust particles. An optional header (eyebrow with neon dot + heading whose
 * *starred* words get a neon gradient) sits above the grid, scales with width
 * and fades in on scroll.
 *
 * Usage: const cleanup = mountProjects(document.getElementById('projects'), props)
 */

// Constants from the original module init.
const PAD = 26; // canvas/layer overflow around the card (px)
const SEG = 16; // border sample spacing (px)
const TRAIL_MAX = 48;
const TRAIL_STEP = 7;
const TRAIL_DECAY = 0.977;
const DUST_MAX = 220;

const INTER = '"Inter", "Inter Placeholder", sans-serif';
const DEFAULT_FONT = {
  fontFamily: INTER,
  fontSize: '16px',
  fontStyle: 'normal',
  fontWeight: 400,
  letterSpacing: '0em',
  lineHeight: '1em',
};

const HEADER_FONT = (size, weight, lineHeight) => ({
  ...DEFAULT_FONT,
  fontSize: size,
  fontWeight: weight,
  lineHeight,
});

const DEFAULTS = {
  eyebrow: 'Selected Work',
  heading: "Just a few products I've *designed* and helped *ship*.",
  accent: true,
  headerGap: 72,
  eyebrowFont: HEADER_FONT('16px', 400, '1em'),
  headingFont: HEADER_FONT('48px', 700, '1.4em'),
  eyebrowColor: 'rgba(255, 255, 255, 0.55)',
  headingColor: '#fff',
  items: [
    {
      title: 'Gnetaz.com',
      subtitle: 'E-Commerce',
      link: 'https://gnetaz.com/en',
      image: 'assets/images/project-gnetaz.jpg',
    },
    {
      title: 'Kadr360',
      subtitle: 'Website · HR management system',
      link: 'https://kadr360.com/',
      image: 'assets/images/project-kadr360.jpg',
    },
    {
      title: 'Avankart Control Paneı',
      subtitle: 'Control Paneı · B2B, B2C',
      link: 'https://www.behance.net/gallery/232704839/Avankart-Control-Panel-(2025)',
      image: 'assets/images/project-avankart-control.jpg',
    },
    {
      title: 'Avankart People',
      subtitle: 'Fintech · B2C',
      link: 'https://www.behance.net/gallery/232704027/Avankart-People-(2025)',
      image: 'assets/images/project-avankart-people.jpg',
    },
    {
      title: 'Avankart Partner',
      subtitle: 'QR system · B2B',
      link: 'https://www.behance.net/gallery/232698707/Avankart-Partner-(2025)',
      image: 'assets/images/project-avankart-partner.jpg',
    },
    {
      title: 'AzerTechnology',
      subtitle: 'IT Company',
      link: 'https://azertechnology.az/',
      image: 'assets/images/project-azertechnology.jpg',
    },
  ],
  minWidth: 400,
  gap: 28,
  aspect: '16/9',
  newTab: true,
  titleFont: DEFAULT_FONT,
  subtitleFont: DEFAULT_FONT,
  titleColor: '#fff',
  subtitleColor: 'rgba(255, 255, 255, 0.72)',
  captionTint: 'rgba(20, 22, 40, 0.35)',
  borderColor: 'rgba(255, 255, 255, 0.45)',
  blur: 16,
  borderRadius: 24,
  zoom: 0.06,
  pull: 1,
  wobble: 1,
  neon: 1,
  dust: 1,
  neonA: 'rgb(47, 123, 255)',
  neonB: 'rgb(155, 92, 255)',
  animate: true,
};

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

// --- tiny DOM helpers -------------------------------------------------------

const px = (v) => (typeof v === 'number' ? `${v}px` : v);
const PX_KEYS = new Set([
  'inset', 'left', 'right', 'top', 'bottom', 'width', 'height', 'gap',
  'borderRadius', 'padding', 'fontSize', 'columnGap', 'rowGap', 'paddingTop',
]);

function el(tag, style = {}, attrs = {}) {
  const node = document.createElement(tag);
  setStyle(node, style);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) node.setAttribute(k, v);
  }
  return node;
}

function setStyle(node, style) {
  for (const [k, v] of Object.entries(style)) {
    if (v === undefined || v === null) continue;
    const val = PX_KEYS.has(k) ? px(v) : v;
    if (k.startsWith('--') || k.includes('-')) node.style.setProperty(k, String(val));
    else node.style[k] = val;
  }
}

const imageSrc = (img) => (typeof img === 'string' ? img : img?.src);

function placeholderBg(a, b) {
  return (
    `radial-gradient(60% 70% at 25% 30%, color-mix(in srgb, ${a} 70%, transparent), transparent 70%), ` +
    `radial-gradient(55% 65% at 80% 75%, color-mix(in srgb, ${b} 75%, transparent), transparent 70%), #0b0d1a`
  );
}

// Offscreen radial sprite used for neon trail blobs and dust specks.
function makeSprite(color, size, hot) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const h = size / 2;
  const grad = g.createRadialGradient(h, h, 0, h, h, h);
  if (hot) {
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.18, color);
  } else {
    grad.addColorStop(0, color);
  }
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  g.globalCompositeOperation = 'destination-in';
  const mask = g.createRadialGradient(h, h, 0, h, h, h);
  mask.addColorStop(0, 'rgba(0,0,0,1)');
  mask.addColorStop(hot ? 0.3 : 0.45, hot ? 'rgba(0,0,0,0.6)' : 'rgba(0,0,0,0.7)');
  mask.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = mask;
  g.fillRect(0, 0, size, size);
  return c;
}

// --- card -------------------------------------------------------------------

function createCard(project, index, animate, p) {
  const {
    aspect, newTab, titleFont, subtitleFont, titleColor, subtitleColor,
    captionTint, borderColor, blur, borderRadius: radius, zoom, pull,
    wobble, neon, dust, neonA, neonB,
  } = p;

  const hasLink = !!project.link;
  const src = imageSrc(project.image);
  const transition = animate ? `opacity 0.8s ease, transform 0.9s ${EASE}` : 'none';
  const backdrop = `blur(${blur}px) saturate(1.6)`;
  const capRadius = Math.max(0, radius - 10);
  let revealed = !animate;

  // <a> root
  const card = el(
    'a',
    {
      position: 'relative',
      display: 'block',
      aspectRatio: aspect,
      borderRadius: radius,
      isolation: 'isolate',
      textDecoration: 'none',
      color: 'inherit',
      cursor: hasLink ? 'pointer' : 'default',
      touchAction: 'pan-y',
      WebkitTapHighlightColor: 'transparent',
      transform: revealed ? 'none' : 'translateY(36px)',
      transition,
      outline: 'none',
    },
    {
      href: project.link || undefined,
      target: hasLink && newTab ? '_blank' : undefined,
      rel: hasLink && newTab ? 'noopener noreferrer' : undefined,
      'aria-label': [project.title, project.subtitle].filter(Boolean).join(' — ') || undefined,
    }
  );

  // Visual layer (clipped; clip-path is replaced by the wobble polygon on hover)
  const layer = el(
    'div',
    {
      position: 'absolute',
      inset: -PAD,
      overflow: 'hidden',
      clipPath: `inset(${PAD}px round ${radius}px)`,
      WebkitClipPath: `inset(${PAD}px round ${radius}px)`,
      background: '#0b0d1a',
      opacity: revealed ? 1 : 0,
      transition,
      zIndex: 0,
    },
    { 'aria-hidden': 'true' }
  );

  // Blurred backdrop fill under the bleed area
  const bleed = el('div', {
    position: 'absolute',
    inset: 0,
    filter: 'blur(8px)',
    transform: 'scale(1.06)',
  });
  const fillStyle = { width: '100%', height: '100%', objectFit: 'cover', display: 'block' };
  if (src) {
    const bimg = el('img', fillStyle, { src, alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' });
    bleed.append(bimg);
  } else {
    bleed.append(el('div', { width: '100%', height: '100%', background: placeholderBg(neonA, neonB) }));
  }

  // Main image wrapper (zoom/tilt target)
  const imageWrap = el('div', {
    position: 'absolute',
    inset: PAD,
    borderRadius: radius,
    overflow: 'hidden',
    willChange: 'transform',
  });
  let mainImg = null;
  if (src) {
    mainImg = el(
      'img',
      {
        ...fillStyle,
        transform: revealed ? 'scale(1)' : 'scale(1.12)',
        transition: animate ? `transform 1.4s ${EASE}` : 'none',
      },
      { src, alt: project.title || '', loading: 'lazy', decoding: 'async', draggable: 'false' }
    );
    imageWrap.append(mainImg);
  } else {
    imageWrap.append(el('div', { width: '100%', height: '100%', background: placeholderBg(neonA, neonB) }));
  }

  const shade = el('div', {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '55%',
    background: 'linear-gradient(to top, rgba(5,6,15,0.55), rgba(5,6,15,0))',
    pointerEvents: 'none',
  });

  // CSS border fallback (hidden once the canvas stroke is live)
  const cssBorder = el('div', {
    position: 'absolute',
    inset: PAD,
    borderRadius: radius,
    padding: 1,
    background: `linear-gradient(135deg, ${borderColor}, rgba(255,255,255,0.08) 50%, ${borderColor})`,
    WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
    WebkitMaskComposite: 'xor',
    maskComposite: 'exclude',
  });

  layer.append(bleed, imageWrap, shade, cssBorder);

  const canvas = el(
    'canvas',
    {
      position: 'absolute',
      left: -PAD,
      top: -PAD,
      width: `calc(100% + ${PAD * 2}px)`,
      height: `calc(100% + ${PAD * 2}px)`,
      pointerEvents: 'none',
      zIndex: 1,
      opacity: revealed ? 1 : 0,
      transition,
    },
    { 'aria-hidden': 'true' }
  );

  // Caption
  const captionOuter = el('div', {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    zIndex: 2,
    opacity: revealed ? 1 : 0,
    transform: revealed ? 'none' : 'translateY(14px)',
    transition: animate ? `opacity 0.8s ease 0.15s, transform 0.9s ${EASE} 0.15s` : 'none',
    pointerEvents: 'none',
  });
  const caption = el('div', {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    gap: 14,
    padding: '14px 16px 14px 18px',
    borderRadius: capRadius,
    backgroundColor: captionTint,
    backgroundImage: 'linear-gradient(135deg, rgba(255,255,255,0.16), rgba(255,255,255,0.03) 50%, rgba(255,255,255,0.08))',
    backdropFilter: backdrop,
    WebkitBackdropFilter: backdrop,
    boxShadow: '0 8px 30px -10px rgba(0,0,0,0.5)',
    willChange: 'transform',
  });
  const captionBorder = el('div', {
    position: 'absolute',
    inset: 0,
    borderRadius: capRadius,
    padding: 1,
    background: `linear-gradient(135deg, ${borderColor}, rgba(255,255,255,0.06) 50%, ${borderColor})`,
    WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
    WebkitMaskComposite: 'xor',
    maskComposite: 'exclude',
    pointerEvents: 'none',
  });
  const text = el('div', { flex: '1 1 auto', minWidth: 0 });
  const truncate = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };
  const titleEl = el('div', { ...titleFont, color: titleColor, margin: 0, ...truncate });
  titleEl.textContent = project.title || '';
  text.append(titleEl);
  if (project.subtitle) {
    const subEl = el('div', { ...subtitleFont, color: subtitleColor, margin: '3px 0 0', ...truncate });
    subEl.textContent = project.subtitle;
    text.append(subEl);
  }
  caption.append(captionBorder, text);

  let arrow = null;
  if (hasLink) {
    arrow = el(
      'div',
      {
        flex: '0 0 38px',
        width: 38,
        height: 38,
        borderRadius: '50%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: `linear-gradient(135deg, ${neonA}, ${neonB})`,
        boxShadow: `0 0 16px color-mix(in srgb, ${neonB} 60%, transparent)`,
      },
      { 'aria-hidden': 'true' }
    );
    arrow.innerHTML =
      '<svg width="16" height="16" viewBox="0 0 16 16" fill="none">' +
      '<path d="M3 8h10M9 4l4 4-4 4" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    caption.append(arrow);
  }
  captionOuter.append(caption);
  card.append(layer, canvas, captionOuter);

  // --- reveal ---------------------------------------------------------------
  const reveal = () => {
    if (revealed) return;
    revealed = true;
    card.style.transform = 'none';
    layer.style.opacity = '1';
    canvas.style.opacity = '1';
    captionOuter.style.opacity = '1';
    captionOuter.style.transform = 'none';
    if (mainImg) mainImg.style.transform = 'scale(1)';
  };

  const cleanups = [];

  if (animate) {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (reduced) {
      reveal();
    } else {
      let timer = 0;
      const io = new IntersectionObserver(
        (entries) => {
          if (entries[0]?.isIntersecting) {
            io.disconnect();
            timer = window.setTimeout(reveal, (index % 3) * 110);
          }
        },
        { threshold: 0.15, rootMargin: '0px 0px -6% 0px' }
      );
      io.observe(card);
      cleanups.push(() => {
        io.disconnect();
        clearTimeout(timer);
      });
    }
  }

  cleanups.push(setupEffects());

  return { node: card, destroy: () => cleanups.forEach((fn) => fn && fn()) };

  // --- hover effects (canvas, wobble, tilt, neon, dust) -----------------------
  function setupEffects() {
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    let alive = true;
    let raf = 0;
    let running = false;
    let w = 0, h = 0; // card size
    let cw = 0, ch = 0; // canvas css size
    let dpr = 1;
    let glowR = 160;
    let neonR = 40;
    let hover = 0;
    let frame = 0;
    let trailActive = false;
    let lastX = 0, lastY = 0;
    const trail = [];
    const specks = [];
    const ptr = { x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, inside: false, fresh: true };

    // Border spring mesh
    let count = 0;
    let baseX = new Float32Array(), baseY = new Float32Array();
    let normX = new Float32Array(), normY = new Float32Array();
    let offX = new Float32Array(), offY = new Float32Array();
    let velX = new Float32Array(), velY = new Float32Array();
    let accX = new Float32Array(), accY = new Float32Array();

    // Image zoom/tilt spring
    let tx = 0, ty = 0, tvx = 0, tvy = 0, scale = 1, scaleV = 0;
    // Caption float spring
    let capX = 0, capY = 0, capVX = 0, capVY = 0;
    let cornerR = 0;
    let maxDisp = 0;
    let lastClip = '';
    let strokeGrad = null;

    const neonSpriteA = makeSprite(neonA, 128, false);
    const neonSpriteB = makeSprite(neonB, 128, false);
    const dustSpriteA = makeSprite(neonA, 32, true);
    const dustSpriteB = makeSprite(neonB, 32, true);

    const measure = () => {
      w = card.offsetWidth;
      h = card.offsetHeight;
      if (w === 0 || h === 0) return false;
      cw = w + PAD * 2;
      ch = h + PAD * 2;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
      glowR = Math.max(110, Math.min(220, Math.min(w, h) * 0.6));
      neonR = Math.max(34, Math.min(w, h) * 0.16);

      const r = Math.max(0, Math.min(radius, w / 2, h / 2));
      cornerR = r;
      maxDisp = 0;

      const x0 = PAD, y0 = PAD, x1 = PAD + w, y1 = PAD + h;
      const xs = [], ys = [], nxs = [], nys = [];
      const line = (ax, ay, bx, by, nx, ny) => {
        const len = Math.hypot(bx - ax, by - ay);
        const n = Math.max(1, Math.round(len / SEG));
        for (let i = 0; i < n; i++) {
          xs.push(ax + ((bx - ax) * i) / n);
          ys.push(ay + ((by - ay) * i) / n);
          nxs.push(nx);
          nys.push(ny);
        }
      };
      const corner = (cx, cy, start) => {
        if (r < 0.5) {
          xs.push(cx);
          ys.push(cy);
          const a = start + Math.PI / 4;
          nxs.push(Math.cos(a));
          nys.push(Math.sin(a));
          return;
        }
        const n = Math.max(8, Math.round((r * Math.PI) / 2 / 4));
        for (let i = 0; i < n; i++) {
          const a = start + (i / n) * (Math.PI / 2);
          xs.push(cx + Math.cos(a) * r);
          ys.push(cy + Math.sin(a) * r);
          nxs.push(Math.cos(a));
          nys.push(Math.sin(a));
        }
      };
      line(x0 + r, y0, x1 - r, y0, 0, -1);
      corner(x1 - r, y0 + r, -Math.PI / 2);
      line(x1, y0 + r, x1, y1 - r, 1, 0);
      corner(x1 - r, y1 - r, 0);
      line(x1 - r, y1, x0 + r, y1, 0, 1);
      corner(x0 + r, y1 - r, Math.PI / 2);
      line(x0, y1 - r, x0, y0 + r, -1, 0);
      corner(x0 + r, y0 + r, Math.PI);

      count = xs.length;
      baseX = Float32Array.from(xs);
      baseY = Float32Array.from(ys);
      normX = Float32Array.from(nxs);
      normY = Float32Array.from(nys);
      offX = new Float32Array(count);
      offY = new Float32Array(count);
      velX = new Float32Array(count);
      velY = new Float32Array(count);
      accX = new Float32Array(count);
      accY = new Float32Array(count);

      const k = Math.SQRT1_2;
      const diag = (w + h) * k;
      const mx = PAD + w / 2, my = PAD + h / 2;
      strokeGrad = ctx.createLinearGradient(
        mx - (k * diag) / 2, my - (k * diag) / 2,
        mx + (k * diag) / 2, my + (k * diag) / 2
      );
      strokeGrad.addColorStop(0, borderColor);
      strokeGrad.addColorStop(0.5, 'rgba(255,255,255,0.08)');
      strokeGrad.addColorStop(1, borderColor);
      lastClip = '';
      return true;
    };

    // 0..1 horizontal position across the card (neon A -> B blend)
    const mixAt = (x) => Math.min(1, Math.max(0, (x - PAD) / Math.max(1, w)));

    const spawnDust = (x, y) => {
      if (dust <= 0) return;
      let n = 2 * dust;
      const t = mixAt(x);
      while (n > 0 && !(n < 1 && Math.random() > n)) {
        --n;
        const a = Math.random() * Math.PI * 2;
        const sp = 0.6 * (0.3 + Math.random() * 0.7);
        specks.push({
          x: x + (Math.random() - 0.5) * 10,
          y: y + (Math.random() - 0.5) * 10,
          vx: Math.cos(a) * sp - ptr.vx * 0.08,
          vy: Math.sin(a) * sp - ptr.vy * 0.08,
          life: 1,
          decay: 0.955 + Math.random() * 0.03,
          size: 0.8 + Math.random() * 1.6,
          phase: Math.random() * Math.PI * 2,
          b: Math.random() < t,
        });
      }
      if (specks.length > DUST_MAX) specks.splice(0, specks.length - DUST_MAX);
    };

    const deformed = () => maxDisp > 0.15;

    const tracePath = () => {
      ctx.beginPath();
      if (!deformed()) {
        const r = cornerR;
        ctx.moveTo(PAD + r, PAD);
        ctx.arcTo(PAD + w, PAD, PAD + w, PAD + h, r);
        ctx.arcTo(PAD + w, PAD + h, PAD, PAD + h, r);
        ctx.arcTo(PAD, PAD + h, PAD, PAD, r);
        ctx.arcTo(PAD, PAD, PAD + w, PAD, r);
        ctx.closePath();
        return;
      }
      const last = count - 1;
      ctx.moveTo(
        (baseX[last] + offX[last] + baseX[0] + offX[0]) / 2,
        (baseY[last] + offY[last] + baseY[0] + offY[0]) / 2
      );
      for (let i = 0; i < count; i++) {
        const j = i === last ? 0 : i + 1;
        const x = baseX[i] + offX[i];
        const y = baseY[i] + offY[i];
        ctx.quadraticCurveTo(x, y, (x + baseX[j] + offX[j]) / 2, (y + baseY[j] + offY[j]) / 2);
      }
      ctx.closePath();
    };

    const applyClip = () => {
      let clip;
      if (!deformed()) {
        clip = `inset(${PAD}px round ${cornerR}px)`;
      } else {
        const last = count - 1;
        const pts = [];
        for (let i = 0; i < count; i++) {
          const prev = i === 0 ? last : i - 1;
          const next = i === last ? 0 : i + 1;
          const x = baseX[i] + offX[i];
          const y = baseY[i] + offY[i];
          const sx = (baseX[prev] + offX[prev] + x) / 2;
          const sy = (baseY[prev] + offY[prev] + y) / 2;
          const ex = (x + baseX[next] + offX[next]) / 2;
          const ey = (y + baseY[next] + offY[next]) / 2;
          pts.push(`${sx.toFixed(2)}px ${sy.toFixed(2)}px`);
          // quadratic bezier midpoint
          const mx = 0.25 * sx + 0.5 * x + 0.25 * ex;
          const my = 0.25 * sy + 0.5 * y + 0.25 * ey;
          pts.push(`${mx.toFixed(2)}px ${my.toFixed(2)}px`);
        }
        clip = `polygon(${pts.join(',')})`;
      }
      if (clip !== lastClip) {
        lastClip = clip;
        layer.style.clipPath = clip;
        layer.style.webkitClipPath = clip;
      }
    };

    const draw = () => {
      if (count === 0) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cw, ch);

      if (trail.length || specks.length || hover > 0.01) {
        ctx.save();
        tracePath();
        ctx.clip();

        if (neon > 0 && trail.length) {
          const size = neonR * 2;
          const base = 0.22 * neon;
          for (let i = 0; i < trail.length; i++) {
            const t = trail[i];
            const mix = mixAt(t.x);
            const a = base * t.life;
            const x = t.x - neonR;
            const y = t.y - neonR;
            if (mix < 0.98) {
              ctx.globalAlpha = a * (1 - mix);
              ctx.drawImage(neonSpriteA, x, y, size, size);
            }
            if (mix > 0.02) {
              ctx.globalAlpha = a * mix;
              ctx.drawImage(neonSpriteB, x, y, size, size);
            }
          }
          ctx.globalAlpha = 1;
        }

        if (specks.length) {
          ctx.globalCompositeOperation = 'lighter';
          for (let i = 0; i < specks.length; i++) {
            const s = specks[i];
            const twinkle = 0.55 + 0.45 * Math.sin(s.phase + frame * 0.25);
            const size = s.size * 5 * (0.6 + 0.4 * s.life);
            ctx.globalAlpha = Math.min(1, s.life * twinkle * 0.9);
            ctx.drawImage(s.b ? dustSpriteB : dustSpriteA, s.x - size / 2, s.y - size / 2, size, size);
          }
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'source-over';
        }

        if (hover > 0.01) {
          const g = ctx.createRadialGradient(ptr.x, ptr.y, 0, ptr.x, ptr.y, glowR);
          g.addColorStop(0, `rgba(255,255,255,${0.14 * hover})`);
          g.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, cw, ch);
        }
        ctx.restore();
      }

      if (strokeGrad) {
        tracePath();
        ctx.lineWidth = 1;
        ctx.strokeStyle = strokeGrad;
        ctx.stroke();
      }

      applyClip();
      imageWrap.style.transform =
        tx || ty || scale !== 1
          ? `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`
          : '';
      caption.style.transform =
        capX || capY ? `translate3d(${capX.toFixed(2)}px, ${capY.toFixed(2)}px, 0)` : '';
      if (arrow) {
        arrow.style.transform = `rotate(${(-45 * hover).toFixed(2)}deg) scale(${(1 + 0.08 * hover).toFixed(3)})`;
      }
    };

    const TENSION = 0.22;

    // Integrates all springs; returns total "energy" so the loop can idle.
    const simulate = () => {
      const damp = 1 - 0.09 / Math.max(0.3, wobble);
      const glowR2 = glowR * glowR;
      const dragK = 0.07 * pull;
      const pushK = 0.4 * pull;

      for (let i = 0; i < count; i++) {
        const prev = i === 0 ? count - 1 : i - 1;
        const next = i === count - 1 ? 0 : i + 1;
        let fx = -0.05 * offX[i] + TENSION * (offX[prev] + offX[next] - 2 * offX[i]);
        let fy = -0.05 * offY[i] + TENSION * (offY[prev] + offY[next] - 2 * offY[i]);
        if (ptr.inside && pull > 0) {
          const dx = ptr.x - baseX[i];
          const dy = ptr.y - baseY[i];
          const d2 = dx * dx + dy * dy;
          if (d2 < glowR2) {
            let f = 1 - Math.sqrt(d2) / glowR;
            f *= f;
            fx += ptr.vx * f * dragK + normX[i] * f * pushK;
            fy += ptr.vy * f * dragK + normY[i] * f * pushK;
          }
        }
        accX[i] = fx;
        accY[i] = fy;
      }

      let energy = 0;
      maxDisp = 0;
      for (let i = 0; i < count; i++) {
        velX[i] = (velX[i] + accX[i]) * damp;
        velY[i] = (velY[i] + accY[i]) * damp;
        offX[i] += velX[i];
        offY[i] += velY[i];
        const len = Math.sqrt(offX[i] * offX[i] + offY[i] * offY[i]);
        if (len > 22) {
          const k = 22 / len;
          offX[i] *= k;
          offY[i] *= k;
        }
        const d = Math.abs(offX[i]) + Math.abs(offY[i]);
        if (d > maxDisp) maxDisp = d;
        energy += d + Math.abs(velX[i]) + Math.abs(velY[i]);
      }

      // Image parallax + zoom
      const tDamp = 1 - 0.14 / Math.max(0.3, wobble);
      let gx = 0, gy = 0, gs = 1;
      if (ptr.inside) {
        gx = -((ptr.x - PAD) / Math.max(1, w) - 0.5) * 16;
        gy = -((ptr.y - PAD) / Math.max(1, h) - 0.5) * 12;
        gs = 1 + zoom;
      }
      tvx = (tvx + (gx - tx) * 0.05) * tDamp;
      tvy = (tvy + (gy - ty) * 0.05) * tDamp;
      scaleV = (scaleV + (gs - scale) * 0.06) * tDamp;
      tx += tvx;
      ty += tvy;
      scale += scaleV;

      // Caption float
      let cx = 0, cy = 0;
      if (ptr.inside) {
        cx = ((ptr.x - PAD - w / 2) / Math.max(1, w)) * 6 * pull;
        cy = -6 + ((ptr.y - PAD - h / 2) / Math.max(1, h)) * 4 * pull;
        cx += ptr.vx * 0.15 * pull;
        cy += ptr.vy * 0.15 * pull;
      }
      const cDamp = 1 - 0.16 / Math.max(0.3, wobble);
      capVX = (capVX + (cx - capX) * 0.07) * cDamp;
      capVY = (capVY + (cy - capY) * 0.07) * cDamp;
      capX = Math.max(-12, Math.min(12, capX + capVX));
      capY = Math.max(-14, Math.min(10, capY + capVY));

      energy +=
        Math.abs(capX) + Math.abs(capY) + Math.abs(capVX) + Math.abs(capVY) +
        Math.abs(tx) + Math.abs(ty) + Math.abs(tvx) + Math.abs(tvy) +
        Math.abs(scale - 1) * 200 + Math.abs(scaleV) * 200;
      return energy;
    };

    const tick = () => {
      if (!alive) return;
      frame++;

      let dx = 0, dy = 0;
      if (ptr.inside && !ptr.fresh) {
        dx = ptr.x - ptr.px;
        dy = ptr.y - ptr.py;
      }
      ptr.fresh = false;
      dx = Math.max(-30, Math.min(30, dx));
      dy = Math.max(-30, Math.min(30, dy));
      ptr.vx = ptr.vx * 0.6 + dx * 0.4;
      ptr.vy = ptr.vy * 0.6 + dy * 0.4;
      ptr.px = ptr.x;
      ptr.py = ptr.y;
      hover += ((ptr.inside ? 1 : 0) - hover) * 0.12;

      if (ptr.inside && (neon > 0 || dust > 0)) {
        if (!trailActive) {
          lastX = ptr.x;
          lastY = ptr.y;
          trailActive = true;
        }
        const ddx = ptr.x - lastX;
        const ddy = ptr.y - lastY;
        const dist = Math.sqrt(ddx * ddx + ddy * ddy);
        if (dist >= TRAIL_STEP) {
          const steps = Math.min(6, Math.floor(dist / TRAIL_STEP));
          for (let i = 1; i <= steps; i++) {
            const x = lastX + (ddx * i) / steps;
            const y = lastY + (ddy * i) / steps;
            if (neon > 0) trail.push({ x, y, life: 1 });
            spawnDust(x, y);
          }
          lastX = ptr.x;
          lastY = ptr.y;
          if (trail.length > TRAIL_MAX) trail.splice(0, trail.length - TRAIL_MAX);
        }
      } else {
        trailActive = false;
      }

      for (let i = trail.length - 1; i >= 0; i--) {
        trail[i].life *= TRAIL_DECAY;
        if (trail[i].life < 0.02) trail.splice(i, 1);
      }
      for (let i = specks.length - 1; i >= 0; i--) {
        const s = specks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.vx *= 0.95;
        s.vy = s.vy * 0.95 - 0.012;
        s.life *= s.decay;
        if (s.life < 0.03) specks.splice(i, 1);
      }

      const energy = simulate();
      if (!ptr.inside && energy < 0.4 && hover < 0.01 && trail.length === 0 && specks.length === 0) {
        // Settle: snap everything to rest and stop the loop.
        offX.fill(0); offY.fill(0); velX.fill(0); velY.fill(0);
        tx = ty = tvx = tvy = scaleV = 0;
        scale = 1;
        capX = capY = capVX = capVY = 0;
        maxDisp = 0;
        hover = 0;
        draw();
        running = false;
      } else {
        draw();
        raf = requestAnimationFrame(tick);
      }
    };

    const start = () => {
      if (!running && alive && count !== 0) {
        running = true;
        raf = requestAnimationFrame(tick);
      }
    };

    const setPtr = (e) => {
      const r = card.getBoundingClientRect();
      ptr.x = e.clientX - r.left + PAD;
      ptr.y = e.clientY - r.top + PAD;
    };
    const onEnter = (e) => {
      setPtr(e);
      ptr.px = ptr.x;
      ptr.py = ptr.y;
      ptr.fresh = true;
      ptr.inside = true;
      start();
    };
    const onMove = (e) => {
      setPtr(e);
      ptr.inside = true;
      start();
    };
    const onLeave = () => {
      ptr.inside = false;
    };

    card.addEventListener('pointerenter', onEnter);
    card.addEventListener('pointermove', onMove);
    card.addEventListener('pointerdown', onMove);
    card.addEventListener('pointerleave', onLeave);
    card.addEventListener('pointercancel', onLeave);

    const refresh = () => {
      if (alive && measure()) {
        draw();
        cssBorder.style.opacity = '0';
      }
    };
    refresh();

    let resizeRaf = 0;
    const ro = new ResizeObserver(() => {
      if (!resizeRaf) {
        resizeRaf = requestAnimationFrame(() => {
          resizeRaf = 0;
          refresh();
        });
      }
    });
    ro.observe(card);

    return () => {
      alive = false;
      cssBorder.style.opacity = '1';
      cancelAnimationFrame(raf);
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      ro.disconnect();
      imageWrap.style.transform = '';
      caption.style.transform = '';
      card.removeEventListener('pointerenter', onEnter);
      card.removeEventListener('pointermove', onMove);
      card.removeEventListener('pointerdown', onMove);
      card.removeEventListener('pointerleave', onLeave);
      card.removeEventListener('pointercancel', onLeave);
    };
  }
}

// --- grid -------------------------------------------------------------------

// --- header (eyebrow + heading) ----------------------------------------------

const HEADER_WIDE_MIN = 900; // header goes two-column at this width
const HEADER_BASE = 1200; // header type scales by width / 1200 ...
const HEADER_MIN_SCALE = 0.74; // ... but never below this

// "*word*" → accent-styled span.
function accentText(parent, text, accentStyle) {
  for (const part of (text || '').split(/(\*[^*]+\*)/g)) {
    if (!part) continue;
    const isAccent = part.startsWith('*') && part.endsWith('*') && part.length > 2;
    const span = el('span', isAccent && accentStyle ? accentStyle : {});
    span.textContent = isAccent ? part.slice(1, -1) : part;
    parent.append(span);
  }
}

function fontSizeOf(f, fallback) {
  const v = f?.fontSize;
  const n = typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v) : fallback;
  return isFinite(n) ? n : fallback;
}

function createHeader(p, animate) {
  const { eyebrow, heading, accent, eyebrowFont, headingFont, eyebrowColor, headingColor, neonA, neonB } = p;
  const reveal = (on, delay) => ({
    opacity: on ? '1' : '0',
    transform: on ? 'none' : 'translateY(18px)',
    transition: animate ? `opacity 0.8s ease ${delay}s, transform 0.9s ${EASE} ${delay}s` : 'none',
  });
  const accentStyle = accent
    ? {
        backgroundImage: `linear-gradient(100deg, color-mix(in srgb, ${neonA} 50%, white), color-mix(in srgb, ${neonB} 55%, white))`,
        WebkitBackgroundClip: 'text',
        backgroundClip: 'text',
        color: 'transparent',
      }
    : null;

  const wrap = el('div', { display: 'grid', rowGap: 18, alignItems: 'end' });
  let eyebrowEl = null;
  if (eyebrow) {
    eyebrowEl = el('div', {
      ...eyebrowFont,
      color: eyebrowColor,
      display: 'flex',
      alignItems: 'center',
      gap: 10,
      margin: '0',
    });
    eyebrowEl.append(
      el(
        'span',
        {
          width: 6,
          height: 6,
          borderRadius: '50%',
          background: `linear-gradient(135deg, ${neonA}, ${neonB})`,
          boxShadow: `0 0 8px color-mix(in srgb, ${neonB} 70%, transparent)`,
        },
        { 'aria-hidden': 'true' }
      ),
      document.createTextNode(eyebrow)
    );
  }
  const spacer = eyebrowEl ? null : el('div'); // keeps the heading in column 2 when wide
  let headingEl = null;
  if (heading) {
    headingEl = el('h2', { ...headingFont, color: headingColor, margin: '0' });
    accentText(headingEl, heading, accentStyle);
  }

  let width = HEADER_BASE;
  let revealed = !animate;
  function render() {
    const wide = width >= HEADER_WIDE_MIN;
    const k = Math.max(HEADER_MIN_SCALE, Math.min(1, width / HEADER_BASE));
    setStyle(wrap, {
      gridTemplateColumns: wide ? 'minmax(0, 5fr) minmax(0, 7fr)' : '1fr',
      columnGap: 64 * k,
    });
    const kids = [eyebrowEl || (wide ? spacer : null), headingEl].filter(Boolean);
    if (kids.length !== wrap.children.length || kids.some((c, i) => wrap.children[i] !== c)) {
      wrap.replaceChildren(...kids);
    }
    if (eyebrowEl) {
      setStyle(eyebrowEl, {
        fontSize: fontSizeOf(eyebrowFont, 13) * k,
        alignSelf: wide ? 'start' : 'auto',
        paddingTop: wide ? 14 * k : 0,
        ...reveal(revealed, 0),
      });
    }
    if (headingEl) {
      setStyle(headingEl, { fontSize: fontSizeOf(headingFont, 44) * k, ...reveal(revealed, 0.08) });
    }
  }
  render();
  return {
    node: wrap,
    scale: () => Math.max(HEADER_MIN_SCALE, Math.min(1, width / HEADER_BASE)),
    setWidth(w) {
      if (w !== width) {
        width = w;
        render();
      }
    },
    reveal() {
      if (!revealed) {
        revealed = true;
        render();
      }
    },
  };
}

// --- mount ---------------------------------------------------------------------

export function mountProjects(root, props = {}) {
  const p = {
    ...DEFAULTS,
    ...props,
    titleFont: { ...DEFAULT_FONT, ...(props.titleFont || {}) },
    subtitleFont: { ...DEFAULT_FONT, ...(props.subtitleFont || {}) },
    eyebrowFont: { ...DEFAULTS.eyebrowFont, ...(props.eyebrowFont || {}) },
    headingFont: { ...DEFAULTS.headingFont, ...(props.headingFont || {}) },
  };
  const items = Array.isArray(p.items) ? p.items : [];
  const animate = p.animate !== false;
  const hasHeader = !!(p.eyebrow || p.heading);
  const header = hasHeader ? createHeader(p, animate) : null;

  const outer = el('div', {
    width: '100%',
    ...(p.style || {}),
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column',
  });

  const grid = el('div', {
    display: 'grid',
    gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${p.minWidth}px), 1fr))`,
    gap: p.gap,
  });

  const cards = items.map((item, i) =>
    createCard(item || { title: '', subtitle: '', link: '' }, i, animate, p)
  );
  cards.forEach((c) => grid.append(c.node));
  if (header) outer.append(header.node);
  outer.append(grid);
  root.append(outer);

  // Header gap and type scale follow the component's width.
  const applyGap = () => {
    outer.style.gap = hasHeader ? `${(p.headerGap ?? 72) * header.scale()}px` : '0px';
  };
  const measure = () => {
    header?.setWidth(outer.offsetWidth);
    applyGap();
  };
  measure();
  const ro = new ResizeObserver(measure);
  ro.observe(outer);

  // Header reveal on scroll.
  let io = null;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  if (header) {
    if (!animate || reduced) {
      header.reveal();
    } else {
      io = new IntersectionObserver(
        (entries, obs) => {
          if (entries[0]?.isIntersecting) {
            header.reveal();
            obs.disconnect();
          }
        },
        { threshold: 0.15, rootMargin: '0px 0px -8% 0px' }
      );
      io.observe(outer);
    }
  }

  return () => {
    ro.disconnect();
    io?.disconnect();
    cards.forEach((c) => c.destroy());
    outer.remove();
  };
}
