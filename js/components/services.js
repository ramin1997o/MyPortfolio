/*
 * Services ("What I do") section.
 * Vanilla port of the Framer code component `re` (init `X`).
 * Header (eyebrow + heading with *star* accent words) above a numbered list of
 * services (index, title, one-liner, keyword pills). Rows reveal on scroll with
 * staggered line wipes.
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
    text: "Better analytics lead to better UX decisions.",
    tags: "Hotjar, Google Analytics",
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
  eyebrow: "What I Do",
  heading: "Designing products that feel *simple* and work *beautifully*.",
  items: ITEMS,
  eyebrowFont: font(18, 500, "1.2em"),
  headingFont: font(48, 700, "1.4em"),
  titleFont: font(24, 500, "1em"),
  textFont: font(18, 400, "1.4em"),
  tagFont: font(16, 400, "1em"),
  eyebrowColor: "rgba(255, 255, 255, 0.7)",
  headingColor: "#fff",
  titleColor: "#fff",
  textColor: "rgba(255, 255, 255, 0.62)",
  tagColor: "rgba(255, 255, 255, 0.7)",
  lineColor: "rgba(255, 255, 255, 0.12)",
  accent: true,
  neonA: "rgb(47, 123, 255)",
  neonB: "rgb(155, 92, 255)",
  headerGap: 72,
  sidePadding: 32,
  style: { width: "100%" },
};


const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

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

/* ---------- component ---------- */

export function mountServices(root, props = {}) {
  const p = { ...DEFAULTS, ...props };
  const {
    eyebrow, heading,
    eyebrowFont, headingFont, titleFont, textFont, tagFont,
    eyebrowColor, headingColor, titleColor, textColor, tagColor, lineColor,
    accent,
    neonA, neonB, headerGap, sidePadding,
  } = p;
  const items = Array.isArray(p.items) ? p.items.filter(Boolean) : [];

  /* State (mirrors the React useState hooks) */
  let width = 1200; // U
  let headerVisible = false; // G
  let rowsVisible = false; // K
  const accentStyle = accent
    ? {
        backgroundImage: `linear-gradient(100deg, color-mix(in srgb, ${neonA} 50%, white), color-mix(in srgb, ${neonB} 55%, white))`,
        WebkitBackgroundClip: "text",
        backgroundClip: "text",
        color: "transparent",
      }
    : { color: "inherit" };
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
    eyebrowEl = h(
      "div",
      { ...fontStyle(eyebrowFont), color: eyebrowColor, display: "flex", alignItems: "center", gap: 10, margin: 0 },
      [eyebrow]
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

  list.append(makeSeparator(0));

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
      },
      [String(i + 1).padStart(2, "0")]
    );

    const title = h(
      "div",
      {
        ...fontStyle(titleFont),
        color: titleColor,
        margin: 0,
      },
      [item?.title ?? ""]
    );

    const body = h("div", {
      display: "flex",
      flexDirection: "column",
      gap: 12,
      minWidth: 0,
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
    rows.forEach((r) => {
      setStyle(r.row, {
        opacity: rowsVisible ? 1 : 0,
        transform: rowsVisible ? "none" : "translateY(18px)",
        transition: `opacity 0.8s ease ${r.delay}s, transform 0.9s ${EASE} ${r.delay}s`,
      });
    });
  };

  const applyWidth = (w) => {
    width = w;
    const wide = width >= 900; // X
    const mid = width >= 640; // de
    const scale = Math.max(0.74, Math.min(1, width / 1200)); // Z
    const fs = (f, fallback) => `${fontSizeOf(f, fallback) * scale}px`;

    setStyle(container, { gap: headerGap * scale });
    if (eyebrowEl) eyebrowEl.style.fontSize = fs(eyebrowFont, 13);
    if (headingEl) {
      headingEl.style.fontSize = fs(headingFont, 44);
      headingEl.style.maxWidth = wide ? "58%" : "none";
    }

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

  const setRowsVisible = () => {
    rowsVisible = true;
    renderRows();
  };

  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  let io1 = null;
  let io2 = null;
  if (reduced) {
    headerVisible = true;
    rowsVisible = true;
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

  return () => {
    ro.disconnect();
    io1?.disconnect();
    io2?.disconnect();
    container.remove();
  };
}
