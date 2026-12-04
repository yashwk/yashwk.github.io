import { getHexWave } from './hexwave';

const KONAMI = [
  'ArrowUp',
  'ArrowUp',
  'ArrowDown',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ArrowLeft',
  'ArrowRight',
  'b',
  'a',
];
const KEY_WORDS = ['sweep', 'mosaic', 'stealth', 'lock', 'orbit'] as const;
const SCRAMBLE_GLYPHS = '0123456789ABCDEF#%';
const TAB_LOST_TITLE = 'signal lost // standby';
const BOOT_SESSION_KEY = 'yash_booted';
const CONTRAIL_POOL_SIZE = 18;
const ACTIVE_FAVICON_DATA =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' fill='none'%3E%3Crect x='4' y='4' width='92' height='92' rx='22' fill='%23101215' stroke='%235aa1f2' stroke-width='3'/%3E%3Ccircle cx='50' cy='50' r='36' fill='%235aa1f2' fill-opacity='0.24'/%3E%3Cpolygon points='50,11 84,30.5 84,69.5 50,89 16,69.5 16,30.5' stroke='%2376b1f4' stroke-opacity='0.88' stroke-width='2.2' stroke-linejoin='round'/%3E%3Cpolygon points='17,19 35,19 50,47 40.5,53' fill='%235aa1f2' fill-opacity='0.55' stroke='%2393c5fd' stroke-width='2.4' stroke-linejoin='round'/%3E%3Cpolygon points='83,19 65,19 50,47 59.5,53' fill='%2376b1f4' stroke='%23ffffff' stroke-width='2.4' stroke-linejoin='round'/%3E%3Cpolygon points='40.5,53 50,47 50,84 40.5,77' fill='%233b82f6' fill-opacity='0.7' stroke='%2393c5fd' stroke-width='2.4' stroke-linejoin='round'/%3E%3Cpolygon points='59.5,53 50,47 50,84 59.5,77' fill='%2376b1f4' stroke='%23e0f2fe' stroke-width='2.4' stroke-linejoin='round'/%3E%3Cpolygon points='50,41 54.5,48.5 50,56 45.5,48.5' fill='%23ffffff' stroke='%2376b1f4' stroke-width='1.4'/%3E%3C/svg%3E";

type HexEffectMode = 'pulse' | 'shockwave' | 'wave' | 'idle';
type ToneKind =
  | 'pulse'
  | 'shockwave'
  | 'ping'
  | 'wave'
  | 'lock'
  | 'copy'
  | 'milestone'
  | 'arm'
  | 'mute';

interface DragMeasure {
  startX: number;
  startY: number;
  active: boolean;
}

interface TelemetryState {
  boundGlobal: boolean;
  radarActive: boolean;
  crosshairActive: boolean;
  contrailActive: boolean;
  orbitTimer: number;
  radarX: number;
  radarY: number;
  radarAngle: number;
  radarRaf: number;
  rippleRaf: number;
  toastTimer: number;
  stealthTimer: number;
  faviconTimer: number;
  tabLostTimer: number;
  savedTitle: string;
  lastActivity: number;
  audioArmed: boolean;
  audioCtx: AudioContext | null;
  drag: DragMeasure | null;
  lastMoveX: number;
  lastMoveY: number;
  lastMoveTime: number;
  contrailDots: HTMLElement[];
  contrailIdx: number;
  lastDotTime: number;
  keyHistory: string[];
  wordBuffer: string;
  pingTimers: WeakMap<HTMLElement, number>;
  lastBeamHit: WeakMap<HTMLElement, number>;
  cardRects: Array<{ el: HTMLElement; cx: number; cy: number; idx: number }>;
  rectsDirty: boolean;
}

function getState(): TelemetryState {
  const w = window as unknown as { __yashTelemetry?: TelemetryState };
  if (!w.__yashTelemetry) {
    w.__yashTelemetry = {
      boundGlobal: false,
      radarActive: false,
      crosshairActive: false,
      contrailActive: false,
      orbitTimer: 0,
      radarX: window.innerWidth * 0.5,
      radarY: window.innerHeight * 0.42,
      radarAngle: 0,
      radarRaf: 0,
      rippleRaf: 0,
      toastTimer: 0,
      stealthTimer: 0,
      faviconTimer: 0,
      tabLostTimer: 0,
      savedTitle: document.title,
      lastActivity: performance.now(),
      audioArmed: false,
      audioCtx: null,
      drag: null,
      lastMoveX: 0,
      lastMoveY: 0,
      lastMoveTime: 0,
      contrailDots: [],
      contrailIdx: 0,
      lastDotTime: 0,
      keyHistory: [],
      wordBuffer: '',
      pingTimers: new WeakMap(),
      lastBeamHit: new WeakMap(),
      cardRects: [],
      rectsDirty: true,
    };
  }
  return w.__yashTelemetry;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function hasFinePointer(): boolean {
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function ensureAudioCtx(state: TelemetryState): AudioContext | null {
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!state.audioCtx) state.audioCtx = new Ctor();
  if (state.audioCtx.state === 'suspended') {
    void state.audioCtx.resume();
  }
  return state.audioCtx;
}

function scheduleOsc(
  ctx: AudioContext,
  freqStart: number,
  freqEnd: number,
  duration: number,
  peakGain: number,
  delay = 0,
  type: OscillatorType = 'sine'
) {
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, t0);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + duration);
  }
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(peakGain, t0 + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.01);
}

