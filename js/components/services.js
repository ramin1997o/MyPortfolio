/*
 * Services ("What I do") section.
 * Vanilla port of the Framer code component `re` (init `X`).
 * Header (eyebrow + heading with *star* accent words) above a numbered list of
 * services (index, title, one-liner, keyword pills). Rows reveal on scroll with
 * staggered line wipes; a wobbly glass highlight springs to the hovered row,
 * the other rows dim, and a canvas paints a neon trail + dust inside the glass.
 * Everything scales with container width (0.74–1 of 1200px).
 *
 * Usage: const cleanup = mountServices(document.querySelector('#services'), { ... });
 */

const ITEMS = [
  {
    title: "Product Strategy",
    text: "Turning business goals into a clear product direction.",
    tags: "Product Discovery, Design Thinking, Roadmaps",
  },
  {
    title: "UX Research & Testing",
    text: "Understanding real users before drawing a single pixel.",
    tags: "Interviews, Usability Testing, A/B Tests",
  },
  {
    title: "UI & Design Systems",
    text: "Consistent, accessible interfaces that scale with the product.",
    tags: "Visual Design, Design System, Accessibility",
  },
  {
    title: "Prototyping & AI Workflows, Coding",
    text: "Realistic prototypes and faster, AI-assisted design workflows.",
    tags: "Figma & Framer, Swift & SwiftUI, Claude AI",
  },
  {
    title: "Product Analytics",
    text: "More analytics makes good UX reason",
    tags: "Hotjar, Google Analytivs",
  },
];

const font = (fontSize, fontWeight, lineHeight) => ({
  fontSize: `${fontSize}px`,
  fontStyle: "normal",
  fontWeight,
  letterSpacing: "0em",
  lineHeight,
});

const DEFAULTS = {
  eyebrow: "What I do",
  heading: "Designing products that feel *simple* and work *beautifully*.",
  items: ITEMS,
  eyebrowFont: font(16, 400, "1em"),
  headingFont: font(48, 700, "1.4em"),
  titleFont: font(24, 500, "1em"),
  textFont: font(18, 400, "1.4em"),
  tagFont: font(16, 400, "1em"),
  eyebrowColor: "rgba(255, 255, 255, 0.55)",
  headingColor: "#fff",
  titleColor: "#fff",
  textColor: "rgba(255, 255, 255, 0.62)",
  tagColor: "rgba(255, 255, 255, 0.7)",
  lineColor: "rgba(255, 255, 255, 0.12)",
  accent: true,
  dim: 0.4,
  tint: "rgba(255, 255, 255, 0.07)",
  borderColor: "rgba(255, 255, 255, 0.45)",
  blur: 14,
  borderRadius: 20,
  wobble: 1,
  neon: 1,
  dust: 1,
  neonA: "rgb(47, 123, 255)",
  neonB: "rgb(155, 92, 255)",
  headerGap: 72,
  sidePadding: 32,
  style: { width: "100%" },
};

/* Module constants from the init function. */
const PAD = 30; // canvas overhang (Y)
const TRAIL_MAX = 48; // ie
const TRAIL_STEP = 7; // ae
const TRAIL_DECAY = 0.975; // oe
const DUST_MAX = 220; // se

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const SPRING = "cubic-bezier(0.34, 1.56, 0.64, 1)";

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
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  for (const c of [].concat(children)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

/* ---------- helpers ported from the init function ---------- */

// `ce`: split on *star* segments; starred parts get the accent style.
function accentSplit(text, accentStyle) {
  return (text || "").split(/(\*[^*]+\*)/g).map((part) =>
    part.startsWith("*") && part.endsWith("*") && part.length > 2
      ? h("span", accentStyle, [part.slice(1, -1)])
      : h("span", null, [part])
  );
}

// `le`: keywords split on newline / comma / middle dot, max 4.
function splitTags(text) {
  return (text || "")
    .split(/\r?\n|,|·/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 4);
}

function fontSizeOf(fontObj, fallback) {
  const n = fontObj?.fontSize;
  const r = typeof n === "number" ? n : typeof n === "string" ? parseFloat(n) : fallback;
  return isFinite(r) ? r : fallback;
}

// Spread a Framer font object into inline style (fontSize handled separately).
function fontStyle(fontObj) {
  const out = {};
  for (const k of ["fontFamily", "fontStyle", "fontWeight", "letterSpacing", "lineHeight", "textTransform"]) {
    if (fontObj?.[k] != null) out[k] = fontObj[k];
  }
  return out;
}

function revealStyle(visible, delay) {
  return {
    opacity: visible ? 1 : 0,
    transform: visible ? "none" : "translateY(18px)",
    transition: `opacity 0.8s ease ${delay}s, transform 0.9s ${EASE} ${delay}s`,
  };
}

// Offscreen radial sprite (`N` in the source).
function makeSprite(color, size, core) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  const a = size / 2;
  const grad = g.createRadialGradient(a, a, 0, a, a, a);
  if (core) {
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.18, color);
  } else {
    grad.addColorStop(0, color);
  }
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  g.globalCompositeOperation = "destination-in";
  const mask = g.createRadialGradient(a, a, 0, a, a, a);
  mask.addColorStop(0, "rgba(0,0,0,1)");
  mask.addColorStop(core ? 0.3 : 0.45, core ? "rgba(0,0,0,0.6)" : "rgba(0,0,0,0.7)");
  mask.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = mask;
  g.fillRect(0, 0, size, size);
  return c;
}

