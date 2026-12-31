/*
 * Site header behaviour. The markup (logo slot + section links + menu button) is
 * static in index.html; this adds:
 *   - `.is-scrolled` once the page has moved, so the bar gets its glass background;
 *   - the phone menu, which covers the whole screen (open/close, Escape, closing
 *     after a link is used); while it is open the page behind does not scroll
 *     and cannot be focused (the sticky bar handles the latter itself);
 *   - marking the link of the section currently on screen with aria-current.
 *
 * Scrolling to a section is handled by the page's anchor handling (main.js) and,
 * without smooth scrolling, by the browser; `sectionOffset` gives the gap to leave
 * under the fixed header.
 *
 * Styles live in css/styles.css ("Site header").
 *
 * Usage: const cleanup = mountSiteHeader(headerEl);
 */

/** Pixels to leave above `target` so its content clears the fixed header. */
export function sectionOffset(target) {
  const header = document.querySelector('.site-header');
  const headerHeight = header ? header.offsetHeight : 0;
  const paddingTop = parseFloat(getComputedStyle(target).paddingTop) || 0;
  return Math.max(0, headerHeight + 24 - paddingTop);
}

export function mountSiteHeader(root) {
  const nav = root.querySelector('.site-nav');
  const toggle = root.querySelector('.site-header__toggle');
  if (!nav) return () => {};
  const links = [...nav.querySelectorAll('a[href^="#"]')];
  const cleanups = [];
  const on = (target, type, handler, options) => {
    target.addEventListener(type, handler, options);
    cleanups.push(() => target.removeEventListener(type, handler, options));
  };

  // ---- glass background once scrolled ---------------------------------------
  const syncScrolled = () => root.classList.toggle('is-scrolled', window.scrollY > 24);
  syncScrolled();
  on(window, 'scroll', syncScrolled, { passive: true });

  // ---- phone menu -------------------------------------------------------------
  let open = false;
  const behind = document.querySelectorAll('.skip-link, .page');
  const setOpen = (next) => {
    open = next;
    behind.forEach((el) => { el.inert = open; });
    root.classList.toggle('is-open', open);
    toggle?.setAttribute('aria-expanded', String(open));
    toggle?.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    // Lock the page behind the full-screen menu; main.js pauses smooth scrolling too.
    document.documentElement.classList.toggle('is-menu-open', open);
    window.dispatchEvent(new CustomEvent('sitemenu', { detail: { open } }));
  };
  setOpen(false);

  if (toggle) on(toggle, 'click', () => setOpen(!open));
  on(root, 'click', (event) => {
    if (event.target.closest('a')) setOpen(false);
  });
  on(document, 'keydown', (event) => {
    if (event.key !== 'Escape' || !open) return;
    setOpen(false);
    toggle?.focus();
  });
  on(document, 'pointerdown', (event) => {
    if (open && !root.contains(event.target)) setOpen(false);
  });
  const wide = window.matchMedia('(min-width: 810px)');
  on(wide, 'change', () => setOpen(false));

  // ---- current section --------------------------------------------------------
  const sections = links
    .map((link) => ({ link, section: document.querySelector(link.getAttribute('href')) }))
    .filter((entry) => entry.section);
  const visible = new Set();
  const markCurrent = () => {
    // Several sections can overlap the middle band; the last one in the page wins.
    let current = null;
    for (const entry of sections) if (visible.has(entry.section)) current = entry;
    for (const entry of sections) {
      if (entry === current) entry.link.setAttribute('aria-current', 'location');
      else entry.link.removeAttribute('aria-current');
    }
  };
  let spy = null;
  if (sections.length) {
    // A thin band around the middle of the screen decides which section is "current".
    spy = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) visible.add(entry.target);
        else visible.delete(entry.target);
      }
      markCurrent();
    }, { rootMargin: '-45% 0px -50% 0px', threshold: 0 });
    sections.forEach((entry) => spy.observe(entry.section));
  }

  return () => {
    spy?.disconnect();
    cleanups.forEach((fn) => fn());
    root.classList.remove('is-scrolled', 'is-open');
    document.documentElement.classList.remove('is-menu-open');
  };
}
