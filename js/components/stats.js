/*
 * Stats counter panel — vanilla port of the Framer "Stats" code component.
 * Glass panel with a responsive grid of counting numbers (ease-out cubic,
 * staggered, starts when 35% visible) and a few sparks when a number is done.
 *
 * Usage: const cleanup = mountStats(rootEl, { ...overrides });
 */

const FONT = '"Inter", "Inter Placeholder", sans-serif';

const DEFAULTS = {
    items: [
        { value: 30, prefix: '', suffix: '+', label: 'Completed projects' },
        { value: 4, prefix: '', suffix: '+', label: 'Years of experience' },
        { value: 20, prefix: '', suffix: '', label: 'Happy clients' },
        { value: 98, prefix: '', suffix: '%', label: 'Client satisfaction' },
    ],
    decimals: 0,
    separator: 'comma', // comma | space | dot | none
    duration: 3,
    stagger: 0.18,
    replay: false,
    minCell: 150,
    align: 'left',
    numberFont: { fontFamily: FONT, fontSize: '40px', fontStyle: 'normal', fontWeight: 900, letterSpacing: '0em', lineHeight: '1em' },
    labelFont: { fontFamily: FONT, fontSize: '16px', fontStyle: 'normal', fontWeight: 500, letterSpacing: '0em', lineHeight: '1em' },
    numberColor: '#fff',
    labelColor: 'rgba(255, 255, 255, 0.68)',
    numberGlow: 0.55,
    cellPadding: '40px',
    tint: 'rgba(255, 255, 255, 0.04)',
    borderColor: 'rgba(255, 255, 255, 0.4)',
    lineColor: 'rgba(255, 255, 255, 0.22)',
    blur: 14,
    borderRadius: 28,
    neonA: 'rgb(47, 123, 255)',
    neonB: 'rgb(155, 92, 255)',
    style: {},
};

// Module constants (from the bundle's init function)
const PAD = 30;          // canvas overflow on each side

function formatNumber(value, decimals, separator) {
    const [int, frac] = Math.abs(value).toFixed(Math.max(0, decimals)).split('.');
    const sep = separator === 'comma' ? ',' : separator === 'space' ? ' ' : separator === 'dot' ? '.' : '';
    const grouped = sep ? int.replace(/\B(?=(\d{3})+(?!\d))/g, sep) : int;
    return (value < 0 ? '-' : '') + (frac ? grouped + (separator === 'dot' ? ',' : '.') + frac : grouped);
}

const easeOutCubic = (t) => (t >= 1 ? 1 : 1 - (1 - t) ** 3);

function columnsFor(width, count, minCell) {
    if (count <= 0) return 1;
    const cols = Math.max(1, Math.min(count, Math.floor(width / minCell)));
    const rows = Math.ceil(count / cols);
    return Math.ceil(count / rows);
}

// Apply a style object. Keys may be camelCase or kebab-case; numeric values get
// "px" unless the property is unitless (mirrors React's inline style rules).
const UNITLESS = new Set(['opacity', 'z-index', 'font-weight', 'line-height', 'flex', 'flex-grow', 'flex-shrink', 'order']);
function css(el, styles) {
    for (const [key, raw] of Object.entries(styles)) {
        if (raw == null || raw === false) continue;
        const prop = key.startsWith('--') ? key : key.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()).replace(/^(webkit|moz|ms)-/, '-$1-');
        const value = typeof raw === 'number' && !UNITLESS.has(prop) ? raw + 'px' : String(raw);
        el.style.setProperty(prop, value);
    }
    return el;
}

function el(tag, styles, attrs) {
    const node = document.createElement(tag);
    if (styles) css(node, styles);
    if (attrs) for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    return node;
}

// Radial glow sprite (pre-rendered for fast drawImage)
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

