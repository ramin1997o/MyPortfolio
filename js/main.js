/**
 * Page bootstrap: entrance animations, smooth scrolling and interactive components.
 * Content that changes often (links, CV path) lives in `site` below.
 */

const site = {
  email: 'raminorujovv@gmail.com',
  cvUrl: 'assets/Ramin-Orujov-CV.pdf',
};

const mailto = `mailto:${site.email}`;

/** Component modules and the props each one is mounted with. */
const components = [
  { name: 'particles', load: () => import('./components/particles.js'), fn: 'mountParticles' },
  { name: 'cursor', load: () => import('./components/cursor.js'), fn: 'mountCursor', fineOnly: true },
  { name: 'social-rail', load: () => import('./components/social-rail.js'), fn: 'mountSocialRail' },
  {
    name: 'lets-talk',
    load: () => import('./components/gradient-button.js'),
    fn: 'mountGradientButton',
    props: { label: "Let's Talk", link: mailto },
  },
  {
    name: 'download-cv',
    load: () => import('./components/glass-button.js'),
    fn: 'mountGlassButton',
    props: { label: 'Download CV', link: site.cvUrl, download: true },
  },
  { name: 'stats', load: () => import('./components/stats.js'), fn: 'mountStats' },
  { name: 'experience', load: () => import('./components/experience.js'), fn: 'mountExperience' },
  { name: 'projects', load: () => import('./components/projects.js'), fn: 'mountProjects' },
  { name: 'about', load: () => import('./components/about.js'), fn: 'mountAbout' },
  {
    name: 'cta',
    load: () => import('./components/cta.js'),
    fn: 'mountCta',
    props: { ctaLink: mailto, paddingTablet: '60px 24px', paddingPhone: '40px 24px' },
  },
];

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const hasFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

/** Wrap every character of `[data-split]` elements so they can blur in one by one. */
function splitText() {
  let index = 0;
  document.querySelectorAll('[data-split]').forEach((el) => {
    const text = el.textContent;
    el.setAttribute('aria-label', text);
    el.textContent = '';
    text.split(/(\s+)/).forEach((part) => {
      if (!part) return;
      if (/^\s+$/.test(part)) {
        el.append(document.createTextNode(' '));
        return;
      }
      const word = document.createElement('span');
      word.className = 'split-word';
      word.setAttribute('aria-hidden', 'true');
      for (const ch of part) {
        const span = document.createElement('span');
        span.className = 'split-char';
        span.style.setProperty('--i', String(index++));
        span.textContent = ch;
        word.append(span);
      }
      el.append(word);
    });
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

async function mountComponents() {
  await Promise.all(
    components.map(async ({ name, load, fn, props = {}, fineOnly }) => {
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

splitText();
mountComponents();

// Wait for fonts so the text animation does not reflow mid-way.
const fontsReady = document.fonts ? document.fonts.ready : Promise.resolve();
Promise.race([fontsReady, new Promise((r) => setTimeout(r, 800))]).then(() => {
  requestAnimationFrame(() => document.body.classList.add('is-ready'));
});

window.addEventListener('load', initSmoothScroll);
