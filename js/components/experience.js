/*
 * Work experience list. Rows appear on scroll (line wipe + fade, staggered) and stack
 * into a "compact" layout when the component is < 600px wide. The header is a small
 * label ("My Journey") above a heading whose *starred* words get a gradient.
 *
 * Usage: const cleanup = mountExperience(rootEl, { ...overrides });
 */

const FONT = '"Inter", "Inter Placeholder", sans-serif';
const font = (size, weight, lineHeight) => ({
    fontFamily: FONT, fontSize: size, fontStyle: 'normal', fontWeight: weight,
    letterSpacing: '0em', lineHeight,
});

const DEFAULTS = {
    eyebrow: 'My Journey',
    heading: 'Shaping products people *rely on*, from airlines to *fintech*.',
    accent: true,
    headerGap: 72,
    eyebrowFont: font('18px', 500, '1.2em'),
    headingFont: font('48px', 700, '1.4em'),
    eyebrowColor: 'rgba(255, 255, 255, 0.7)',
    headingColor: '#fff',
    items: [
        { company: 'Azerbaijan Airlines', position: 'Product Designer', period: '09.2025 — Present', current: false },
        { company: 'Avankart Azerbaijan', position: 'Product Designer', period: '11.2024 — 09.2025', current: false },
        { company: 'ERP-Intel', position: 'UX/UI Designer', period: '04.2023 — 11.2024', current: false },
        { company: 'Haddis Art', position: 'UX/UI Designer', period: '09.2022 — 01.2023', current: false },
    ],
    showIndex: true,
    currentLabel: 'Now',
    companyFont: { ...font('24px', 500, '2em'), textAlign: 'start' },
    positionFont: font('16px', 400, '1em'),
    periodFont: font('16px', 400, '1em'),
    indexFont: font('16px', 400, '1em'),
    companyColor: '#fff',
    positionColor: 'rgba(185, 200, 255, 0.85)',
    periodColor: 'rgba(255, 255, 255, 0.6)',
    lineColor: 'rgba(255, 255, 255, 0.14)',
    // Row padding follows the page's viewport breakpoints
    rowPadding: '40px 32px 40px 32px',       // desktop  >= 1200px
    rowPaddingTablet: '40px 24px 40px 24px', // tablet   810–1199px
    rowPaddingPhone: '40px 16px 40px 16px',  // phone    < 810px
    neonA: 'rgb(47, 123, 255)',
    neonB: 'rgb(155, 92, 255)',
    style: {},
};

// Module constants (from the bundle's init function)
const COMPACT_BELOW = 600;
const HEADER_WIDE_MIN = 900;  // header goes two-column at this width
const HEADER_BASE = 1200;     // header type scales by width / 1200 ...
const HEADER_MIN_SCALE = 0.74; // ... but never below this

const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';

let uidCounter = 0;

const UNITLESS = new Set(['opacity', 'z-index', 'font-weight', 'line-height', 'flex', 'flex-grow', 'flex-shrink', 'order']);
function css(node, styles) {
    for (const [key, raw] of Object.entries(styles)) {
        if (raw == null || raw === false) continue;
        const prop = key.startsWith('--') ? key : key.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()).replace(/^(webkit|moz|ms)-/, '-$1-');
        const value = typeof raw === 'number' && !UNITLESS.has(prop) ? raw + 'px' : String(raw);
        node.style.setProperty(prop, value);
    }
    return node;
}

function el(tag, styles, attrs) {
    const node = document.createElement(tag);
    if (styles) css(node, styles);
    if (attrs) for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    return node;
}

// "*word*" → accent-styled span (React helper "Tt")
function accentText(parent, text, accentStyle) {
    for (const part of (text || '').split(/(\*[^*]+\*)/g)) {
        if (!part) continue;
        const isAccent = part.startsWith('*') && part.endsWith('*') && part.length > 2;
        const span = el('span', isAccent && accentStyle ? accentStyle : null);
        span.textContent = isAccent ? part.slice(1, -1) : part;
        parent.appendChild(span);
    }
}

