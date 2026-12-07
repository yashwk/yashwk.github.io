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

type CellShape = 'hex' | 'chevron' | 'tri' | 'quad' | 'tensor';
type RgbTuple = [number, number, number];

const VERT_COUNT = 6;
const MORPH_DURATION_MS = 320;

function samplePolygonPerimeter(verts: ReadonlyArray<readonly [number, number]>): Float64Array {
  const m = verts.length;
  const edgeLens: number[] = [];
  let total = 0;
  for (let i = 0; i < m; i++) {
    const a = verts[i];
    const b = verts[(i + 1) % m];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    edgeLens.push(len);
    total += len;
  }
  const out = new Float64Array(VERT_COUNT * 2);
  let curEdge = 0;
  let curAccum = 0;
  for (let k = 0; k < VERT_COUNT; k++) {
    const target = (k / VERT_COUNT) * total;
    while (curEdge < m - 1 && curAccum + edgeLens[curEdge] < target) {
      curAccum += edgeLens[curEdge];
      curEdge++;
    }
    const a = verts[curEdge];
    const b = verts[(curEdge + 1) % m];
    const elen = edgeLens[curEdge] || 1;
    const u = Math.min(1, Math.max(0, (target - curAccum) / elen));
    out[k * 2] = a[0] + (b[0] - a[0]) * u;
    out[k * 2 + 1] = a[1] + (b[1] - a[1]) * u;
  }
  return out;
}

const W_UNIT = SQRT3 / 2;
const SHAPE_TABLES = {
  hex: samplePolygonPerimeter([
    [0, -1],
    [W_UNIT, -0.5],
    [W_UNIT, 0.5],
    [0, 1],
    [-W_UNIT, 0.5],
    [-W_UNIT, -0.5],
  ]),
  chevron: samplePolygonPerimeter([
    [0, -0.96],
    [W_UNIT * 0.92, 0.72],
    [0, 0.22],
    [-W_UNIT * 0.92, 0.72],
  ]),
  tri0: samplePolygonPerimeter([
    [0, -0.95],
    [W_UNIT * 0.96, 0.64],
    [-W_UNIT * 0.96, 0.64],
  ]),
  tri1: samplePolygonPerimeter([
    [0, -0.64],
    [W_UNIT * 0.96, -0.64],
    [0, 0.95],
    [-W_UNIT * 0.96, -0.64],
  ]),
  quad: samplePolygonPerimeter([
    [0, -0.76],
    [0.76, -0.76],
    [0.76, 0.76],
    [-0.76, 0.76],
    [-0.76, -0.76],
  ]),
  tensor: samplePolygonPerimeter([
    [0, -0.58],
    [0.72, -0.58],
    [0.94, -0.36],
    [0.94, 0.36],
    [0.72, 0.58],
    [-0.72, 0.58],
    [-0.94, 0.36],
    [-0.94, -0.36],
    [-0.72, -0.58],
  ]),
};

function getUnitTable(shape: CellShape, idx: number): Float64Array {
  if (shape === 'tri') return (idx & 1) === 1 ? SHAPE_TABLES.tri1 : SHAPE_TABLES.tri0;
  if (shape === 'chevron') return SHAPE_TABLES.chevron;
  if (shape === 'quad') return SHAPE_TABLES.quad;
  if (shape === 'tensor') return SHAPE_TABLES.tensor;
  return SHAPE_TABLES.hex;
}

const THEME_RGB: Record<string, { accent: RgbTuple; hover: RgbTuple }> = {
  strikeengine: { accent: [56, 189, 248], hover: [125, 211, 252] },
  strikecem: { accent: [45, 212, 191], hover: [94, 234, 212] },
  libxtm: { accent: [245, 158, 11], hover: [251, 191, 36] },
  mosaic: { accent: [167, 139, 250], hover: [196, 181, 253] },
};
const DEFAULT_THEME_RGB = { accent: [90, 161, 242] as RgbTuple, hover: [118, 177, 244] as RgbTuple };

