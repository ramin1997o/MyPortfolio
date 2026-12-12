/*
 * Final CTA panel.
 * Vanilla port of the Framer code component `Z` (formerly `pe`): a frosted-glass panel with
 * two floating neon orbs, a word-by-word title reveal, a cursor spotlight that
 * reveals a gradient copy of the title, a magnetic jelly "Let's Talk" button,
 * and a canvas with a neon cursor trail + glittering dust (burst on press).
 * An optional hand-written "Ro." logo above the title writes itself when the
 * panel is revealed and re-writes on hover (Framer sub-component `de`).
 * Padding follows the page breakpoints (desktop / tablet 810-1199 / phone <810).
 *
 * Usage: const cleanup = mountCta(document.querySelector('#cta'), { ctaLink: 'mailto:...' });
 */

import { MARK_PATH, MARK_TRANSFORM, MARK_DOT, MARK_BOX, SVG_NS as MARK_NS, createWriter } from "./shared/ro-mark.js";

const DEFAULTS = {
  showLogo: true,
  logoSize: 56,
  logoWeight: 2.4,
  logoColor: "#fff",
  logoGap: 28,
  title: "Have a project in mind?\nLet's build *something great* together.",
  ctaLabel: "Let's Talk",
  ctaLink: "",
  newTab: false,
  align: "center",
  titleFont: { fontSize: "48px", fontStyle: "normal", fontWeight: 700, letterSpacing: "0em", lineHeight: "1.4em" },
  titleColor: "rgb(255, 255, 255)",
  ctaFont: { fontSize: "16px", fontStyle: "normal", fontWeight: 700, letterSpacing: "0em", lineHeight: "1em" },
  ctaTextColor: "rgb(255, 255, 255)",
  gap: 44,
  panel: true,
  orbs: true,
  tint: "rgba(255, 255, 255, 0.05)",
  borderColor: "rgba(255, 255, 255, 0.35)",
  blur: 18,
  borderRadius: 40,
  padding: "80px 24px 80px 24px", // desktop (>= 1200px)
  paddingTablet: "60px 24px 60px 24px", // 810px - 1199px
  paddingPhone: "40px 24px 40px 24px", // < 810px
  spotlight: 1,
  magnet: 1,
  neon: 1,
  dust: 1,
  neonA: "rgb(47, 123, 255)",
  neonB: "rgb(155, 92, 255)",
  style: { width: "100%" },
};

// Constants from the init function.
const TRAIL_MAX = 56; // me
const TRAIL_STEP = 8; // he
const TRAIL_DECAY = 0.975; // ge
const DUST_MAX = 260; // _e
const MAGNET_MAX = 16; // Z

const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
const EASE_BACK = "cubic-bezier(0.34, 1.56, 0.64, 1)";

let uidCounter = 0;

/* ---------- tiny DOM helpers (React-style inline styles) ---------- */

const UNITLESS = new Set(["opacity", "zIndex", "fontWeight", "lineHeight", "flexGrow", "flexShrink", "order"]);

function cssName(key) {
  if (key.startsWith("--")) return key;
  const kebab = key.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());
  return /^(webkit|moz|ms)-/.test(kebab) ? "-" + kebab : kebab;
}

function setStyle(el, styles) {
  for (const [key, value] of Object.entries(styles)) {
    if (value == null) continue;
    const v = typeof value === "number" && !UNITLESS.has(key) ? `${value}px` : String(value);
    el.style.setProperty(cssName(key), v);
  }
  return el;
}

