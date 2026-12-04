const HEX_RADIUS = 15;
const SQRT3 = 1.73205080757;
const WAVE_C2 = 0.24;
const WAVE_DAMP = 0.954;

interface HexGrid {
  cols: number;
  rows: number;
  count: number;
  width: number;
  height: number;
  dx: number;
  dy: number;
  px: Float32Array;
  py: Float32Array;
  u: Float32Array;
  uPrev: Float32Array;
  uNext: Float32Array;
}

class HexWaveEngine {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private ambientCanvas: HTMLCanvasElement | null = null;
  private grid: HexGrid | null = null;
  private running = false;
  private cursorX = -9999;
  private cursorY = -9999;
  private lastWakeX = -9999;
  private lastWakeY = -9999;
  private lastWakeTime = 0;
  private radarActive = false;
  private radarAngle = 0;
  private waveSweep: { start: number; duration: number } | null = null;
  private accumulator = 0;
  private lastFrameTime = 0;

  mount(canvas: HTMLCanvasElement) {
    if (this.canvas === canvas && this.grid) {
      document.documentElement.classList.add('wave-ready');
      return;
    }
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    if (!this.ctx) return;
    document.documentElement.classList.add('wave-ready');
    this.resize();
    this.render();
  }

  resize() {
    if (!this.canvas || !this.ctx) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const dx = HEX_RADIUS * SQRT3;
    const dy = HEX_RADIUS * 1.5;
    const cols = Math.ceil(width / dx) + 2;
    const rows = Math.ceil(height / dy) + 2;
    const count = cols * rows;

    const px = new Float32Array(count);
    const py = new Float32Array(count);
    for (let r = 0; r < rows; r++) {
      const offsetX = (r & 1) === 1 ? dx * 0.5 : 0;
      const y = r * dy - HEX_RADIUS * 0.5;
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        px[i] = c * dx - dx * 0.25 + offsetX;
        py[i] = y;
      }
    }

    this.grid = {
      cols,
      rows,
      count,
      width,
      height,
      dx,
      dy,
      px,
      py,
      u: new Float32Array(count),
      uPrev: new Float32Array(count),
      uNext: new Float32Array(count),
    };

    const offscreen = this.ambientCanvas || document.createElement('canvas');
    offscreen.width = Math.round(width * dpr);
    offscreen.height = Math.round(height * dpr);
    const octx = offscreen.getContext('2d');
    if (octx) {
      octx.setTransform(dpr, 0, 0, dpr, 0, 0);
      octx.beginPath();
      for (let i = 0; i < count; i++) {
        this.traceHex(octx, px[i], py[i], HEX_RADIUS);
      }
      octx.strokeStyle = 'rgba(255, 255, 255, 0.032)';
      octx.lineWidth = 0.85;
      octx.stroke();
      this.ambientCanvas = offscreen;
    }