function playAudioTone(kind: ToneKind, pitchOffset = 0) {
  const state = getState();
  if (!state.audioArmed && kind !== 'arm' && kind !== 'mute') return;
  const ctx = state.audioCtx;
  if (!ctx || ctx.state !== 'running') return;

  switch (kind) {
    case 'arm':
      scheduleOsc(ctx, 520, 520, 0.06, 0.024, 0, 'triangle');
      scheduleOsc(ctx, 780, 780, 0.09, 0.028, 0.055, 'sine');
      break;
    case 'mute':
      scheduleOsc(ctx, 480, 260, 0.08, 0.022, 0, 'sine');
      break;
    case 'pulse':
      scheduleOsc(ctx, 520, 440, 0.038, 0.012, 0, 'sine');
      break;
    case 'copy':
      scheduleOsc(ctx, 640, 640, 0.045, 0.018, 0, 'sine');
      scheduleOsc(ctx, 960, 960, 0.075, 0.02, 0.04, 'sine');
      break;
    case 'milestone':
      scheduleOsc(ctx, 700 + pitchOffset * 90, 760 + pitchOffset * 90, 0.075, 0.016, 0, 'sine');
      break;
    case 'shockwave':
      scheduleOsc(ctx, 185, 88, 0.2, 0.042, 0, 'triangle');
      scheduleOsc(ctx, 740, 420, 0.12, 0.018, 0.02, 'sine');
      break;
    case 'ping':
      scheduleOsc(ctx, 940 + pitchOffset * 65, 900 + pitchOffset * 65, 0.09, 0.022, 0, 'sine');
      break;
    case 'wave':
      scheduleOsc(ctx, 420, 840, 0.22, 0.025, 0, 'sine');
      break;
    case 'lock':
      scheduleOsc(ctx, 1120, 1120, 0.05, 0.02, 0, 'triangle');
      scheduleOsc(ctx, 1380, 1380, 0.07, 0.022, 0.06, 'sine');
      break;
  }
}

function flashToast(label: string) {
  const toast = document.getElementById('telemetry-toast');
  if (!toast) return;
  const state = getState();
  toast.textContent = label;
  toast.classList.add('visible');
  if (state.toastTimer) window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => {
    toast.classList.remove('visible');
    state.toastTimer = 0;
  }, 1850);
}

function runHexEffect(
  mode: HexEffectMode,
  x = window.innerWidth * 0.5,
  y = window.innerHeight * 0.5
) {
  if (prefersReducedMotion()) return;
  const wave = getHexWave();
  if (wave && document.documentElement.classList.contains('wave-ready')) {
    wave.impulse(x, y, mode);
    return;
  }

  const el = document.getElementById('hex-ripple');
  if (!el) return;
  const state = getState();
  if (state.rippleRaf) cancelAnimationFrame(state.rippleRaf);

  el.setAttribute('data-mode', mode);
  el.style.setProperty('--rx', `${x}px`);
  el.style.setProperty('--ry', `${y}px`);

  const start = performance.now();
  const duration =
    mode === 'pulse'
      ? 360
      : mode === 'shockwave'
        ? 760
        : mode === 'idle'
          ? 920
          : 1100;
  const maxRadius =
    mode === 'shockwave'
      ? Math.max(480, Math.hypot(window.innerWidth, window.innerHeight) * 0.52)
      : mode === 'idle'
        ? 190
        : 220;

  function tick(now: number) {
    if (!el) return;
    const p = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - p, 3);

    if (mode === 'wave') {
      const pos = -20 + eased * 140;
      el.style.setProperty('--wave', `${pos.toFixed(1)}%`);
      el.style.opacity = String(Math.sin(p * Math.PI) * 0.92);
    } else if (mode === 'idle') {
      el.style.setProperty('--rr', `${Math.round(eased * maxRadius)}px`);
      el.style.opacity = String(Math.sin(p * Math.PI) * 0.38);
    } else {
      el.style.setProperty('--rr', `${Math.round(eased * maxRadius)}px`);
      el.style.opacity = String((1 - p) * (mode === 'shockwave' ? 0.95 : 0.9));
    }

    if (p < 1) {
      state.rippleRaf = requestAnimationFrame(tick);
    } else {
      el.style.opacity = '0';
      el.removeAttribute('data-mode');
      state.rippleRaf = 0;
    }
  }

  state.rippleRaf = requestAnimationFrame(tick);
}