function resolveThemeShape(theme: string | undefined): CellShape {
  switch (theme) {
    case 'strikeengine':
      return 'chevron';
    case 'strikecem':
      return 'tri';
    case 'libxtm':
      return 'quad';
    case 'mosaic':
      return 'tensor';
    default:
      return 'hex';
  }
}

class HexWaveEngine {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private ambientCanvas: HTMLCanvasElement | null = null;
  private prevAmbientCanvas: HTMLCanvasElement | null = null;
  private ambientCache = new Map<CellShape, HTMLCanvasElement>();
  private prewarmTimer = 0;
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
  private chargeState: { x: number; y: number; progress: number } | null = null;
  private fabricRelease: { x: number; y: number; depth: number; start: number; duration: number } | null = null;
  private lastScrollWakeTime = 0;
  private accumulator = 0;
  private lastFrameTime = 0;
  private accentRgb = '90, 161, 242';
  private accentHoverRgb = '118, 177, 244';
  private atmoAlpha = 0;
  private fromAtmoAlpha = 0;
  private targetAtmoAlpha = 0;
  private curAccentTuple: RgbTuple = [90, 161, 242];
  private fromAccentTuple: RgbTuple = [90, 161, 242];
  private targetAccentTuple: RgbTuple = [90, 161, 242];
  private curHoverTuple: RgbTuple = [118, 177, 244];
  private fromHoverTuple: RgbTuple = [118, 177, 244];
  private targetHoverTuple: RgbTuple = [118, 177, 244];
  private cellShape: CellShape = 'hex';
  private snapUnit0 = new Float64Array(SHAPE_TABLES.hex);
  private snapUnit1 = new Float64Array(SHAPE_TABLES.hex);
  private morphStart = 0;
  private morphEase = 1;
  private mountedOnce = false;
  private polyBuf = new Float64Array(VERT_COUNT * 2);

  syncTheme() {
    const theme = document.documentElement.dataset.projectTheme || '';
    const palette = THEME_RGB[theme] || DEFAULT_THEME_RGB;
    const nextAccentTuple = palette.accent;
    const nextHoverTuple = palette.hover;
    const nextShape = resolveThemeShape(theme);
    const nextAtmo = theme ? 0.11 : 0;

    const shapeChanged = nextShape !== this.cellShape;
    const colorChanged =
      nextAccentTuple[0] !== this.targetAccentTuple[0] ||
      nextAccentTuple[1] !== this.targetAccentTuple[1] ||
      nextAccentTuple[2] !== this.targetAccentTuple[2];

    if (!this.mountedOnce || (!shapeChanged && !colorChanged)) {
      this.cellShape = nextShape;
      this.atmoAlpha = nextAtmo;
      this.fromAtmoAlpha = nextAtmo;
      this.targetAtmoAlpha = nextAtmo;
      this.snapUnit0.set(getUnitTable(nextShape, 0));
      this.snapUnit1.set(getUnitTable(nextShape, 1));
      this.curAccentTuple = [...nextAccentTuple];
      this.fromAccentTuple = [...nextAccentTuple];
      this.targetAccentTuple = [...nextAccentTuple];
      this.curHoverTuple = [...nextHoverTuple];
      this.fromHoverTuple = [...nextHoverTuple];
      this.targetHoverTuple = [...nextHoverTuple];
      this.accentRgb = nextAccentTuple.join(', ');
      this.accentHoverRgb = nextHoverTuple.join(', ');
      this.morphStart = 0;
      this.morphEase = 1;
      if (shapeChanged && this.grid) {
        this.ambientCanvas = this.getOrBuildAmbient(nextShape);
      }
      if ((shapeChanged || colorChanged) && this.canvas && !this.running) this.render();
      return;
    }

    // Snapshot current interpolated geometry & colors for jitter-free chained morphs
    const e = this.morphStart > 0 ? this.morphEase : 1;
    const prevT0 = getUnitTable(this.cellShape, 0);
    const prevT1 = getUnitTable(this.cellShape, 1);
    for (let k = 0; k < VERT_COUNT * 2; k++) {
      this.snapUnit0[k] = this.snapUnit0[k] + (prevT0[k] - this.snapUnit0[k]) * e;
      this.snapUnit1[k] = this.snapUnit1[k] + (prevT1[k] - this.snapUnit1[k]) * e;
    }
    this.fromAccentTuple = [...this.curAccentTuple];
    this.targetAccentTuple = [...nextAccentTuple];
    this.fromHoverTuple = [...this.curHoverTuple];
    this.targetHoverTuple = [...nextHoverTuple];
    this.fromAtmoAlpha = this.atmoAlpha;
    this.targetAtmoAlpha = nextAtmo;
    this.cellShape = nextShape;
    this.morphStart = performance.now();
    this.morphEase = 0;

    if (shapeChanged && this.grid) {
      this.prevAmbientCanvas = this.ambientCanvas;
      this.ambientCanvas = this.getOrBuildAmbient(nextShape);
    } else {
      this.prevAmbientCanvas = null;
    }

    if (this.grid && this.cursorX > -500) {
      this.addHoverWake(this.cursorX, this.cursorY, 54, 0.065);
    }
    if (!this.running) this.render();
    this.wake();
  }

