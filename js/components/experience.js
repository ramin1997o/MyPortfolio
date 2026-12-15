/*
 * Work experience list — vanilla port of the Framer "Experience" code component.
 * Rows reveal on scroll (line wipe with a neon comet + fade/slide, staggered),
 * a wobbly glass highlight springs to the hovered row while the others dim,
 * and a canvas draws a neon trail + dust particles inside the highlight.
 * Switches to a stacked "compact" layout when the component is < 600px wide.
 * An optional header (eyebrow with neon dot + heading whose *starred* words get
 * a neon gradient) sits above the list, scales with width and fades in on scroll.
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
    eyebrowFont: font('16px', 400, '1em'),
    headingFont: font('48px', 700, '1.4em'),
    eyebrowColor: 'rgba(255, 255, 255, 0.55)',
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
    dim: 0.4,
    tint: 'rgba(255, 255, 255, 0.04)',
    borderColor: 'rgba(255, 255, 255, 0.4)',
    blur: 14,
    borderRadius: 20,
    wobble: 1,
    neon: 1,
    dust: 1,
    neonA: 'rgb(47, 123, 255)',
    neonB: 'rgb(155, 92, 255)',
    style: {},
};

// Module constants (from the bundle's init function)
const PAD = 30;          // canvas overflow on each side
const TRAIL_MAX = 48;
const TRAIL_STEP = 7;
const TRAIL_DECAY = 0.975;
const DUST_MAX = 220;
const COMPACT_BELOW = 600;
const HEADER_WIDE_MIN = 900;  // header goes two-column at this width
const HEADER_BASE = 1200;     // header type scales by width / 1200 ...
const HEADER_MIN_SCALE = 0.74; // ... but never below this

const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';
const EASE_BACK = 'cubic-bezier(0.34, 1.56, 0.64, 1)';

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

function makeSprite(color, size, hotCore) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const h = size / 2;
    const grad = g.createRadialGradient(h, h, 0, h, h, h);
    if (hotCore) {
        grad.addColorStop(0, 'rgba(255,255,255,1)');
        grad.addColorStop(0.18, color);
    } else {
        grad.addColorStop(0, color);
    }
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    g.globalCompositeOperation = 'destination-in';
    const mask = g.createRadialGradient(h, h, 0, h, h, h);
    mask.addColorStop(0, 'rgba(0,0,0,1)');
    mask.addColorStop(hotCore ? 0.3 : 0.45, hotCore ? 'rgba(0,0,0,0.6)' : 'rgba(0,0,0,0.7)');
    mask.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = mask;
    g.fillRect(0, 0, size, size);
    return c;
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

// Header above the list: eyebrow (neon dot + label) and heading. Returns null when both are empty.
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
        eyebrowEl.appendChild(el('span', {
            width: 6, height: 6, borderRadius: '50%',
            background: `linear-gradient(135deg, ${neonA}, ${neonB})`,
            boxShadow: `0 0 8px color-mix(in srgb, ${neonB} 70%, transparent)`,
        }, { 'aria-hidden': 'true' }));
        eyebrowEl.appendChild(document.createTextNode(eyebrow));
    }
    const spacer = eyebrowEl ? null : el('div'); // keeps the heading in column 2 when wide
    const headingEl = heading ? el('h2', { ...headingFont, color: headingColor, margin: 0 }) : null;
    if (headingEl) accentText(headingEl, heading, accentStyle);

    let width = HEADER_BASE, revealed = !animate;
    function render() {
        const wide = width >= HEADER_WIDE_MIN;
        const k = Math.max(HEADER_MIN_SCALE, Math.min(1, width / HEADER_BASE));
        css(wrap, {
            gridTemplateColumns: wide ? 'minmax(0, 5fr) minmax(0, 7fr)' : '1fr',
            columnGap: 64 * k, marginBottom: (headerGap ?? 72) * k,
        });
        const kids = [eyebrowEl || (wide ? spacer : null), headingEl].filter(Boolean);
        if (kids.length !== wrap.children.length || kids.some((c, i) => wrap.children[i] !== c)) wrap.replaceChildren(...kids);
        if (eyebrowEl) css(eyebrowEl, {
            fontSize: sizeOf(eyebrowFont, 13) * k, alignSelf: wide ? 'start' : 'auto',
            paddingTop: wide ? 14 * k : 0, ...reveal(revealed, 0),
        });
        if (headingEl) css(headingEl, { fontSize: sizeOf(headingFont, 44) * k, ...reveal(revealed, 0.08) });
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
    const neonShadow = `0 0 18px color-mix(in srgb, ${p.neonA} 55%, transparent), 0 0 36px color-mix(in srgb, ${p.neonB} 35%, transparent)`;

    const state = { revealed: !animate, active: false, dimmed: false, compact: false };

    const indexEl = p.showIndex ? el('div', {
        ...p.indexFont,
        fontVariantNumeric: 'tabular-nums', margin: 0,
        backgroundImage: `linear-gradient(135deg, ${p.neonA}, ${p.neonB})`,
        WebkitBackgroundClip: 'text', backgroundClip: 'text',
        color: p.periodColor, transition: 'color 0.35s ease', whiteSpace: 'nowrap',
    }) : null;
    if (indexEl) indexEl.textContent = String(index + 1).padStart(2, '0');

    const companyEl = el('div', {
        ...p.companyFont, color: p.companyColor, margin: 0, minWidth: 0,
        transform: 'translateX(0)', textShadow: 'none',
        transition: `transform 0.55s ${EASE_BACK}, text-shadow 0.4s ease`,
    });
    companyEl.textContent = item.company ?? '';

    const positionEl = item.position ? el('div', {
        ...p.positionFont, color: p.positionColor, margin: 0, minWidth: 0,
        transform: 'translateX(0)', transition: `transform 0.6s ${EASE_BACK} 0.03s`,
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
                gridTemplateColumns: p.showIndex ? '52px minmax(0, 1.25fr) minmax(0, 1fr) auto' : 'minmax(0, 1.25fr) minmax(0, 1fr) auto',
                alignItems: 'center', columnGap: 24,
            });
            if (indexEl) inner.appendChild(indexEl);
            inner.append(companyEl, positionEl, periodEl);
        }
        periodEl.style.justifyContent = state.compact ? 'flex-start' : 'flex-end';
        render();
    }

    function render() {
        const { revealed: h, active: o, dimmed: l } = state;
        inner.style.opacity = String(h ? (l ? p.dim : 1) : 0);
        inner.style.transform = h ? 'translateY(0)' : 'translateY(18px)';
        inner.style.transition = `opacity ${h && !l ? fadeDur : '0.35s'} ease, transform ${fadeDur} ${EASE_OUT}`;
        for (const { line, comet } of lines) {
            line.style.clipPath = h ? 'inset(0 0 0 0)' : 'inset(0 100% 0 0)';
            comet.style.left = h ? '100%' : '0%';
            comet.style.opacity = h ? '0' : '1';
        }
        if (indexEl) indexEl.style.color = o ? 'transparent' : p.periodColor;
        companyEl.style.transform = o ? 'translateX(10px)' : 'translateX(0)';
        companyEl.style.textShadow = o ? neonShadow : 'none';
        positionEl.style.transform = o ? 'translateX(6px)' : 'translateX(0)';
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
        setHover(active, dimmed) {
            if (active !== state.active || dimmed !== state.dimmed) {
                state.active = active;
                state.dimmed = dimmed;
                render();
            }
        },
        setPadding(pad) { row.style.padding = pad; },
        init(compact) { state.compact = compact; layout(); },
        destroy: () => revealCleanup(),
    };
}

// ---------- List (React component "lt" / "vt") ----------
export function mountExperience(root, props = {}) {
    const p = { ...DEFAULTS, ...props };
    const { tint, borderColor, blur, borderRadius, wobble, neon, dust, neonA, neonB, style } = p;
    const items = Array.isArray(p.items) ? p.items : [];
    const uid = 'xl' + (++uidCounter).toString(36) + Math.random().toString(36).slice(2, 7);

    let hovered = -1;     // state "T"
    let hoveredRef = -1;  // ref "C"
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

    const backdrop = `blur(${blur}px) saturate(1.5)`;
    const highlight = el('div', {
        position: 'absolute', left: 0, right: 0, top: 0, height: 0, borderRadius,
        opacity: 0, pointerEvents: 'none', zIndex: 0, transformOrigin: '50% 50%',
        backgroundColor: tint,
        backgroundImage: 'linear-gradient(135deg, rgba(255,255,255,0.14), rgba(255,255,255,0.02) 45%, rgba(255,255,255,0.06))',
        backdropFilter: backdrop, WebkitBackdropFilter: backdrop,
        boxShadow: `0 10px 40px -12px color-mix(in srgb, ${neonB} 55%, transparent)`,
        willChange: 'transform, height, opacity',
    }, { 'aria-hidden': 'true' });
    highlight.appendChild(el('div', {
        position: 'absolute', inset: 0, borderRadius, padding: 1,
        background: `linear-gradient(135deg, ${borderColor}, rgba(255,255,255,0.08) 50%, ${borderColor})`,
        WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
        WebkitMaskComposite: 'xor', maskComposite: 'exclude',
    }));

    const canvas = el('canvas', {
        position: 'absolute', left: -30, top: -30,
        width: 'calc(100% + 60px)', height: 'calc(100% + 60px)',
        pointerEvents: 'none', zIndex: 0,
    }, { 'aria-hidden': 'true' });

    list.append(highlight, canvas);
    const rows = items.map((item, i) => createRow(item || {}, i, i === items.length - 1, p, uid));
    rows.forEach((r) => list.appendChild(r.row));
    if (header) outer.appendChild(header.node);
    outer.append(styleTag, list);
    root.appendChild(outer);

    rows.forEach((r) => r.init(compact));
    const renderHover = () => rows.forEach((r, i) => r.setHover(hovered === i, hovered >= 0 && hovered !== i));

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

    // ---------- Highlight + neon / dust canvas ----------
    const ctx = canvas.getContext('2d');
    if (ctx) {
        let alive = true;
        let raf = 0;
        let looping = false;
        let w = 0, h = 0, dpr = 1, frame = 0;
        let y = 0, hgt = 0, vy = 0, vh = 0; // spring position/height + velocities
        let vis = 0;
        let placed = false;
        let drawY = 0, drawH = 0;
        const trail = [];
        const dustP = [];
        let trailing = false, lastX = 0, lastY = 0;
        const ptr = { x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, inside: false, fresh: true };
        let touchTimer = 0;

        const glowA = makeSprite(neonA, 128, false);
        const glowB = makeSprite(neonB, 128, false);
        const dotA = makeSprite(neonA, 32, true);
        const dotB = makeSprite(neonB, 32, true);

        const resize = () => {
            w = list.offsetWidth;
            h = list.offsetHeight;
            dpr = Math.min(window.devicePixelRatio || 1, 2);
            canvas.width = Math.max(1, Math.round((w + 60) * dpr));
            canvas.height = Math.max(1, Math.round((h + 60) * dpr));
        };
        const rowEls = () => Array.from(list.querySelectorAll('[data-xp-row]'));
        const hitTest = (py) => {
            const els = rowEls();
            for (let i = 0; i < els.length; i++) {
                const r = els[i];
                if (py >= r.offsetTop && py < r.offsetTop + r.offsetHeight) return i;
            }
            return -1;
        };
        const setHover = (i) => {
            if (hoveredRef !== i) {
                hoveredRef = i;
                hovered = i;
                renderHover();
                kick();
            }
        };
        const mixAt = (x) => Math.min(1, Math.max(0, x / Math.max(1, w)));
        const emitDust = (x, py) => {
            if (dust <= 0) return;
            let n = 2 * dust;
            const mix = mixAt(x);
            while (n > 0 && !(n < 1 && Math.random() > n)) {
                n -= 1;
                const ang = Math.random() * Math.PI * 2;
                const s = 0.6 * (0.3 + Math.random() * 0.7);
                dustP.push({
                    x: x + (Math.random() - 0.5) * 10,
                    y: py + (Math.random() - 0.5) * 10,
                    vx: Math.cos(ang) * s - ptr.vx * 0.08,
                    vy: Math.sin(ang) * s - ptr.vy * 0.08,
                    life: 1,
                    decay: 0.955 + Math.random() * 0.03,
                    size: 0.8 + Math.random() * 1.6,
                    phase: Math.random() * Math.PI * 2,
                    b: Math.random() < mix,
                });
            }
            if (dustP.length > DUST_MAX) dustP.splice(0, dustP.length - DUST_MAX);
        };
        const roundRect = (x, ry, rw, rh, r) => {
            r = Math.max(0, Math.min(r, rw / 2, rh / 2));
            ctx.beginPath();
            ctx.moveTo(x + r, ry);
            ctx.arcTo(x + rw, ry, x + rw, ry + rh, r);
            ctx.arcTo(x + rw, ry + rh, x, ry + rh, r);
            ctx.arcTo(x, ry + rh, x, ry, r);
            ctx.arcTo(x, ry, x + rw, ry, r);
            ctx.closePath();
        };
        const draw = () => {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, w + 60, h + 60);
            if (vis < 0.01 && !dustP.length) return;
            ctx.save();
            roundRect(PAD, PAD + drawY, w, drawH, borderRadius);
            ctx.clip();
            if (neon > 0 && trail.length) {
                const r = Math.max(30, drawH * 0.55);
                const d = r * 2;
                for (let i = 0; i < trail.length; i++) {
                    const t = trail[i];
                    const mix = mixAt(t.x);
                    const a = 0.2 * neon * t.life * vis;
                    const x = PAD + t.x - r;
                    const ty = PAD + t.y - r;
                    if (mix < 0.98) { ctx.globalAlpha = a * (1 - mix); ctx.drawImage(glowA, x, ty, d, d); }
                    if (mix > 0.02) { ctx.globalAlpha = a * mix; ctx.drawImage(glowB, x, ty, d, d); }
                }
                ctx.globalAlpha = 1;
            }
            if (dustP.length) {
                ctx.globalCompositeOperation = 'lighter';
                for (let i = 0; i < dustP.length; i++) {
                    const q = dustP[i];
                    const twinkle = 0.55 + 0.45 * Math.sin(q.phase + frame * 0.25);
                    const s = q.size * 5 * (0.6 + 0.4 * q.life);
                    ctx.globalAlpha = Math.min(1, q.life * twinkle * 0.9);
                    ctx.drawImage(q.b ? dotB : dotA, PAD + q.x - s / 2, PAD + q.y - s / 2, s, s);
                }
                ctx.globalAlpha = 1;
                ctx.globalCompositeOperation = 'source-over';
            }
            if (ptr.inside && vis > 0.01) {
                const r = Math.max(120, drawH * 1.6);
                const g = ctx.createRadialGradient(PAD + ptr.x, PAD + ptr.y, 0, PAD + ptr.x, PAD + ptr.y, r);
                g.addColorStop(0, `rgba(255,255,255,${0.13 * vis})`);
                g.addColorStop(1, 'rgba(255,255,255,0)');
                ctx.fillStyle = g;
                ctx.fillRect(0, 0, w + 60, h + 60);
            }
            ctx.restore();
        };

        const loop = () => {
            if (!alive) return;
            frame++;
            let dx = 0, dy = 0;
            if (ptr.inside && !ptr.fresh) { dx = ptr.x - ptr.px; dy = ptr.y - ptr.py; }
            ptr.fresh = false;
            dx = Math.max(-30, Math.min(30, dx));
            dy = Math.max(-30, Math.min(30, dy));
            ptr.vx = ptr.vx * 0.6 + dx * 0.4;
            ptr.vy = ptr.vy * 0.6 + dy * 0.4;
            ptr.px = ptr.x;
            ptr.py = ptr.y;

            const idx = hoveredRef;
            const target = idx >= 0 ? rowEls()[idx] : undefined;
            if (target) {
                const ty = target.offsetTop;
                const th = target.offsetHeight;
                if (!placed) { y = ty; hgt = th; vy = vh = 0; placed = true; }
                const k = 0.12;
                const damp = 1 - 0.2 / Math.max(0.3, wobble);
                vy = (vy + (ty - y) * k) * damp;
                vh = (vh + (th - hgt) * k) * damp;
                y += vy;
                hgt += vh;
            }
            vis += ((target ? 1 : 0) - vis) * 0.14;
            if (vis < 0.01 && !target) placed = false;

            // Stretch vertically / squeeze horizontally with speed
            const speed = Math.abs(vy);
            const stretch = Math.min(speed * 1.3, hgt * 0.45);
            drawY = y - stretch / 2;
            drawH = hgt + stretch;
            const squeeze = Math.min(0.05, speed * 0.0025);
            highlight.style.opacity = vis.toFixed(3);
            highlight.style.height = `${drawH.toFixed(2)}px`;
            highlight.style.transform = `translate3d(0, ${drawY.toFixed(2)}px, 0) scaleX(${(1 - squeeze).toFixed(4)})`;

            if (ptr.inside && (neon > 0 || dust > 0)) {
                if (!trailing) { lastX = ptr.x; lastY = ptr.y; trailing = true; }
                const ddx = ptr.x - lastX;
                const ddy = ptr.y - lastY;
                const dist = Math.sqrt(ddx * ddx + ddy * ddy);
                if (dist >= TRAIL_STEP) {
                    const steps = Math.min(6, Math.floor(dist / TRAIL_STEP));
                    for (let s = 1; s <= steps; s++) {
                        const x = lastX + (ddx * s) / steps;
                        const py = lastY + (ddy * s) / steps;
                        if (neon > 0) trail.push({ x, y: py, life: 1 });
                        emitDust(x, py);
                    }
                    lastX = ptr.x;
                    lastY = ptr.y;
                    if (trail.length > TRAIL_MAX) trail.splice(0, trail.length - TRAIL_MAX);
                }
            } else {
                trailing = false;
            }
            for (let i = trail.length - 1; i >= 0; i--) {
                trail[i].life *= TRAIL_DECAY;
                if (trail[i].life < 0.02) trail.splice(i, 1);
            }
            for (let i = dustP.length - 1; i >= 0; i--) {
                const q = dustP[i];
                q.x += q.vx;
                q.y += q.vy;
                q.vx *= 0.95;
                q.vy = q.vy * 0.95 - 0.012;
                q.life *= q.decay;
                if (q.life < 0.03) dustP.splice(i, 1);
            }
            draw();

            const settled = Math.abs(vy) + Math.abs(vh) < 0.02 &&
                (!target || (Math.abs(target.offsetTop - y) < 0.3 && Math.abs(target.offsetHeight - hgt) < 0.3));
            const idle = !ptr.inside && settled && (target ? vis > 0.99 : vis < 0.01) &&
                trail.length === 0 && dustP.length === 0;
            if (idle) looping = false;
            else raf = requestAnimationFrame(loop);
        };

        function kick() {
            if (!looping && alive) {
                looping = true;
                raf = requestAnimationFrame(loop);
            }
        }

        const readPointer = (e) => {
            const r = list.getBoundingClientRect();
            ptr.x = e.clientX - r.left;
            ptr.y = e.clientY - r.top;
        };
        const onEnter = (e) => {
            clearTimeout(touchTimer);
            readPointer(e);
            ptr.px = ptr.x; ptr.py = ptr.y;
            ptr.fresh = true;
            ptr.inside = true;
            setHover(hitTest(ptr.y));
            kick();
        };
        const onMove = (e) => {
            clearTimeout(touchTimer);
            readPointer(e);
            ptr.inside = true;
            setHover(hitTest(ptr.y));
            kick();
        };
        const onLeave = (e) => {
            ptr.inside = false;
            if (e.pointerType === 'touch') touchTimer = window.setTimeout(() => setHover(-1), 1200);
            else setHover(-1);
            kick();
        };

        list.addEventListener('pointerenter', onEnter);
        list.addEventListener('pointermove', onMove);
        list.addEventListener('pointerdown', onMove);
        list.addEventListener('pointerleave', onLeave);
        list.addEventListener('pointercancel', onLeave);
        resize();
        const ro = new ResizeObserver(() => { resize(); kick(); });
        ro.observe(list);

        cleanups.push(() => {
            alive = false;
            cancelAnimationFrame(raf);
            clearTimeout(touchTimer);
            ro.disconnect();
            list.removeEventListener('pointerenter', onEnter);
            list.removeEventListener('pointermove', onMove);
            list.removeEventListener('pointerdown', onMove);
            list.removeEventListener('pointerleave', onLeave);
            list.removeEventListener('pointercancel', onLeave);
        });
    }

    return () => {
        cleanups.forEach((fn) => fn());
        rows.forEach((r) => r.destroy());
        outer.remove();
    };
}