function scrambleElementText(el: HTMLElement, totalSteps = 12, intervalMs = 34) {
  if (el.children.length > 0) return;
  const original = el.dataset.origScramble || el.textContent || '';
  if (!original.trim()) return;
  el.dataset.origScramble = original;

  const prevTimer = Number(el.dataset.scrambleTimer || '0');
  if (prevTimer) window.clearInterval(prevTimer);

  let step = 0;
  const timer = window.setInterval(() => {
    const locked = Math.floor((step / totalSteps) * original.length);
    let out = '';
    for (let i = 0; i < original.length; i++) {
      const ch = original[i];
      if (ch === ' ' || i < locked) {
        out += ch;
      } else {
        out += SCRAMBLE_GLYPHS[Math.floor(Math.random() * SCRAMBLE_GLYPHS.length)];
      }
    }
    el.textContent = out;
    step++;
    if (step > totalSteps) {
      window.clearInterval(timer);
      delete el.dataset.scrambleTimer;
      el.textContent = original;
    }
  }, intervalMs);

  el.dataset.scrambleTimer = String(timer);
}

function scrambleHeadingsBrief() {
  if (prefersReducedMotion()) return;
  document
    .querySelectorAll<HTMLElement>('main header h1, main section h2, .project-title-link')
    .forEach((el) => scrambleElementText(el));
}

function setFaviconPulse(active: boolean) {
  const link = document.querySelector<HTMLLinkElement>('link[rel="icon"][type="image/svg+xml"]');
  if (!link) return;
  link.href = active ? ACTIVE_FAVICON_DATA : '/favicon.svg';
}

function triggerFullTelemetryWave(toastLabel?: string) {
  const state = getState();
  runHexEffect('wave');
  playAudioTone('wave');
  scrambleHeadingsBrief();
  setFaviconPulse(true);
  if (state.faviconTimer) window.clearTimeout(state.faviconTimer);
  state.faviconTimer = window.setTimeout(() => {
    state.faviconTimer = 0;
    if (!state.radarActive) setFaviconPulse(false);
  }, 1150);
  if (toastLabel) flashToast(toastLabel);
}

function refreshCardRects(state: TelemetryState) {
  const els = document.querySelectorAll<HTMLElement>(
    '.project-card, .post-item, .flow-diagram, .prose pre, .article-nav-card'
  );
  state.cardRects = Array.from(els).map((el, idx) => {
    const r = el.getBoundingClientRect();
    return { el, cx: r.left + r.width / 2, cy: r.top + r.height / 2, idx };
  });
  state.rectsDirty = false;
}

function pingCard(state: TelemetryState, el: HTMLElement) {
  el.classList.add('radar-ping');
  const prev = state.pingTimers.get(el);
  if (prev) window.clearTimeout(prev);
  const timer = window.setTimeout(() => {
    el.classList.remove('radar-ping');
    state.pingTimers.delete(el);
  }, 540);
  state.pingTimers.set(el, timer);
}

function triggerStealthMode(state: TelemetryState) {
  document.documentElement.classList.add('stealth-mode');
  if (state.stealthTimer) window.clearTimeout(state.stealthTimer);
  state.stealthTimer = window.setTimeout(() => {
    document.documentElement.classList.remove('stealth-mode');
    state.stealthTimer = 0;
  }, 2600);
}

function triggerOrbitMode(state: TelemetryState) {
  document.documentElement.classList.add('orbit-mode');
  if (state.orbitTimer) window.clearTimeout(state.orbitTimer);
  state.orbitTimer = window.setTimeout(() => {
    document.documentElement.classList.remove('orbit-mode');
    state.orbitTimer = 0;
  }, 6500);
}

function triggerLockSequence(state: TelemetryState) {
  playAudioTone('lock');
  const cards = document.querySelectorAll<HTMLElement>('.project-card, .post-item');
  cards.forEach((card, idx) => {
    window.setTimeout(() => pingCard(state, card), idx * 55);
  });
}