function h(tag, styles, children = [], attrs = {}) {
  const el = document.createElement(tag);
  if (styles) setStyle(el, styles);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  for (const c of [].concat(children)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

function fontStyle(fontObj) {
  const out = {};
  for (const k of ["fontFamily", "fontSize", "fontStyle", "fontWeight", "letterSpacing", "lineHeight", "textTransform"]) {
    if (fontObj?.[k] != null) out[k] = fontObj[k];
  }
  return out;
}

/* ---------- helpers ported from the init function ---------- */

// `ve`: lines -> words, tracking *highlight* spans across words.
function parseTitle(text) {
  return (text || "").split(/\r?\n/).map((line) => {
    let on = false;
    return line
      .split(/\s+/)
      .filter(Boolean)
      .map((word) => {
        if (word.startsWith("*")) on = true;
        const hl = on;
        if (word.replace(/[.,!?;:]+$/, "").endsWith("*")) on = false;
        return { text: word.replace(/\*/g, ""), hl };
      });
  });
}

// `ye`: numeric font size from a Framer font object.
function fontSizeOf(fontObj, fallback) {
  const n = fontObj?.fontSize;
  if (typeof n === "number") return n;
  if (typeof n === "string") {
    const v = parseFloat(n);
    if (isFinite(v)) return v;
  }
  return fallback;
}

// Soft radial sprite used for trail glows and dust particles.
function makeSprite(color, size, hot) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  const r = size / 2;
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  if (hot) {
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.18, color);
  } else {
    grad.addColorStop(0, color);
  }
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  g.globalCompositeOperation = "destination-in";
  const mask = g.createRadialGradient(r, r, 0, r, r, r);
  mask.addColorStop(0, "rgba(0,0,0,1)");
  mask.addColorStop(hot ? 0.3 : 0.45, hot ? "rgba(0,0,0,0.6)" : "rgba(0,0,0,0.7)");
  mask.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = mask;
  g.fillRect(0, 0, size, size);
  return c;
}

/* ---------- component ---------- */

