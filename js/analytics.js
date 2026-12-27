/**
 * Analytics: Google Tag Manager (or Google Analytics 4 directly), plus optional Microsoft Clarity heatmaps.
 *
 * Put your IDs below. Leave an ID empty to turn that tool off.
 *   GTM_ID      → tagmanager.google.com → container ID (GTM-XXXXXXX). Loads every tag published in it.
 *   GA_ID       → the GA4 "Measurement ID" (G-XXXXXXXXXX) the custom events below are sent to.
 *                 With GTM, it is the Google tag inside the container; without GTM, gtag.js is loaded for it.
 *   CLARITY_ID  → clarity.microsoft.com → Settings → Overview → "Project ID"
 *
 * GA4 already records page views, scrolling, outbound links and file downloads on its own
 * (Enhanced measurement). This file adds named events for the actions that matter on this site:
 *   contact_click   Let's Talk / email links      (param: location)
 *   cv_download     Download CV
 *   social_click    LinkedIn, Behance, Telegram, WhatsApp, call  (param: network)
 *   project_click   a project card                (param: project)
 *   section_view    a section scrolled into view  (param: section)
 * The events go straight to GA4 through gtag(), so no extra event tags are needed in GTM.
 */
const GTM_ID = 'GTM-KTJXXTN3';
const GA_ID = 'G-8C89KT4VHR';
const CLARITY_ID = '';

// No tracking on local copies (add ?analytics_test to load the tags locally on purpose).
const Q = new URLSearchParams(location.search);
const LOCAL = (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.protocol === 'file:') && !Q.has('analytics_test');
const DEBUG = Q.has('debug_analytics');

window.dataLayer = window.dataLayer || [];
function gtag() { window.dataLayer.push(arguments); }

function track(name, params = {}) {
  if (DEBUG) console.info('[analytics]', name, params);
  if (LOCAL || !GA_ID) return;
  gtag('event', name, { ...params, send_to: GA_ID });
}

function loadScript(src) {
  const s = document.createElement('script');
  s.async = true; s.src = src;
  document.head.append(s);
}

if (!LOCAL) {
  if (GTM_ID) {
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    loadScript(`https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`);
  } else if (GA_ID) {
    loadScript(`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`);
    gtag('js', new Date());
    gtag('config', GA_ID);
  }
}

if (CLARITY_ID && !LOCAL) {
  window.clarity = window.clarity || function () { (window.clarity.q = window.clarity.q || []).push(arguments); };
  loadScript(`https://www.clarity.ms/tag/${CLARITY_ID}`);
}

/* ---------- clicks ---------- */
const SOCIAL = [
  [/linkedin\.com/i, 'linkedin'], [/behance\.net/i, 'behance'], [/github\.com/i, 'github'], [/t\.me|telegram/i, 'telegram'],
  [/wa\.me|whatsapp/i, 'whatsapp'], [/^tel:/i, 'call'],
];
// Which part of the page a click came from, by the component it sits in.
const AREA = { 'lets-talk': 'hero', 'download-cv': 'hero', cta: 'contact_section', 'sticky-cta': 'sticky_bar', brand: 'header', 'site-header': 'header', 'menu-talk': 'menu', 'menu-cv': 'menu', projects: 'projects' };

document.addEventListener('click', (event) => {
  const a = event.target.closest('a');
  if (!a) return;
  const href = a.getAttribute('href') || '';
  const mount = a.closest('[data-mount]')?.dataset.mount;
  const location_ = AREA[mount] || mount || 'page';

  if (mount === 'projects') {
    track('project_click', { project: a.getAttribute('aria-label') || a.textContent.trim().slice(0, 80) });
  } else if (href.startsWith('#')) {
    track('nav_click', { target: href.slice(1) || 'top', location: location_ });
  } else if (href.startsWith('mailto:')) {
    track('contact_click', { location: location_ });
  } else if (a.hasAttribute('download') || /\.pdf($|\?)/i.test(href)) {
    track('cv_download', { location: location_ });
  } else {
    const hit = SOCIAL.find(([re]) => re.test(href));
    if (hit) track('social_click', { network: hit[1], location: location_ });
  }
}, { capture: true });

/* ---------- sections seen ---------- */
const seen = new Set();
const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    const name = e.target.id || e.target.getAttribute('aria-label') || 'section';
    if (seen.has(name)) continue;
    seen.add(name); io.unobserve(e.target);
    track('section_view', { section: name });
  }
}, { threshold: 0.35 });
document.querySelectorAll('main section').forEach((s) => io.observe(s));
