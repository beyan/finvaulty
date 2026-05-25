/**
 * confetti.ts — zero-dependency canvas confetti.
 *
 * Creates a full-viewport fixed canvas, runs a requestAnimationFrame loop,
 * then removes itself.  Four burst profiles keyed on milestone percentage.
 */

export type ConfettiMilestone = 25 | 50 | 75 | 100;

// ─── Palette ──────────────────────────────────────────────────────────────────

const COLORS = [
  "#4F46E5", "#10B981", "#F59E0B", "#F43F5E",
  "#8B5CF6", "#0EA5E9", "#EC4899", "#FBBF24",
  "#34D399", "#60A5FA", "#FCA5A5", "#A78BFA",
];

// ─── Particle ─────────────────────────────────────────────────────────────────

type Shape = "rect" | "circle" | "ribbon";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  rotV: number;
  color: string;
  w: number;
  h: number;
  alpha: number;
  shape: Shape;
}

function rnd(min: number, max: number) {
  return Math.random() * (max - min) + min;
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/** Create a particle that bursts outward from (cx, cy). */
function makeBurst(cx: number, cy: number, speed: number): Particle {
  const angle = rnd(0, Math.PI * 2);
  const v     = rnd(speed * 0.6, speed * 1.4);
  return {
    x: cx, y: cy,
    vx: Math.cos(angle) * v,
    vy: Math.sin(angle) * v - speed * 0.9,   // bias upward
    rot:  rnd(0, Math.PI * 2),
    rotV: rnd(-0.15, 0.15),
    color: pick(COLORS),
    w: rnd(6, 14),
    h: rnd(3, 7),
    alpha: 1,
    shape: pick(["rect", "rect", "circle", "ribbon"]),
  };
}

/** Create a particle that rains in from a random position at the top. */
function makeRain(canvasW: number): Particle {
  return {
    x:  rnd(0, canvasW),
    y: -rnd(0, 80),
    vx: rnd(-1.5, 1.5),
    vy: rnd(3, 7),
    rot:  rnd(0, Math.PI * 2),
    rotV: rnd(-0.1, 0.1),
    color: pick(COLORS),
    w: rnd(7, 15),
    h: rnd(3, 6),
    alpha: 1,
    shape: pick(["rect", "rect", "circle", "ribbon"]),
  };
}

// ─── Renderer ─────────────────────────────────────────────────────────────────

function drawParticle(ctx: CanvasRenderingContext2D, p: Particle): void {
  ctx.save();
  ctx.globalAlpha = p.alpha;
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rot);
  ctx.fillStyle = p.color;

  if (p.shape === "circle") {
    ctx.beginPath();
    ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.shape === "ribbon") {
    // wavy ribbon — just a thin long rect with slight stroke
    ctx.fillRect(-p.w, -p.h / 2, p.w * 2, p.h);
  } else {
    ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
  }

  ctx.restore();
}

// ─── Animation loop ───────────────────────────────────────────────────────────

function runAnimation(
  canvas: HTMLCanvasElement,
  particles: Particle[],
  durationMs: number,
  extraRain?: { enabled: boolean; rate: number; canvasW: number },
): void {
  const ctx = canvas.getContext("2d")!;
  const start = performance.now();

  function frame(now: number) {
    const elapsed  = now - start;
    const progress = elapsed / durationMs;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Optionally spawn rain particles for the 100% celebration
    if (extraRain?.enabled && elapsed < durationMs * 0.6) {
      for (let i = 0; i < extraRain.rate; i++) {
        particles.push(makeRain(extraRain.canvasW));
      }
    }

    let hasVisible = false;

    for (const p of particles) {
      // Physics
      p.x  += p.vx;
      p.y  += p.vy;
      p.vy += 0.28;           // gravity
      p.vx *= 0.993;          // drag
      p.rot += p.rotV;
      p.alpha = Math.max(0, 1 - progress * 1.15);

      if (p.alpha <= 0.01) continue;
      hasVisible = true;
      drawParticle(ctx, p);
    }

    if (hasVisible && elapsed < durationMs * 1.3) {
      requestAnimationFrame(frame);
    } else {
      canvas.remove();
    }
  }

  requestAnimationFrame(frame);
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Fire confetti appropriate to a milestone percentage.
 * Creates and destroys its own canvas automatically.
 */
export function fireConfetti(milestone: ConfettiMilestone): void {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = [
    "position:fixed", "inset:0",
    "width:100%", "height:100%",
    "pointer-events:none",
    "z-index:9999",
  ].join(";");

  canvas.width  = window.innerWidth;
  canvas.height = window.innerHeight;
  document.body.appendChild(canvas);

  const w = canvas.width;
  const h = canvas.height;

  let particles: Particle[] = [];
  let durationMs: number;
  let extraRain: { enabled: boolean; rate: number; canvasW: number } = {
    enabled: false, rate: 0, canvasW: w,
  };

  if (milestone === 25) {
    // Single modest burst from the center-top area
    for (let i = 0; i < 90; i++) particles.push(makeBurst(w * 0.5, h * 0.38, 11));
    durationMs = 2200;

  } else if (milestone === 50) {
    // Two cannons firing inward from opposite sides
    for (let i = 0; i < 130; i++) particles.push(makeBurst(w * 0.18, h * 0.55, 13));
    for (let i = 0; i < 130; i++) particles.push(makeBurst(w * 0.82, h * 0.55, 13));
    durationMs = 2600;

  } else if (milestone === 75) {
    // Three bursts — two sides + one overhead
    for (let i = 0; i < 130; i++) particles.push(makeBurst(w * 0.12, h * 0.52, 14));
    for (let i = 0; i < 110; i++) particles.push(makeBurst(w * 0.50, h * 0.28, 13));
    for (let i = 0; i < 130; i++) particles.push(makeBurst(w * 0.88, h * 0.52, 14));
    durationMs = 3000;

  } else {
    // 100% — four bursts + a rain shower from the top
    for (let i = 0; i < 160; i++) particles.push(makeBurst(w * 0.08,  h * 0.5,  16));
    for (let i = 0; i < 140; i++) particles.push(makeBurst(w * 0.33,  h * 0.32, 15));
    for (let i = 0; i < 140; i++) particles.push(makeBurst(w * 0.67,  h * 0.32, 15));
    for (let i = 0; i < 160; i++) particles.push(makeBurst(w * 0.92,  h * 0.5,  16));
    extraRain = { enabled: true, rate: 4, canvasW: w };
    durationMs = 3800;
  }

  runAnimation(canvas, particles, durationMs, extraRain);
}
