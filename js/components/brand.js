/*
 * Header brand: hand-written "Ro." mark + name / role.
 * Vanilla port of the Framer code component `ke`: the stroke writes itself on
 * load (stroke-dash animation, then the gradient dot pops in), optionally
 * re-writes on hover, and the dot glows on hover. Name + role fade/slide in.
 * Respects prefers-reduced-motion (no write animation; mark shown complete).
 * Font family is inherited from the page CSS (Inter).
 *
 * Usage: const cleanup = mountBrand(document.querySelector('#brand'), { link: '/' });
 */
import { css, h, prefersReducedMotion } from './shared/fx.js';
import { MARK_PATH, MARK_TRANSFORM, MARK_DOT, MARK_BOX, SVG_NS, createWriter } from './shared/ro-mark.js';

export const BRAND_DEFAULTS = {
  name: 'Ramin Orujov',
  role: 'Product Designer',
  showName: true,
  showRole: true,
  markSize: 30,
  weight: 2.4,
  gap: 12,
  link: '',
  nameFont: { fontSize: '16px', fontStyle: 'normal', fontWeight: 400, letterSpacing: '0em', lineHeight: '1em' },
  roleFont: { fontSize: '16px', fontStyle: 'normal', fontWeight: 400, letterSpacing: '0em', lineHeight: '1em' },
  nameColor: '#fff',
  roleColor: 'rgba(255, 255, 255, 0.55)',
  markColor: 'rgb(255, 255, 255)',
  write: true,
  rewrite: true,
  neonA: 'rgb(47, 123, 255)',
  neonB: 'rgb(155, 92, 255)',
  style: null,
};

let uidCounter = 0;

const svgEl = (tag, attrs) => {
  const el = document.createElementNS(SVG_NS, tag);
  for (const k in attrs) if (attrs[k] != null) el.setAttribute(k, String(attrs[k]));
  return el;
};

export function mountBrand(root, props = {}) {
  const p = { ...BRAND_DEFAULTS, ...props };
  const {
    name, role, showName, showRole, markSize, weight, gap, link,
    nameFont, roleFont, nameColor, roleColor, markColor, write, rewrite, neonA, neonB,
  } = p;

  const uid = `lg${++uidCounter}`;
  // `V`: animate the initial write (decided once at mount, like the first render).
  const animateWrite = write && !prefersReducedMotion();

  /* Wrapper (<a> when linked) */
  const wrap = h(link ? 'a' : 'div', { href: link || undefined, class: uid, 'aria-label': name || 'Logo' });
  css(wrap, {
    ...(p.style || {}),
    display: 'inline-flex',
    alignItems: 'center',
    gap,
    textDecoration: 'none',
    cursor: link ? 'pointer' : 'default',
    WebkitTapHighlightColor: 'transparent',
    userSelect: 'none',
  });

  const styleEl = document.createElement('style');
  styleEl.textContent = `
                .${uid} .${uid}-dot { transition: filter 0.4s ease; }
                .${uid}:hover .${uid}-dot {
                    filter: drop-shadow(0 0 3px ${neonA}) drop-shadow(0 0 7px ${neonB});
                }
            `;
  wrap.append(styleEl);

  /* Mark */
  const svg = svgEl('svg', {
    viewBox: `${MARK_BOX.x} ${MARK_BOX.y} ${MARK_BOX.w} ${MARK_BOX.h}`,
    width: (markSize * MARK_BOX.w) / MARK_BOX.h,
    height: markSize,
    fill: 'none',
    'aria-hidden': 'true',
  });
  css(svg, { flex: '0 0 auto', overflow: 'visible' });

  const defs = svgEl('defs', {});
  const grad = svgEl('linearGradient', {
    id: `${uid}-d`,
    x1: MARK_DOT.cx - MARK_DOT.r,
    y1: MARK_DOT.cy - MARK_DOT.r,
    x2: MARK_DOT.cx + MARK_DOT.r,
    y2: MARK_DOT.cy + MARK_DOT.r,
    gradientUnits: 'userSpaceOnUse',
  });
  grad.append(svgEl('stop', { offset: '0', 'stop-color': neonA }), svgEl('stop', { offset: '1', 'stop-color': neonB }));
  defs.append(grad);

  const g = svgEl('g', { transform: MARK_TRANSFORM });
  const path = svgEl('path', {
    d: MARK_PATH,
    pathLength: 1,
    stroke: markColor,
    'stroke-width': weight,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });
  // Hidden (offset 1) until the write starts; complete otherwise.
  css(path, { strokeDasharray: '1', strokeDashoffset: animateWrite ? '1' : '0' });
  g.append(path);

  const dot = svgEl('circle', { class: `${uid}-dot`, cx: MARK_DOT.cx, cy: MARK_DOT.cy, r: MARK_DOT.r, fill: `url(#${uid}-d)` });
  css(dot, { transformBox: 'fill-box', transformOrigin: '50% 50%' });

  svg.append(defs, g, dot);
  wrap.append(svg);

  /* Name + role */
  let text = null;
  if (showName && (name || (showRole && role))) {
    text = h('span');
    css(text, {
      display: 'flex',
      flexDirection: 'column',
      gap: 2,
      lineHeight: 1.15,
      opacity: write ? 0 : 1,
      transform: write ? 'translateX(-6px)' : 'none',
      transition: 'opacity 0.8s ease 0.6s, transform 0.9s cubic-bezier(0.22, 1, 0.36, 1) 0.6s',
    });
    if (name) {
      const n = h('span');
      css(n, { ...nameFont, color: nameColor, whiteSpace: 'nowrap' });
      n.textContent = name;
      text.append(n);
    }
    if (showRole && role) {
      const r = h('span');
      css(r, { ...roleFont, color: roleColor, whiteSpace: 'nowrap' });
      r.textContent = role;
      text.append(r);
    }
    wrap.append(text);
  }

  root.append(wrap);

  /* Effect: write on mount, then reveal the text */
  const writeMark = createWriter(path, dot);
  if (write && !prefersReducedMotion()) writeMark(1500);
  if (text) {
    void text.offsetWidth; // commit the hidden state so the reveal transitions
    text.style.opacity = '1';
    text.style.transform = 'none';
  }
  path.style.strokeDashoffset = '0'; // post-reveal render state (WAAPI fill overrides while writing)

  /* Re-write on hover */
  const onEnter = () => {
    if (rewrite && !prefersReducedMotion()) writeMark(900);
  };
  wrap.addEventListener('pointerenter', onEnter);

  return () => {
    wrap.removeEventListener('pointerenter', onEnter);
    writeMark.cancel();
    wrap.remove();
  };
}
