/**
 * Page bootstrap: entrance animations, smooth scrolling and interactive components.
 * Content that changes often (links, CV path) lives in `site` below.
 */

const site = {
  email: 'raminorujovv@gmail.com',
  cvUrl: 'assets/images/Ramin-Orujov-CV.pdf',
};

const mailto = `mailto:${site.email}`;

// Phones and short screens (e.g. 1366×768 laptops) get a more compact hero so it fits
// on one screen; tall desktop screens keep the original sizes. Matches styles.css.
const isPhone = window.matchMedia('(max-width: 809.98px)').matches;
const isShortScreen = window.innerHeight < 760;
// The rail holds six icons; on phones they are sized so the rail is no taller than
// it was with five, which keeps the whole hero on one screen.
const socialRailProps = isPhone && window.innerHeight < 720
  ? { size: 30, iconSize: 14, gap: 6 }
  : isPhone
    ? { size: 34, iconSize: 16, gap: 7 }
    : isShortScreen
      ? { size: 40, iconSize: 18, gap: 10 }
      : {};
const heroButtonPadding = isPhone || isShortScreen ? { padding: '20px 50px' } : {};

/** Component modules and the props each one is mounted with. */
const components = [
  { name: 'brand', load: () => import('./components/brand.js'), fn: 'mountBrand', afterSplash: true },
  { name: 'particles', load: () => import('./components/particles.js'), fn: 'mountParticles' },
  { name: 'cursor', load: () => import('./components/cursor.js'), fn: 'mountCursor', fineOnly: true },
  { name: 'social-rail', load: () => import('./components/social-rail.js'), fn: 'mountSocialRail', props: socialRailProps },
  {
    name: 'lets-talk',
    load: () => import('./components/gradient-button.js'),
    fn: 'mountGradientButton',
    props: { label: "Let's Talk", link: mailto, ...heroButtonPadding },
  },
  {
    name: 'download-cv',
    load: () => import('./components/glass-button.js'),
    fn: 'mountGlassButton',
    props: { label: 'Download CV', link: site.cvUrl, download: true, ...heroButtonPadding },
  },
  { name: 'stats', load: () => import('./components/stats.js'), fn: 'mountStats' },
  { name: 'experience', load: () => import('./components/experience.js'), fn: 'mountExperience' },
  { name: 'projects', load: () => import('./components/projects.js'), fn: 'mountProjects' },
  { name: 'services', load: () => import('./components/services.js'), fn: 'mountServices' },
  {
    name: 'cta',
    load: () => import('./components/cta.js'),
    fn: 'mountCta',
    props: { ctaLink: mailto, paddingTablet: '60px 24px', paddingPhone: '40px 24px' },
  },
  {
    name: 'sticky-cta',
    load: () => import('./components/sticky-cta.js'),
    fn: 'mountStickyCta',
    props: { talkLink: mailto, cvLink: site.cvUrl, compact: isPhone },
    afterSplash: true,
  },
];

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const hasFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

/**
 * Wrap every character of `[data-split]` elements so they can blur in one by one.
 * Inline elements such as <em> are kept, so styling like italics survives.
 */
function splitText() {
  let index = 0;

  const splitNode = (node, target) => {
    if (node.nodeType === Node.TEXT_NODE) {
      node.textContent.split(/(\s+)/).forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) {
          target.append(document.createTextNode(' '));
          return;
        }
        const word = document.createElement('span');
        word.className = 'split-word';
        for (const ch of part) {
          const span = document.createElement('span');
          span.className = 'split-char';
          span.style.setProperty('--i', String(index++));
          span.textContent = ch;
          word.append(span);
        }
        target.append(word);
      });
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const clone = node.cloneNode(false);
      [...node.childNodes].forEach((child) => splitNode(child, clone));
      target.append(clone);
    }
  };

  document.querySelectorAll('[data-split]').forEach((el) => {
    const text = el.textContent.replace(/\s+/g, ' ').trim();
    const visual = document.createElement('span');
    visual.setAttribute('aria-hidden', 'true');
    [...el.childNodes].forEach((child) => splitNode(child, visual));
    el.setAttribute('aria-label', text);
    el.replaceChildren(visual);
  });
}

function initSmoothScroll() {
  if (prefersReducedMotion || typeof window.Lenis !== 'function') return;
  const lenis = new window.Lenis({ duration: 2 });
  const raf = (time) => {
    lenis.raf(time);
    requestAnimationFrame(raf);
  };
  requestAnimationFrame(raf);

  // Smooth in-page anchor links
  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    const target = document.querySelector(link.getAttribute('href'));
    if (!target) return;
    event.preventDefault();
    lenis.scrollTo(target);
  });
}

/**
 * Resolves when the splash screen has finished its exit animation (or right away
 * when there is no splash). A timeout guards against a missed animation event.
 */
function waitForSplash() {
  const splash = document.querySelector('.splash');
  if (!splash) return Promise.resolve();
  document.documentElement.classList.add('is-splashing');
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      document.documentElement.classList.remove('is-splashing');
      splash.remove();
      resolve();
    };
    splash.addEventListener('animationend', (event) => {
      if (event.target === splash) finish();
    });
    setTimeout(finish, 3500);
  });
}

async function mountComponents(filter) {
  await Promise.all(
    components.filter(filter).map(async ({ name, load, fn, props = {}, fineOnly }) => {
      const root = document.querySelector(`[data-mount="${name}"]`);
      if (!root) return;
      if (fineOnly && !hasFinePointer) return;
      try {
        const mod = await load();
        mod[fn](root, props);
        if (name === 'cursor') document.documentElement.classList.add('has-custom-cursor');
      } catch (error) {
        console.error(`[portfolio] failed to mount "${name}"`, error);
      }
    }),
  );
}

/** Keep the particle background exactly as tall as the hero (it can grow on small screens). */
function syncHeroBackground() {
  const hero = document.querySelector('.hero');
  const bg = document.querySelector('.hero-bg');
  if (!hero || !bg) return;
  const update = () => {
    const height = hero.offsetTop + hero.offsetHeight;
    document.documentElement.style.setProperty('--hero-bg-h', `${height}px`);
  };
  update();
  new ResizeObserver(update).observe(hero);
}

splitText();
syncHeroBackground();
mountComponents((c) => !c.afterSplash);

// Wait for fonts so the text animation does not reflow mid-way.
const fontsReady = document.fonts ? document.fonts.ready : Promise.resolve();
const splashDone = waitForSplash();

// Start the hero entrance as the curtain lifts, and the rest once it is gone.
const SPLASH_REVEAL_AT = 2400; // ms — matches the curtain timing in styles.css
const revealAt = document.querySelector('.splash') && !prefersReducedMotion ? SPLASH_REVEAL_AT : 0;
Promise.all([
  Promise.race([fontsReady, new Promise((r) => setTimeout(r, 800))]),
  new Promise((r) => setTimeout(r, revealAt)),
]).then(() => {
  requestAnimationFrame(() => document.body.classList.add('is-ready'));
  mountComponents((c) => c.afterSplash);
});

splashDone.then(initSmoothScroll);
