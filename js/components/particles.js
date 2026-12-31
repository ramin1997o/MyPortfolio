/*
 * Particles — animated particle field with a glowing "smoke" trail that
 * follows the pointer (or drifts on its own in ambient mode).
 * Ported from the Framer code component `Oe` (vanilla JS, no dependencies).
 *
 * Usage: const cleanup = mountParticles(rootEl, { colorA: '#00A8FF' });
 * The root must be positioned (relative/absolute) and sized; the canvas
 * fills it with position:absolute; inset:0.
 * With "reduce motion" on, it draws the dots once as a still picture.
 */

const DEFAULTS = {
  colorA: 'rgb(0, 168, 255)',
  colorB: 'rgb(117, 85, 255)',
  density: 7,
  radius: 300,
  intensity: 1.6,
  trail: 1.5,
  smoke: 1,
  ambient: true,
  fadeBottom: 20,
  fadeTop: 0,
};

// Builds the vertical CSS mask that fades the canvas at top and/or bottom.
function buildFadeMask(fadeBottom, fadeTop) {
  const bottom = Math.max(0, Math.min(90, fadeBottom));
  const top = Math.max(0, Math.min(90, fadeTop));
  if (bottom === 0 && top === 0) return undefined;
  const alphas = [1, 0.92, 0.74, 0.5, 0.28, 0.12, 0.04, 0];
  const stops = [];
  if (top > 0) {
    for (let i = alphas.length - 1; i >= 0; i--) {
      const pos = top * (1 - i / (alphas.length - 1));
      stops.push(`rgba(0,0,0,${alphas[i]}) ${pos.toFixed(2)}%`);
    }
  } else {
    stops.push('#000 0%');
  }
  if (bottom > 0) {
    for (let i = 0; i < alphas.length; i++) {
      const pos = 100 - bottom + (bottom * i) / (alphas.length - 1);
      stops.push(`rgba(0,0,0,${alphas[i]}) ${pos.toFixed(2)}%`);
    }
  } else {
    stops.push('#000 100%');
  }
  return `linear-gradient(to bottom, ${stops.join(', ')})`;
}

// Pre-renders a soft radial blob tinted with `color`, used for smoke puffs.
function makeSmokeSprite(color) {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 128;
  const sctx = sprite.getContext('2d');
  const grad = sctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 128, 128);
  sctx.globalCompositeOperation = 'source-in';
  sctx.fillStyle = color;
  sctx.fillRect(0, 0, 128, 128);
  return sprite;
}