    this.render();
    this.wake();
  }

  setCursor(x: number, y: number, injectWake = true) {
    this.cursorX = x;
    this.cursorY = y;

    if (injectWake) {
      const now = performance.now();
      if (this.lastWakeX > -1000) {
        const dist = Math.hypot(x - this.lastWakeX, y - this.lastWakeY);
        if (dist >= 18 && now - this.lastWakeTime >= 65) {
          const amp = Math.min(0.11, 0.04 + dist * 0.0012);
          this.addHoverWake(x, y, 42, amp);
          this.lastWakeX = x;
          this.lastWakeY = y;
          this.lastWakeTime = now;
        }
      } else {
        this.lastWakeX = x;
        this.lastWakeY = y;
        this.lastWakeTime = now;
      }
    }

    if (!this.running) this.render();
    this.wake();
  }

  private addHoverWake(cx: number, cy: number, radius: number, amp: number) {
    const g = this.grid;
    if (!g) return;
    const r2 = radius * radius;
    const minC = Math.max(0, Math.floor((cx - radius) / g.dx));
    const maxC = Math.min(g.cols - 1, Math.ceil((cx + radius) / g.dx) + 1);
    const minR = Math.max(0, Math.floor((cy - radius) / g.dy));
    const maxR = Math.min(g.rows - 1, Math.ceil((cy + radius) / g.dy) + 1);

    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        const i = r * g.cols + c;
        const ddx = g.px[i] - cx;
        const ddy = g.py[i] - cy;
        const dist2 = ddx * ddx + ddy * ddy;
        if (dist2 < r2) {
          const norm2 = (dist2 * 3.2) / r2;
          const wavelet = (1 - 1.5 * norm2) * Math.exp(-norm2);
          const delta = amp * wavelet;
          g.u[i] = Math.max(-1.6, Math.min(1.6, g.u[i] + delta));
          g.uPrev[i] = Math.max(-1.6, Math.min(1.6, g.uPrev[i] + delta * 0.45));
        }
      }
    }
  }

  setRadar(active: boolean, angleRad = 0) {
    this.radarActive = active;
    this.radarAngle = angleRad;
    if (!this.running) {
      this.render();
    }
  }

  impulse(x: number, y: number, mode: 'pulse' | 'shockwave' | 'idle' | 'wave') {
    if (mode === 'wave') {
      this.waveSweep = { start: performance.now(), duration: 920 };
      this.wake();
      return;
    }

    if (mode === 'shockwave') {
      this.addGaussian(x, y, 56, 1.45);
      this.addRing(x, y, 86, 26, -0.75);
      this.wake();
      return;
    }

    if (mode === 'idle') {
      this.addGaussian(x, y, 46, 0.52);
      this.wake();
      return;
    }

    this.addGaussian(x, y, 48, 0.95);
    this.wake();
  }

  private addGaussian(cx: number, cy: number, radius: number, amp: number) {
    const g = this.grid;
    if (!g) return;
    const r2 = radius * radius;
    const minC = Math.max(0, Math.floor((cx - radius) / g.dx));
    const maxC = Math.min(g.cols - 1, Math.ceil((cx + radius) / g.dx) + 1);
    const minR = Math.max(0, Math.floor((cy - radius) / g.dy));
    const maxR = Math.min(g.rows - 1, Math.ceil((cy + radius) / g.dy) + 1);

    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        const i = r * g.cols + c;
        const ddx = g.px[i] - cx;
        const ddy = g.py[i] - cy;
        const dist2 = ddx * ddx + ddy * ddy;
        if (dist2 < r2) {
          const w = Math.exp((-dist2 * 2.8) / r2);
          g.u[i] = Math.max(-1.6, Math.min(1.6, g.u[i] + amp * w));
        }
      }
    }
  }

  private addRing(cx: number, cy: number, ringRadius: number, bandWidth: number, amp: number) {
    const g = this.grid;
    if (!g) return;
    const outer = ringRadius + bandWidth;
    const bw2 = bandWidth * bandWidth;
    const minC = Math.max(0, Math.floor((cx - outer) / g.dx));
    const maxC = Math.min(g.cols - 1, Math.ceil((cx + outer) / g.dx) + 1);
    const minR = Math.max(0, Math.floor((cy - outer) / g.dy));
    const maxR = Math.min(g.rows - 1, Math.ceil((cy + outer) / g.dy) + 1);

    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        const i = r * g.cols + c;
        const d = Math.hypot(g.px[i] - cx, g.py[i] - cy) - ringRadius;
        if (Math.abs(d) < bandWidth) {
          const w = Math.exp((-d * d * 2.4) / bw2);
          g.u[i] = Math.max(-1.6, Math.min(1.6, g.u[i] + amp * w));
        }
      }
    }
  }

  private injectPlanarSweep(now: number) {
    const g = this.grid;
    const sweep = this.waveSweep;
    if (!g || !sweep) return;
    const p = (now - sweep.start) / sweep.duration;
    if (p >= 1) {
      this.waveSweep = null;
      return;
    }

    const diagMax = g.width + g.height;
    const front = -50 + p * (diagMax + 100);
    for (let i = 0; i < g.count; i++) {
      const delta = g.px[i] + g.py[i] - front;
      if (Math.abs(delta) < 34) {
        const imp = Math.exp((-delta * delta) / 420) * 0.14;
        g.u[i] = Math.min(1.5, g.u[i] + imp);
      }
    }
  }

  private stepPhysics(): number {
    const g = this.grid;
    if (!g) return 0;
    const { cols, rows, u, uPrev, uNext } = g;
    let peak = 0;

    for (let r = 0; r < rows; r++) {
      const odd = (r & 1) === 1;
      const rUp = r > 0 ? r - 1 : r;
      const rDn = r < rows - 1 ? r + 1 : r;
      const edgeRow = r <= 1 || r >= rows - 2;

      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const cL = c > 0 ? c - 1 : c;
        const cR = c < cols - 1 ? c + 1 : c;
        const cDiagL = odd ? c : cL;
        const cDiagR = odd ? cR : c;

        const sum6 =
          u[r * cols + cL] +
          u[r * cols + cR] +
          u[rUp * cols + cDiagL] +
          u[rUp * cols + cDiagR] +
          u[rDn * cols + cDiagL] +
          u[rDn * cols + cDiagR];

        const lap = sum6 * (1 / 6) - u[i];
        const damp = edgeRow || c <= 1 || c >= cols - 2 ? 0.88 : WAVE_DAMP;
        const next = (2 * u[i] - uPrev[i] + WAVE_C2 * lap) * damp;
        uNext[i] = next;
        const abs = Math.abs(next);
        if (abs > peak) peak = abs;
      }
    }

    g.uPrev = u;
    g.u = uNext;
    g.uNext = uPrev;
    return peak;
  }

  private traceHex(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
    const w = (r * SQRT3) / 2;
    const hHalf = r * 0.5;
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + w, cy - hHalf);
    ctx.lineTo(cx + w, cy + hHalf);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - w, cy + hHalf);
    ctx.lineTo(cx - w, cy - hHalf);
    ctx.closePath();
  }

  private render() {
    const g = this.grid;
    const ctx = this.ctx;
    if (!g || !ctx) return;

    ctx.clearRect(0, 0, g.width, g.height);

    const hasCursor = this.cursorX > -500 && this.cursorY > -500;
    const spotR = 260;
    const spotR2 = spotR * spotR;
    const { px, py, u, count } = g;

    // 1. Blit pre-rendered ambient hex lattice in one drawImage call
    if (this.ambientCanvas) {
      ctx.drawImage(this.ambientCanvas, 0, 0, g.width, g.height);
    }

    const radarRange = 420;
    const radarRange2 = radarRange * radarRange;
    const radarSweepSpan = 0.92; // ~53deg trailing sector

    // 2. Smooth cursor spotlight + radar beam illumination + wave cells
    for (let i = 0; i < count; i++) {
      const h = u[i];
      const absH = Math.abs(h);

      let spot = 0;
      let radarBeam = 0;
      if (hasCursor) {
        const ddx = px[i] - this.cursorX;
        const ddy = py[i] - this.cursorY;
        const d2 = ddx * ddx + ddy * ddy;
        if (d2 < spotR2) {
          const t = 1 - Math.sqrt(d2) / spotR;
          spot = t * t * (3 - 2 * t);
        }
        if (this.radarActive && d2 < radarRange2 && d2 > 64) {
          // Radar sweep moves clockwise from top (angle = 0 at -PI/2)
          let ang = Math.atan2(ddy, ddx) + Math.PI / 2;
          if (ang < 0) ang += Math.PI * 2;
          let lag = this.radarAngle - ang;
          if (lag < 0) lag += Math.PI * 2;
          if (lag >= 0 && lag < radarSweepSpan) {
            const radial = 1 - Math.sqrt(d2) / radarRange;
            const angular = 1 - lag / radarSweepSpan;
            radarBeam = angular * angular * (0.28 + 0.72 * radial);
          }
        }
      }

      const energy = Math.min(1, absH * 1.15);
      if (energy < 0.015 && spot < 0.02 && radarBeam < 0.02) continue;

      if (spot > 0.02) {
        ctx.beginPath();
        this.traceHex(ctx, px[i], py[i], HEX_RADIUS);
        ctx.strokeStyle = `rgba(255, 255, 255, ${(spot * 0.105).toFixed(3)})`;
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }

      if (radarBeam >= 0.02) {
        ctx.beginPath();
        this.traceHex(ctx, px[i], py[i], HEX_RADIUS - 0.5);
        ctx.fillStyle = `rgba(90, 161, 242, ${(radarBeam * 0.13).toFixed(3)})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(118, 177, 244, ${(radarBeam * 0.55).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      if (energy >= 0.015) {
        const innerR = (HEX_RADIUS - 1.8) * (0.68 + Math.min(0.28, energy * 0.28));
        ctx.beginPath();
        this.traceHex(ctx, px[i], py[i], innerR);

        if (h >= 0) {
          const fillA = Math.min(0.22, energy * 0.16);
          ctx.fillStyle = `rgba(90, 161, 242, ${fillA.toFixed(3)})`;
          ctx.fill();
          ctx.strokeStyle = `rgba(118, 177, 244, ${Math.min(0.58, energy * 0.48).toFixed(3)})`;
        } else {
          const troughA = Math.min(0.16, energy * 0.11);
          ctx.fillStyle = `rgba(15, 28, 46, ${troughA.toFixed(3)})`;
          ctx.fill();
          ctx.strokeStyle = `rgba(90, 161, 242, ${Math.min(0.32, energy * 0.24).toFixed(3)})`;
        }
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // 3. Crisp radar reticle & sweeping leading spoke when radarActive
    if (this.radarActive && hasCursor) {
      const leadScreen = this.radarAngle - Math.PI / 2;
      const rx = this.cursorX + Math.cos(leadScreen) * 320;
      const ry = this.cursorY + Math.sin(leadScreen) * 320;

      const grad = ctx.createLinearGradient(this.cursorX, this.cursorY, rx, ry);
      grad.addColorStop(0, 'rgba(118, 177, 244, 0.52)');
      grad.addColorStop(1, 'rgba(90, 161, 242, 0)');
      ctx.beginPath();
      ctx.moveTo(this.cursorX, this.cursorY);
      ctx.lineTo(rx, ry);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.save();
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = 'rgba(90, 161, 242, 0.24)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(this.cursorX, this.cursorY, 118, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private wake() {
    if (this.running) return;
    this.running = true;
    this.lastFrameTime = performance.now();
    this.accumulator = 0;

    const loop = (now: number) => {
      const elapsed = Math.min(48, now - this.lastFrameTime);
      this.lastFrameTime = now;
      this.accumulator += elapsed;

      let stepped = false;
      let peak = 0;
      while (this.accumulator >= 16) {
        this.accumulator -= 16;
        this.injectPlanarSweep(now);
        peak = this.stepPhysics();
        stepped = true;
      }

      if (stepped) {
        this.render();
        if (peak < 0.004 && !this.waveSweep) {
          this.running = false;
          return;
        }
      }

      requestAnimationFrame(loop);
    };

    requestAnimationFrame(loop);
  }
}

export function getHexWave(): HexWaveEngine | null {
  if (typeof window === 'undefined') return null;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  const w = window as unknown as { __yashHexWave?: HexWaveEngine };
  if (!w.__yashHexWave) {
    w.__yashHexWave = new HexWaveEngine();
  }
  return w.__yashHexWave;
}