  private advanceMorph(now: number) {
    if (!this.morphStart) {
      this.morphEase = 1;
      return;
    }
    const raw = (now - this.morphStart) / MORPH_DURATION_MS;
    if (raw >= 1) {
      this.morphStart = 0;
      this.morphEase = 1;
      this.prevAmbientCanvas = null;
      this.atmoAlpha = this.targetAtmoAlpha;
      this.curAccentTuple = [...this.targetAccentTuple];
      this.curHoverTuple = [...this.targetHoverTuple];
      this.accentRgb = this.curAccentTuple.join(', ');
      this.accentHoverRgb = this.curHoverTuple.join(', ');
      return;
    }
    const u = Math.max(0, raw);
    const e = 1 - Math.pow(1 - u, 3);
    this.morphEase = e;
    this.atmoAlpha = this.fromAtmoAlpha + (this.targetAtmoAlpha - this.fromAtmoAlpha) * e;
    for (let c = 0; c < 3; c++) {
      this.curAccentTuple[c] = Math.round(
        this.fromAccentTuple[c] + (this.targetAccentTuple[c] - this.fromAccentTuple[c]) * e
      );
      this.curHoverTuple[c] = Math.round(
        this.fromHoverTuple[c] + (this.targetHoverTuple[c] - this.fromHoverTuple[c]) * e
      );
    }
    this.accentRgb = this.curAccentTuple.join(', ');
    this.accentHoverRgb = this.curHoverTuple.join(', ');
  }

  mount(canvas: HTMLCanvasElement) {
    this.syncTheme();
    this.mountedOnce = true;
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

    this.ambientCache.clear();
    this.ambientCanvas = this.getOrBuildAmbient(this.cellShape);
    this.prevAmbientCanvas = null;
    this.scheduleAmbientPrewarm();
    this.render();
    this.wake();
  }

  private scheduleAmbientPrewarm() {
    if (this.prewarmTimer) window.clearTimeout(this.prewarmTimer);
    const queue: CellShape[] = ['chevron', 'tri', 'quad', 'tensor', 'hex'];
    let idx = 0;
    const stepWarm = () => {
      this.prewarmTimer = 0;
      if (!this.grid) return;
      while (idx < queue.length && this.ambientCache.has(queue[idx])) {
        idx++;
      }
      if (idx < queue.length) {
        this.getOrBuildAmbient(queue[idx]);
        idx++;
        if (idx < queue.length) {
          this.prewarmTimer = window.setTimeout(stepWarm, 90);
        }
      }
    };
    this.prewarmTimer = window.setTimeout(stepWarm, 180);
  }