function setRadarMode(enabled: boolean, announce = true) {
  const state = getState();
  state.radarActive = enabled;
  document.documentElement.classList.toggle('radar-mode', enabled);
  setFaviconPulse(enabled || state.faviconTimer !== 0);

  const sweep = document.getElementById('radar-sweep');
  const wave = getHexWave();
  if (enabled) {
    state.rectsDirty = true;
    if (sweep) {
      sweep.style.setProperty('--radar-x', `${state.radarX}px`);
      sweep.style.setProperty('--radar-y', `${state.radarY}px`);
    }
    wave?.setCursor(state.radarX, state.radarY, false);
    wave?.setRadar(true, state.radarAngle);
    if (announce) flashToast('RADAR SWEEP // ACTIVE [R]');

    if (!state.radarRaf && !prefersReducedMotion()) {
      let lastTime = performance.now();
      let frameCount = 0;

      const loop = (now: number) => {
        if (!state.radarActive) {
          state.radarRaf = 0;
          return;
        }
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;
        state.radarAngle = (state.radarAngle + dt * 2.2) % (Math.PI * 2);

        const el = document.getElementById('radar-sweep');
        if (el) {
          const deg = (state.radarAngle * 180) / Math.PI;
          el.style.setProperty('--radar-angle', `${deg.toFixed(1)}deg`);
        }
        getHexWave()?.setRadar(true, state.radarAngle);

        if (state.rectsDirty || frameCount % 20 === 0) {
          refreshCardRects(state);
        }
        frameCount++;

        for (const item of state.cardRects) {
          const dx = item.cx - state.radarX;
          const dy = item.cy - state.radarY;
          let targetAngle = Math.atan2(dy, dx) + Math.PI / 2;
          if (targetAngle < 0) targetAngle += Math.PI * 2;
          let diff = Math.abs(targetAngle - state.radarAngle);
          if (diff > Math.PI) diff = Math.PI * 2 - diff;
          if (diff < 0.16) {
            const last = state.lastBeamHit.get(item.el) || 0;
            if (now - last > 900) {
              state.lastBeamHit.set(item.el, now);
              pingCard(state, item.el);
              playAudioTone('ping', item.idx % 5);
            }
          }
        }

        state.radarRaf = requestAnimationFrame(loop);
      };

      state.radarRaf = requestAnimationFrame(loop);
    }
  } else {
    getHexWave()?.setRadar(false);
    if (state.radarRaf) {
      cancelAnimationFrame(state.radarRaf);
      state.radarRaf = 0;
    }
    document.querySelectorAll('.radar-ping').forEach((n) => n.classList.remove('radar-ping'));
    if (announce) flashToast('RADAR SWEEP // OFF');
  }
}

function updateCrosshairCoords(x: number, y: number) {
  const tickX = document.getElementById('ch-tick-x');
  const tickY = document.getElementById('ch-tick-y');
  if (tickX) {
    tickX.textContent = `X:${String(Math.round(x)).padStart(4, '0')}`;
    const clampedX = Math.min(window.innerWidth - 62, Math.max(6, x + 6));
    tickX.style.transform = `translate3d(${clampedX}px, 0, 0)`;
  }
  if (tickY) {
    tickY.textContent = `Y:${String(Math.round(y)).padStart(4, '0')}`;
    const clampedY = Math.min(window.innerHeight - 24, Math.max(6, y + 6));
    tickY.style.transform = `translate3d(0, ${clampedY}px, 0)`;
  }
}

function setCrosshairMode(enabled: boolean, announce = true) {
  const state = getState();
  state.crosshairActive = enabled;
  document.documentElement.classList.toggle('crosshair-mode', enabled);
  if (enabled) {
    updateCrosshairCoords(state.radarX, state.radarY);
    if (announce) flashToast('CROSSHAIR // LOCKED [C]');
  } else if (announce) {
    flashToast('CROSSHAIR // OFF');
  }
}

function setContrailMode(enabled: boolean, announce = true) {
  const state = getState();
  state.contrailActive = enabled;
  if (announce) {
    flashToast(enabled ? 'CONTRAIL // ACTIVE [V]' : 'CONTRAIL // OFF');
  }
}

function ensureContrailPool(state: TelemetryState) {
  const container = document.getElementById('contrail-layer');
  if (!container) return null;
  if (
    state.contrailDots.length === 0 ||
    state.contrailDots[0].parentElement !== container
  ) {
    container.innerHTML = '';
    state.contrailDots = Array.from({ length: CONTRAIL_POOL_SIZE }, () => {
      const dot = document.createElement('span');
      dot.className = 'cursor-dot';
      container.appendChild(dot);
      return dot;
    });
    state.contrailIdx = 0;
  }
  return state.contrailDots;
}

function spawnContrailDot(state: TelemetryState, x: number, y: number, speed: number) {
  if (prefersReducedMotion()) return;
  const pool = ensureContrailPool(state);
  if (!pool) return;
  const dot = pool[state.contrailIdx % pool.length];
  state.contrailIdx++;
  const scale = Math.min(1.5, 0.75 + speed / 1800);
  dot.style.setProperty('--dx', `${x.toFixed(1)}px`);
  dot.style.setProperty('--dy', `${y.toFixed(1)}px`);
  dot.style.setProperty('--ds', scale.toFixed(2));
  dot.classList.remove('active');
  void dot.offsetWidth;
  dot.classList.add('active');
}