export function mountStats(root, props = {}) {
    const p = { ...DEFAULTS, ...props };
    const {
        decimals, separator, duration, stagger, replay, minCell, align,
        numberFont, labelFont, numberColor, labelColor, numberGlow, cellPadding,
        tint, borderColor, lineColor, blur, borderRadius, neonA, neonB, style,
    } = p;
    const items = Array.isArray(p.items) ? p.items : [];
    const count = items.length;
    const fmt = (item, v) => (item?.prefix || '') + formatNumber(v, decimals, separator) + (item?.suffix || '');

    let cols = 4;
    let onCellDone = () => {}; // ref "R" (burst callback)

    // ---------- DOM ----------
    const backdrop = `blur(${blur}px) saturate(1.5)`;
    const alignItems = align === 'center' ? 'center' : 'flex-start';
    const origin = align === 'center' ? '50% 50%' : '0% 50%';
    const ring = {
        WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
        WebkitMaskComposite: 'xor',
        maskComposite: 'exclude',
    };

    const container = el('div', {
        width: '100%', ...style,
        position: 'relative', boxSizing: 'border-box', borderRadius,
        isolation: 'isolate', touchAction: 'pan-y', WebkitTapHighlightColor: 'transparent',
    });

    const glass = el('div', {
        position: 'absolute', inset: 0, borderRadius,
        backgroundColor: tint,
        backgroundImage: 'linear-gradient(135deg, rgba(255,255,255,0.13), rgba(255,255,255,0.02) 45%, rgba(255,255,255,0.06))',
        backdropFilter: backdrop, WebkitBackdropFilter: backdrop,
        pointerEvents: 'none', zIndex: 0,
    }, { 'aria-hidden': 'true' });
    glass.appendChild(el('div', {
        position: 'absolute', inset: 0, borderRadius, padding: 1,
        background: `linear-gradient(135deg, ${borderColor}, rgba(255,255,255,0.08) 50%, ${borderColor})`,
        ...ring,
    }));

    const canvas = el('canvas', {
        position: 'absolute', left: -30, top: -30,
        width: 'calc(100% + 60px)', height: 'calc(100% + 60px)',
        pointerEvents: 'none', zIndex: 2,
    }, { 'aria-hidden': 'true' });

    const grid = el('div', {
        position: 'relative', zIndex: 3, display: 'grid',
        gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
    });

    const cells = items.map((item) => {
        const finalText = fmt(item, item?.value || 0);
        const startText = fmt(item, 0);
        const cell = el('div', {
            position: 'relative', boxSizing: 'border-box', padding: cellPadding,
            display: 'flex', flexDirection: 'column', alignItems, textAlign: align,
            gap: 10, minWidth: 0,
        }, { 'data-st-cell': '' });

        const vLine = el('div', {
            position: 'absolute', left: 0, top: '18%', bottom: '18%', width: 1,
            background: `linear-gradient(180deg, transparent, ${lineColor}, transparent)`,
        }, { 'aria-hidden': 'true' });
        const hLine = el('div', {
            position: 'absolute', top: 0, left: '10%', right: '10%', height: 1,
            background: `linear-gradient(90deg, transparent, ${lineColor}, transparent)`,
        }, { 'aria-hidden': 'true' });

        const number = el('div', {
            ...numberFont,
            position: 'relative', display: 'inline-grid', color: numberColor,
            lineHeight: 1, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums',
            margin: 0, opacity: 1, transform: 'none', transformOrigin: origin,
            transition: 'opacity 0.35s ease, transform 0.5s cubic-bezier(0.34, 1.56, 0.64, 1)',
        }, { 'aria-label': `${finalText} ${item?.label || ''}` });
        // Invisible sizer holding the final value so the cell never reflows
        const sizer = el('span', { gridArea: '1 / 1', visibility: 'hidden' }, { 'aria-hidden': 'true' });
        sizer.textContent = finalText;
        const glow = el('span', {
            gridArea: '1 / 1',
            backgroundImage: `linear-gradient(135deg, ${neonA}, ${neonB})`,
            WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent',
            filter: 'blur(14px)', opacity: numberGlow, transition: 'opacity 0.35s ease',
        }, { 'data-st-glow': '', 'aria-hidden': 'true' });
        glow.textContent = startText;
        const num = el('span', { gridArea: '1 / 1' }, { 'data-st-num': '', 'aria-hidden': 'true' });
        num.textContent = startText;
        number.append(sizer, glow, num);

        const track = el('div', {
            width: 40, height: 2, borderRadius: 2,
            background: 'rgba(255,255,255,0.08)', overflow: 'hidden',
        }, { 'aria-hidden': 'true' });
        const bar = el('div', {
            width: '100%', height: '100%', borderRadius: 2,
            background: `linear-gradient(90deg, ${neonA}, ${neonB})`,
            boxShadow: `0 0 8px ${neonB}`,
            transform: 'scaleX(0)', transformOrigin: origin,
        }, { 'data-st-bar': '' });
        track.appendChild(bar);

        const label = el('div', {
            ...labelFont, color: labelColor, margin: 0, opacity: 1, transition: 'opacity 0.35s ease',
        });
        label.textContent = item?.label ?? '';

        cell.append(number, track, label);
        grid.appendChild(cell);
        return { cell, vLine, hLine, number, glow, num, bar, label };
    });

    container.append(glass, canvas, grid);
    root.appendChild(container);

    // Grid dividers depend on the column count
    function renderLayout() {
        grid.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
        cells.forEach((c, i) => {
            const col = i % cols;
            const row = Math.floor(i / cols);
            if (col > 0) { if (!c.vLine.parentNode) c.cell.prepend(c.vLine); } else c.vLine.remove();
            if (row > 0) { if (!c.hLine.parentNode) c.cell.prepend(c.hLine); } else c.hLine.remove();
        });
    }

    renderLayout();

    const cleanups = [];

    // ---------- Responsive column count ----------
    {
        const measure = () => {
            const next = columnsFor(container.offsetWidth, count, Math.max(80, minCell));
            if (next !== cols) { cols = next; renderLayout(); }
        };
        measure();
        const ro = new ResizeObserver(measure);
        ro.observe(container);
        cleanups.push(() => ro.disconnect());
    }

    // ---------- Count-up animation ----------
    {
        const set = (i, value, progress) => {
            const text = fmt(items[i], value);
            cells[i].num.textContent = text;
            cells[i].glow.textContent = text;
            cells[i].bar.style.transform = `scaleX(${progress.toFixed(4)})`;
        };
        const setAll = (done) => items.forEach((item, i) => set(i, (done && item?.value) || 0, done ? 1 : 0));
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

        if (reduced) {
            setAll(true);
        } else {
            setAll(false);
            let raf = 0;
            let start = 0;
            let running = false;
            let finished = false;
            const burst = items.map(() => false);

            const tick = (now) => {
                const dur = Math.max(0.05, duration) * 1000;
                const gap = Math.max(0, stagger) * 1000;
                let pending = false;
                items.forEach((item, i) => {
                    const t = Math.min(1, Math.max(0, (now - start - i * gap) / dur));
                    const e = easeOutCubic(t);
                    set(i, t >= 1 ? item?.value || 0 : (item?.value || 0) * e, e);
                    if (t < 1) {
                        pending = true;
                    } else if (!burst[i]) {
                        burst[i] = true;
                        const n = cells[i].num;
                        const a = container.getBoundingClientRect();
                        const b = n.getBoundingClientRect();
                        onCellDone(b.left - a.left + b.width / 2, b.top - a.top + b.height / 2);
                    }
                });
                if (pending) raf = requestAnimationFrame(tick);
                else finished = true;
            };

            const io = new IntersectionObserver((entries) => {
                const entry = entries[0];
                if (!entry) return;
                if (entry.isIntersecting && entry.intersectionRatio >= 0.35) {
                    if (running || (finished && !replay)) return;
                    running = true;
                    start = performance.now();
                    burst.fill(false);
                    raf = requestAnimationFrame(tick);
                } else if (!entry.isIntersecting && replay && (running || finished)) {
                    cancelAnimationFrame(raf);
                    running = false;
                    finished = false;
                    setAll(false);
                }
            }, { threshold: [0, 0.35] });
            io.observe(container);
            cleanups.push(() => { cancelAnimationFrame(raf); io.disconnect(); });
        }
    }

    // ---------- Sparks when a number finishes counting ----------
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const sprites = [makeSprite(neonA, 32, true), makeSprite(neonB, 32, true)];
        let raf = 0;
        let frame = 0;
        let sparks = [];

        const tick = () => {
            frame++;
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.globalCompositeOperation = 'lighter';
            sparks = sparks.filter((q) => q.life >= 0.03);
            for (const q of sparks) {
                q.x += q.vx;
                q.y += q.vy;
                q.vx *= 0.95;
                q.vy = q.vy * 0.95 - 0.012;
                q.life *= q.decay;
                const s = q.size * 5 * (0.6 + 0.4 * q.life);
                ctx.globalAlpha = Math.min(1, q.life * (0.55 + 0.45 * Math.sin(q.phase + frame * 0.25)) * 0.9);
                ctx.drawImage(q.sprite, PAD + q.x - s / 2, PAD + q.y - s / 2, s, s);
            }
            raf = sparks.length ? requestAnimationFrame(tick) : 0;
        };

        onCellDone = (x, y) => {
            for (let i = 0; i < 22; i++) {
                const angle = Math.random() * Math.PI * 2;
                const speed = 2.2 * (0.3 + Math.random() * 0.7);
                sparks.push({
                    x: x + (Math.random() - 0.5) * 30, y: y + (Math.random() - 0.5) * 30,
                    vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
                    life: 1, decay: 0.955 + Math.random() * 0.03,
                    size: 0.8 + Math.random() * 1.6, phase: Math.random() * Math.PI * 2,
                    sprite: sprites[Math.random() < 0.5 ? 0 : 1],
                });
            }
            raf ||= requestAnimationFrame(tick);
        };

        const resize = () => {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            canvas.width = Math.max(1, Math.round((container.offsetWidth + PAD * 2) * dpr));
            canvas.height = Math.max(1, Math.round((container.offsetHeight + PAD * 2) * dpr));
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        };
        resize();
        const ro = new ResizeObserver(resize);
        ro.observe(container);
        cleanups.push(() => { cancelAnimationFrame(raf); ro.disconnect(); onCellDone = () => {}; });
    }

    return () => {
        cleanups.forEach((fn) => fn());
        container.remove();
    };
}
