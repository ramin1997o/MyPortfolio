/*
 * Contact panel at the end of the page: one flat block of the accent colour, closed
 * by the hand-written "Ro." signature, which writes itself when the panel appears.
 * Edit the text in TITLE; styles: css/styles.css ("Contact").
 *
 * Usage: const cleanup = mountCta(rootEl, { ctaLink });
 */
import { node } from './shared/dom.js';
import { mountGradientButton } from './gradient-button.js';
import { mountSocialRail } from './social-rail.js';
import { MARK_PATH, MARK_TRANSFORM, MARK_DOT, MARK_BOX, SVG_NS, createWriter } from './shared/ro-mark.js';

// The hero's button and the icon rail, recoloured for the blue panel: white where they
// are blue elsewhere, so their hover effects stay visible.
const BUTTON = { label: "Let's Talk", fillA: '#ffffff', fillB: '#e3eaff', textColor: '#14151a', padding: '24px 44px' };
const RAIL = {
  direction: 'row', labelSide: 'bottom', tint: 'rgba(255, 255, 255, 0.1)',
  neonA: 'rgb(255, 255, 255)', neonB: 'rgb(222, 231, 255)', iconHoverColor: '#2456f0',
};
const ICON_COUNT = 6;

const TITLE = ['Have a project in mind?', "Let's build something great together."];

function signature() {
  const make = (tag, attrs) => {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    return el;
  };
  const svg = make('svg', { class: 'contact__sign', viewBox: `${MARK_BOX.x} ${MARK_BOX.y} ${MARK_BOX.w} ${MARK_BOX.h}`, fill: 'none', 'aria-hidden': 'true' });
  const path = make('path', { d: MARK_PATH, transform: MARK_TRANSFORM, pathLength: 1, stroke: 'currentColor', 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  path.style.strokeDasharray = '1';
  const dot = make('circle', { cx: MARK_DOT.cx, cy: MARK_DOT.cy, r: MARK_DOT.r, fill: 'currentColor' });
  dot.style.cssText = 'transform-box:fill-box;transform-origin:50% 50%';
  svg.append(path, dot);
  return { svg, write: createWriter(path, dot) };
}

export function mountCta(root, { ctaLink = '' } = {}) {
  const { svg, write } = signature();
  const talk = node('div', { class: 'contact__talk' });
  const social = node('nav', { class: 'contact__social', 'aria-label': 'Social links' });
  const panel = node('div', { class: 'contact' },
    node('h2', { class: 'contact__title' }, TITLE[0], node('br'), TITLE[1]),
    node('div', { class: 'contact__actions' }, talk, social),
    svg);
  root.append(panel);
  const unmountTalk = mountGradientButton(talk, { ...BUTTON, link: ctaLink });

  // One row of 48px icons (the box is then 64px tall, like the button). Phones: the box
  // spans the panel and the icons shrink to fit. Breakpoints match styles.css.
  const phone = window.matchMedia('(max-width: 539.98px)');
  const tablet = window.matchMedia('(max-width: 1199.98px)');
  let unmountRail = null;
  let railKey = '';
  const fitRail = () => {
    const cs = getComputedStyle(panel);
    const room = panel.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    if (!(room > 0)) return;
    const gap = tablet.matches ? 6 : 14;
    // Row = icons + gaps + the box's own padding (16% of an icon on each side).
    const size = Math.min(48, Math.floor((room - (ICON_COUNT - 1) * gap - 2) / (ICON_COUNT + 0.32)));
    const key = `${size}/${gap}/${phone.matches}`;
    if (key === railKey) return;
    railKey = key;
    unmountRail?.();
    unmountRail = mountSocialRail(social, {
      ...RAIL, size, gap, iconSize: Math.round(size * 0.46),
      style: phone.matches ? { width: '100%', justifyContent: 'space-between' } : null,
    });
  };
  fitRail();
  const ro = new ResizeObserver(fitRail);
  ro.observe(panel);

  let io = null;
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    io = new IntersectionObserver((entries) => {
      if (!entries[0].isIntersecting) return;
      io.disconnect();
      write(1600);
    }, { threshold: 0.6 });
    io.observe(svg);
  }
  return () => { io?.disconnect(); ro.disconnect(); unmountTalk(); unmountRail?.(); write.cancel(); panel.remove(); };
}