function updateVectorRuler(x0: number, y0: number, x1: number, y1: number) {
  const svg = document.getElementById('vector-ruler');
  const line = document.getElementById('vr-line');
  const origin = document.getElementById('vr-origin');
  const tip = document.getElementById('vr-tip');
  const readout = document.getElementById('vector-readout');
  if (!svg || !line || !origin || !tip || !readout) return;

  line.setAttribute('x1', String(x0));
  line.setAttribute('y1', String(y0));
  line.setAttribute('x2', String(x1));
  line.setAttribute('y2', String(y1));
  origin.setAttribute('cx', String(x0));
  origin.setAttribute('cy', String(y0));
  tip.setAttribute('cx', String(x1));
  tip.setAttribute('cy', String(y1));

  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.round(Math.hypot(dx, dy));
  const deg = Math.round(((Math.atan2(dy, dx) * 180) / Math.PI + 450) % 360);
  readout.textContent = `${dist}px // ${String(deg).padStart(3, '0')}°`;

  const left = Math.min(window.innerWidth - 135, Math.max(10, x1 + 14));
  const top = Math.min(window.innerHeight - 36, Math.max(10, y1 - 28));
  readout.style.transform = `translate3d(${left}px, ${top}px, 0)`;

  svg.classList.add('visible');
  readout.classList.add('visible');
}

function clearVectorRuler(state: TelemetryState) {
  state.drag = null;
  document.documentElement.classList.remove('vector-measuring');
  document.getElementById('vector-ruler')?.classList.remove('visible');
  document.getElementById('vector-readout')?.classList.remove('visible');
}

function isVectorEligible(target: HTMLElement | null): boolean {
  if (!target) return false;
  return !target.closest(
    'a, button, summary, input, textarea, select, canvas, pre, code, table, .project-card, .post-item, .article-nav-card, .prose p, .prose li, .prose h1, .prose h2, .prose h3, .prose blockquote, .contact-row, .side-toc, .mobile-toc, .flow-diagram, .katex-display, .lost-scope'
  );
}

function setupCardInteractions() {
  const reduced = prefersReducedMotion();
  const fine = hasFinePointer();
  const cards = document.querySelectorAll<HTMLElement>('.project-card, .post-item');

  cards.forEach((card) => {
    card.addEventListener(
      'mousemove',
      (e) => {
        const rect = card.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        card.style.setProperty('--mouse-x', `${x}px`);
        card.style.setProperty('--mouse-y', `${y}px`);

        if (fine && !reduced && rect.width > 0 && rect.height > 0) {
          const nx = (x / rect.width - 0.5) * 2;
          const ny = (y / rect.height - 0.5) * 2;
          const amp = document.documentElement.classList.contains('orbit-mode') ? 3.8 : 1.75;
          const ax = -ny * amp;
          const ay = nx * amp;
          const deg = Math.hypot(ax, ay);
          card.style.setProperty('--tilt-axis', `${ax.toFixed(3)} ${ay.toFixed(3)} 0`);
          card.style.setProperty('--tilt-deg', `${deg.toFixed(2)}deg`);
        }
      },
      { passive: true }
    );

    card.addEventListener(
      'mouseleave',
      () => {
        card.style.removeProperty('--mouse-x');
        card.style.removeProperty('--mouse-y');
        card.style.removeProperty('--tilt-axis');
        card.style.removeProperty('--tilt-deg');
      },
      { passive: true }
    );
  });
}

function runFirstVisitBootResolve() {
  if (prefersReducedMotion()) return;
  try {
    if (sessionStorage.getItem(BOOT_SESSION_KEY)) return;
    sessionStorage.setItem(BOOT_SESSION_KEY, '1');
  } catch {
    return;
  }

  const target =
    document.querySelector<HTMLElement>('main > header .subtitle') ||
    document.querySelector<HTMLElement>('main > header h1');
  if (target) scrambleElementText(target, 10, 32);
  runHexEffect('idle', window.innerWidth * 0.5, window.innerHeight * 0.34);
}