  private getOrBuildAmbient(shape: CellShape): HTMLCanvasElement | null {
    const cached = this.ambientCache.get(shape);
    if (cached) return cached;
    const g = this.grid;
    if (!g) return null;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const offscreen = document.createElement('canvas');
    offscreen.width = Math.round(g.width * dpr);
    offscreen.height = Math.round(g.height * dpr);
    const octx = offscreen.getContext('2d');
    if (octx) {
      octx.setTransform(dpr, 0, 0, dpr, 0, 0);
      octx.beginPath();
      for (let i = 0; i < g.count; i++) {
        const tbl = getUnitTable(shape, i);
        const cx = g.px[i];
        const cy = g.py[i];
        octx.moveTo(cx + tbl[0] * HEX_RADIUS, cy + tbl[1] * HEX_RADIUS);
        for (let k = 1; k < VERT_COUNT; k++) {
          octx.lineTo(cx + tbl[k * 2] * HEX_RADIUS, cy + tbl[k * 2 + 1] * HEX_RADIUS);
        }
        octx.closePath();
      }
      octx.strokeStyle = 'rgba(255, 255, 255, 0.032)';
      octx.lineWidth = 0.85;
      octx.stroke();
      this.ambientCache.set(shape, offscreen);
    }
    return offscreen;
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

  setCharge(x: number, y: number, progress: number) {
    this.fabricRelease = null;
    this.chargeState = { x, y, progress: Math.max(0, Math.min(1, progress)) };
    if (!this.running) this.render();
  }

  clearCharge() {
    if (!this.chargeState) return;
    if (this.chargeState.progress > 0.05) {
      this.fabricRelease = {
        x: this.chargeState.x,
        y: this.chargeState.y,
        depth: this.chargeState.progress,
        start: performance.now(),
        duration: 260,
      };
      this.chargeState = null;
      this.wake();
      return;
    }
    this.chargeState = null;
    if (!this.running) this.render();
  }

  addScrollWake(dy: number) {
    const g = this.grid;
    if (!g || Math.abs(dy) < 6) return;
    const now = performance.now();
    if (now - this.lastScrollWakeTime < 52) return;
    this.lastScrollWakeTime = now;

    const mag = Math.min(0.11, Math.abs(dy) * 0.0014);
    const amp = dy > 0 ? mag : -mag;
    const yBand = dy > 0 ? g.height * 0.78 : g.height * 0.22;

    if (g.width > 940) {
      const gutter = Math.max(40, (g.width - 840) * 0.25);
      this.addHoverWake(gutter, yBand, 56, amp);
      this.addHoverWake(g.width - gutter, yBand, 56, amp);
    } else {
      this.addHoverWake(g.width * 0.12, yBand, 46, amp * 0.85);
      this.addHoverWake(g.width * 0.88, yBand, 46, amp * 0.85);
    }
    this.wake();
  }

  impulse(
    x: number,
    y: number,
    mode: 'pulse' | 'shockwave' | 'idle' | 'wave' | 'charge',
    power = 1
  ) {
    if (mode === 'wave') {
      this.waveSweep = { start: performance.now(), duration: 920 };
      this.wake();
      return;
    }

    if (mode === 'charge') {
      const p = Math.max(0.5, Math.min(1.6, power));
      const normDepth = Math.max(0.25, Math.min(1, (p - 0.5) / 1.1));
      this.fabricRelease = {
        x,
        y,
        depth: this.fabricRelease ? Math.max(this.fabricRelease.depth, normDepth) : normDepth,
        start: performance.now(),
        duration: 420,
      };
      this.addGaussian(x, y, 48 + p * 24, 0.9 + p * 0.72);
      this.addRing(x, y, 64 + p * 30, 26, -0.48 * p);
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

  private writeMorphedCell(cx: number, cy: number, r: number, idx: number, out: Float64Array): number {
    const to = getUnitTable(this.cellShape, idx);
    if (!this.morphStart) {
      for (let k = 0; k < VERT_COUNT; k++) {
        out[k * 2] = cx + to[k * 2] * r;
        out[k * 2 + 1] = cy + to[k * 2 + 1] * r;
      }
      return VERT_COUNT;
    }
    const from = (idx & 1) === 1 ? this.snapUnit1 : this.snapUnit0;
    const e = this.morphEase;
    for (let k = 0; k < VERT_COUNT; k++) {
      const ux = from[k * 2] + (to[k * 2] - from[k * 2]) * e;
      const uy = from[k * 2 + 1] + (to[k * 2 + 1] - from[k * 2 + 1]) * e;
      out[k * 2] = cx + ux * r;
      out[k * 2 + 1] = cy + uy * r;
    }
    return VERT_COUNT;
  }

  private traceCell(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, idx = 0) {
    const buf = this.polyBuf;
    const n = this.writeMorphedCell(cx, cy, r, idx, buf);
    ctx.moveTo(buf[0], buf[1]);
    for (let k = 1; k < n; k++) {
      ctx.lineTo(buf[k * 2], buf[k * 2 + 1]);
    }
    ctx.closePath();
  }

  private getActiveFabric(): { x: number; y: number; radius: number; depth: number } | null {
    if (this.chargeState) {
      const ease = 1 - Math.pow(1 - this.chargeState.progress, 2.1);
      return {
        x: this.chargeState.x,
        y: this.chargeState.y,
        radius: 128 + ease * 24,
        depth: 24 + ease * 124,
      };
    }

    if (this.fabricRelease) {
      const rel = this.fabricRelease;
      const t = (performance.now() - rel.start) / rel.duration;
      if (t >= 1) {
        this.fabricRelease = null;
        return null;
      }
      const spring = Math.exp(-3.8 * t) * Math.cos(t * Math.PI * 2.5);
      const peakDepth = 24 + rel.depth * 124;
      return {
        x: rel.x,
        y: rel.y,
        radius: 128 + rel.depth * 24,
        depth: peakDepth * spring,
      };
    }

    return null;
  }

  private projectFabricPoint(
    vx: number,
    vy: number,
    cx: number,
    cy: number,
    radius: number,
    depth: number
  ): [number, number] {
    const dx = vx - cx;
    const dy = vy - cy;
    const d2 = dx * dx + dy * dy;
    const r2 = radius * radius;
    if (d2 >= r2) return [vx, vy];

    const t = Math.sqrt(d2) / radius;
    const c = 0.5 * (1 + Math.cos(Math.PI * t));
    const z = depth * c * Math.sqrt(c);
    const focal = 205;
    const scale = focal / (focal + z);
    return [cx + dx * scale, cy + dy * scale];
  }

  private renderFabricMesh(
    ctx: CanvasRenderingContext2D,
    g: HexGrid,
    fabric: { x: number; y: number; radius: number; depth: number }
  ) {
    const { x: cx, y: cy, radius, depth } = fabric;
    const outer = radius + HEX_RADIUS * 1.25;
    const minC = Math.max(0, Math.floor((cx - outer) / g.dx));
    const maxC = Math.min(g.cols - 1, Math.ceil((cx + outer) / g.dx) + 1);
    const minR = Math.max(0, Math.floor((cy - outer) / g.dy));
    const maxR = Math.min(g.rows - 1, Math.ceil((cy + outer) / g.dy) + 1);

    const depthMag = Math.min(1, Math.abs(depth) / 148);
    const buf = this.polyBuf;

    ctx.lineWidth = 0.9;

    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        const i = r * g.cols + c;
        const hx = g.px[i];
        const hy = g.py[i];
        const dx = hx - cx;
        const dy = hy - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > outer) continue;

        const n = this.writeMorphedCell(hx, hy, HEX_RADIUS, i, buf);
        ctx.beginPath();
        for (let k = 0; k < n; k++) {
          const [pxk, pyk] = this.projectFabricPoint(
            buf[k * 2],
            buf[k * 2 + 1],
            cx,
            cy,
            radius,
            depth
          );
          if (k === 0) ctx.moveTo(pxk, pyk);
          else ctx.lineTo(pxk, pyk);
        }
        ctx.closePath();

        if (dist < radius) {
          const t = dist / radius;
          const cosVal = 0.5 * (1 + Math.cos(Math.PI * t));
          const bowl = cosVal * Math.sqrt(cosVal);
          const dwdR =
            dist > 0.001
              ? (-0.75 * Math.PI * Math.sqrt(cosVal) * Math.sin(Math.PI * t)) / (radius * dist)
              : 0;
          const dzdx = depth * dwdR * dx;
          const dzdy = depth * dwdR * dy;
          const slope = Math.min(1, Math.hypot(dzdx, dzdy) * 0.92);

          if (depth >= 0) {
            const shadowA = bowl * bowl * 0.42 * depthMag;
            const slopeTint = slope * (1 - bowl * 0.72) * 0.1 * depthMag;
            if (shadowA > 0.02) {
              ctx.fillStyle = `rgba(5, 7, 10, ${shadowA.toFixed(3)})`;
              ctx.fill();
            }
            if (slopeTint > 0.012) {
              ctx.fillStyle = `rgba(${this.accentRgb}, ${slopeTint.toFixed(3)})`;
              ctx.fill();
            }

            const strokeA = Math.min(0.4, 0.04 + slope * 0.28 * depthMag);
            if (slope > 0.12) {
              ctx.strokeStyle = `rgba(${this.accentHoverRgb}, ${strokeA.toFixed(3)})`;
            } else {
              const spotRim = Math.max(0, 1 - t) * 0.045 * (1 - bowl);
              const dimWhite = Math.max(0.028, 0.052 - bowl * 0.018 + slope * 0.08 + spotRim);
              ctx.strokeStyle = `rgba(255, 255, 255, ${dimWhite.toFixed(3)})`;
            }
          } else {
            const crestA = Math.min(0.16, bowl * 0.14 * depthMag);
            if (crestA > 0.01) {
              ctx.fillStyle = `rgba(${this.accentRgb}, ${crestA.toFixed(3)})`;
              ctx.fill();
            }
            ctx.strokeStyle = `rgba(${this.accentHoverRgb}, ${(0.06 + bowl * 0.28 * depthMag).toFixed(3)})`;
          }
        } else {
          const rimT = 1 - Math.min(1, dist / 260);
          const rimSpot = this.cursorX > -500 ? rimT * rimT * (3 - 2 * rimT) * 0.073 : 0;
          ctx.strokeStyle = `rgba(255, 255, 255, ${(0.032 + rimSpot).toFixed(3)})`;
        }

        ctx.stroke();
      }
    }
  }

