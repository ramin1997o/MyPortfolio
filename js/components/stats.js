/*
 * Stats counter panel — vanilla port of the Framer "Stats" code component.
 * Glass panel with a responsive grid of counting numbers (ease-out cubic,
 * staggered, starts when 35% visible), a wobbly glass "lens" that follows the
 * hovered cell, and a canvas with neon trail + dust particles + finish bursts.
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
    lensTint: 'rgba(255, 255, 255, 0.06)',
    wobble: 1,
    neon: 1,
    dust: 1,
    neonA: 'rgb(47, 123, 255)',
    neonB: 'rgb(155, 92, 255)',
    style: {},
};

// Module constants (from the bundle's init function)
const PAD = 30;          // canvas overflow on each side
const TRAIL_MAX = 48;    // max neon trail points
const TRAIL_STEP = 7;    // px between trail points
const TRAIL_DECAY = 0.975;
const DUST_MAX = 260;
const LENS_INSET = 8;    // lens inset inside a cell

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
        tint, borderColor, lineColor, blur, borderRadius, lensTint,
        wobble, neon, dust, neonA, neonB, style,
    } = p;
    const items = Array.isArray(p.items) ? p.items : [];
    const count = items.length;
    const fmt = (item, v) => (item?.prefix || '') + formatNumber(v, decimals, separator) + (item?.suffix || '');

    let cols = 4;
    let hovered = -1;          // React state "V"
    let hoveredRef = -1;       // ref "L"
    let onCellDone = () => {}; // ref "R" (burst callback)

    // ---------- DOM ----------
    const backdrop = `blur(${blur}px) saturate(1.5)`;
    const lensRadius = Math.max(6, borderRadius - LENS_INSET);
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

    const lens = el('div', {
        position: 'absolute', left: 0, top: 0, width: 0, height: 0,
        borderRadius: lensRadius, opacity: 0, pointerEvents: 'none', zIndex: 1,
        backgroundColor: lensTint,
        backgroundImage: 'linear-gradient(135deg, rgba(255,255,255,0.16), rgba(255,255,255,0.03) 50%, rgba(255,255,255,0.08))',
        boxShadow: `0 12px 40px -14px color-mix(in srgb, ${neonB} 60%, transparent), inset 0 0 24px -8px color-mix(in srgb, ${neonA} 45%, transparent)`,
        willChange: 'transform, width, height, opacity',
    }, { 'aria-hidden': 'true' });
    lens.appendChild(el('div', {
        position: 'absolute', inset: 0, borderRadius: lensRadius, padding: 1,
        background: `linear-gradient(135deg, ${borderColor}, rgba(255,255,255,0.06) 50%, ${borderColor})`,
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

    container.append(glass, lens, canvas, grid);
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

    // Hover state -> per-cell emphasis / dimming
    function renderHover() {
        cells.forEach((c, i) => {
            const active = hovered === i;
            const dimmed = hovered >= 0 && !active;
            c.number.style.opacity = dimmed ? '0.45' : '1';
            c.number.style.transform = active ? 'translateY(-3px) scale(1.04)' : 'none';
            c.glow.style.opacity = String(active ? Math.min(1, numberGlow + 0.3) : numberGlow);
            c.label.style.opacity = dimmed ? '0.45' : '1';
        });
    }

    renderLayout();
    renderHover();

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

    // ---------- Lens + neon / dust canvas ----------
    const ctx = canvas.getContext('2d');
    if (ctx) {
        let alive = true;
        let raf = 0;
        let looping = false;
        let w = 0, h = 0, dpr = 1, frame = 0;
        const pos = { x: 0, y: 0, w: 0, h: 0 };   // lens spring position
        const vel = { x: 0, y: 0, w: 0, h: 0 };   // lens spring velocity
        let vis = 0;           // lens visibility 0..1
        let placed = false;
        let lx = 0, ly = 0, lw = 0, lh = 0;       // lens drawn rect
        const trail = [];
        const dustP = [];
        const bursts = [];
        let trailing = false, lastX = 0, lastY = 0;
        const ptr = { x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, inside: false, fresh: true };
        let touchTimer = 0;

        const glowA = makeSprite(neonA, 128, false);
        const glowB = makeSprite(neonB, 128, false);
        const dotA = makeSprite(neonA, 32, true);
        const dotB = makeSprite(neonB, 32, true);

        const resize = () => {
            w = container.offsetWidth;
            h = container.offsetHeight;
            dpr = Math.min(window.devicePixelRatio || 1, 2);
            canvas.width = Math.max(1, Math.round((w + 60) * dpr));
            canvas.height = Math.max(1, Math.round((h + 60) * dpr));
        };
        const cellEls = () => Array.from(container.querySelectorAll('[data-st-cell]'));
        const hitTest = (x, y) => {
            const list = cellEls();
            for (let i = 0; i < list.length; i++) {
                const c = list[i];
                if (x >= c.offsetLeft && x < c.offsetLeft + c.offsetWidth && y >= c.offsetTop && y < c.offsetTop + c.offsetHeight) return i;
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
        const particle = (x, y, speed, spread, useB) => {
            const ang = Math.random() * Math.PI * 2;
            const s = speed * (0.3 + Math.random() * 0.7);
            return {
                x: x + (Math.random() - 0.5) * spread,
                y: y + (Math.random() - 0.5) * spread,
                vx: Math.cos(ang) * s - ptr.vx * 0.08,
                vy: Math.sin(ang) * s - ptr.vy * 0.08,
                life: 1,
                decay: 0.955 + Math.random() * 0.03,
                size: 0.8 + Math.random() * 1.6,
                phase: Math.random() * Math.PI * 2,
                b: useB,
            };
        };
        const emitDust = (x, y) => {
            if (dust <= 0) return;
            let n = 2 * dust;
            const mix = mixAt(x);
            while (n > 0 && !(n < 1 && Math.random() > n)) {
                n -= 1;
                dustP.push(particle(x, y, 0.6, 10, Math.random() < mix));
            }
            if (dustP.length > DUST_MAX) dustP.splice(0, dustP.length - DUST_MAX);
        };
        onCellDone = (x, y) => {
            if (dust <= 0) return;
            const n = Math.round(22 * Math.min(2, dust));
            for (let i = 0; i < n; i++) bursts.push(particle(x, y, 2.2, 30, Math.random() < 0.5));
            if (bursts.length > DUST_MAX) bursts.splice(0, bursts.length - DUST_MAX);
            kick();
        };

        const roundRect = (x, y, rw, rh, r) => {
            r = Math.max(0, Math.min(r, rw / 2, rh / 2));
            ctx.beginPath();
            ctx.moveTo(x + r, y);
            ctx.arcTo(x + rw, y, x + rw, y + rh, r);
            ctx.arcTo(x + rw, y + rh, x, y + rh, r);
            ctx.arcTo(x, y + rh, x, y, r);
            ctx.arcTo(x, y, x + rw, y, r);
            ctx.closePath();
        };
        const drawParticles = (list) => {
            ctx.globalCompositeOperation = 'lighter';
            for (let i = 0; i < list.length; i++) {
                const q = list[i];
                const twinkle = 0.55 + 0.45 * Math.sin(q.phase + frame * 0.25);
                const s = q.size * 5 * (0.6 + 0.4 * q.life);
                ctx.globalAlpha = Math.min(1, q.life * twinkle * 0.9);
                ctx.drawImage(q.b ? dotB : dotA, PAD + q.x - s / 2, PAD + q.y - s / 2, s, s);
            }
            ctx.globalAlpha = 1;
            ctx.globalCompositeOperation = 'source-over';
        };
        const draw = () => {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, w + 60, h + 60);
            if (vis > 0.01 && (trail.length || dustP.length || ptr.inside)) {
                ctx.save();
                roundRect(PAD + lx, PAD + ly, lw, lh, lensRadius);
                ctx.clip();
                if (neon > 0 && trail.length) {
                    const r = Math.max(30, Math.min(lw, lh) * 0.4);
                    const d = r * 2;
                    for (let i = 0; i < trail.length; i++) {
                        const t = trail[i];
                        const mix = mixAt(t.x);
                        const a = 0.22 * neon * t.life * vis;
                        const x = PAD + t.x - r;
                        const y = PAD + t.y - r;
                        if (mix < 0.98) { ctx.globalAlpha = a * (1 - mix); ctx.drawImage(glowA, x, y, d, d); }
                        if (mix > 0.02) { ctx.globalAlpha = a * mix; ctx.drawImage(glowB, x, y, d, d); }
                    }
                    ctx.globalAlpha = 1;
                }
                if (dustP.length) drawParticles(dustP);
                if (ptr.inside) {
                    const r = Math.max(110, Math.max(lw, lh) * 0.8);
                    const g = ctx.createRadialGradient(PAD + ptr.x, PAD + ptr.y, 0, PAD + ptr.x, PAD + ptr.y, r);
                    g.addColorStop(0, `rgba(255,255,255,${0.13 * vis})`);
                    g.addColorStop(1, 'rgba(255,255,255,0)');
                    ctx.fillStyle = g;
                    ctx.fillRect(0, 0, w + 60, h + 60);
                }
                ctx.restore();
            }
            if (bursts.length) drawParticles(bursts);
        };
        const stepParticles = (list) => {
            for (let i = list.length - 1; i >= 0; i--) {
                const q = list[i];
                q.x += q.vx;
                q.y += q.vy;
                q.vx *= 0.95;
                q.vy = q.vy * 0.95 - 0.012;
                q.life *= q.decay;
                if (q.life < 0.03) list.splice(i, 1);
            }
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
            const target = idx >= 0 ? cellEls()[idx] : undefined;
            let settled = true;
            if (target) {
                const tx = target.offsetLeft + LENS_INSET;
                const ty = target.offsetTop + LENS_INSET;
                const tw = target.offsetWidth - 16;
                const th = target.offsetHeight - 16;
                if (!placed) {
                    pos.x = tx; pos.y = ty; pos.w = tw; pos.h = th;
                    vel.x = vel.y = vel.w = vel.h = 0;
                    placed = true;
                }
                const k = 0.12;
                const damp = 1 - 0.2 / Math.max(0.3, wobble);
                vel.x = (vel.x + (tx - pos.x) * k) * damp;
                vel.y = (vel.y + (ty - pos.y) * k) * damp;
                vel.w = (vel.w + (tw - pos.w) * k) * damp;
                vel.h = (vel.h + (th - pos.h) * k) * damp;
                pos.x += vel.x; pos.y += vel.y; pos.w += vel.w; pos.h += vel.h;
                settled = Math.abs(vel.x) + Math.abs(vel.y) + Math.abs(vel.w) + Math.abs(vel.h) < 0.03 &&
                    Math.abs(tx - pos.x) + Math.abs(ty - pos.y) < 0.4;
            }
            vis += ((target ? 1 : 0) - vis) * 0.14;
            if (vis < 0.01 && !target) placed = false;

            // Squash & stretch from velocity
            const ax = Math.abs(vel.x);
            const ay = Math.abs(vel.y);
            const stretchW = Math.min(ax * 1.2, pos.w * 0.35);
            const stretchH = Math.min(ay * 1.2, pos.h * 0.35);
            const squashW = Math.min(ay * 0.5, pos.w * 0.06);
            const squashH = Math.min(ax * 0.5, pos.h * 0.08);
            lw = Math.max(0, pos.w + stretchW - squashW);
            lh = Math.max(0, pos.h + stretchH - squashH);
            lx = pos.x - (stretchW - squashW) / 2;
            ly = pos.y - (stretchH - squashH) / 2;
            lens.style.opacity = vis.toFixed(3);
            lens.style.width = `${lw.toFixed(2)}px`;
            lens.style.height = `${lh.toFixed(2)}px`;
            lens.style.transform = `translate3d(${lx.toFixed(2)}px, ${ly.toFixed(2)}px, 0)`;

            if (ptr.inside && (neon > 0 || dust > 0)) {
                if (!trailing) { lastX = ptr.x; lastY = ptr.y; trailing = true; }
                const ddx = ptr.x - lastX;
                const ddy = ptr.y - lastY;
                const dist = Math.sqrt(ddx * ddx + ddy * ddy);
                if (dist >= TRAIL_STEP) {
                    const steps = Math.min(6, Math.floor(dist / TRAIL_STEP));
                    for (let s = 1; s <= steps; s++) {
                        const x = lastX + (ddx * s) / steps;
                        const y = lastY + (ddy * s) / steps;
                        if (neon > 0) trail.push({ x, y, life: 1 });
                        emitDust(x, y);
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
            stepParticles(dustP);
            stepParticles(bursts);
            draw();

            const idle = !ptr.inside && settled && (target ? vis > 0.99 : vis < 0.01) &&
                trail.length === 0 && dustP.length === 0 && bursts.length === 0;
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
            const r = container.getBoundingClientRect();
            ptr.x = e.clientX - r.left;
            ptr.y = e.clientY - r.top;
        };
        const onEnter = (e) => {
            clearTimeout(touchTimer);
            readPointer(e);
            ptr.px = ptr.x; ptr.py = ptr.y;
            ptr.fresh = true;
            ptr.inside = true;
            setHover(hitTest(ptr.x, ptr.y));
            kick();
        };
        const onMove = (e) => {
            clearTimeout(touchTimer);
            readPointer(e);
            ptr.inside = true;
            setHover(hitTest(ptr.x, ptr.y));
            kick();
        };
        const onLeave = (e) => {
            ptr.inside = false;
            if (e.pointerType === 'touch') touchTimer = window.setTimeout(() => setHover(-1), 1200);
            else setHover(-1);
            kick();
        };

        container.addEventListener('pointerenter', onEnter);
        container.addEventListener('pointermove', onMove);
        container.addEventListener('pointerdown', onMove);
        container.addEventListener('pointerleave', onLeave);
        container.addEventListener('pointercancel', onLeave);
        resize();
        const ro = new ResizeObserver(() => { resize(); kick(); });
        ro.observe(container);

        cleanups.push(() => {
            alive = false;
            cancelAnimationFrame(raf);
            clearTimeout(touchTimer);
            ro.disconnect();
            onCellDone = () => {};
            container.removeEventListener('pointerenter', onEnter);
            container.removeEventListener('pointermove', onMove);
            container.removeEventListener('pointerdown', onMove);
            container.removeEventListener('pointerleave', onLeave);
            container.removeEventListener('pointercancel', onLeave);
        });
    }

    return () => {
        cleanups.forEach((fn) => fn());
        container.remove();
    };
}