export function mountCta(root, props = {}) {
  const p = { ...DEFAULTS, ...props };
  const {
    title, ctaLabel, ctaLink, newTab, align, titleFont, titleColor, ctaFont, ctaTextColor,
    gap, panel, orbs, tint, borderColor, blur, borderRadius,
    spotlight, magnet, neon, dust, neonA, neonB,
    showLogo, logoSize, logoWeight, logoColor, logoGap,
  } = p;

  const uid = `cc${++uidCounter}`;
  const lines = parseTitle(title);
  const wordCount = lines.flat().length;
  const baseFontSize = fontSizeOf(titleFont, 72);
  const glass = `blur(${blur}px) saturate(1.5)`;
  const hasLink = !!ctaLink;

  const accentStyle = {
    backgroundImage: `linear-gradient(100deg, color-mix(in srgb, ${neonA} 55%, white), color-mix(in srgb, ${neonB} 60%, white))`,
    WebkitBackgroundClip: "text",
    backgroundClip: "text",
    color: "transparent",
  };
  const titleBase = { ...fontStyle(titleFont), color: titleColor, margin: 0, textAlign: align };

  /* Container */
  const container = h("div", {
    width: "100%",
    ...p.style,
    position: "relative",
    boxSizing: "border-box",
    borderRadius: panel ? borderRadius : 0,
    isolation: "isolate",
    overflow: "hidden",
    display: "flex",
    flexDirection: "column",
    alignItems: align === "center" ? "center" : "flex-start",
    justifyContent: "center",
    gap,
    touchAction: "pan-y",
  });

  const styleEl = document.createElement("style");
  styleEl.id = `${uid}-style`;
  styleEl.textContent = `
                @keyframes ${uid}-floatA {
                    0%, 100% { transform: translate(0, 0) scale(1); }
                    50% { transform: translate(8%, 10%) scale(1.15); }
                }
                @keyframes ${uid}-floatB {
                    0%, 100% { transform: translate(0, 0) scale(1.1); }
                    50% { transform: translate(-10%, -8%) scale(0.95); }
                }
            `;
  container.append(styleEl);

  /* Glass panel */
  if (panel) {
    const edge = h("div", {
      position: "absolute",
      inset: 0,
      borderRadius,
      padding: 1,
      background: `linear-gradient(135deg, ${borderColor}, rgba(255,255,255,0.06) 50%, ${borderColor})`,
      WebkitMask: "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
      WebkitMaskComposite: "xor",
      maskComposite: "exclude",
    });
    container.append(
      h(
        "div",
        {
          position: "absolute",
          inset: 0,
          borderRadius,
          backgroundColor: tint,
          backgroundImage: "linear-gradient(135deg, rgba(255,255,255,0.12), rgba(255,255,255,0.02) 45%, rgba(255,255,255,0.05))",
          backdropFilter: glass,
          WebkitBackdropFilter: glass,
          pointerEvents: "none",
          zIndex: -2,
        },
        [edge],
        { "aria-hidden": "true" }
      )
    );
  }

  /* Floating orbs */
  let orbsEl = null;
  if (orbs) {
    orbsEl = h(
      "div",
      { position: "absolute", inset: 0, pointerEvents: "none", zIndex: -1, opacity: 0, transition: "opacity 1.6s ease" },
      [
        h("div", {
          position: "absolute",
          width: "46%",
          aspectRatio: "1",
          left: "-8%",
          top: "-30%",
          borderRadius: "50%",
          background: `radial-gradient(closest-side, color-mix(in srgb, ${neonA} 45%, transparent), transparent)`,
          filter: "blur(30px)",
          animation: `${uid}-floatA 14s ease-in-out infinite`,
        }),
        h("div", {
          position: "absolute",
          width: "50%",
          aspectRatio: "1",
          right: "-12%",
          bottom: "-40%",
          borderRadius: "50%",
          background: `radial-gradient(closest-side, color-mix(in srgb, ${neonB} 45%, transparent), transparent)`,
          filter: "blur(30px)",
          animation: `${uid}-floatB 17s ease-in-out infinite`,
        }),
      ],
      { "aria-hidden": "true" }
    );
    container.append(orbsEl);
  }

  /* Canvas (trail + dust) */
  const canvas = h(
    "canvas",
    { position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", zIndex: 0 },
    [],
    { "aria-hidden": "true" }
  );
  container.append(canvas);

  /* Logo mark (`de`): hidden until the reveal, then written once; re-writes on hover */
  let logoWrap = null;
  let logoSvg = null;
  let writeLogo = null;
  let logoWritten = false;
  const logoHeightAt = (k) => Math.round((logoSize ?? 56) * Math.max(0.7, k));
  const setLogoHeight = (k) => {
    if (!logoSvg) return;
    const hgt = logoHeightAt(k);
    logoSvg.setAttribute("width", String((hgt * MARK_BOX.w) / MARK_BOX.h));
    logoSvg.setAttribute("height", String(hgt));
  };
  if (showLogo) {
    const mk = (tag, attrs) => {
      const el = document.createElementNS(MARK_NS, tag);
      for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, String(v));
      return el;
    };
    logoSvg = mk("svg", {
      viewBox: `${MARK_BOX.x} ${MARK_BOX.y} ${MARK_BOX.w} ${MARK_BOX.h}`,
      fill: "none",
      role: "img",
      "aria-label": "Ramin Orujov",
    });
    setStyle(logoSvg, { overflow: "visible", display: "block" });
    const grad = mk("linearGradient", {
      id: `${uid}-logo`,
      x1: MARK_DOT.cx - MARK_DOT.r,
      y1: MARK_DOT.cy - MARK_DOT.r,
      x2: MARK_DOT.cx + MARK_DOT.r,
      y2: MARK_DOT.cy + MARK_DOT.r,
      gradientUnits: "userSpaceOnUse",
    });
    grad.append(mk("stop", { offset: "0", "stop-color": neonA }), mk("stop", { offset: "1", "stop-color": neonB }));
    const defs = mk("defs", {});
    defs.append(grad);
    const logoPath = mk("path", {
      d: MARK_PATH,
      transform: MARK_TRANSFORM,
      pathLength: 1,
      stroke: logoColor || "#FFFFFF",
      "stroke-width": logoWeight ?? 2.4,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    });
    setStyle(logoPath, { strokeDasharray: "1", strokeDashoffset: "1" });
    const logoDot = mk("circle", { cx: MARK_DOT.cx, cy: MARK_DOT.cy, r: MARK_DOT.r, fill: `url(#${uid}-logo)` });
    setStyle(logoDot, {
      opacity: 0,
      transformBox: "fill-box",
      transformOrigin: "50% 50%",
      filter: "none",
      transition: "filter 0.4s ease",
    });
    logoSvg.append(defs, logoPath, logoDot);
    writeLogo = createWriter(logoPath, logoDot);
    // Written state (inline styles; the WAAPI fill overrides them while writing).
    writeLogo.reveal = () => {
      logoPath.style.strokeDashoffset = "0";
      logoDot.style.opacity = "1";
    };
    writeLogo.dot = logoDot;
    logoWrap = h(
      "div",
      {
        position: "relative",
        zIndex: 2,
        marginBottom: (logoGap ?? 24) - gap,
        opacity: 0,
        transition: "opacity 0.3s ease",
      },
      [logoSvg]
    );
    container.append(logoWrap);
  }
  const onLogoEnter = () => {
    writeLogo.dot.style.filter = `drop-shadow(0 0 3px ${neonA}) drop-shadow(0 0 7px ${neonB})`;
    if (logoWritten) writeLogo(900);
  };
  const onLogoLeave = () => {
    writeLogo.dot.style.filter = "none";
  };
  logoSvg?.addEventListener("pointerenter", onLogoEnter);
  logoSvg?.addEventListener("pointerleave", onLogoLeave);

  /* Title (base + spotlight copy stacked in one grid cell) */
  const wordInners = []; // inner spans that slide up on reveal
  const buildWords = (isSpot) => {
    let idx = 0;
    return lines.map((words) =>
      h(
        "span",
        { display: "block" },
        words.map((word, i) => {
          const a = idx++;
          const inner = h(
            "span",
            {
              display: "inline-block",
              transform: "translateY(110%)",
              transition: `transform 1s ${EASE_OUT} ${(0.08 + a * 0.07).toFixed(2)}s`,
              ...(isSpot || word.hl ? accentStyle : {}),
              ...(isSpot ? { backgroundImage: `linear-gradient(100deg, #fff, ${neonA} 45%, ${neonB})` } : {}),
            },
            [word.text]
          );
          wordInners.push(inner);
          const clip = h(
            "span",
            { display: "inline-block", overflow: "hidden", verticalAlign: "top", paddingBottom: "0.14em", marginBottom: "-0.14em" },
            [inner]
          );
          return h("span", null, [clip, i < words.length - 1 ? " " : ""]);
        })
      )
    );
  };

  const h2 = h("h2", { ...titleBase, gridArea: "1 / 1" }, buildWords(false));
  const spot = h(
    "div",
    {
      ...titleBase,
      gridArea: "1 / 1",
      pointerEvents: "none",
      opacity: 0,
      filter: `drop-shadow(0 0 14px color-mix(in srgb, ${neonB} 55%, transparent))`,
    },
    buildWords(true),
    { "aria-hidden": "true" }
  );
  const titleWrap = h("div", { position: "relative", zIndex: 1, display: "grid", maxWidth: "100%" }, [h2, spot]);
  container.append(titleWrap);

  /* CTA button */
  const glow = h(
    "div",
    {
      position: "absolute",
      inset: -10,
      borderRadius: 999,
      background: `linear-gradient(100deg, ${neonA}, ${neonB})`,
      filter: "blur(22px)",
      opacity: 0.45,
      transition: "opacity 0.4s ease",
    },
    [],
    { "aria-hidden": "true" }
  );
  const shine = h(
    "div",
    {
      position: "absolute",
      top: 0,
      bottom: 0,
      width: "45%",
      left: "-60%",
      background: "linear-gradient(100deg, transparent, rgba(255,255,255,0.45), transparent)",
      transition: "none",
      pointerEvents: "none",
    },
    [],
    { "aria-hidden": "true" }
  );
  const pillEdge = h(
    "div",
    {
      position: "absolute",
      inset: 0,
      borderRadius: 999,
      padding: 1,
      background: "linear-gradient(135deg, rgba(255,255,255,0.7), rgba(255,255,255,0.1) 50%, rgba(255,255,255,0.5))",
      WebkitMask: "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
      WebkitMaskComposite: "xor",
      maskComposite: "exclude",
    },
    [],
    { "aria-hidden": "true" }
  );

  const SVG_NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("width", "18");
  svg.setAttribute("height", "18");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("fill", "none");
  svg.innerHTML =
    `<defs><linearGradient id="${uid}-arrow" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0" stop-color="${neonA}"></stop><stop offset="1" stop-color="${neonB}"></stop>` +
    `</linearGradient></defs>` +
    `<path d="M3 8h10M9 4l4 4-4 4" stroke="url(#${uid}-arrow)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path>`;

  const arrow = h(
    "span",
    {
      width: 46,
      height: 46,
      flex: "0 0 46px",
      borderRadius: "50%",
      background: "#fff",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      transform: "none",
      transition: `transform 0.6s ${EASE_BACK}`,
      boxShadow: "0 4px 14px rgba(0,0,0,0.25)",
    },
    [svg],
    { "aria-hidden": "true" }
  );
  const label = h("span", { ...fontStyle(ctaFont), color: ctaTextColor, whiteSpace: "nowrap" }, [ctaLabel]);
  const content = h("div", { position: "relative", display: "flex", alignItems: "center", gap: 14 }, [label, arrow]);
  const pill = h(
    "div",
    {
      position: "relative",
      display: "flex",
      alignItems: "center",
      gap: 14,
      padding: "10px 10px 10px 30px",
      borderRadius: 999,
      background: `linear-gradient(100deg, ${neonA}, ${neonB})`,
      overflow: "hidden",
    },
    [shine, pillEdge, content]
  );
  const jelly = h("div", { position: "relative", borderRadius: 999, willChange: "transform" }, [glow, pill]);

  const ctaDelay = (0.25 + wordCount * 0.07).toFixed(2);
  const button = h(
    "a",
    {
      position: "relative",
      zIndex: 2,
      display: "inline-block",
      padding: MAGNET_MAX,
      margin: -16,
      textDecoration: "none",
      cursor: "pointer",
      outline: "none",
      WebkitTapHighlightColor: "transparent",
      opacity: 0,
      transform: "translateY(24px) scale(0.9)",
      transition: `opacity 0.8s ease ${ctaDelay}s, transform 0.9s ${EASE_BACK} ${ctaDelay}s`,
    },
    [jelly],
    {
      href: hasLink ? ctaLink : null,
      target: hasLink && newTab ? "_blank" : null,
      rel: hasLink && newTab ? "noopener noreferrer" : null,
    }
  );
  container.append(button);

  /* State -> DOM */
  const setRevealed = (on) => {
    for (const el of wordInners) el.style.transform = on ? "translateY(0)" : "translateY(110%)";
    if (orbsEl) orbsEl.style.opacity = on ? "1" : "0";
    button.style.opacity = on ? "1" : "0";
    button.style.transform = on ? "translateY(0) scale(1)" : "translateY(24px) scale(0.9)";
    if (logoWrap) {
      logoWrap.style.opacity = on ? "1" : "0";
      if (on) {
        writeLogo.reveal();
        if (!logoWritten) {
          logoWritten = true;
          writeLogo(1400);
        }
      }
    }
  };

  const setHover = (on) => {
    glow.style.opacity = on ? "0.85" : "0.45";
    shine.style.transition = on ? `left 0.9s ${EASE_OUT}` : "none";
    shine.style.left = on ? "120%" : "-60%";
    arrow.style.transform = on ? "rotate(-45deg) scale(1.06)" : "none";
  };
  const hoverOn = () => setHover(true);
  const hoverOff = () => setHover(false);
  button.addEventListener("pointerenter", hoverOn);
  button.addEventListener("pointerleave", hoverOff);
  button.addEventListener("focus", hoverOn);
  button.addEventListener("blur", hoverOff);

  const applyScale = (k) => {
    const fs = `${baseFontSize * k}px`;
    h2.style.fontSize = fs;
    spot.style.fontSize = fs;
    const radius = Math.round(170 * Math.max(0.6, k) * Math.max(0.2, spotlight));
    const mask = `radial-gradient(${radius}px circle at var(--mx, -999px) var(--my, -999px), #000 0%, rgba(0,0,0,0.6) 45%, transparent 100%)`;
    spot.style.setProperty("-webkit-mask-image", mask);
    spot.style.setProperty("mask-image", mask);
    setLogoHeight(k);
  };

  /* Breakpoint padding (Framer page overrides) */
  const mqPhone = window.matchMedia("(max-width: 809.98px)");
  const mqTablet = window.matchMedia("(min-width: 810px) and (max-width: 1199.98px)");
  const applyPadding = () => {
    container.style.padding = mqPhone.matches ? p.paddingPhone : mqTablet.matches ? p.paddingTablet : p.padding;
  };
  applyPadding();
  mqPhone.addEventListener("change", applyPadding);
  mqTablet.addEventListener("change", applyPadding);

  applyScale(1);
  root.append(container);

  /* Effect 1: width scale + reveal on scroll */
  const measureScale = () => applyScale(Math.max(0.5, Math.min(1, container.offsetWidth / 980)));
  measureScale();
  const scaleRO = new ResizeObserver(measureScale);
  scaleRO.observe(container);

  let revealIO = null;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false) {
    setRevealed(true);
  } else {
    revealIO = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setRevealed(true);
          revealIO.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    revealIO.observe(container);
  }

  // Perf: the blurred orbs animate forever; only run them while the panel is on screen.
  let orbsIO = null;
  if (orbsEl) {
    const setOrbsPlaying = (on) => {
      for (const orb of orbsEl.children) orb.style.animationPlayState = on ? "running" : "paused";
    };
    setOrbsPlaying(false);
    orbsIO = new IntersectionObserver((entries) => setOrbsPlaying(!!entries[0]?.isIntersecting));
    orbsIO.observe(container);
  }

  /* Effect 2: spotlight, magnetic button, neon trail + dust */
  const ctx = canvas.getContext("2d");
  let alive = true;
  let raf = 0;
  let running = false;
  let W = 0;
  let H = 0;
  let dpr = 1;
  let frame = 0;
  let spotOpacity = 0;
  const trail = [];
  const particles = [];
  let trailActive = false;
  let lastX = 0;
  let lastY = 0;
  const ptr = { x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, inside: false, mouse: true, fresh: true };
  // Spring state: offset (ox, oy), velocity (vx, vy), stretch (st) and its velocity (sv), angle.
  let ox = 0, oy = 0, vx = 0, vy = 0, st = 0, sv = 0, angle = 0;

  const glowA = makeSprite(neonA, 128, false);
  const glowB = makeSprite(neonB, 128, false);
  const dotA = makeSprite(neonA, 32, true);
  const dotB = makeSprite(neonB, 32, true);

  const resizeCanvas = () => {
    W = container.offsetWidth;
    H = container.offsetHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(W * dpr));
    canvas.height = Math.max(1, Math.round(H * dpr));
  };

  // 0..1 across the panel width: blends neon A -> B left to right.
  const mixAt = (x) => Math.min(1, Math.max(0, x / Math.max(1, W)));

  const spawn = (x, y, speed, spread, useB) => {
    const a = Math.random() * Math.PI * 2;
    const s = speed * (0.3 + Math.random() * 0.7);
    particles.push({
      x: x + (Math.random() - 0.5) * spread,
      y: y + (Math.random() - 0.5) * spread,
      vx: Math.cos(a) * s - ptr.vx * 0.08,
      vy: Math.sin(a) * s - ptr.vy * 0.08,
      life: 1,
      decay: 0.955 + Math.random() * 0.03,
      size: 0.8 + Math.random() * 1.6,
      phase: Math.random() * Math.PI * 2,
      b: useB,
    });
    if (particles.length > DUST_MAX) particles.splice(0, particles.length - DUST_MAX);
  };

  const buttonCenter = () => {
    const c = container.getBoundingClientRect();
    const b = button.getBoundingClientRect();
    return { x: b.left - c.left + b.width / 2, y: b.top - c.top + b.height / 2, w: b.width - 32, h: b.height - 32 };
  };

  const roundRectPath = (r) => {
    r = Math.max(0, Math.min(r, W / 2, H / 2));
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.arcTo(W, 0, W, H, r);
    ctx.arcTo(W, H, 0, H, r);
    ctx.arcTo(0, H, 0, 0, r);
    ctx.arcTo(0, 0, W, 0, r);
    ctx.closePath();
  };

  const draw = () => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (!trail.length && !particles.length) return;
    ctx.save();
    roundRectPath(panel ? borderRadius : 0);
    ctx.clip();
    if (neon > 0 && trail.length) {
      for (let i = 0; i < trail.length; i++) {
        const t = trail[i];
        const m = mixAt(t.x);
        const alpha = 0.16 * neon * t.life;
        if (m < 0.98) {
          ctx.globalAlpha = alpha * (1 - m);
          ctx.drawImage(glowA, t.x - 70, t.y - 70, 140, 140);
        }
        if (m > 0.02) {
          ctx.globalAlpha = alpha * m;
          ctx.drawImage(glowB, t.x - 70, t.y - 70, 140, 140);
        }
      }
      ctx.globalAlpha = 1;
    }
    if (particles.length) {
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < particles.length; i++) {
        const q = particles[i];
        const twinkle = 0.55 + 0.45 * Math.sin(q.phase + frame * 0.25);
        const size = q.size * 5 * (0.6 + 0.4 * q.life);
        ctx.globalAlpha = Math.min(1, q.life * twinkle * 0.9);
        ctx.drawImage(q.b ? dotB : dotA, q.x - size / 2, q.y - size / 2, size, size);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    }
    ctx.restore();
  };

  const tick = () => {
    if (!alive) return;
    frame++;

    // Pointer velocity (smoothed, clamped).
    let dx = 0;
    let dy = 0;
    if (ptr.inside && !ptr.fresh) {
      dx = ptr.x - ptr.px;
      dy = ptr.y - ptr.py;
    }
    ptr.fresh = false;
    dx = Math.max(-40, Math.min(40, dx));
    dy = Math.max(-40, Math.min(40, dy));
    ptr.vx = ptr.vx * 0.6 + dx * 0.4;
    ptr.vy = ptr.vy * 0.6 + dy * 0.4;
    ptr.px = ptr.x;
    ptr.py = ptr.y;

    // Spotlight fade + position (relative to title wrapper).
    spotOpacity += ((ptr.inside && spotlight > 0 ? 1 : 0) - spotOpacity) * 0.1;
    spot.style.opacity = spotOpacity.toFixed(3);
    if (ptr.inside) {
      const t = titleWrap.getBoundingClientRect();
      const c = container.getBoundingClientRect();
      spot.style.setProperty("--mx", `${ptr.x - (t.left - c.left)}px`);
      spot.style.setProperty("--my", `${ptr.y - (t.top - c.top)}px`);
    }

    // Magnetic pull target.
    const btn = buttonCenter();
    let tx = 0;
    let ty = 0;
    if (ptr.inside && ptr.mouse && magnet > 0) {
      const ex = ptr.x - btn.x;
      const ey = ptr.y - btn.y;
      const range = Math.max(btn.w, btn.h) * 0.5 + 120;
      const dist = Math.hypot(ex, ey);
      if (dist < range) {
        const pull = (1 - dist / range) * 0.35 * magnet;
        tx = Math.max(-16, Math.min(MAGNET_MAX, ex * pull));
        ty = Math.max(-16, Math.min(MAGNET_MAX, ey * pull));
      }
    }

    // Damped springs: offset, then jelly stretch along the motion direction.
    const damp = 0.82;
    vx = (vx + (tx - ox) * 0.12) * damp;
    vy = (vy + (ty - oy) * 0.12) * damp;
    ox += vx;
    oy += vy;
    const speed = Math.hypot(vx, vy);
    const offset = Math.hypot(ox, oy);
    sv = (sv + (Math.min(0.12, offset * 0.004 + speed * 0.012) - st) * 0.15) * damp;
    st += sv;
    if (offset > 0.3) angle = Math.atan2(oy, ox);
    const deg = (angle * 180) / Math.PI;

    jelly.style.transform =
      Math.abs(ox) + Math.abs(oy) + Math.abs(st) > 0.001
        ? `translate3d(${ox.toFixed(2)}px, ${oy.toFixed(2)}px, 0) rotate(${deg.toFixed(2)}deg) scale(${(1 + st).toFixed(4)}, ${(1 - st * 0.5).toFixed(4)}) rotate(${(-deg).toFixed(2)}deg)`
        : "";
    content.style.transform =
      Math.abs(ox) + Math.abs(oy) > 0.01 ? `translate3d(${(ox * 0.35).toFixed(2)}px, ${(oy * 0.35).toFixed(2)}px, 0)` : "";

    // Emit trail points / dust at fixed spacing along the pointer path.
    if (ptr.inside && (neon > 0 || dust > 0)) {
      if (!trailActive) {
        lastX = ptr.x;
        lastY = ptr.y;
        trailActive = true;
      }
      const ex = ptr.x - lastX;
      const ey = ptr.y - lastY;
      const dist = Math.sqrt(ex * ex + ey * ey);
      if (dist >= TRAIL_STEP) {
        const steps = Math.min(6, Math.floor(dist / TRAIL_STEP));
        for (let n = 1; n <= steps; n++) {
          const x = lastX + (ex * n) / steps;
          const y = lastY + (ey * n) / steps;
          if (neon > 0) trail.push({ x, y, life: 1 });
          if (dust > 0) {
            let budget = 1.6 * dust;
            while (budget > 0 && !(budget < 1 && Math.random() > budget)) {
              --budget;
              spawn(x, y, 0.6, 10, Math.random() < mixAt(x));
            }
          }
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
    for (let i = particles.length - 1; i >= 0; i--) {
      const q = particles[i];
      q.x += q.vx;
      q.y += q.vy;
      q.vx *= 0.95;
      q.vy = q.vy * 0.95 - 0.012;
      q.life *= q.decay;
      if (q.life < 0.03) particles.splice(i, 1);
    }

    draw();

    const energy = Math.abs(ox) + Math.abs(oy) + Math.abs(vx) + Math.abs(vy) + Math.abs(st) * 30 + Math.abs(sv) * 30;
    if (!ptr.inside && spotOpacity < 0.01 && energy < 0.05 && trail.length === 0 && particles.length === 0) {
      // Settled: park everything and stop the loop until the next pointer event.
      spot.style.opacity = "0";
      jelly.style.transform = "";
      content.style.transform = "";
      ox = oy = vx = vy = st = sv = 0;
      running = false;
    } else {
      raf = requestAnimationFrame(tick);
    }
  };

  const start = () => {
    if (!running && alive) {
      running = true;
      raf = requestAnimationFrame(tick);
    }
  };

  const readPointer = (e) => {
    const c = container.getBoundingClientRect();
    ptr.x = e.clientX - c.left;
    ptr.y = e.clientY - c.top;
    ptr.mouse = e.pointerType === "mouse" || e.pointerType === "pen";
  };
  const onEnter = (e) => {
    readPointer(e);
    ptr.px = ptr.x;
    ptr.py = ptr.y;
    ptr.fresh = true;
    ptr.inside = true;
    start();
  };
  const onMove = (e) => {
    readPointer(e);
    ptr.inside = true;
    start();
  };
  const onLeave = () => {
    ptr.inside = false;
    start();
  };
  const onPress = () => {
    if (dust <= 0) return;
    const b = buttonCenter();
    const count = Math.round(34 * Math.min(2, dust));
    for (let n = 0; n < count; n++) {
      spawn(b.x + (Math.random() - 0.5) * b.w * 0.8, b.y + (Math.random() - 0.5) * b.h * 0.6, 2.6, 6, Math.random() < 0.5);
    }
    start();
  };

  container.addEventListener("pointerenter", onEnter);
  container.addEventListener("pointermove", onMove);
  container.addEventListener("pointerdown", onMove);
  container.addEventListener("pointerleave", onLeave);
  container.addEventListener("pointercancel", onLeave);
  button.addEventListener("pointerdown", onPress);
  resizeCanvas();
  const canvasRO = new ResizeObserver(resizeCanvas);
  canvasRO.observe(container);

  return () => {
    alive = false;
    cancelAnimationFrame(raf);
    canvasRO.disconnect();
    scaleRO.disconnect();
    revealIO?.disconnect();
    orbsIO?.disconnect();
    mqPhone.removeEventListener("change", applyPadding);
    mqTablet.removeEventListener("change", applyPadding);
    container.removeEventListener("pointerenter", onEnter);
    container.removeEventListener("pointermove", onMove);
    container.removeEventListener("pointerdown", onMove);
    container.removeEventListener("pointerleave", onLeave);
    container.removeEventListener("pointercancel", onLeave);
    button.removeEventListener("pointerdown", onPress);
    button.removeEventListener("pointerenter", hoverOn);
    button.removeEventListener("pointerleave", hoverOff);
    button.removeEventListener("focus", hoverOn);
    button.removeEventListener("blur", hoverOff);
    logoSvg?.removeEventListener("pointerenter", onLogoEnter);
    logoSvg?.removeEventListener("pointerleave", onLogoLeave);
    writeLogo?.cancel();
    container.remove();
  };
}
