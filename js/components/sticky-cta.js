/*
 * Sticky contact bar: a small floating pill fixed to the bottom of the screen with
 * "Let's Talk" and "Download CV" (the same jelly buttons as in the hero, smaller).
 *
 * It stays hidden while the hero's own buttons are on screen, slides up from the
 * bottom once they have scrolled away, and hides again when the contact section at
 * the end of the page is reached (that section has its own "Let's Talk").
 *
 * Styles live in css/styles.css ("Sticky contact bar").
 *
 * Usage: const cleanup = mountStickyCta(rootEl, { talkLink, cvLink, ...overrides });
 */
import { mountGradientButton, GRADIENT_BUTTON_DEFAULTS } from './gradient-button.js';
import { mountGlassButton, GLASS_BUTTON_DEFAULTS } from './glass-button.js';

const DEFAULTS = {
  text: 'Have a project in mind?',
  talkLabel: "Let's Talk",
  talkLink: '',
  cvLabel: 'Download CV',
  cvLink: '',
  compact: false, // phones: tighter buttons
  showAfter: '.hero__actions', // appears once this element has scrolled out above the screen
  hideAt: '#contact', // hides again while this element is on screen
};

export function mountStickyCta(root, props = {}) {
  const p = { ...DEFAULTS, ...props };

  root.classList.add('sticky-cta');
  root.setAttribute('role', 'complementary');
  root.setAttribute('aria-label', 'Quick contact');

  const text = document.createElement('p');
  text.className = 'sticky-cta__text';
  text.textContent = p.text;

  const talk = document.createElement('div');
  talk.className = 'sticky-cta__btn';
  const cv = document.createElement('div');
  cv.className = 'sticky-cta__btn';

  root.append(text, talk, cv);

  const padding = p.compact ? '15px 12px' : '15px 28px';
  const unmountTalk = mountGradientButton(talk, {
    label: p.talkLabel,
    link: p.talkLink,
    padding,
    font: { ...GRADIENT_BUTTON_DEFAULTS.font, fontSize: '15px' },
  });
  const unmountCv = mountGlassButton(cv, {
    label: p.cvLabel,
    link: p.cvLink,
    download: true,
    padding,
    font: { ...GLASS_BUTTON_DEFAULTS.font, fontSize: '15px' },
  });

  // ---- visibility ---------------------------------------------------------------
  let pastHero = false;
  let atEnd = false;
  let menuOpen = false; // the phone menu covers the bar

  const render = () => {
    const visible = pastHero && !atEnd;
    root.classList.toggle('is-visible', visible);
    // Keep the hidden bar out of the tab order and away from screen readers.
    root.inert = !visible || menuOpen;
  };
  render();

  const onMenu = (event) => { menuOpen = event.detail.open; render(); };
  window.addEventListener('sitemenu', onMenu);

  const observers = [];
  const observe = (selector, options, onEntry) => {
    const target = selector && document.querySelector(selector);
    if (!target) return false;
    const io = new IntersectionObserver((entries) => {
      onEntry(entries[entries.length - 1]);
      render();
    }, options);
    io.observe(target);
    observers.push(io);
    return true;
  };

  // "Past the hero" = its buttons are no longer on screen and sit above the viewport.
  const hasTrigger = observe(p.showAfter, { threshold: 0 }, (entry) => {
    pastHero = !entry.isIntersecting && entry.boundingClientRect.bottom <= 0;
  });
  if (!hasTrigger) pastHero = true;

  // "At the end" = the contact section has come a quarter of the way up the screen.
  observe(p.hideAt, { rootMargin: '0px 0px -25% 0px', threshold: 0 }, (entry) => {
    atEnd = entry.isIntersecting;
  });

  return () => {
    observers.forEach((io) => io.disconnect());
    window.removeEventListener('sitemenu', onMenu);
    unmountTalk?.();
    unmountCv?.();
    root.replaceChildren();
    root.classList.remove('sticky-cta', 'is-visible');
  };
}