function bindGlobalListeners() {
  const state = getState();
  if (state.boundGlobal) return;
  state.boundGlobal = true;

  let clickStreak = 0;
  let lastClickTime = 0;
  let lastClickX = 0;
  let lastClickY = 0;

  let twoFingerStart = 0;
  let twoFingerOriginX = 0;
  let twoFingerOriginY = 0;
  let twoFingerEligible = false;
  let lastTwoFingerTap = 0;

  let lastShakePeak = 0;
  let lastShakeWave = 0;
  let prevAcc = { x: 0, y: 0, z: 0, ready: false };

  const markActivity = () => {
    state.lastActivity = performance.now();
  };

  document.addEventListener(
    'pointermove',
    (e) => {
      markActivity();
      const now = performance.now();
      state.radarX = e.clientX;
      state.radarY = e.clientY;
      if (hasFinePointer()) {
        document.documentElement.style.setProperty('--cursor-x', `${e.clientX}px`);
        document.documentElement.style.setProperty('--cursor-y', `${e.clientY}px`);
      }
      getHexWave()?.setCursor(e.clientX, e.clientY, e.pointerType === 'mouse');

      if (state.radarActive) {
        const sweep = document.getElementById('radar-sweep');
        if (sweep) {
          sweep.style.setProperty('--radar-x', `${e.clientX}px`);
          sweep.style.setProperty('--radar-y', `${e.clientY}px`);
        }
      }

      if (state.crosshairActive) {
        updateCrosshairCoords(e.clientX, e.clientY);
      }

      if (e.pointerType === 'mouse' && state.lastMoveTime > 0) {
        const dt = Math.max(8, now - state.lastMoveTime);
        const dist = Math.hypot(e.clientX - state.lastMoveX, e.clientY - state.lastMoveY);
        const speed = (dist / dt) * 1000;
        if (state.contrailActive && speed > 280 && now - state.lastDotTime > 24) {
          state.lastDotTime = now;
          spawnContrailDot(state, e.clientX, e.clientY, speed);
        }
      }
      state.lastMoveX = e.clientX;
      state.lastMoveY = e.clientY;
      state.lastMoveTime = now;

      if (state.drag) {
        const dist = Math.hypot(e.clientX - state.drag.startX, e.clientY - state.drag.startY);
        if (state.drag.active || dist > 6) {
          if (!state.drag.active) {
            state.drag.active = true;
            document.documentElement.classList.add('vector-measuring');
          }
          updateVectorRuler(state.drag.startX, state.drag.startY, e.clientX, e.clientY);
        }
      }
    },
    { passive: true }
  );

  document.addEventListener(
    'pointerdown',
    (e) => {
      markActivity();
      const target = e.target as HTMLElement | null;
      const customClickTarget = Boolean(
        target?.closest(
          '.copy-btn, .code-copy-btn, .flow-diagram [data-flow-detail], .katex-display, .prose h2[id], .prose h3[id]'
        )
      );
      const interactive = Boolean(
        target?.closest('a, button, summary, input, textarea, select, canvas')
      );

      if (
        e.pointerType === 'mouse' &&
        e.button === 0 &&
        !e.shiftKey &&
        isVectorEligible(target)
      ) {
        state.drag = { startX: e.clientX, startY: e.clientY, active: false };
      }

      if (e.shiftKey && !interactive) {
        runHexEffect('shockwave', e.clientX, e.clientY);
        playAudioTone('shockwave');
        return;
      }

      const now = performance.now();
      const dist = Math.hypot(e.clientX - lastClickX, e.clientY - lastClickY);
      if (!interactive && now - lastClickTime < 420 && dist < 32) {
        clickStreak++;
      } else {
        clickStreak = interactive ? 0 : 1;
      }
      lastClickTime = now;
      lastClickX = e.clientX;
      lastClickY = e.clientY;

      if (clickStreak >= 3) {
        clickStreak = 0;
        runHexEffect('shockwave', e.clientX, e.clientY);
        playAudioTone('shockwave');
        return;
      }

      if (!customClickTarget) {
        runHexEffect('pulse', e.clientX, e.clientY);
        playAudioTone('pulse');
      }
    },
    { passive: true }
  );

  document.addEventListener('click', (e) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    const copyBtn = target.closest<HTMLElement>('.copy-btn, .code-copy-btn');
    if (copyBtn) {
      const r = copyBtn.getBoundingClientRect();
      runHexEffect('pulse', r.left + r.width / 2, r.top + r.height / 2);
      playAudioTone('copy');
      return;
    }

    const hasSelection = Boolean(window.getSelection()?.toString().trim());
    if (hasSelection) return;

    const mathBlock = target.closest<HTMLElement>('.katex-display');
    if (mathBlock) {
      const tex = mathBlock
        .querySelector('annotation[encoding="application/x-tex"]')
        ?.textContent?.trim();
      if (tex && navigator.clipboard) {
        void navigator.clipboard
          .writeText(tex)
          .then(() => {
            mathBlock.classList.add('tex-copied');
            window.setTimeout(() => mathBlock.classList.remove('tex-copied'), 700);
            runHexEffect('pulse', e.clientX, e.clientY);
            playAudioTone('copy');
            flashToast('COPIED // TEX');
          })
          .catch(() => {});
      }
      return;
    }

    const heading = target.closest<HTMLElement>('.prose h2[id], .prose h3[id]');
    if (heading && !target.closest('a')) {
      const slug = heading.id;
      const url = new URL(`#${slug}`, window.location.href).toString();
      history.replaceState(null, '', `#${slug}`);
      if (navigator.clipboard) {
        void navigator.clipboard.writeText(url).catch(() => {});
      }
      heading.classList.add('anchor-copied');
      window.setTimeout(() => heading.classList.remove('anchor-copied'), 700);
      const r = heading.getBoundingClientRect();
      runHexEffect('pulse', r.left + 8, r.top + r.height / 2);
      playAudioTone('copy');
      flashToast(`LINK // #${slug}`);
      return;
    }

    const codeLine = target.closest<HTMLElement>('.prose pre code .line');
    if (codeLine) {
      if (e.shiftKey) {
        codeLine
          .closest('code')
          ?.querySelectorAll('.line-pinned')
          .forEach((n) => n.classList.remove('line-pinned'));
      } else {
        codeLine.classList.toggle('line-pinned');
      }
    }
  });

  window.addEventListener('pointerup', () => clearVectorRuler(state), { passive: true });
  window.addEventListener('pointercancel', () => clearVectorRuler(state), { passive: true });
  window.addEventListener('blur', () => clearVectorRuler(state));

  window.addEventListener('yash:hexpulse', (e) => {
    const d = (e as CustomEvent<{ x?: number; y?: number; sound?: boolean }>).detail;
    if (d?.x != null && d?.y != null) {
      runHexEffect('pulse', d.x, d.y);
      if (d.sound) playAudioTone('ping', 2);
    }
  });

  window.addEventListener('yash:milestone', (e) => {
    const detail = (e as CustomEvent<{ percent?: number }>).detail;
    const step = detail?.percent ? Math.round(detail.percent / 25) : 1;
    playAudioTone('milestone', step);
  });

  window.addEventListener(
    'scroll',
    () => {
      markActivity();
      state.rectsDirty = true;
    },
    { passive: true }
  );

  window.addEventListener('wheel', markActivity, { passive: true });

  document.addEventListener(
    'touchstart',
    (e) => {
      markActivity();
      if (e.touches.length === 2) {
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        const el0 = t0.target as HTMLElement | null;
        const el1 = t1.target as HTMLElement | null;
        twoFingerEligible = isVectorEligible(el0) && isVectorEligible(el1);
        twoFingerStart = performance.now();
        twoFingerOriginX = (t0.clientX + t1.clientX) * 0.5;
        twoFingerOriginY = (t0.clientY + t1.clientY) * 0.5;
      } else {
        twoFingerEligible = false;
      }
    },
    { passive: true }
  );

  document.addEventListener(
    'touchend',
    (e) => {
      if (!twoFingerEligible || e.touches.length > 0 || e.changedTouches.length === 0) return;
      const now = performance.now();
      const c = e.changedTouches[0];
      const moved = Math.hypot(c.clientX - twoFingerOriginX, c.clientY - twoFingerOriginY);
      if (now - twoFingerStart < 280 && moved < 90) {
        if (now - lastTwoFingerTap < 460) {
          lastTwoFingerTap = 0;
          triggerFullTelemetryWave('SIGNAL // TOUCH WAVE');
        } else {
          lastTwoFingerTap = now;
        }
      }
      twoFingerEligible = false;
    },
    { passive: true }
  );

  if (
    'DeviceMotionEvent' in window &&
    window.matchMedia('(pointer: coarse)').matches
  ) {
    window.addEventListener(
      'devicemotion',
      (e) => {
        const acc = e.accelerationIncludingGravity;
        if (!acc || acc.x == null || acc.y == null || acc.z == null) return;
        if (!prevAcc.ready) {
          prevAcc = { x: acc.x, y: acc.y, z: acc.z, ready: true };
          return;
        }
        const delta =
          Math.abs(acc.x - prevAcc.x) +
          Math.abs(acc.y - prevAcc.y) +
          Math.abs(acc.z - prevAcc.z);
        prevAcc = { x: acc.x, y: acc.y, z: acc.z, ready: true };
        const now = performance.now();
        if (delta > 26 && now - lastShakeWave > 2500) {
          if (now - lastShakePeak < 380) {
            lastShakeWave = now;
            lastShakePeak = 0;
            triggerFullTelemetryWave('SIGNAL // SEISMIC WAVE');
          } else {
            lastShakePeak = now;
          }
        }
      },
      { passive: true }
    );
  }

  window.addEventListener(
    'resize',
    () => {
      state.rectsDirty = true;
      getHexWave()?.resize();
    },
    { passive: true }
  );

  document.addEventListener('keydown', (e) => {
    markActivity();
    if (isEditableTarget(e.target)) return;

    if (e.key === 'Escape') {
      if (state.radarActive) setRadarMode(false, false);
      if (state.crosshairActive) setCrosshairMode(false, false);
      if (state.contrailActive) setContrailMode(false, false);
      clearVectorRuler(state);
      flashToast('TELEMETRY // CLEAR');
      return;
    }

    if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      const lower = e.key.toLowerCase();

      if (lower === 'r' && !e.repeat) {
        setRadarMode(!state.radarActive);
      } else if (lower === 'c' && !e.repeat) {
        setCrosshairMode(!state.crosshairActive);
      } else if (lower === 'v' && !e.repeat) {
        setContrailMode(!state.contrailActive);
      } else if (lower === 'm' && !e.repeat) {
        state.audioArmed = !state.audioArmed;
        if (state.audioArmed) {
          ensureAudioCtx(state);
          playAudioTone('arm');
          flashToast('AUDIO // ARMED [M]');
        } else {
          playAudioTone('mute');
          flashToast('AUDIO // MUTED');
        }
      }

      const normalized = e.key.length === 1 ? lower : e.key;
      state.keyHistory.push(normalized);
      if (state.keyHistory.length > KONAMI.length) {
        state.keyHistory.shift();
      }
      if (
        state.keyHistory.length === KONAMI.length &&
        KONAMI.every((k, i) => state.keyHistory[i] === k)
      ) {
        state.keyHistory = [];
        triggerFullTelemetryWave('KONAMI // TELEMETRY WAVE');
        return;
      }

      if (e.key.length === 1 && /[a-z]/i.test(e.key)) {
        state.wordBuffer = (state.wordBuffer + lower).slice(-14);
        for (const word of KEY_WORDS) {
          if (!state.wordBuffer.endsWith(word)) continue;
          state.wordBuffer = '';
          if (word === 'sweep' || word === 'mosaic') {
            triggerFullTelemetryWave(
              word === 'mosaic' ? 'SIGNAL // MOSAIC BURST' : 'SIGNAL // FULL SWEEP'
            );
          } else if (word === 'stealth') {
            triggerStealthMode(state);
          } else if (word === 'lock') {
            triggerLockSequence(state);
          } else if (word === 'orbit') {
            triggerOrbitMode(state);
          }
          break;
        }
      }
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (state.tabLostTimer) window.clearTimeout(state.tabLostTimer);
      state.tabLostTimer = window.setTimeout(() => {
        if (document.hidden && document.title !== TAB_LOST_TITLE) {
          state.savedTitle = document.title;
          document.title = TAB_LOST_TITLE;
        }
        state.tabLostTimer = 0;
      }, 4200);
    } else {
      markActivity();
      if (state.tabLostTimer) {
        window.clearTimeout(state.tabLostTimer);
        state.tabLostTimer = 0;
      }
      if (document.title === TAB_LOST_TITLE && state.savedTitle) {
        document.title = state.savedTitle;
        runHexEffect('idle', window.innerWidth * 0.5, window.innerHeight * 0.5);
      }
    }
  });

  window.setInterval(() => {
    if (document.hidden || prefersReducedMotion() || state.rippleRaf) return;
    if (performance.now() - state.lastActivity < 24000) return;
    const rx = window.innerWidth * (0.14 + Math.random() * 0.72);
    const ry = window.innerHeight * (0.14 + Math.random() * 0.72);
    runHexEffect('idle', rx, ry);
  }, 5500);
}