export function mountParticles(root, props = {}) {
  const {
    colorA, colorB, density, radius, intensity, trail, smoke, ambient,
    fadeBottom, fadeTop,
  } = { ...DEFAULTS, ...props };

  const canvas = document.createElement('canvas');
  const mask = buildFadeMask(fadeBottom, fadeTop);
  Object.assign(canvas.style, {
    position: 'absolute',
    inset: '0',
    width: '100%',
    height: '100%',
    pointerEvents: 'none',
    zIndex: '0',
  });
  // Perf: the original applied `mask` as a CSS mask-image. Because the canvas changes
  // every frame, the browser had to re-composite the full-screen mask every frame too.
  // The same fade is now erased into the canvas itself at the end of each frame.
  void mask;
  let fadeGradient = null;
  const buildFade = () => {
    fadeGradient = null;
    const alphas = [1, 0.92, 0.74, 0.5, 0.28, 0.12, 0.04, 0];
    const bottom = Math.max(0, Math.min(90, fadeBottom)) / 100;
    const top = Math.max(0, Math.min(90, fadeTop)) / 100;
    if (!bottom && !top) return;
    const g = ctx.createLinearGradient(0, 0, 0, height);
    if (top) alphas.forEach((a, i) => g.addColorStop(top * (1 - i / (alphas.length - 1)), `rgba(0,0,0,${1 - a})`));
    g.addColorStop(top, 'rgba(0,0,0,0)');
    g.addColorStop(1 - bottom, 'rgba(0,0,0,0)');
    if (bottom) alphas.forEach((a, i) => g.addColorStop(1 - bottom + (bottom * i) / (alphas.length - 1), `rgba(0,0,0,${1 - a})`));
    fadeGradient = g;
  };
  root.appendChild(canvas);

  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) {
    return () => canvas.remove();
  }

  const isCoarse = window.matchMedia('(pointer: coarse)').matches;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let rafId = 0;
  let running = true;
  let visible = true;

  const pointer = { x: 0, y: 0, active: false, type: 'mouse', lastMove: 0 };
  // Smoothed "attractor" that follows the pointer / ambient path.
  const head = { x: -1000, y: -1000, vx: 0, vy: 0, infl: 0 };
  let particles = [];
  const puffs = [];
  const maxPuffs = isCoarse ? 70 : 160;
  const sprites = [makeSmokeSprite(colorA), makeSmokeSprite(colorB)];

  const seedParticles = () => {
    particles = [];
    const dens = isCoarse ? density * 0.7 : density;
    const count = Math.min(
      Math.floor(((width * height) / 1000) * dens),
      isCoarse ? 3500 : 9000
    );
    for (let i = 0; i < count; i++) {
      const x = Math.random() * width;
      const y = Math.random() * height;
      particles.push({
        x, y, bx: x, by: y, vx: 0, vy: 0,
        size: 0.4 + Math.random() * 0.9,
        phase: Math.random() * Math.PI * 2,
        seed: Math.random(),
        heat: 0,
      });
    }
  };

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    width = rect.width;
    height = rect.height;
    // Perf: the dots are tiny, so 1.5x is visually indistinguishable from 2x at ~44% fewer pixels.
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildFade();
    seedParticles();
  };

  const resizeObserver = new ResizeObserver(() => {
    resize();
    if (still) syncLoop(); // resizing clears the canvas and no loop is there to redraw it
  });
  resizeObserver.observe(canvas);
  resize();

  // Perf: fully stop the loop while the hero is off screen or the tab is hidden.
  const syncLoop = () => {
    const shouldRun = running && visible && !document.hidden;
    if (shouldRun && !rafId) rafId = requestAnimationFrame(frame);
    if (!shouldRun && rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };
  const intersectionObserver = new IntersectionObserver(
    (entries) => {
      visible = entries[0]?.isIntersecting ?? true;
      syncLoop();
    },
    { threshold: 0 }
  );
  intersectionObserver.observe(canvas);
  document.addEventListener('visibilitychange', syncLoop);

  const updatePointer = (clientX, clientY, type) => {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    if (x < 0 || x > rect.width || y < 0 || y > rect.height) {
      pointer.active = false;
      return;
    }
    if (!pointer.active && head.infl < 0.05) {
      head.x = x;
      head.y = y;
    }
    pointer.x = x;
    pointer.y = y;
    pointer.type = type;
    pointer.active = true;
    pointer.lastMove = performance.now();
  };

  const onPointerMove = (e) => {
    if (e.pointerType !== 'touch') updatePointer(e.clientX, e.clientY, 'mouse');
  };
  const onTouch = (e) => {
    const t = e.touches[0];
    if (t) updatePointer(t.clientX, t.clientY, 'touch');
  };
  const onLeave = () => { pointer.active = false; };

  const passive = { passive: true };
  if (!still) {
    window.addEventListener('pointermove', onPointerMove, passive);
    window.addEventListener('touchstart', onTouch, passive);
    window.addEventListener('touchmove', onTouch, passive);
    window.addEventListener('touchend', onLeave, passive);
    window.addEventListener('touchcancel', onLeave, passive);
    document.documentElement.addEventListener('mouseleave', onLeave);
  }

  // Per-frame heat decay; longer trail => slower decay.
  const heatDecay = 1 - 0.014 / Math.max(0.2, trail);

  const spawnPuff = (x, y, vx, vy) => {
    if (puffs.length >= maxPuffs) return;
    puffs.push({
      x: x + (Math.random() - 0.5) * 12,
      y: y + (Math.random() - 0.5) * 12,
      vx: vx * 0.12 + (Math.random() - 0.5) * 0.9,
      vy: vy * 0.12 + (Math.random() - 0.5) * 0.9 - 0.1,
      age: 0,
      life: (80 + Math.random() * 100) * trail,
      size: 14 + Math.random() * 26,
      grow: 1.6 + Math.random() * 1.6,
      seed: Math.random(),
      sprite: +(Math.random() > 0.5),
    });
  };

  const frame = () => {
    rafId = 0;
    if (!running || !visible || document.hidden) return;
    if (!still) rafId = requestAnimationFrame(frame);
    if (width === 0) return;

    const now = performance.now();
    let targetX = head.x;
    let targetY = head.y;
    let targetInfl = 0;
    if (pointer.active) {
      targetX = pointer.x;
      targetY = pointer.y;
      const idleAfter = pointer.type === 'touch' ? 600 : 120;
      targetInfl = now - pointer.lastMove > idleAfter ? 0.5 : 1;
    } else if (ambient && !still) {
      targetX = width * (0.5 + 0.34 * Math.sin(now * 42e-5));
      targetY = height * (0.5 + 0.3 * Math.sin(now * 31e-5 + 1.3));
      targetInfl = 0.4;
    }

    const prevX = head.x;
    const prevY = head.y;
    const follow = pointer.active ? 0.28 : 0.06;
    head.x += (targetX - head.x) * follow;
    head.y += (targetY - head.y) * follow;
    head.infl += (targetInfl - head.infl) * 0.1;
    head.vx = head.x - prevX;
    head.vy = head.y - prevY;
    if (Math.abs(head.vx) > 80 || Math.abs(head.vy) > 80) {
      head.vx = 0;
      head.vy = 0;
    }

    const infl = head.infl;
    const rad = radius;
    const radSq = rad * rad;
    const speed = Math.sqrt(head.vx ** 2 + head.vy ** 2);
    const speedFactor = Math.min(1, speed / 25);

    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'lighter';

    // Emit smoke along the path travelled this frame.
    if (smoke > 0 && infl > 0.15) {
      const emit = Math.min(
        4,
        Math.floor((speed / 6) * smoke + Math.random() * 0.7 * infl * smoke)
      );
      for (let i = 0; i < emit; i++) {
        const t = Math.random();
        spawnPuff(prevX + (head.x - prevX) * t, prevY + (head.y - prevY) * t, head.vx, head.vy);
      }
    }

    // Smoke puffs.
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i];
      p.age++;
      const lifeT = p.age / p.life;
      if (lifeT >= 1) {
        puffs[i] = puffs[puffs.length - 1];
        puffs.pop();
        continue;
      }
      p.vx = (p.vx + Math.sin(p.y * 0.012 + now * 8e-4 + p.seed * 6) * 0.04) * 0.985;
      p.vy = (p.vy + Math.cos(p.x * 0.012 + now * 7e-4 + p.seed * 5) * 0.04 - 0.008) * 0.985;
      p.x += p.vx;
      p.y += p.vy;
      const r = p.size * (1 + lifeT * p.grow);
      const alpha = Math.min(1, lifeT * 6) * (1 - lifeT) ** 1.5;
      ctx.globalAlpha = Math.min(1, alpha * 0.16 * intensity * smoke);
      ctx.drawImage(sprites[p.sprite], p.x - r, p.y - r, r * 2, r * 2);
    }

    // Particles. Perf: "cold" particles share one alpha per colour, so they are
    // collected into one path per colour and filled with two calls instead of
    // thousands. Heated particles keep their individual alpha and glow.
    const coldAlpha = Math.min(1, 0.16 * intensity);
    const coldA = new Path2D();
    const coldB = new Path2D();
    for (const p of particles) {
      p.phase += 0.008;
      const dx = p.x - head.x;
      const dy = p.y - head.y;
      const distSq = dx * dx + dy * dy;
      let ax = Math.sin(p.phase + p.seed * 10) * 0.012;
      let ay = Math.cos(p.phase + p.seed * 8) * 0.012;
      let heatTarget = 0;
      if (infl > 0.01 && distSq < radSq) {
        const dist = Math.sqrt(distSq) + 0.001;
        const falloff = 1 - dist / rad;
        const force = falloff * falloff * infl;
        const swirl = 1.6 * force;
        // Swirl (tangential) + push (radial), boosted by head speed.
        ax += ((-dy / dist) * swirl + (dx / dist) * force * 1.4) * (0.7 + speedFactor);
        ay += ((dx / dist) * swirl + (dy / dist) * force * 1.4) * (0.7 + speedFactor);
        ax += head.vx * 0.025 * force;
        ay += head.vy * 0.025 * force;
        heatTarget = falloff * infl;
      }
      p.heat = Math.max(p.heat * heatDecay, heatTarget);
      const heat = p.heat;
      if (heat > 0.02) {
        ax += Math.sin(p.phase * 2.5 + p.by * 0.015) * 0.045 * heat;
        ay += Math.cos(p.phase * 2.2 + p.bx * 0.015) * 0.045 * heat - 0.012 * heat;
      }
      const spring = 0.012 * (1 - 0.55 * heat);
      ax += (p.bx - p.x) * spring;
      ay += (p.by - p.y) * spring;
      p.vx = (p.vx + ax) * 0.95;
      p.vy = (p.vy + ay) * 0.95;
      p.x += p.vx;
      p.y += p.vy;

      if (heat <= 0.002) {
        const path = p.seed > 0.5 ? coldA : coldB;
        path.moveTo(p.x + p.size, p.y);
        path.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        continue;
      }
      const alpha = Math.min(1, (0.16 + heat * 1.05) * intensity);
      const size = p.size + heat * 1.4;
      ctx.fillStyle = p.seed > 0.5 ? colorA : colorB;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
      ctx.fill();
      if (heat > 0.25) {
        ctx.globalAlpha = Math.min(1, heat * 0.1 * intensity);
        ctx.beginPath();
        ctx.arc(p.x, p.y, size * 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.globalAlpha = coldAlpha;
    ctx.fillStyle = colorA;
    ctx.fill(coldA);
    ctx.fillStyle = colorB;
    ctx.fill(coldB);

    // Halo + bright core at the head.
    if (infl > 0.01) {
      const haloR = radius * 0.65;
      const halo = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, haloR);
      const k = Math.min(1, intensity * infl);
      halo.addColorStop(0, `rgba(110, 130, 255, ${0.2 * k})`);
      halo.addColorStop(0.3, `rgba(100, 80, 255, ${0.1 * k})`);
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(head.x, head.y, haloR, 0, Math.PI * 2);
      ctx.fill();

      const core = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, 16);
      core.addColorStop(0, '#FFFFFF');
      core.addColorStop(0.2, '#B9BAFF');
      core.addColorStop(0.5, '#7A6CFF');
      core.addColorStop(1, 'rgba(80, 60, 255, 0)');
      ctx.globalAlpha = Math.min(1, infl * 1.1);
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(head.x, head.y, 16, 0, Math.PI * 2);
      ctx.fill();
    }

    if (fadeGradient) {
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = fadeGradient;
      ctx.fillRect(0, height * (1 - Math.max(fadeBottom, 0) / 100) - 1, width, height);
      if (fadeTop > 0) ctx.fillRect(0, 0, width, height * (fadeTop / 100) + 1);
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  };

  syncLoop();

  return () => {
    running = false;
    cancelAnimationFrame(rafId);
    document.removeEventListener('visibilitychange', syncLoop);
    resizeObserver.disconnect();
    intersectionObserver.disconnect();
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('touchstart', onTouch);
    window.removeEventListener('touchmove', onTouch);
    window.removeEventListener('touchend', onLeave);
    window.removeEventListener('touchcancel', onLeave);
    document.documentElement.removeEventListener('mouseleave', onLeave);
    canvas.remove();
  };
}