// Header above the list: eyebrow (small label) and heading. Returns null when both are empty.
function createHeader(p) {
    const { eyebrow, heading, accent, headerGap, eyebrowFont, headingFont, eyebrowColor, headingColor, neonA, neonB } = p;
    if (!eyebrow && !heading) return null;
    const animate = true;
    const reveal = (on, delay) => ({
        opacity: on ? 1 : 0,
        transform: on ? 'none' : 'translateY(18px)',
        transition: animate ? `opacity 0.8s ease ${delay}s, transform 0.9s ${EASE_OUT} ${delay}s` : 'none',
    });
    const sizeOf = (f, fallback) => {
        const v = f?.fontSize;
        const n = typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v) : fallback;
        return isFinite(n) ? n : fallback;
    };
    const accentStyle = accent ? {
        backgroundImage: `linear-gradient(100deg, color-mix(in srgb, ${neonA} 50%, white), color-mix(in srgb, ${neonB} 55%, white))`,
        WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent',
    } : null;

    const wrap = el('div', { display: 'grid', rowGap: 18, alignItems: 'end' });
    const eyebrowEl = eyebrow ? el('div', { ...eyebrowFont, color: eyebrowColor, display: 'flex', alignItems: 'center', gap: 10, margin: 0 }) : null;
    if (eyebrowEl) {
        eyebrowEl.appendChild(document.createTextNode(eyebrow));
    }
    const headingEl = heading ? el('h2', { ...headingFont, color: headingColor, margin: 0 }) : null;
    if (headingEl) accentText(headingEl, heading, accentStyle);

    let width = HEADER_BASE, revealed = !animate;
    function render() {
        const wide = width >= HEADER_WIDE_MIN;
        const k = Math.max(HEADER_MIN_SCALE, Math.min(1, width / HEADER_BASE));
        css(wrap, {
            marginBottom: (headerGap ?? 72) * k,
        });
        const kids = [eyebrowEl, headingEl].filter(Boolean);
        if (kids.length !== wrap.children.length || kids.some((c, i) => wrap.children[i] !== c)) wrap.replaceChildren(...kids);
        if (eyebrowEl) css(eyebrowEl, {
            fontSize: sizeOf(eyebrowFont, 13) * k, ...reveal(revealed, 0),
        });
        if (headingEl) css(headingEl, { fontSize: sizeOf(headingFont, 44) * k, maxWidth: wide ? '58%' : 'none', ...reveal(revealed, 0.08) });
    }
    render();
    return {
        node: wrap,
        setWidth(w) { if (w !== width) { width = w; render(); } },
        reveal() { if (!revealed) { revealed = true; render(); } },
    };
}