/* ---------- component ---------- */

export function mountServices(root, props = {}) {
  const p = { ...DEFAULTS, ...props };
  const {
    eyebrow, heading,
    eyebrowFont, headingFont, titleFont, textFont, tagFont,
    eyebrowColor, headingColor, titleColor, textColor, tagColor, lineColor,
    accent, dim, tint, borderColor, blur, borderRadius, wobble, neon, dust,
    neonA, neonB, headerGap, sidePadding,
  } = p;
  const items = Array.isArray(p.items) ? p.items.filter(Boolean) : [];

  /* State (mirrors the React useState hooks) */
  let width = 1200; // U
  let headerVisible = false; // G
  let rowsVisible = false; // K
  let active = -1; // J
  let settled = false; // ne
  const activeRef = { current: -1 }; // B

  const accentStyle = accent
    ? {
        backgroundImage: `linear-gradient(100deg, color-mix(in srgb, ${neonA} 50%, white), color-mix(in srgb, ${neonB} 55%, white))`,
        WebkitBackgroundClip: "text",
        backgroundClip: "text",
        color: "transparent",
      }
    : { color: "inherit" };
  const glow = `0 0 18px color-mix(in srgb, ${neonA} 55%, transparent), 0 0 36px color-mix(in srgb, ${neonB} 35%, transparent)`;
  const glassFilter = `blur(${blur}px) saturate(1.5)`;

  /* Container */
  const container = h("div", {
    width: "100%",
    ...p.style,
    boxSizing: "border-box",
    display: "flex",
    flexDirection: "column",
  });

  /* Header */
  const header = h("div", { display: "grid", rowGap: 18, alignItems: "end" });
  let eyebrowEl = null;
  let headingEl = null;

  if (eyebrow) {
    const dot = h(
      "span",
      {
        width: 6,
        height: 6,
        borderRadius: "50%",
        background: `linear-gradient(135deg, ${neonA}, ${neonB})`,
        boxShadow: `0 0 8px color-mix(in srgb, ${neonB} 70%, transparent)`,
      },
      [],
      { "aria-hidden": "true" }
    );
    eyebrowEl = h(
      "div",
      { ...fontStyle(eyebrowFont), color: eyebrowColor, display: "flex", alignItems: "center", gap: 10, margin: 0 },
      [dot, eyebrow]
    );
    header.append(eyebrowEl);
  }
  if (heading) {
    headingEl = h("h2", { ...fontStyle(headingFont), color: headingColor, margin: 0 }, accentSplit(heading, accentStyle));
    header.append(headingEl);
  }

  /* List */
  const list = h(
    "div",
    { position: "relative", touchAction: "pan-y", WebkitTapHighlightColor: "transparent" },
    [],
    { role: "list" }
  );

  const highlight = h(
    "div",
    {
      position: "absolute",
      left: 0,
      right: 0,
      top: 0,
      height: 0,
      borderRadius,
      opacity: 0,
      pointerEvents: "none",
      zIndex: 0,
      transformOrigin: "50% 50%",
      backgroundColor: tint,
      backgroundImage: "linear-gradient(135deg, rgba(255,255,255,0.14), rgba(255,255,255,0.02) 45%, rgba(255,255,255,0.06))",
      backdropFilter: glassFilter,
      WebkitBackdropFilter: glassFilter,
      boxShadow: `0 10px 40px -12px color-mix(in srgb, ${neonB} 55%, transparent)`,
      willChange: "transform, height, opacity",
    },
    [
      h("div", {
        position: "absolute",
        inset: 0,
        borderRadius,
        padding: 1,
        background: `linear-gradient(135deg, ${borderColor}, rgba(255,255,255,0.08) 50%, ${borderColor})`,
        WebkitMask: "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
        WebkitMaskComposite: "xor",
        maskComposite: "exclude",
      }),
    ],
    { "aria-hidden": "true" }
  );

  const canvas = h(
    "canvas",
    {
      position: "absolute",
      left: -30,
      top: -30,
      width: "calc(100% + 60px)",
      height: "calc(100% + 60px)",
      pointerEvents: "none",
      zIndex: 0,
    },
    [],
    { "aria-hidden": "true" }
  );

  const separators = []; // [el, delay]
  const makeSeparator = (delay) => {
    const el = h(
      "div",
      {
        position: "relative",
        zIndex: 1,
        height: 1,
        background: lineColor,
        transformOrigin: "0 50%",
        transform: "scaleX(0)",
        transition: `transform 1.2s ${EASE} ${delay}s`,
      },
      [],
      { "aria-hidden": "true" }
    );
    separators.push(el);
    return el;
  };

  list.append(highlight, canvas, makeSeparator(0));

  const rows = items.map((item, i) => {
    const tags = splitTags(item?.tags || "");
    const delay = 0.12 + i * 0.09;

    const num = h(
      "div",
      {
        fontWeight: 600,
        letterSpacing: "0.06em",
        fontVariantNumeric: "tabular-nums",
        backgroundImage: `linear-gradient(135deg, ${neonA}, ${neonB})`,
        WebkitBackgroundClip: "text",
        backgroundClip: "text",
        color: eyebrowColor,
        transition: "color 0.35s ease",
      },
      [String(i + 1).padStart(2, "0")]
    );

    const title = h(
      "div",
      {
        ...fontStyle(titleFont),
        color: titleColor,
        margin: 0,
        transform: "translateX(0)",
        textShadow: "none",
        transition: `transform 0.55s ${SPRING}, text-shadow 0.4s ease`,
      },
      [item?.title ?? ""]
    );

    const body = h("div", {
      display: "flex",
      flexDirection: "column",
      gap: 12,
      minWidth: 0,
      transform: "translateX(0)",
      transition: `transform 0.6s ${SPRING} 0.03s`,
    });

    let textEl = null;
    if (item?.text) {
      textEl = h("div", { ...fontStyle(textFont), color: textColor, margin: 0 }, [item.text]);
      body.append(textEl);
    }
    const pills = tags.map((tag) =>
      h(
        "span",
        {
          ...fontStyle(tagFont),
          color: tagColor,
          padding: "5px 11px",
          borderRadius: 999,
          border: `1px solid ${lineColor}`,
          whiteSpace: "nowrap",
        },
        [tag]
      )
    );
    if (pills.length > 0) body.append(h("div", { display: "flex", flexWrap: "wrap", gap: 8 }, pills));

    const row = h(
      "div",
      { position: "relative", zIndex: 1, display: "grid", rowGap: 10, cursor: "default" },
      [num, title, body],
      { "data-wd-row": "" }
    );

    list.append(h("div", null, [row, makeSeparator(delay + 0.05)], { role: "listitem" }));
    return { row, num, title, body, textEl, pills, delay };
  });

  container.append(header, list);

  /* ---------- state -> DOM ---------- */

  const renderHeader = () => {
    if (eyebrowEl) setStyle(eyebrowEl, revealStyle(headerVisible, 0));
    if (headingEl) setStyle(headingEl, revealStyle(headerVisible, 0.08));
  };

  const renderRows = () => {
    separators.forEach((el) => (el.style.transform = rowsVisible ? "scaleX(1)" : "scaleX(0)"));
    rows.forEach((r, i) => {
      const isActive = active === i;
      const dimmed = active >= 0 && !isActive;
      setStyle(r.row, {
        opacity: rowsVisible ? (dimmed ? dim : 1) : 0,
        transform: rowsVisible ? "none" : "translateY(18px)",
        transition: settled
          ? "opacity 0.35s ease"
          : `opacity 0.8s ease ${r.delay}s, transform 0.9s ${EASE} ${r.delay}s`,
      });
      r.num.style.color = isActive ? "transparent" : eyebrowColor;
      setStyle(r.title, {
        transform: isActive ? "translateX(10px)" : "translateX(0)",
        textShadow: isActive ? glow : "none",
      });
      r.body.style.transform = isActive ? "translateX(6px)" : "translateX(0)";
    });
  };

  const applyWidth = (w) => {
    width = w;
    const wide = width >= 900; // X
    const mid = width >= 640; // de
    const scale = Math.max(0.74, Math.min(1, width / 1200)); // Z
    const fs = (f, fallback) => `${fontSizeOf(f, fallback) * scale}px`;

    setStyle(container, { gap: headerGap * scale });
    setStyle(header, {
      gridTemplateColumns: wide ? "minmax(0, 5fr) minmax(0, 7fr)" : "1fr",
      columnGap: 64 * scale,
    });
    if (eyebrowEl) {
      setStyle(eyebrowEl, {
        fontSize: fs(eyebrowFont, 13),
        alignSelf: wide ? "start" : "auto",
        paddingTop: wide ? 14 * scale : 0,
      });
    }
    if (headingEl) headingEl.style.fontSize = fs(headingFont, 44);

    for (const r of rows) {
      setStyle(r.row, {
        gridTemplateColumns: wide
          ? "56px minmax(0, 5fr) minmax(0, 6fr)"
          : mid
            ? "44px minmax(0, 1fr)"
            : "36px minmax(0, 1fr)",
        columnGap: wide ? 24 : 16,
        alignItems: wide ? "center" : "start",
        padding: `${(wide ? 34 : 26) * scale}px ${mid ? sidePadding : Math.min(sidePadding, 16)}px`,
      });
      setStyle(r.num, { fontSize: 13 * Math.max(0.9, scale), paddingTop: wide ? 0 : 6 });
      r.title.style.fontSize = fs(titleFont, 30);
      r.body.style.gridColumn = wide ? "auto" : "2 / -1";
      if (r.textEl) r.textEl.style.fontSize = fs(textFont, 17);
      for (const pill of r.pills) pill.style.fontSize = fs(tagFont, 13);
    }
  };

  renderHeader();
  renderRows();
  applyWidth(1200);
  root.append(container);

  /* ---------- effect 1: width + reveal observers ---------- */

  const measure = () => applyWidth(container.offsetWidth);
  measure();
  const ro = new ResizeObserver(measure);
  ro.observe(container);

  let settleTimer = 0;
  const setRowsVisible = () => {
    if (rowsVisible) return;
    rowsVisible = true;
    renderRows();
    // effect 2: switch to the quick dim transition once the stagger has played.
    if (!settled) {
      settleTimer = window.setTimeout(() => {
        settled = true;
        renderRows();
      }, (0.12 + items.length * 0.09 + 0.95) * 1e3);
    }
  };

  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  let io1 = null;
  let io2 = null;
  if (reduced) {
    headerVisible = true;
    rowsVisible = true;
    settled = true;
    renderHeader();
    renderRows();
  } else {
    const makeObserver = (onShow) =>
      new IntersectionObserver(
        (entries, obs) => {
          if (entries[0]?.isIntersecting) {
            onShow();
            obs.disconnect();
          }
        },
        { threshold: 0.15, rootMargin: "0px 0px -8% 0px" }
      );
    io1 = makeObserver(() => {
      headerVisible = true;
      renderHeader();
    });
    io2 = makeObserver(setRowsVisible);
    io1.observe(container);
    io2.observe(list);
  }

  /* ---------- effect 3: glass highlight + neon/dust canvas ---------- */

  const ctx = canvas.getContext("2d");
  let fxCleanup = () => {};

  if (ctx) {
    let alive = true;
    let raf = 0;
    let running = false;
    let W = 0; // s
    let H = 0; // c
    let dpr = 1; // l
    let frame = 0; // u
    let posY = 0; // d
    let posH = 0; // f
    let velY = 0; // p
    let velH = 0; // m
    let vis = 0; // h
    let hasPos = false; // g
    let drawY = 0; // v
    let drawH = 0; // y
    const trail = []; // b
    const dustArr = []; // x
    let hasLast = false; // S
    let lastX = 0; // C
    let lastY = 0; // w
    const ptr = { x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, inside: false, fresh: true };
    let leaveTimer = 0;

    const glowA = makeSprite(neonA, 128, false);
    const glowB = makeSprite(neonB, 128, false);
    const dotA = makeSprite(neonA, 32, true);
    const dotB = makeSprite(neonB, 32, true);

    const resize = () => {
      W = list.offsetWidth;
      H = list.offsetHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round((W + 60) * dpr));
      canvas.height = Math.max(1, Math.round((H + 60) * dpr));
    };

    const getRows = () => Array.from(list.querySelectorAll("[data-wd-row]"));

    const rowAt = (y) => {
      const rs = getRows();
      for (let i = 0; i < rs.length; i++) {
        const r = rs[i];
        if (y >= r.offsetTop && y < r.offsetTop + r.offsetHeight) return i;
      }
      return -1;
    };

    const setActive = (i) => {
      if (activeRef.current !== i) {
        activeRef.current = i;
        active = i;
        renderRows();
        start();
      }
    };

    const mix = (x) => Math.min(1, Math.max(0, x / Math.max(1, W)));

    const spawnDust = (x, y) => {
      if (dust <= 0) return;
      let n = 2 * dust;
      const t = mix(x);
      while (n > 0 && !(n < 1 && Math.random() > n)) {
        --n;
        const ang = Math.random() * Math.PI * 2;
        const sp = 0.6 * (0.3 + Math.random() * 0.7);
        dustArr.push({
          x: x + (Math.random() - 0.5) * 10,
          y: y + (Math.random() - 0.5) * 10,
          vx: Math.cos(ang) * sp - ptr.vx * 0.08,
          vy: Math.sin(ang) * sp - ptr.vy * 0.08,
          life: 1,
          decay: 0.955 + Math.random() * 0.03,
          size: 0.8 + Math.random() * 1.6,
          phase: Math.random() * Math.PI * 2,
          b: Math.random() < t,
        });
      }
      if (dustArr.length > DUST_MAX) dustArr.splice(0, dustArr.length - DUST_MAX);
    };

    const roundRect = (x, y, w, hh, r) => {
      r = Math.max(0, Math.min(r, w / 2, hh / 2));
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + hh, r);
      ctx.arcTo(x + w, y + hh, x, y + hh, r);
      ctx.arcTo(x, y + hh, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    };

    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W + 60, H + 60);
      if (vis < 0.01 && !dustArr.length) return;
      ctx.save();
      roundRect(PAD, PAD + drawY, W, drawH, borderRadius);
      ctx.clip();

      if (neon > 0 && trail.length) {
        const rad = Math.max(30, drawH * 0.55);
        const size = rad * 2;
        for (let i = 0; i < trail.length; i++) {
          const pt = trail[i];
          const t = mix(pt.x);
          const a = 0.2 * neon * pt.life * vis;
          const x = PAD + pt.x - rad;
          const y = PAD + pt.y - rad;
          if (t < 0.98) {
            ctx.globalAlpha = a * (1 - t);
            ctx.drawImage(glowA, x, y, size, size);
          }
          if (t > 0.02) {
            ctx.globalAlpha = a * t;
            ctx.drawImage(glowB, x, y, size, size);
          }
        }
        ctx.globalAlpha = 1;
      }

      if (dustArr.length) {
        ctx.globalCompositeOperation = "lighter";
        for (let i = 0; i < dustArr.length; i++) {
          const d = dustArr[i];
          const tw = 0.55 + 0.45 * Math.sin(d.phase + frame * 0.25);
          const sz = d.size * 5 * (0.6 + 0.4 * d.life);
          ctx.globalAlpha = Math.min(1, d.life * tw * 0.9);
          ctx.drawImage(d.b ? dotB : dotA, PAD + d.x - sz / 2, PAD + d.y - sz / 2, sz, sz);
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      }

      if (ptr.inside && vis > 0.01) {
        const rr = Math.max(120, drawH * 1.6);
        const g = ctx.createRadialGradient(PAD + ptr.x, PAD + ptr.y, 0, PAD + ptr.x, PAD + ptr.y, rr);
        g.addColorStop(0, `rgba(255,255,255,${0.13 * vis})`);
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W + 60, H + 60);
      }
      ctx.restore();
    };

    const tick = () => {
      if (!alive) return;
      frame++;

      let dx = 0;
      let dy = 0;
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

      const idx = activeRef.current;
      const target = idx >= 0 ? getRows()[idx] : undefined;
      if (target) {
        const ty = target.offsetTop;
        const th = target.offsetHeight;
        if (!hasPos) {
          posY = ty;
          posH = th;
          velY = velH = 0;
          hasPos = true;
        }
        const k = 0.12;
        const damp = 1 - 0.2 / Math.max(0.3, wobble);
        velY = (velY + (ty - posY) * k) * damp;
        velH = (velH + (th - posH) * k) * damp;
        posY += velY;
        posH += velH;
      }
      vis += ((target ? 1 : 0) - vis) * 0.14;
      if (vis < 0.01 && !target) hasPos = false;

      const speed = Math.abs(velY);
      const stretch = Math.min(speed * 1.3, posH * 0.45);
      drawY = posY - stretch / 2;
      drawH = posH + stretch;
      const squeeze = Math.min(0.05, speed * 0.0025);
      highlight.style.opacity = vis.toFixed(3);
      highlight.style.height = `${drawH.toFixed(2)}px`;
      highlight.style.transform = `translate3d(0, ${drawY.toFixed(2)}px, 0) scaleX(${(1 - squeeze).toFixed(4)})`;

      if (ptr.inside && (neon > 0 || dust > 0)) {
        if (!hasLast) {
          lastX = ptr.x;
          lastY = ptr.y;
          hasLast = true;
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
            spawnDust(x, y);
          }
          lastX = ptr.x;
          lastY = ptr.y;
          if (trail.length > TRAIL_MAX) trail.splice(0, trail.length - TRAIL_MAX);
        }
      } else {
        hasLast = false;
      }

      for (let i = trail.length - 1; i >= 0; i--) {
        trail[i].life *= TRAIL_DECAY;
        if (trail[i].life < 0.02) trail.splice(i, 1);
      }
      for (let i = dustArr.length - 1; i >= 0; i--) {
        const d = dustArr[i];
        d.x += d.vx;
        d.y += d.vy;
        d.vx *= 0.95;
        d.vy = d.vy * 0.95 - 0.012;
        d.life *= d.decay;
        if (d.life < 0.03) dustArr.splice(i, 1);
      }

      draw();

      const still =
        Math.abs(velY) + Math.abs(velH) < 0.02 &&
        (!target || (Math.abs(target.offsetTop - posY) < 0.3 && Math.abs(target.offsetHeight - posH) < 0.3));
      if (!ptr.inside && still && (target ? vis > 0.99 : vis < 0.01) && trail.length === 0 && dustArr.length === 0) {
        running = false;
      } else {
        raf = requestAnimationFrame(tick);
      }
    };

    function start() {
      if (!running && alive) {
        running = true;
        raf = requestAnimationFrame(tick);
      }
    }

    const setPointer = (e) => {
      const r = list.getBoundingClientRect();
      ptr.x = e.clientX - r.left;
      ptr.y = e.clientY - r.top;
    };
    const onEnter = (e) => {
      clearTimeout(leaveTimer);
      setPointer(e);
      ptr.px = ptr.x;
      ptr.py = ptr.y;
      ptr.fresh = true;
      ptr.inside = true;
      setActive(rowAt(ptr.y));
      start();
    };
    const onMove = (e) => {
      clearTimeout(leaveTimer);
      setPointer(e);
      ptr.inside = true;
      setActive(rowAt(ptr.y));
      start();
    };
    const onLeave = (e) => {
      ptr.inside = false;
      if (e.pointerType === "touch") leaveTimer = window.setTimeout(() => setActive(-1), 1200);
      else setActive(-1);
      start();
    };

    list.addEventListener("pointerenter", onEnter);
    list.addEventListener("pointermove", onMove);
    list.addEventListener("pointerdown", onMove);
    list.addEventListener("pointerleave", onLeave);
    list.addEventListener("pointercancel", onLeave);
    resize();
    const fxRo = new ResizeObserver(() => {
      resize();
      start();
    });
    fxRo.observe(list);

    fxCleanup = () => {
      alive = false;
      cancelAnimationFrame(raf);
      clearTimeout(leaveTimer);
      fxRo.disconnect();
      list.removeEventListener("pointerenter", onEnter);
      list.removeEventListener("pointermove", onMove);
      list.removeEventListener("pointerdown", onMove);
      list.removeEventListener("pointerleave", onLeave);
      list.removeEventListener("pointercancel", onLeave);
    };
  }

  return () => {
    ro.disconnect();
    io1?.disconnect();
    io2?.disconnect();
    clearTimeout(settleTimer);
    fxCleanup();
    container.remove();
  };
}