  private render() {
    const g = this.grid;
    const ctx = this.ctx;
    if (!g || !ctx) return;

    this.advanceMorph(performance.now());
    ctx.clearRect(0, 0, g.width, g.height);

    if (this.atmoAlpha > 0.004) {
      const atmo = ctx.createRadialGradient(g.width * 0.5, -40, 0, g.width * 0.5, -40, 560);
      atmo.addColorStop(0, `rgba(${this.accentRgb}, ${this.atmoAlpha.toFixed(3)})`);
      atmo.addColorStop(1, `rgba(${this.accentRgb}, 0)`);
      ctx.fillStyle = atmo;
      ctx.fillRect(0, 0, g.width, Math.min(g.height, 560));
    }

    const fabric = this.getActiveFabric();
    const fabricOuter = fabric ? fabric.radius + HEX_RADIUS * 1.25 : 0;
    const fabricOuter2 = fabricOuter * fabricOuter;
    const hasCursor = this.cursorX > -500 && this.cursorY > -500;
    const spotR = 260;
    const spotR2 = spotR * spotR;
    const { px, py, u, count } = g;

    // 1. Ambient lattice: instant offscreen cache blit, cross-fading cached layers cleanly during morph
    if (this.morphStart > 0 && this.prevAmbientCanvas && this.ambientCanvas) {
      const aOld = 1 - this.morphEase;
      if (aOld > 0.02) {
        ctx.globalAlpha = aOld;
        ctx.drawImage(this.prevAmbientCanvas, 0, 0, g.width, g.height);
      }
      if (this.morphEase > 0.02) {
        ctx.globalAlpha = this.morphEase;
        ctx.drawImage(this.ambientCanvas, 0, 0, g.width, g.height);
      }
      ctx.globalAlpha = 1;
    } else if (this.ambientCanvas) {
      ctx.drawImage(this.ambientCanvas, 0, 0, g.width, g.height);
    }

    if (fabric) {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      const eraseR = fabric.radius + HEX_RADIUS * 0.55;
      const mask = ctx.createRadialGradient(fabric.x, fabric.y, 0, fabric.x, fabric.y, eraseR);
      mask.addColorStop(0, 'rgba(0, 0, 0, 1)');
      mask.addColorStop(0.88, 'rgba(0, 0, 0, 1)');
      mask.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = mask;
      ctx.beginPath();
      ctx.arc(fabric.x, fabric.y, eraseR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const radarRange = 420;
    const radarRange2 = radarRange * radarRange;
    const radarSweepSpan = 0.92; // ~53deg trailing sector

    // 2. Smooth cursor spotlight + radar beam illumination + wave cells
    for (let i = 0; i < count; i++) {
      const h = u[i];
      const absH = Math.abs(h);

      let inFabricMask = false;
      if (fabric) {
        const fdx = px[i] - fabric.x;
        const fdy = py[i] - fabric.y;
        inFabricMask = fdx * fdx + fdy * fdy <= fabricOuter2;
      }

      let spot = 0;
      let radarBeam = 0;
      if (hasCursor) {
        const ddx = px[i] - this.cursorX;
        const ddy = py[i] - this.cursorY;
        const d2 = ddx * ddx + ddy * ddy;
        if (d2 < spotR2 && !inFabricMask) {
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
        this.traceCell(ctx, px[i], py[i], HEX_RADIUS, i);
        ctx.strokeStyle = `rgba(255, 255, 255, ${(spot * 0.105).toFixed(3)})`;
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }

      if (radarBeam >= 0.02) {
        ctx.beginPath();
        this.traceCell(ctx, px[i], py[i], HEX_RADIUS - 0.5, i);
        ctx.fillStyle = `rgba(${this.accentRgb}, ${(radarBeam * 0.13).toFixed(3)})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(${this.accentHoverRgb}, ${(radarBeam * 0.55).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      if (energy >= 0.015) {
        const innerR = (HEX_RADIUS - 1.8) * (0.68 + Math.min(0.28, energy * 0.28));
        ctx.beginPath();
        this.traceCell(ctx, px[i], py[i], innerR, i);

        if (h >= 0) {
          const fillA = Math.min(0.22, energy * 0.16);
          ctx.fillStyle = `rgba(${this.accentRgb}, ${fillA.toFixed(3)})`;
          ctx.fill();
          ctx.strokeStyle = `rgba(${this.accentHoverRgb}, ${Math.min(0.58, energy * 0.48).toFixed(3)})`;
        } else {
          const troughA = Math.min(0.16, energy * 0.11);
          ctx.fillStyle = `rgba(15, 28, 46, ${troughA.toFixed(3)})`;
          ctx.fill();
          ctx.strokeStyle = `rgba(${this.accentRgb}, ${Math.min(0.32, energy * 0.24).toFixed(3)})`;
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
      grad.addColorStop(0, `rgba(${this.accentHoverRgb}, 0.52)`);
      grad.addColorStop(1, `rgba(${this.accentRgb}, 0)`);
      ctx.beginPath();
      ctx.moveTo(this.cursorX, this.cursorY);
      ctx.lineTo(rx, ry);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.save();
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = `rgba(${this.accentRgb}, 0.24)`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(this.cursorX, this.cursorY, 118, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 4. 3D->2D projected elastic hex fabric depression
    if (fabric) {
      this.renderFabricMesh(ctx, g, fabric);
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
        if (peak < 0.004 && !this.waveSweep && !this.fabricRelease && !this.morphStart) {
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