// ---------- One row (React component "ct") ----------
function createRow(item, index, isLast, p, uid) {
    const animate = true;
    const lineDur = animate ? '1.1s' : '0s';
    const fadeDur = animate ? '0.8s' : '0s';
    const state = { revealed: !animate, compact: false };

    const indexEl = p.showIndex ? el('div', {
        ...p.indexFont,
        fontVariantNumeric: 'tabular-nums', margin: 0,
        backgroundImage: `linear-gradient(135deg, ${p.neonA}, ${p.neonB})`,
        WebkitBackgroundClip: 'text', backgroundClip: 'text',
        color: p.periodColor, whiteSpace: 'nowrap',
    }) : null;
    if (indexEl) indexEl.textContent = String(index + 1).padStart(2, '0');

    const companyEl = el('div', {
        ...p.companyFont, color: p.companyColor, margin: 0, minWidth: 0,
    });
    companyEl.textContent = item.company ?? '';

    const positionEl = item.position ? el('div', {
        ...p.positionFont, color: p.positionColor, margin: 0, minWidth: 0,
    }) : el('div');
    if (item.position) positionEl.textContent = item.position;

    const periodEl = el('div', {
        ...p.periodFont, color: p.periodColor, margin: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10,
        whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums',
    });
    if (item.current) {
        const badge = el('span', { display: 'inline-flex', alignItems: 'center', gap: 7 });
        const dot = el('span', {
            position: 'relative', width: 7, height: 7, borderRadius: '50%',
            background: `linear-gradient(135deg, ${p.neonA}, ${p.neonB})`,
            boxShadow: `0 0 8px ${p.neonB}`,
        }, { 'aria-hidden': 'true' });
        dot.appendChild(el('span', {
            position: 'absolute', inset: 0, borderRadius: '50%',
            border: `1.5px solid ${p.neonB}`, animation: `${uid}-pulse 1.8s ease-out infinite`,
        }));
        badge.appendChild(dot);
        if (p.currentLabel) {
            const lbl = el('span', {
                fontSize: '0.82em', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase',
                backgroundImage: `linear-gradient(135deg, ${p.neonA}, ${p.neonB})`,
                WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent',
            });
            lbl.textContent = p.currentLabel;
            badge.appendChild(lbl);
        }
        periodEl.appendChild(badge);
    }
    const periodText = document.createElement('span');
    periodText.textContent = item.period ?? '';
    periodEl.appendChild(periodText);

    // Divider line with a neon "comet" that sweeps across on reveal
    const makeLine = (bottom) => {
        const wrap = el('div', {
            position: 'absolute', left: 0, right: 0, [bottom ? 'bottom' : 'top']: -1,
            height: 3, overflow: 'hidden', pointerEvents: 'none',
        }, { 'aria-hidden': 'true' });
        const line = el('div', {
            position: 'absolute', left: 0, right: 0, top: 1, height: 1,
            background: p.lineColor, clipPath: 'inset(0 100% 0 0)',
            transition: `clip-path ${lineDur} ${EASE_OUT}`,
        });
        const comet = el('div', {
            position: 'absolute', top: 0, left: '0%', width: 90, height: 3, marginLeft: -90,
            borderRadius: 3, background: `linear-gradient(90deg, transparent, ${p.neonA}, ${p.neonB})`,
            boxShadow: `0 0 10px ${p.neonB}`, opacity: 1,
            transition: animate ? `left ${lineDur} ${EASE_OUT}, opacity 0.5s ease 0.85s` : 'none',
        });
        wrap.append(line, comet);
        return { wrap, line, comet };
    };
    const lines = [makeLine(false)];
    if (isLast) lines.push(makeLine(true));

    const row = el('div', {
        position: 'relative', zIndex: 1, padding: p.rowPadding, boxSizing: 'border-box',
    }, { 'data-xp-row': '' });
    const inner = el('div');
    row.append(...lines.map((l) => l.wrap), inner);

    // Compact layout wrappers
    const topLine = el('div', { display: 'flex', alignItems: 'baseline', gap: 14, minWidth: 0 });
    const bottomLine = el('div', {
        display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center',
        columnGap: 16, rowGap: 4, paddingLeft: 0,
    });

    function layout() {
        inner.removeAttribute('style');
        inner.replaceChildren();
        topLine.replaceChildren();
        bottomLine.replaceChildren();
        if (state.compact) {
            css(inner, { display: 'flex', flexDirection: 'column', gap: 6 });
            if (indexEl) topLine.appendChild(indexEl);
            topLine.appendChild(companyEl);
            bottomLine.append(positionEl, periodEl);
            inner.append(topLine, bottomLine);
        } else {
            css(inner, {
                display: 'grid',
                // Every row is its own grid: the period needs one shared width ("09.2022 — 01.2023"
                // fits in 10em), or a shorter one ("… — Present") shifts its row's other columns.
                gridTemplateColumns: `${p.showIndex ? '52px ' : ''}minmax(0, 1.25fr) minmax(0, 1fr) minmax(10em, auto)`,
                alignItems: 'center', columnGap: 24,
            });
            if (indexEl) inner.appendChild(indexEl);
            inner.append(companyEl, positionEl, periodEl);
        }
        periodEl.style.justifyContent = state.compact ? 'flex-start' : 'flex-end';
        render();
    }

    function render() {
        const h = state.revealed;
        inner.style.opacity = h ? '1' : '0';
        inner.style.transform = h ? 'translateY(0)' : 'translateY(18px)';
        inner.style.transition = `opacity ${fadeDur} ease, transform ${fadeDur} ${EASE_OUT}`;
        for (const { line, comet } of lines) {
            line.style.clipPath = h ? 'inset(0 0 0 0)' : 'inset(0 100% 0 0)';
            comet.style.left = h ? '100%' : '0%';
            comet.style.opacity = h ? '0' : '1';
        }
    }

    // Reveal on scroll, staggered by index
    let revealCleanup = () => {};
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (!animate || reduced) {
        state.revealed = true;
    } else {
        let timer = 0;
        const io = new IntersectionObserver((entries) => {
            if (entries[0]?.isIntersecting) {
                io.disconnect();
                timer = window.setTimeout(() => { state.revealed = true; render(); }, index * 90);
            }
        }, { threshold: 0.3, rootMargin: '0px 0px -6% 0px' });
        io.observe(row);
        revealCleanup = () => { io.disconnect(); clearTimeout(timer); };
    }

    return {
        row,
        setCompact(c) { if (c !== state.compact) { state.compact = c; layout(); } },
        setPadding(pad) { row.style.padding = pad; },
        init(compact) { state.compact = compact; layout(); },
        destroy: () => revealCleanup(),
    };
}

