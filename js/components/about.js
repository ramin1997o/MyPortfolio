/*
 * About + Skills section.
 * Vanilla port of the Framer code component `X` (About me / Skills & Expertise).
 * Two-column intro (eyebrow + heading | summary paragraphs) followed by a
 * "Skills & Expertise" divider and a responsive grid of numbered skill groups.
 * Words wrapped in *stars* get the neon gradient accent. Reveal-on-scroll via
 * IntersectionObserver; everything scales with container width (0.78–1 of 1200px).
 *
 * Usage: const cleanup = mountAbout(document.querySelector('#about'), { ... });
 */

const SUMMARY = `I am a Product Designer with over 4 years of experience building digital products that align user needs with business objectives across B2B, B2C, ERP, payment, and aviation platforms. I specialize in solving complex product and business problems throughout the product design process, from research and problem definition to strategy, user flows, prototyping, UI design, and usability testing.

I focus on delivering user-centric solutions that improve product performance, increase user engagement, optimize operational efficiency, and contribute to measurable business outcomes. I work closely with product managers, developers, and business stakeholders to translate business requirements and user needs into effective digital products.`;

const GROUPS = [
  {
    title: "Product Design & Strategy",
    items: `Product Strategy
Design Thinking
Business-Oriented Product Design
Problem Solving
User-Centered Design
UX Research
Usability Testing
Information Architecture
User Flows
Wireframing
Prototyping
Interaction Design
A/B Testing`,
  },
  {
    title: "UI & Design Systems",
    items: `Visual Design
Design Systems
Responsive & Adaptive Design
Accessibility
Grids & Layouts`,
  },
  {
    title: "Tools & Analytics",
    items: `Figma
Framer
Webflow
Adobe Illustrator
Google Analytics
Hotjar`,
  },
  {
    title: "Technical & AI",
    items: `HTML
CSS
Swift & SwiftUI
AI-Integrated Design Workflows
Claude AI`,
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
  eyebrow: "About me",
  heading: "Designing products that feel *simple* and work *beautifully*.",
  summary: SUMMARY,
  skillsLabel: "Skills & Expertise",
  groups: GROUPS,
  eyebrowFont: font(16, 400, "1em"),
  headingFont: font(48, 700, "1.4em"),
  summaryFont: font(16, 400, "1.5em"),
  groupFont: font(16, 400, "1em"),
  itemFont: font(16, 400, "1em"),
  eyebrowColor: "rgba(255, 255, 255, 0.55)",
  headingColor: "rgb(255, 255, 255)",
  summaryColor: "rgba(255, 255, 255, 0.72)",
  groupColor: "rgb(255, 255, 255)",
  itemColor: "rgba(255, 255, 255, 0.62)",
  lineColor: "rgba(255, 255, 255, 0.12)",
  accent: true,
  neonA: "rgb(47, 123, 255)",
  neonB: "rgb(155, 92, 255)",
  sectionGap: 56,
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

// `le`: split on *star* segments; starred parts get the accent style.
function accentSplit(text, accentStyle) {
  return (text || "").split(/(\*[^*]+\*)/g).map((part) =>
    part.startsWith("*") && part.endsWith("*") && part.length > 2
      ? h("span", accentStyle || { color: "inherit" }, [part.slice(1, -1)])
      : h("span", null, [part])
  );
}

// `ue`: one item per line (or comma).
function splitList(text) {
  return (text || "").split(/\r?\n|,/).map((s) => s.trim()).filter(Boolean);
}

function fontSizeOf(fontObj, fallback) {
  const n = fontObj?.fontSize;
  const r = typeof n === "number" ? n : typeof n === "string" ? parseFloat(n) : fallback;
  return isFinite(r) ? r : fallback;
}

// Spread a Framer font object into inline style (fontFamily omitted unless given).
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

export function mountAbout(root, props = {}) {
  const p = { ...DEFAULTS, ...props };
  const {
    eyebrow, heading, summary, skillsLabel,
    eyebrowFont, headingFont, summaryFont, groupFont, itemFont,
    eyebrowColor, headingColor, summaryColor, groupColor, itemColor, lineColor,
    accent, neonA, neonB, sectionGap,
  } = p;
  const groups = Array.isArray(p.groups) ? p.groups.filter(Boolean) : [];

  const accentStyle = accent
    ? {
        backgroundImage: `linear-gradient(100deg, color-mix(in srgb, ${neonA} 50%, white), color-mix(in srgb, ${neonB} 55%, white))`,
        WebkitBackgroundClip: "text",
        backgroundClip: "text",
        color: "transparent",
      }
    : null;

  // Elements whose styles depend on the reveal flags / measured width.
  const introReveal = []; // [el, delay]
  const skillsReveal = []; // [el, delay]
  const sized = []; // [el, fontObj, fallback, multiplier]

  /* Container */
  const container = h("div", {
    width: "100%",
    ...p.style,
    boxSizing: "border-box",
    display: "flex",
    flexDirection: "column",
  });

  const styleEl = document.createElement("style");
  styleEl.textContent = `
                .ap-item { transition: color .3s ease, transform .4s ${EASE}; }
                .ap-item .ap-dot { opacity: 0; transform: scale(.3); transition: opacity .3s ease, transform .4s ${EASE}; }
                .ap-item:hover { color: ${headingColor} !important; transform: translateX(6px); }
                .ap-item:hover .ap-dot { opacity: 1; transform: scale(1); }
            `;
  container.append(styleEl);

  /* Intro grid */
  const introGrid = h("div", { display: "grid", alignItems: "start" });
  const leftCol = h("div", { minWidth: 0 });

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
    const eyebrowEl = h(
      "div",
      { ...fontStyle(eyebrowFont), color: eyebrowColor, display: "flex", alignItems: "center", gap: 10, margin: "0 0 18px" },
      [dot, eyebrow]
    );
    sized.push([eyebrowEl, eyebrowFont, 13, 1]);
    introReveal.push([eyebrowEl, 0]);
    leftCol.append(eyebrowEl);
  }

  if (heading) {
    const h2 = h("h2", { ...fontStyle(headingFont), color: headingColor, margin: 0 }, accentSplit(heading, accentStyle));
    sized.push([h2, headingFont, 44, 1]);
    introReveal.push([h2, 0.08]);
    leftCol.append(h2);
  }

  const rightCol = h("div", { minWidth: 0 });
  (summary || "")
    .split(/\r?\n\s*\r?\n|\r?\n/)
    .filter(Boolean)
    .forEach((para, i) => {
      const pEl = h(
        "p",
        { ...fontStyle(summaryFont), color: summaryColor, margin: i ? "1em 0 0" : 0 },
        accentSplit(para, accentStyle)
      );
      sized.push([pEl, summaryFont, 20, 1]);
      introReveal.push([pEl, 0.16 + i * 0.08]);
      rightCol.append(pEl);
    });

  introGrid.append(leftCol, rightCol);

  /* Skills block */
  const skillsBlock = h("div", { minWidth: 0 });
  const skillsHeader = h("div", { display: "flex", alignItems: "center", gap: 20 });

  if (skillsLabel) {
    const labelEl = h(
      "div",
      { ...fontStyle(eyebrowFont), color: eyebrowColor, whiteSpace: "nowrap", margin: 0 },
      [skillsLabel]
    );
    sized.push([labelEl, eyebrowFont, 13, 1]);
    skillsReveal.push([labelEl, 0]);
    skillsHeader.append(labelEl);
  }

  const line = h(
    "div",
    {
      position: "relative",
      flex: "1 1 auto",
      height: 1,
      background: lineColor,
      transformOrigin: "0 50%",
      transform: "scaleX(0)",
      transition: `transform 1.2s ${EASE} 0.1s`,
    },
    [
      h("span", {
        position: "absolute",
        left: 0,
        top: -0.5,
        width: 48,
        height: 2,
        background: `linear-gradient(90deg, ${neonA}, ${neonB}, transparent)`,
      }),
    ],
    { "aria-hidden": "true" }
  );
  skillsHeader.append(line);

  const groupsGrid = h("div", { display: "grid" });
  groups.forEach((group, gi) => {
    const items = splitList(group?.items || "");
    const groupEl = h("div", { minWidth: 0 });
    skillsReveal.push([groupEl, 0.15 + gi * 0.08]);

    const num = h(
      "span",
      {
        fontWeight: 600,
        fontVariantNumeric: "tabular-nums",
        letterSpacing: "0.04em",
        backgroundImage: `linear-gradient(135deg, ${neonA}, ${neonB})`,
        WebkitBackgroundClip: "text",
        backgroundClip: "text",
        color: "transparent",
      },
      [String(gi + 1).padStart(2, "0")]
    );
    sized.push([num, groupFont, 15, 0.72]);

    const title = h("span", { ...fontStyle(groupFont), color: groupColor }, [group?.title ?? ""]);
    sized.push([title, groupFont, 15, 1]);

    const head = h(
      "div",
      { display: "flex", alignItems: "baseline", gap: 10, paddingBottom: 14, marginBottom: 6, borderBottom: `1px solid ${lineColor}` },
      [num, title]
    );

    const ul = h("ul", { listStyle: "none", margin: 0, padding: 0 });
    for (const item of items) {
      const dot = h(
        "span",
        {
          flex: "0 0 5px",
          width: 5,
          height: 5,
          marginLeft: -15,
          borderRadius: "50%",
          background: `linear-gradient(135deg, ${neonA}, ${neonB})`,
          boxShadow: `0 0 6px ${neonB}`,
        },
        [],
        { "aria-hidden": "true", class: "ap-dot" }
      );
      const li = h(
        "li",
        { ...fontStyle(itemFont), color: itemColor, display: "flex", alignItems: "center", gap: 10, padding: "9px 0", cursor: "default" },
        [dot, item],
        { class: "ap-item" }
      );
      sized.push([li, itemFont, 16, 1]);
      ul.append(li);
    }

    groupEl.append(head, ul);
    groupsGrid.append(groupEl);
  });

  skillsBlock.append(skillsHeader, groupsGrid);
  container.append(introGrid, skillsBlock);

  /* State -> DOM */
  const setIntroVisible = (v) => introReveal.forEach(([el, d]) => setStyle(el, revealStyle(v, d)));
  const setSkillsVisible = (v) => {
    skillsReveal.forEach(([el, d]) => setStyle(el, revealStyle(v, d)));
    line.style.transform = v ? "scaleX(1)" : "scaleX(0)";
  };

  const applyWidth = (width) => {
    const wide = width >= 900;
    const cols = Math.max(1, Math.min(groups.length || 1, width >= 1000 ? 4 : width >= 640 ? 2 : 1));
    const scale = Math.max(0.78, Math.min(1, width / 1200));

    setStyle(container, { gap: sectionGap * scale });
    setStyle(introGrid, {
      gridTemplateColumns: wide ? "minmax(0, 5fr) minmax(0, 7fr)" : "1fr",
      columnGap: 64 * scale,
      rowGap: 28 * scale,
    });
    setStyle(rightCol, { paddingTop: wide ? 34 * scale : 0 });
    setStyle(skillsHeader, { marginBottom: 36 * scale });
    setStyle(groupsGrid, {
      gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
      columnGap: 40 * scale,
      rowGap: 40 * scale,
    });
    for (const [el, f, fallback, mult] of sized) {
      el.style.fontSize = `${fontSizeOf(f, fallback) * scale * mult}px`;
    }
  };

  setIntroVisible(false);
  setSkillsVisible(false);
  applyWidth(1200);
  root.append(container);

  /* Effects */
  const measure = () => applyWidth(container.offsetWidth);
  measure();
  const ro = new ResizeObserver(measure);
  ro.observe(container);

  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  let io1 = null;
  let io2 = null;

  if (reduced) {
    setIntroVisible(true);
    setSkillsVisible(true);
  } else {
    const makeObserver = (onShow) =>
      new IntersectionObserver(
        (entries, obs) => {
          if (entries[0]?.isIntersecting) {
            onShow(true);
            obs.disconnect();
          }
        },
        { threshold: 0.2, rootMargin: "0px 0px -8% 0px" }
      );
    io1 = makeObserver(setIntroVisible);
    io2 = makeObserver(setSkillsVisible);
    io1.observe(container);
    io2.observe(skillsBlock);
  }

  return () => {
    ro.disconnect();
    io1?.disconnect();
    io2?.disconnect();
    container.remove();
  };
}