function setupFlowDiagrams() {
  const diagrams = document.querySelectorAll<HTMLElement>('.flow-diagram');
  diagrams.forEach((fig) => {
    const readout = fig.querySelector<HTMLElement>('[data-flow-readout]');
    const items = fig.querySelectorAll<HTMLElement>('[data-flow-detail]');
    if (!readout || !items.length) return;

    const activate = (el: HTMLElement) => {
      const detail = el.dataset.flowDetail;
      if (!detail) return;
      items.forEach((n) => n.classList.toggle('is-active', n === el));
      readout.textContent = detail;
    };

    items.forEach((item) => {
      item.addEventListener('mouseenter', () => activate(item), { passive: true });
      item.addEventListener('focus', () => activate(item), { passive: true });
      item.addEventListener('click', (e) => {
        activate(item);
        const r = item.getBoundingClientRect();
        runHexEffect('pulse', r.left + r.width * 0.5, r.top + r.height * 0.5);
        playAudioTone('ping', 1);
        if (item.getAttribute('href') === '#') {
          e.preventDefault();
        }
      });
    });
  });
}

export function initTelemetry() {
  bindGlobalListeners();
  const state = getState();
  state.rectsDirty = true;

  const waveCanvas = document.getElementById('hex-wave-canvas') as HTMLCanvasElement | null;
  if (waveCanvas) {
    getHexWave()?.mount(waveCanvas);
  }

  if (!document.hidden && document.title !== TAB_LOST_TITLE) {
    state.savedTitle = document.title;
  }
  if (state.radarActive || state.faviconTimer !== 0) {
    setFaviconPulse(true);
  }
  setupCardInteractions();
  setupFlowDiagrams();
  runFirstVisitBootResolve();
}