// ---------- List (React component "lt" / "vt") ----------
export function mountExperience(root, props = {}) {
    const p = { ...DEFAULTS, ...props };
    const { style } = p;
    const items = Array.isArray(p.items) ? p.items : [];
    const uid = 'xl' + (++uidCounter).toString(36) + Math.random().toString(36).slice(2, 7);

    let compact = false;

    const outer = el('div', { width: '100%', ...style, position: 'relative', boxSizing: 'border-box' });
    const styleTag = document.createElement('style');
    styleTag.id = `${uid}-style`;
    styleTag.textContent = `
        @keyframes ${uid}-pulse {
            0% { transform: scale(1); opacity: 0.8; }
            100% { transform: scale(2.8); opacity: 0; }
        }
    `;
    const header = createHeader(p);
    const list = el('div', { position: 'relative', touchAction: 'pan-y', WebkitTapHighlightColor: 'transparent' });

    const rows = items.map((item, i) => createRow(item || {}, i, i === items.length - 1, p, uid));
    rows.forEach((r) => list.appendChild(r.row));
    if (header) outer.appendChild(header.node);
    outer.append(styleTag, list);
    root.appendChild(outer);

    rows.forEach((r) => r.init(compact));
    const cleanups = [];

    // ---------- Compact layout + header scale by measured width ----------
    {
        const measure = () => {
            const c = outer.offsetWidth < COMPACT_BELOW;
            if (c !== compact) { compact = c; rows.forEach((r) => r.setCompact(c)); }
            header?.setWidth(outer.offsetWidth);
        };
        measure();
        const ro = new ResizeObserver(measure);
        ro.observe(outer);
        cleanups.push(() => ro.disconnect());
    }

    // ---------- Header reveal on scroll ----------
    if (header) {
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
        if (reduced) {
            header.reveal();
        } else {
            const io = new IntersectionObserver((entries, obs) => {
                if (entries[0]?.isIntersecting) { header.reveal(); obs.disconnect(); }
            }, { threshold: 0.15, rootMargin: '0px 0px -8% 0px' });
            io.observe(outer);
            cleanups.push(() => io.disconnect());
        }
    }

    // ---------- Row padding by viewport breakpoint (Framer page overrides) ----------
    {
        const mqDesktop = window.matchMedia('(min-width: 1200px)');
        const mqTablet = window.matchMedia('(min-width: 810px) and (max-width: 1199.98px)');
        const apply = () => {
            const pad = mqDesktop.matches ? p.rowPadding : mqTablet.matches ? p.rowPaddingTablet : p.rowPaddingPhone;
            rows.forEach((r) => r.setPadding(pad));
        };
        apply();
        mqDesktop.addEventListener('change', apply);
        mqTablet.addEventListener('change', apply);
        cleanups.push(() => {
            mqDesktop.removeEventListener('change', apply);
            mqTablet.removeEventListener('change', apply);
        });
    }

    return () => {
        cleanups.forEach((fn) => fn());
        rows.forEach((r) => r.destroy());
        outer.remove();
    };
}
