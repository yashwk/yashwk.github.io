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
const CONTRAIL_POOL_SIZE = 18;
const ACTIVE_FAVICON_DATA =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' fill='none'%3E%3Crect x='4' y='4' width='92' height='92' rx='22' fill='%23101215' stroke='%235aa1f2' stroke-width='3'/%3E%3Ccircle cx='50' cy='50' r='36' fill='%235aa1f2' fill-opacity='0.24'/%3E%3Cpolygon points='50,11 84,30.5 84,69.5 50,89 16,69.5 16,30.5' stroke='%2376b1f4' stroke-opacity='0.88' stroke-width='2.2' stroke-linejoin='round'/%3E%3Cpolygon points='17,19 35,19 50,47 40.5,53' fill='%235aa1f2' fill-opacity='0.55' stroke='%2393c5fd' stroke-width='2.4' stroke-linejoin='round'/%3E%3Cpolygon points='83,19 65,19 50,47 59.5,53' fill='%2376b1f4' stroke='%23ffffff' stroke-width='2.4' stroke-linejoin='round'/%3E%3Cpolygon points='40.5,53 50,47 50,84 40.5,77' fill='%233b82f6' fill-opacity='0.7' stroke='%2393c5fd' stroke-width='2.4' stroke-linejoin='round'/%3E%3Cpolygon points='59.5,53 50,47 50,84 59.5,77' fill='%2376b1f4' stroke='%23e0f2fe' stroke-width='2.4' stroke-linejoin='round'/%3E%3Cpolygon points='50,41 54.5,48.5 50,56 45.5,48.5' fill='%23ffffff' stroke='%2376b1f4' stroke-width='1.4'/%3E%3C/svg%3E";

type HexEffectMode = 'pulse' | 'shockwave' | 'wave' | 'idle' | 'charge';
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
  mode: 'box' | 'flow';
  startX: number;
  startY: number;
  x: number;
  y: number;
  pointerId: number;
  active: boolean;
  raf: number;
  capturedText: string;
  anchorStartNode?: Text;
  anchorStartOffset?: number;
  anchorEndNode?: Text;
  anchorEndOffset?: number;
  lastFocusNode?: Text;
  lastFocusOffset?: number;
  edgeDir?: -1 | 0 | 1;
  edgeSince?: number;
  scrollFrac?: number;
  lastScrollStepAt?: number;
  snapX?: boolean;
  snapY?: boolean;
  snapEdges?: { xs: number[]; ys: number[] };
}

interface HoldChargeState {
  startX: number;
  startY: number;
  x: number;
  y: number;
  pointerId: number;
  startedAt: number;
  charging: boolean;
  progress: number;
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
  dragScrollRaf: number;
  lastCaptureRanges: Range[];
  holdTimer: number;
  holdRaf: number;
  hold: HoldChargeState | null;
  selectFadeTimer: number;
  suppressClickUntil: number;
  lastScrollY: number;
  pageLoadedAt: number;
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
      dragScrollRaf: 0,
      lastCaptureRanges: [],
      holdTimer: 0,
      holdRaf: 0,
      hold: null,
      selectFadeTimer: 0,
      suppressClickUntil: 0,
      lastScrollY: window.scrollY,
      pageLoadedAt: performance.now(),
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
  y = window.innerHeight * 0.5,
  power?: number
) {
  if (prefersReducedMotion()) return;
  const wave = getHexWave();
  if (wave && document.documentElement.classList.contains('wave-ready')) {
    wave.impulse(x, y, mode, power);
    return;
  }

  const el = document.getElementById('hex-ripple');
  if (!el) return;
  const state = getState();
  if (state.rippleRaf) cancelAnimationFrame(state.rippleRaf);

  el.setAttribute('data-mode', mode === 'charge' ? 'shockwave' : mode);
  el.style.setProperty('--rx', `${x}px`);
  el.style.setProperty('--ry', `${y}px`);

  const start = performance.now();
  const duration =
    mode === 'pulse'
      ? 360
      : mode === 'shockwave' || mode === 'charge'
        ? 760
        : mode === 'idle'
          ? 920
          : 1100;
  const maxRadius =
    mode === 'shockwave' || mode === 'charge'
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

function toggleAudioMode(state: TelemetryState) {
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

function openPaletteLazy(tab: 'search' | 'keymap', state: TelemetryState) {
  void import('./palette').then(({ openTelemetryPalette }) => {
    openTelemetryPalette(tab, {
      getModeStates: () => ({
        radar: state.radarActive,
        crosshair: state.crosshairActive,
        contrail: state.contrailActive,
        audio: state.audioArmed,
      }),
      runAction: (id: string) => {
        if (id === 'radar') setRadarMode(!state.radarActive);
        else if (id === 'crosshair') setCrosshairMode(!state.crosshairActive);
        else if (id === 'contrail') setContrailMode(!state.contrailActive);
        else if (id === 'audio') toggleAudioMode(state);
        else if (id === 'wave') triggerFullTelemetryWave('SIGNAL // FULL SWEEP');
        else if (id === 'orbit') triggerOrbitMode(state);
      },
    });
  });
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

function describeCaliperElement(el: Element): string {
  const tag = el.tagName.toLowerCase();
  if (el.id) return `${tag}#${el.id}`;
  const cls = Array.from(el.classList).find(
    (c) => !c.startsWith('is-') && c !== 'radar-ping' && c !== 'visible'
  );
  return cls ? `${tag}.${cls}` : tag;
}

function updateCrosshairCaliper(x: number, y: number) {
  const caliper = document.getElementById('ch-caliper');
  const info = document.getElementById('ch-info');
  if (!caliper || !info) return;

  const raw = document.elementFromPoint(x, y);
  const target =
    raw?.closest(
      'a, button, article, .project-card, .post-item, .flow-diagram, .flow-node, pre, blockquote, table, tr, li, h1, h2, h3, h4, p, code, img, svg, header, section, footer'
    ) || raw;

  if (
    !target ||
    target.tagName === 'HTML' ||
    target.tagName === 'BODY' ||
    target.closest('#hex-wave-canvas, #crosshair-hud, #vector-ruler, #vector-select-layer, #contrail-layer, #radar-sweep')
  ) {
    caliper.classList.remove('active');
    info.classList.remove('active');
    return;
  }

  const r = target.getBoundingClientRect();
  if (
    r.width < 4 ||
    r.height < 4 ||
    (r.width > window.innerWidth * 0.96 && r.height > window.innerHeight * 0.85)
  ) {
    caliper.classList.remove('active');
    info.classList.remove('active');
    return;
  }

  caliper.style.transform = `translate3d(${r.left.toFixed(1)}px, ${r.top.toFixed(1)}px, 0)`;
  caliper.style.width = `${r.width.toFixed(1)}px`;
  caliper.style.height = `${r.height.toFixed(1)}px`;
  caliper.classList.add('active');

  info.textContent = `${describeCaliperElement(target)} · ${Math.round(r.width)}×${Math.round(r.height)}`;
  const infoX = Math.min(window.innerWidth - 220, Math.max(6, r.left));
  const infoY = r.top >= 26 ? r.top - 22 : Math.min(window.innerHeight - 24, r.bottom + 4);
  info.style.transform = `translate3d(${infoX.toFixed(1)}px, ${infoY.toFixed(1)}px, 0)`;
  info.classList.add('active');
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
  updateCrosshairCaliper(x, y);
}

function setCrosshairMode(enabled: boolean, announce = true) {
  const state = getState();
  state.crosshairActive = enabled;
  document.documentElement.classList.toggle('crosshair-mode', enabled);
  if (enabled) {
    updateCrosshairCoords(state.radarX, state.radarY);
    if (announce) flashToast('CROSSHAIR // CALIPER [C]');
  } else {
    document.getElementById('ch-caliper')?.classList.remove('active');
    document.getElementById('ch-info')?.classList.remove('active');
    if (announce) flashToast('CROSSHAIR // OFF');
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

const HIGHLIGHT_NAME = 'vector-capture';
const CAPTURE_SKIP_SELECTOR =
  'script, style, noscript, svg, canvas, button, summary, input, textarea, select, [aria-hidden="true"], .sr-only, .katex-mathml, .code-copy-btn, .copy-btn, .flow-expand-btn';
const CAPTURE_BLOCK_SELECTOR =
  'h1, h2, h3, h4, h5, h6, p, li, blockquote, pre, tr, .project-card, .post-item, .flow-node, .flow-header, .flow-readout, .article-nav-card, .contact-row, .lost-suggestion-card, .lost-route-chip';

interface BoxBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

function rectsOverlap(r: DOMRect, b: BoxBounds): boolean {
  return r.width > 0 && r.height > 0 && r.right >= b.left && r.left <= b.right && r.bottom >= b.top && r.top <= b.bottom;
}

function mergeLineRects(raw: DOMRect[]): Array<{ left: number; top: number; width: number; height: number }> {
  const sorted = [...raw].sort((a, b) => a.top - b.top || a.left - b.left);
  const out: Array<{ left: number; top: number; right: number; bottom: number }> = [];
  for (const r of sorted) {
    const prev = out[out.length - 1];
    if (
      prev &&
      Math.abs(r.top - prev.top) <= Math.max(4, prev.bottom - prev.top) * 0.5 &&
      r.left <= prev.right + 4
    ) {
      prev.right = Math.max(prev.right, r.right);
      prev.top = Math.min(prev.top, r.top);
      prev.bottom = Math.max(prev.bottom, r.bottom);
    } else {
      out.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
    }
  }
  return out.map((m) => ({
    left: m.left,
    top: m.top,
    width: Math.max(1, m.right - m.left),
    height: Math.max(1, m.bottom - m.top),
  }));
}

function getCaptureRoot(): HTMLElement | null {
  return document.documentElement.classList.contains('lightbox-open')
    ? document.getElementById('media-lightbox-stage')
    : document.querySelector('main') || document.body;
}

function caretAtPoint(
  x: number,
  y: number,
  root: HTMLElement,
  requireProximity: boolean,
  padX = 18,
  padY = 14
): { node: Text; offset: number } | null {
  let rawNode: Node | null = null;
  let rawOffset = 0;
  const doc = document as Document & {
    caretPositionFromPoint?: (cx: number, cy: number) => { offsetNode: Node; offset: number } | null;
  };
  if (typeof doc.caretPositionFromPoint === 'function') {
    const pos = doc.caretPositionFromPoint(x, y);
    if (pos) {
      rawNode = pos.offsetNode;
      rawOffset = pos.offset;
    }
  } else {
    const legacyFn = Reflect.get(document, 'caretRangeFromPoint') as
      | ((cx: number, cy: number) => Range | null)
      | undefined;
    if (typeof legacyFn === 'function') {
      const rng = legacyFn.call(document, x, y);
      if (rng) {
        rawNode = rng.startContainer;
        rawOffset = rng.startOffset;
      }
    }
  }

  if (!rawNode) return null;
  let textNode: Text | null = null;
  let offset = rawOffset;

  if (rawNode.nodeType === Node.TEXT_NODE) {
    textNode = rawNode as Text;
  } else if (rawNode.nodeType === Node.ELEMENT_NODE) {
    const rawEl = rawNode as Element;
    if (
      !requireProximity &&
      /^(HTML|BODY|MAIN|ARTICLE|SECTION|DIV|UL|OL|HEADER|FOOTER|FIGURE)$/.test(rawEl.tagName)
    ) {
      return null;
    }
    const candidate = rawNode.childNodes[Math.min(rawOffset, Math.max(0, rawNode.childNodes.length - 1))];
    if (candidate?.nodeType === Node.TEXT_NODE) {
      textNode = candidate as Text;
      offset = rawOffset >= rawNode.childNodes.length ? textNode.length : 0;
    } else if (/^(P|SPAN|CODE|STRONG|EM|A|LI|H1|H2|H3|H4|BLOCKQUOTE|PRE|TD|TH)$/.test(rawEl.tagName)) {
      const w = document.createTreeWalker(rawNode, NodeFilter.SHOW_TEXT);
      textNode = w.nextNode() as Text | null;
      offset = 0;
    }
  }

  if (!textNode || !textNode.nodeValue?.trim()) return null;
  if (!root.contains(textNode) || textNode.parentElement?.closest(CAPTURE_SKIP_SELECTOR)) {
    return null;
  }

  if (requireProximity) {
    const probe = document.createRange();
    probe.selectNodeContents(textNode);
    const rects = probe.getClientRects();
    let near = false;
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      if (x >= r.left - padX && x <= r.right + padX && y >= r.top - padY && y <= r.bottom + padY) {
        near = true;
        break;
      }
    }
    if (!near) return null;
  }

  return { node: textNode, offset: Math.max(0, Math.min(textNode.length, offset)) };
}

function expandWordBounds(node: Text, offset: number): [number, number] {
  const val = node.nodeValue || '';
  if (!val.length) return [0, 0];
  const isWordChar = (ch: string) => /[\p{L}\p{N}_$-]/u.test(ch);
  let idx = Math.min(offset, val.length - 1);
  if (!isWordChar(val[idx]) && idx > 0 && isWordChar(val[idx - 1])) {
    idx--;
  }
  if (!isWordChar(val[idx])) {
    return [offset, offset];
  }
  let start = idx;
  let end = idx + 1;
  while (start > 0 && isWordChar(val[start - 1])) start--;
  while (end < val.length && isWordChar(val[end])) end++;
  return [start, end];
}

function formatCapturedParts(
  parts: Array<{ block: Element | null; pre: boolean; top: number; text: string }>
): string {
  let joined = '';
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (i > 0) {
      const prev = parts[i - 1];
      if (p.block !== prev.block) {
        joined += '\n';
      } else if (Math.abs(p.top - prev.top) > 5) {
        joined += p.pre ? '\n' : ' ';
      } else if (!joined.endsWith(' ') && !p.text.startsWith(' ')) {
        joined += ' ';
      }
    }
    joined += p.text;
  }
  return joined.trim();
}

function collectFlowSelection(drag: DragMeasure) {
  const root = getCaptureRoot();
  if (
    !root ||
    !drag.anchorStartNode ||
    !drag.anchorEndNode ||
    drag.anchorStartOffset === undefined ||
    drag.anchorEndOffset === undefined
  ) {
    return { ranges: [] as Range[], rects: [] as DOMRect[], text: '', charCount: 0 };
  }

  let startNode = drag.anchorStartNode;
  let startOff = drag.anchorStartOffset;
  let endNode = drag.anchorEndNode;
  let endOff = drag.anchorEndOffset;

  const dist = Math.hypot(drag.x - drag.startX, drag.y - drag.startY);
  if (dist > 4) {
    let focus = caretAtPoint(drag.x, drag.y, root, false);
    if (!focus) {
      const rr = root.getBoundingClientRect();
      if (rr.width > 48) {
        const clampedX = Math.max(rr.left + 24, Math.min(rr.right - 24, drag.x));
        if (Math.abs(clampedX - drag.x) > 4) {
          focus = caretAtPoint(clampedX, drag.y, root, false);
        }
      }
    }
    if (!focus && drag.lastFocusNode?.isConnected && root.contains(drag.lastFocusNode)) {
      focus = { node: drag.lastFocusNode, offset: drag.lastFocusOffset ?? 0 };
    }
    if (focus) {
      drag.lastFocusNode = focus.node;
      drag.lastFocusOffset = focus.offset;
      const anchorStartR = document.createRange();
      anchorStartR.setStart(startNode, startOff);
      anchorStartR.collapse(true);
      const anchorEndR = document.createRange();
      anchorEndR.setStart(endNode, endOff);
      anchorEndR.collapse(true);
      const focusR = document.createRange();
      focusR.setStart(focus.node, focus.offset);
      focusR.collapse(true);

      if (focusR.compareBoundaryPoints(Range.START_TO_START, anchorStartR) < 0) {
        startNode = focus.node;
        startOff = focus.offset;
      } else if (focusR.compareBoundaryPoints(Range.START_TO_START, anchorEndR) > 0) {
        endNode = focus.node;
        endOff = focus.offset;
      }
    }
  }

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as Element;
        if (el.matches(CAPTURE_SKIP_SELECTOR) || getComputedStyle(el).display === 'none') {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_SKIP;
      }
      const txt = node.nodeValue;
      if (!txt || !txt.length) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  const ranges: Range[] = [];
  const allRects: DOMRect[] = [];
  const parts: Array<{ block: Element | null; pre: boolean; top: number; text: string }> = [];

  let inside = false;
  let cur = walker.nextNode() as Text | null;
  while (cur) {
    if (cur === startNode) inside = true;
    if (inside) {
      const s = cur === startNode ? startOff : 0;
      const e = cur === endNode ? endOff : cur.length;
      if (e > s) {
        const parentEl = cur.parentElement;
        const inPre = Boolean(parentEl?.closest('pre'));
        const block = parentEl?.closest(CAPTURE_BLOCK_SELECTOR) || parentEl;
        let slice = (cur.nodeValue || '').slice(s, e);
        if (!inPre) slice = slice.replace(/\s+/g, ' ');
        if (slice.trim().length > 0) {
          const rng = document.createRange();
          rng.setStart(cur, s);
          rng.setEnd(cur, e);
          ranges.push(rng);
          const rects = rng.getClientRects();
          let firstTop = 0;
          for (let j = 0; j < rects.length; j++) {
            if (rects[j].width > 0 && rects[j].height > 0) {
              if (!allRects.length || firstTop === 0) firstTop = rects[j].top;
              allRects.push(rects[j]);
            }
          }
          parts.push({ block, pre: inPre, top: firstTop, text: inPre ? slice : slice.trim() });
        }
      }
      if (cur === endNode) break;
    }
    cur = walker.nextNode() as Text | null;
  }

  const finalText = formatCapturedParts(parts);
  return { ranges, rects: allRects, text: finalText, charCount: finalText.length };
}

function collectVectorSelection(x0: number, y0: number, x1: number, y1: number) {
  const box: BoxBounds = {
    left: Math.min(x0, x1) - 1,
    right: Math.max(x0, x1) + 1,
    top: Math.min(y0, y1) - 1,
    bottom: Math.max(y0, y1) + 1,
  };
  const root = getCaptureRoot();

  if (!root || (Math.abs(x1 - x0) < 4 && Math.abs(y1 - y0) < 4)) {
    return { ranges: [] as Range[], rects: [] as DOMRect[], text: '', charCount: 0 };
  }

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as Element;
        if (el.matches(CAPTURE_SKIP_SELECTOR)) return NodeFilter.FILTER_REJECT;
        const r = el.getBoundingClientRect();
        if (r.width > 0 || r.height > 0) {
          if (!rectsOverlap(r, box)) return NodeFilter.FILTER_REJECT;
        } else if (getComputedStyle(el).display === 'none') {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_SKIP;
      }
      const txt = node.nodeValue;
      if (!txt || !txt.trim()) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  const probe = document.createRange();
  const ranges: Range[] = [];
  const allRects: DOMRect[] = [];
  const parts: Array<{ block: Element | null; pre: boolean; top: number; text: string }> = [];

  let current = walker.nextNode() as Text | null;
  while (current) {
    probe.selectNodeContents(current);
    const nodeRects = probe.getClientRects();
    let hitsNode = false;
    for (let i = 0; i < nodeRects.length; i++) {
      if (rectsOverlap(nodeRects[i], box)) {
        hitsNode = true;
        break;
      }
    }

    if (hitsNode) {
      const parentEl = current.parentElement;
      const inPre = Boolean(parentEl?.closest('pre'));
      const block = parentEl?.closest(CAPTURE_BLOCK_SELECTOR) || parentEl;
      const value = current.nodeValue || '';

      let runStart = -1;
      let runEnd = -1;
      let runTop = 0;

      const flushRun = () => {
        if (runStart === -1 || runEnd <= runStart) return;
        let slice = value.slice(runStart, runEnd);
        if (!inPre) {
          const trimL = slice.length - slice.trimStart().length;
          const trimR = slice.length - slice.trimEnd().length;
          runStart += trimL;
          runEnd -= trimR;
          slice = slice.trim();
        }
        if (slice.length > 0 && runEnd > runStart) {
          const rng = document.createRange();
          rng.setStart(current!, runStart);
          rng.setEnd(current!, runEnd);
          ranges.push(rng);
          const rects = rng.getClientRects();
          for (let j = 0; j < rects.length; j++) {
            if (rects[j].width > 0 && rects[j].height > 0) allRects.push(rects[j]);
          }
          parts.push({ block, pre: inPre, top: runTop, text: slice });
        }
        runStart = -1;
        runEnd = -1;
      };

      for (let i = 0; i < value.length; i++) {
        const ch = value[i];
        if (!inPre && (ch === '\n' || ch === '\r')) {
          flushRun();
          continue;
        }
        probe.setStart(current, i);
        probe.setEnd(current, i + 1);
        const cr = probe.getBoundingClientRect();
        if (rectsOverlap(cr, box)) {
          if (
            runStart !== -1 &&
            i === runEnd &&
            Math.abs(cr.top - runTop) <= Math.max(6, cr.height * 0.6)
          ) {
            runEnd = i + 1;
          } else {
            flushRun();
            runStart = i;
            runEnd = i + 1;
            runTop = cr.top;
          }
        } else {
          flushRun();
        }
      }
      flushRun();
    }

    current = walker.nextNode() as Text | null;
  }

  const finalText = formatCapturedParts(parts);
  return { ranges, rects: allRects, text: finalText, charCount: finalText.length };
}

function clearLiveHighlightOverlay(clearFadeDom = true, state?: TelemetryState) {
  if (typeof CSS !== 'undefined' && 'highlights' in CSS) {
    (CSS as unknown as { highlights: { delete: (k: string) => void } }).highlights.delete(
      HIGHLIGHT_NAME
    );
  }
  if (state) state.lastCaptureRanges = [];
  if (clearFadeDom) {
    const layer = document.getElementById('vector-select-layer');
    if (layer) layer.innerHTML = '';
  }
}

function appendRectLayer(layer: HTMLElement, rects: DOMRect[], className: string) {
  const merged = mergeLineRects(rects);
  const frag = document.createDocumentFragment();
  const vh = window.innerHeight;
  for (const r of merged) {
    if (r.top + r.height < -4 || r.top > vh + 4) continue;
    const div = document.createElement('div');
    div.className = className;
    div.style.left = `${r.left.toFixed(1)}px`;
    div.style.top = `${r.top.toFixed(1)}px`;
    div.style.width = `${r.width.toFixed(1)}px`;
    div.style.height = `${r.height.toFixed(1)}px`;
    frag.appendChild(div);
  }
  layer.appendChild(frag);
}

function renderSelectionOverlay(
  ranges: Range[],
  rects: DOMRect[],
  state: TelemetryState
) {
  if (state.selectFadeTimer) {
    window.clearTimeout(state.selectFadeTimer);
    state.selectFadeTimer = 0;
  }
  state.lastCaptureRanges = ranges;

  let hasCssHighlight = false;
  const HighlightCtor = (globalThis as unknown as { Highlight?: new (...r: Range[]) => unknown })
    .Highlight;
  if (typeof CSS !== 'undefined' && 'highlights' in CSS && HighlightCtor) {
    const hlApi = (
      CSS as unknown as { highlights: { set: (k: string, h: unknown) => void; delete: (k: string) => void } }
    ).highlights;
    if (ranges.length > 0) {
      hlApi.set(HIGHLIGHT_NAME, new HighlightCtor(...ranges));
    } else {
      hlApi.delete(HIGHLIGHT_NAME);
    }
    hasCssHighlight = true;
  }

  const layer = document.getElementById('vector-select-layer');
  if (!layer) return;
  layer.innerHTML = '';
  if (hasCssHighlight || !rects.length) return;

  appendRectLayer(layer, rects, 'vs-rect vs-fallback');
}

function fadeSelectionOverlay(state: TelemetryState) {
  const ranges = state.lastCaptureRanges;
  state.lastCaptureRanges = [];

  if (typeof CSS !== 'undefined' && 'highlights' in CSS) {
    (CSS as unknown as { highlights: { delete: (k: string) => void } }).highlights.delete(
      HIGHLIGHT_NAME
    );
  }

  const layer = document.getElementById('vector-select-layer');
  if (!layer) return;
  if (!layer.children.length && ranges.length > 0) {
    const finalRects: DOMRect[] = [];
    for (const rng of ranges) {
      const cr = rng.getClientRects();
      for (let i = 0; i < cr.length; i++) {
        if (cr[i].width > 0 && cr[i].height > 0) finalRects.push(cr[i]);
      }
    }
    appendRectLayer(layer, finalRects, 'vs-rect');
  }

  const nodes = layer.querySelectorAll('.vs-rect');
  if (!nodes.length) return;
  void layer.offsetWidth;
  nodes.forEach((n) => n.classList.add('is-fading'));
  if (state.selectFadeTimer) window.clearTimeout(state.selectFadeTimer);
  state.selectFadeTimer = window.setTimeout(() => {
    layer.innerHTML = '';
    state.selectFadeTimer = 0;
  }, 380);
}

const SNAP_TARGET_SELECTOR =
  '.project-card, .post-item, .flow-diagram, .flow-node, .prose pre, .prose h1, .prose h2, .prose h3, .prose p, blockquote, .article-nav-card, main > header, main > section, footer';

function collectSnapEdges(): { xs: number[]; ys: number[] } {
  const xs = new Set<number>();
  const ys = new Set<number>();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  document.querySelectorAll<HTMLElement>(SNAP_TARGET_SELECTOR).forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0 || r.bottom < -120 || r.top > vh + 120) return;
    if (r.left >= 0 && r.left <= vw) xs.add(Math.round(r.left));
    if (r.right >= 0 && r.right <= vw) xs.add(Math.round(r.right));
    ys.add(Math.round(r.top));
    ys.add(Math.round(r.bottom));
  });
  return { xs: Array.from(xs), ys: Array.from(ys) };
}

function snapCoordToEdge(val: number, edges: number[], tolerance = 12): { value: number; snapped: boolean } {
  let best = val;
  let minDiff = tolerance + 1;
  for (const edge of edges) {
    const diff = Math.abs(edge - val);
    if (diff < minDiff) {
      minDiff = diff;
      best = edge;
    }
  }
  return { value: best, snapped: minDiff <= tolerance };
}

function updateVectorRuler(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  charCount = 0,
  mode: 'box' | 'flow' = 'box',
  snapX = false,
  snapY = false
) {
  const svg = document.getElementById('vector-ruler');
  const box = document.getElementById('vr-box');
  const brackets = document.getElementById('vr-brackets');
  const line = document.getElementById('vr-line');
  const origin = document.getElementById('vr-origin');
  const tip = document.getElementById('vr-tip');
  const snapXLine = document.getElementById('vr-snap-x');
  const snapYLine = document.getElementById('vr-snap-y');
  const readout = document.getElementById('vector-readout');
  if (!svg || !line || !origin || !tip || !readout) return;

  svg.classList.toggle('flow-select', mode === 'flow');
  const snapped = snapX || snapY;
  svg.classList.toggle('is-snapped', snapped);
  svg.classList.toggle('has-snap-x', snapX);
  svg.classList.toggle('has-snap-y', snapY);
  readout.classList.toggle('is-snapped', snapped);

  if (snapXLine) {
    snapXLine.setAttribute('x1', String(x1));
    snapXLine.setAttribute('x2', String(x1));
    snapXLine.setAttribute('y1', '0');
    snapXLine.setAttribute('y2', String(window.innerHeight));
  }
  if (snapYLine) {
    snapYLine.setAttribute('x1', '0');
    snapYLine.setAttribute('x2', String(window.innerWidth));
    snapYLine.setAttribute('y1', String(y1));
    snapYLine.setAttribute('y2', String(y1));
  }

  const minX = Math.min(x0, x1);
  const minY = Math.min(y0, y1);
  const w = Math.abs(x1 - x0);
  const h = Math.abs(y1 - y0);

  if (mode === 'box') {
    if (box) {
      box.setAttribute('x', String(minX));
      box.setAttribute('y', String(minY));
      box.setAttribute('width', String(w));
      box.setAttribute('height', String(h));
    }
    if (brackets) {
      const b = Math.min(8, Math.max(3, Math.min(w, h) * 0.3));
      if (w >= 8 && h >= 8) {
        const maxX = minX + w;
        const maxY = minY + h;
        brackets.setAttribute(
          'd',
          `M${minX},${minY + b} V${minY} H${minX + b} M${maxX - b},${minY} H${maxX} V${minY + b} M${minX},${maxY - b} V${maxY} H${minX + b} M${maxX - b},${maxY} H${maxX} V${maxY - b}`
        );
      } else {
        brackets.setAttribute('d', '');
      }
    }
  }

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
  const degStr = String(deg).padStart(3, '0');
  svg.classList.toggle('has-text', charCount > 0);
  if (snapped && charCount === 0) {
    readout.textContent = `[SNAP] ${Math.round(w)}×${Math.round(h)} // ${dist}px · ${degStr}°`;
  } else {
    readout.textContent =
      charCount > 0 ? `${charCount}ch // ${dist}px · ${degStr}°` : `${dist}px // ${degStr}°`;
  }

  const left = Math.min(window.innerWidth - 220, Math.max(10, x1 + 12));
  let rawTop = y1 >= y0 ? y1 + 12 : y1 - 34;
  if (rawTop > window.innerHeight - 34) {
    rawTop = y1 - 34;
  }
  const top = Math.min(window.innerHeight - 34, Math.max(10, rawTop));
  readout.style.transform = `translate3d(${left}px, ${top}px, 0)`;

  svg.classList.add('visible');
  readout.classList.add('visible');
}

function syncDragVectorCapture(state: TelemetryState, drag: DragMeasure) {
  const { ranges, rects, text, charCount } =
    drag.mode === 'flow'
      ? collectFlowSelection(drag)
      : collectVectorSelection(drag.startX, drag.startY, drag.x, drag.y);
  drag.capturedText = text;
  renderSelectionOverlay(ranges, rects, state);
  updateVectorRuler(
    drag.startX,
    drag.startY,
    drag.x,
    drag.y,
    charCount,
    drag.mode,
    Boolean(drag.snapX),
    Boolean(drag.snapY)
  );
}

const EDGE_TOP_ZONE = 92;
const EDGE_BOTTOM_ZONE = 112;

function getEdgeZoneInfo(y: number): { dir: -1 | 0 | 1; depth: number } {
  if (document.documentElement.classList.contains('lightbox-open')) return { dir: 0, depth: 0 };
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  if (maxScroll <= 0) return { dir: 0, depth: 0 };

  if (y > window.innerHeight - EDGE_BOTTOM_ZONE && window.scrollY < maxScroll - 1) {
    const raw = (y - (window.innerHeight - EDGE_BOTTOM_ZONE)) / EDGE_BOTTOM_ZONE;
    return { dir: 1, depth: Math.min(1.18, Math.max(0, raw)) };
  }
  if (y < EDGE_TOP_ZONE && window.scrollY > 1) {
    const raw = (EDGE_TOP_ZONE - y) / EDGE_TOP_ZONE;
    return { dir: -1, depth: Math.min(1.18, Math.max(0, raw)) };
  }
  return { dir: 0, depth: 0 };
}

function ensureDragEdgeScroll(state: TelemetryState) {
  if (state.dragScrollRaf) return;
  const step = (now: number) => {
    const drag = state.drag;
    if (!drag || !drag.active) {
      state.dragScrollRaf = 0;
      return;
    }
    const { dir, depth } = getEdgeZoneInfo(drag.y);
    if (dir === 0) {
      drag.edgeDir = 0;
      drag.edgeSince = 0;
      drag.scrollFrac = 0;
      drag.lastScrollStepAt = 0;
      state.dragScrollRaf = 0;
      return;
    }

    if (drag.edgeDir !== dir || !drag.edgeSince) {
      drag.edgeDir = dir;
      drag.edgeSince = now;
      drag.scrollFrac = 0;
      drag.lastScrollStepAt = now;
    }

    const dt = Math.min(0.036, Math.max(0.004, (now - (drag.lastScrollStepAt || now)) / 1000));
    drag.lastScrollStepAt = now;

    const dwell = Math.min(1, (now - drag.edgeSince) / 680);
    const dwellEase = dwell * dwell * (3 - 2 * dwell);
    const basePxPerSec = 240 + Math.pow(depth, 1.65) * 980;
    const accelMultiplier = 1 + dwellEase * 1.85;
    drag.scrollFrac = (drag.scrollFrac || 0) + dir * basePxPerSec * accelMultiplier * dt;

    const stepPx = Math.trunc(drag.scrollFrac);
    if (stepPx !== 0) {
      drag.scrollFrac -= stepPx;
      const before = window.scrollY;
      window.scrollBy({ top: stepPx, behavior: 'instant' });
      const actualDy = window.scrollY - before;
      if (actualDy !== 0) {
        drag.startY -= actualDy;
        if (drag.snapEdges) drag.snapEdges = collectSnapEdges();
        syncDragVectorCapture(state, drag);
      }
    }
    state.dragScrollRaf = requestAnimationFrame(step);
  };
  state.dragScrollRaf = requestAnimationFrame(step);
}

function clearVectorRuler(state: TelemetryState, fadeSelection = false) {
  if (state.drag?.raf) {
    cancelAnimationFrame(state.drag.raf);
  }
  if (state.dragScrollRaf) {
    cancelAnimationFrame(state.dragScrollRaf);
    state.dragScrollRaf = 0;
  }
  state.drag = null;
  document.documentElement.classList.remove('vector-measuring');
  const svg = document.getElementById('vector-ruler');
  svg?.classList.remove('visible', 'has-text', 'flow-select', 'is-snapped', 'has-snap-x', 'has-snap-y');
  const readout = document.getElementById('vector-readout');
  readout?.classList.remove('visible', 'is-snapped');
  if (fadeSelection) {
    fadeSelectionOverlay(state);
  } else {
    clearLiveHighlightOverlay(true, state);
  }
}

function resolveEventTarget(target: EventTarget | null): Element | null {
  if (target instanceof Element) return target;
  if (target instanceof Node) return target.parentElement;
  return null;
}

function isVectorEligible(target: Element | null): boolean {
  if (!target || document.documentElement.classList.contains('palette-open')) return false;
  if (target.closest('#media-lightbox') && !target.closest('#media-lightbox-stage')) return false;
  return !target.closest(
    '#telemetry-palette, #palette-trigger, .lost-scope, canvas, button, summary, input, textarea, select, [contenteditable="true"], .copy-btn, .code-copy-btn, .flow-expand-btn, [data-flow-detail]'
  );
}

function isHoldEligible(target: Element | null): boolean {
  if (!target) return false;
  return (
    !document.documentElement.classList.contains('lightbox-open') &&
    !document.documentElement.classList.contains('palette-open') &&
    !target.closest(
      'a, button, summary, input, textarea, select, canvas, [data-flow-detail], .copy-btn, .code-copy-btn, .flow-expand-btn, .katex-display, .prose img, #media-lightbox, #telemetry-palette, .lost-scope'
    )
  );
}

const HOLD_DELAY_MS = 300;
const HOLD_RAMP_MS = 660;

function clearHoldCharge(state: TelemetryState) {
  if (state.holdTimer) {
    window.clearTimeout(state.holdTimer);
    state.holdTimer = 0;
  }
  if (state.holdRaf) {
    cancelAnimationFrame(state.holdRaf);
    state.holdRaf = 0;
  }
  state.hold = null;
  document.documentElement.classList.remove('fabric-dragging');
  getHexWave()?.clearCharge();
}

function releaseHoldCharge(
  state: TelemetryState,
  pointerId?: number,
  releaseX?: number,
  releaseY?: number
) {
  const hold = state.hold;
  if (!hold || (pointerId !== undefined && hold.pointerId !== pointerId)) return;

  if (hold.charging) {
    const progress = Math.min(
      1,
      Math.max(hold.progress, (performance.now() - (hold.startedAt + HOLD_DELAY_MS)) / HOLD_RAMP_MS)
    );
    const fx = releaseX ?? hold.x;
    const fy = releaseY ?? hold.y;
    state.suppressClickUntil = performance.now() + 200;
    clearHoldCharge(state);
    runHexEffect('charge', fx, fy, 0.5 + progress * 1.1);
    playAudioTone(progress >= 0.45 ? 'shockwave' : 'pulse');
    return;
  }

  clearHoldCharge(state);
}

let lastLightboxTrigger: HTMLElement | null = null;

function closeMediaLightbox(restoreFocus = true) {
  const lightbox = document.getElementById('media-lightbox');
  const stage = document.getElementById('media-lightbox-stage');
  document.documentElement.classList.remove('lightbox-open');
  if (lightbox) lightbox.hidden = true;
  if (stage) stage.innerHTML = '';
  if (restoreFocus && lastLightboxTrigger?.isConnected) {
    lastLightboxTrigger.focus({ preventScroll: true });
  }
  lastLightboxTrigger = null;
}

function openMediaLightbox(sourceEl: HTMLElement, triggerEl: HTMLElement) {
  const lightbox = document.getElementById('media-lightbox');
  const stage = document.getElementById('media-lightbox-stage');
  const label = document.getElementById('media-lightbox-label');
  if (!lightbox || !stage || !label) return;

  stage.innerHTML = '';
  lastLightboxTrigger = triggerEl;

  if (sourceEl.classList.contains('flow-diagram')) {
    const clone = sourceEl.cloneNode(true) as HTMLElement;
    clone.removeAttribute('data-flow-bound');
    clone.querySelector('.flow-expand-btn')?.remove();
    const title = sourceEl.querySelector('.flow-title')?.textContent?.trim();
    label.textContent = title ? `DIAGRAM // ${title}` : 'DIAGRAM // EXPANDED';
    stage.appendChild(clone);
    setupFlowDiagrams(stage);
  } else if (sourceEl instanceof HTMLImageElement) {
    const img = document.createElement('img');
    img.src = sourceEl.currentSrc || sourceEl.src;
    img.alt = sourceEl.alt || 'Expanded image';
    img.className = 'media-lightbox-img';
    label.textContent = sourceEl.alt?.trim() || 'IMAGE // PREVIEW';
    stage.appendChild(img);
  } else {
    return;
  }

  lightbox.hidden = false;
  document.documentElement.classList.add('lightbox-open');
  const closeBtn = lightbox.querySelector<HTMLButtonElement>('.media-lightbox-close');
  closeBtn?.focus({ preventScroll: true });

  const r = triggerEl.getBoundingClientRect();
  runHexEffect('pulse', r.left + r.width * 0.5, r.top + r.height * 0.5);
  playAudioTone('ping', 1);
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
      getHexWave()?.setCursor(
        e.clientX,
        e.clientY,
        e.pointerType === 'mouse' && !state.hold?.charging
      );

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

      if (state.hold && e.pointerId === state.hold.pointerId) {
        if (state.hold.charging) {
          state.hold.x = e.clientX;
          state.hold.y = e.clientY;
          getHexWave()?.setCharge(e.clientX, e.clientY, state.hold.progress);
        } else {
          const hDist = Math.hypot(e.clientX - state.hold.startX, e.clientY - state.hold.startY);
          if (hDist > 6) {
            clearHoldCharge(state);
          }
        }
      }

      if (state.drag && e.pointerId === state.drag.pointerId) {
        const drag = state.drag;
        let nextX = e.clientX;
        let nextY = e.clientY;
        let sx = false;
        let sy = false;
        if (e.altKey && drag.mode === 'box') {
          if (!drag.snapEdges) drag.snapEdges = collectSnapEdges();
          const rx = snapCoordToEdge(nextX, drag.snapEdges.xs);
          const ry = snapCoordToEdge(nextY, drag.snapEdges.ys);
          nextX = rx.value;
          nextY = ry.value;
          sx = rx.snapped;
          sy = ry.snapped;
        }
        drag.x = nextX;
        drag.y = nextY;
        drag.snapX = sx;
        drag.snapY = sy;
        const dist = Math.hypot(drag.x - drag.startX, drag.y - drag.startY);
        if (drag.active || dist > 6) {
          if (!drag.active) {
            drag.active = true;
            document.documentElement.classList.add('vector-measuring');
          }
          updateVectorRuler(
            drag.startX,
            drag.startY,
            drag.x,
            drag.y,
            drag.capturedText.length,
            drag.mode,
            sx,
            sy
          );
          if (!drag.raf) {
            drag.raf = requestAnimationFrame(() => {
              if (state.drag !== drag) return;
              drag.raf = 0;
              syncDragVectorCapture(state, drag);
            });
          }
          if (getEdgeZoneInfo(drag.y).dir !== 0) {
            ensureDragEdgeScroll(state);
          }
        }
      }
    },
    { passive: true }
  );

  document.addEventListener(
    'pointerdown',
    (e) => {
      markActivity();
      const target = resolveEventTarget(e.target);
      const customClickTarget = Boolean(
        target?.closest(
          '.copy-btn, .code-copy-btn, .flow-diagram [data-flow-detail], .katex-display, .prose h2[id], .prose h3[id]'
        )
      );
      const interactive = Boolean(
        target?.closest('a, button, summary, input, textarea, select, canvas')
      );

      const now = performance.now();
      const clickDist = Math.hypot(e.clientX - lastClickX, e.clientY - lastClickY);
      const isSecondPress =
        lastClickTime > 0 && now - lastClickTime < 420 && clickDist < 18;
      let startedFlowDrag = false;

      clearHoldCharge(state);
      if (state.drag?.raf) cancelAnimationFrame(state.drag.raf);
      if (state.dragScrollRaf) {
        cancelAnimationFrame(state.dragScrollRaf);
        state.dragScrollRaf = 0;
      }
      state.drag = null;

      if (
        !e.altKey &&
        e.pointerType === 'mouse' &&
        e.button === 0 &&
        !e.shiftKey &&
        isSecondPress &&
        isVectorEligible(target) &&
        !target?.closest('a, .katex-display')
      ) {
        const root = getCaptureRoot();
        const hit = root ? caretAtPoint(e.clientX, e.clientY, root, true) : null;
        if (hit) {
          const [wStart, wEnd] = expandWordBounds(hit.node, hit.offset);
          const drag: DragMeasure = {
            mode: 'flow',
            startX: e.clientX,
            startY: e.clientY,
            x: e.clientX,
            y: e.clientY,
            pointerId: e.pointerId,
            active: true,
            raf: 0,
            capturedText: '',
            anchorStartNode: hit.node,
            anchorStartOffset: wStart,
            anchorEndNode: hit.node,
            anchorEndOffset: wEnd,
          };
          state.drag = drag;
          document.documentElement.classList.add('vector-measuring');
          syncDragVectorCapture(state, drag);
          startedFlowDrag = true;
          clickStreak = 0;
        }
      }

      if (
        !startedFlowDrag &&
        e.pointerType === 'mouse' &&
        e.button === 0 &&
        !e.shiftKey &&
        isVectorEligible(target)
      ) {
        const root = getCaptureRoot();
        const nearHit =
          !e.altKey && root ? caretAtPoint(e.clientX, e.clientY, root, true) : null;
        if (nearHit) {
          state.drag = {
            mode: 'flow',
            startX: e.clientX,
            startY: e.clientY,
            x: e.clientX,
            y: e.clientY,
            pointerId: e.pointerId,
            active: false,
            raf: 0,
            capturedText: '',
            anchorStartNode: nearHit.node,
            anchorStartOffset: nearHit.offset,
            anchorEndNode: nearHit.node,
            anchorEndOffset: nearHit.offset,
          };
        } else {
          let sx0 = e.clientX;
          let sy0 = e.clientY;
          let edges: { xs: number[]; ys: number[] } | undefined;
          if (e.altKey) {
            edges = collectSnapEdges();
            sx0 = snapCoordToEdge(sx0, edges.xs).value;
            sy0 = snapCoordToEdge(sy0, edges.ys).value;
          }
          state.drag = {
            mode: 'box',
            startX: sx0,
            startY: sy0,
            x: sx0,
            y: sy0,
            pointerId: e.pointerId,
            active: false,
            raf: 0,
            capturedText: '',
            snapEdges: edges,
          };
        }
      }

      if (
        !startedFlowDrag &&
        !prefersReducedMotion() &&
        e.isPrimary !== false &&
        (e.pointerType !== 'mouse' || e.button === 0) &&
        !e.shiftKey &&
        !interactive &&
        !customClickTarget &&
        isHoldEligible(target)
      ) {
        const hold: HoldChargeState = {
          startX: e.clientX,
          startY: e.clientY,
          x: e.clientX,
          y: e.clientY,
          pointerId: e.pointerId,
          startedAt: performance.now(),
          charging: false,
          progress: 0,
        };
        state.hold = hold;
        state.holdTimer = window.setTimeout(() => {
          state.holdTimer = 0;
          if (state.hold !== hold || state.drag?.active) return;
          hold.charging = true;
          state.drag = null;
          document.documentElement.classList.add('fabric-dragging');
          const wave = getHexWave();
          if (!wave || !document.documentElement.classList.contains('wave-ready')) return;

          const chargeStart = performance.now();
          const tickHold = (now: number) => {
            if (state.hold !== hold || !hold.charging) return;
            hold.progress = Math.min(1, (now - chargeStart) / HOLD_RAMP_MS);
            wave.setCharge(hold.x, hold.y, hold.progress);
            if (hold.progress < 1) {
              state.holdRaf = requestAnimationFrame(tickHold);
            } else {
              state.holdRaf = 0;
            }
          };
          wave.setCharge(hold.x, hold.y, 0.02);
          state.holdRaf = requestAnimationFrame(tickHold);
        }, HOLD_DELAY_MS);
      }

      if (e.shiftKey && !interactive) {
        runHexEffect('shockwave', e.clientX, e.clientY);
        playAudioTone('shockwave');
        return;
      }

      if (startedFlowDrag) {
        lastClickTime = 0;
        return;
      }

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

  document.addEventListener(
    'click',
    (e) => {
      if (performance.now() < state.suppressClickUntil) {
        e.preventDefault();
        e.stopPropagation();
        state.suppressClickUntil = 0;
      }
    },
    true
  );

  document.addEventListener('click', (e) => {
    const target = resolveEventTarget(e.target);
    if (!target) return;

    if (target.closest('#palette-trigger')) {
      openPaletteLazy('search', state);
      return;
    }

    if (target.closest('[data-lightbox-close]')) {
      closeMediaLightbox();
      return;
    }

    const lightboxAnchor = target.closest<HTMLAnchorElement>('#media-lightbox-stage a[href]');
    if (lightboxAnchor && lightboxAnchor.getAttribute('href') !== '#') {
      closeMediaLightbox(false);
    }

    const expandBtn = target.closest<HTMLElement>('.flow-expand-btn');
    if (expandBtn) {
      const fig = expandBtn.closest<HTMLElement>('.flow-diagram');
      if (fig) openMediaLightbox(fig, expandBtn);
      return;
    }

    const copyBtn = target.closest<HTMLElement>('.copy-btn, .code-copy-btn');
    if (copyBtn) {
      const r = copyBtn.getBoundingClientRect();
      runHexEffect('pulse', r.left + r.width / 2, r.top + r.height / 2);
      playAudioTone('copy');
      return;
    }

    const hasSelection = Boolean(window.getSelection()?.toString().trim());
    if (hasSelection) return;

    const proseImg = target.closest<HTMLImageElement>('.prose img');
    if (proseImg && !proseImg.closest('a, #media-lightbox')) {
      openMediaLightbox(proseImg, proseImg);
      return;
    }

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

  document.addEventListener('dragstart', (e) => {
    if (state.drag || state.hold) {
      e.preventDefault();
    }
  });

  window.addEventListener(
    'pointerup',
    (e) => {
      releaseHoldCharge(state, e.pointerId, e.clientX, e.clientY);
      const drag = state.drag;
      if (drag && drag.pointerId === e.pointerId && drag.active) {
        if (drag.mode === 'box' && e.altKey && drag.snapEdges) {
          const rx = snapCoordToEdge(e.clientX, drag.snapEdges.xs);
          const ry = snapCoordToEdge(e.clientY, drag.snapEdges.ys);
          drag.x = rx.value;
          drag.y = ry.value;
          drag.snapX = rx.snapped;
          drag.snapY = ry.snapped;
        } else {
          drag.x = e.clientX;
          drag.y = e.clientY;
        }
        syncDragVectorCapture(state, drag);
        state.suppressClickUntil = performance.now() + 200;
        const captured = drag.capturedText;
        if (captured) {
          if (navigator.clipboard) {
            void navigator.clipboard.writeText(captured).catch(() => {});
          }
          const n = captured.length;
          flashToast(`COPIED // ${n} ${n === 1 ? 'CHAR' : 'CHARS'}`);
          runHexEffect('pulse', e.clientX, e.clientY);
          playAudioTone('copy');
          clearVectorRuler(state, true);
          return;
        }
      }
      clearVectorRuler(state);
    },
    { passive: true }
  );
  window.addEventListener(
    'pointercancel',
    () => {
      clearHoldCharge(state);
      clearVectorRuler(state);
    },
    { passive: true }
  );
  window.addEventListener('blur', () => {
    clearHoldCharge(state);
    clearVectorRuler(state);
  });
  document.addEventListener('astro:before-swap', () => {
    clearHoldCharge(state);
    clearVectorRuler(state);
    closeMediaLightbox(false);
    if (document.documentElement.classList.contains('palette-open')) {
      void import('./palette').then(({ closeTelemetryPalette }) => closeTelemetryPalette());
    }
  });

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

  window.addEventListener('yash:themechange', () => {
    getHexWave()?.syncTheme();
  });

  window.addEventListener(
    'scroll',
    () => {
      markActivity();
      state.rectsDirty = true;
      const sy = window.scrollY;
      const dy = sy - state.lastScrollY;
      state.lastScrollY = sy;
      clearHoldCharge(state);
      if (!prefersReducedMotion() && performance.now() - state.pageLoadedAt > 250) {
        const wave = getHexWave();
        if (wave && document.documentElement.classList.contains('wave-ready')) {
          wave.addScrollWake(dy);
        }
      }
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

    if (e.key === 'Escape') {
      if (document.documentElement.classList.contains('palette-open')) {
        void import('./palette').then(({ closeTelemetryPalette }) => closeTelemetryPalette());
        return;
      }
      if (document.documentElement.classList.contains('lightbox-open')) {
        closeMediaLightbox();
        return;
      }
      if (state.radarActive) setRadarMode(false, false);
      if (state.crosshairActive) setCrosshairMode(false, false);
      if (state.contrailActive) setContrailMode(false, false);
      clearVectorRuler(state);
      flashToast('TELEMETRY // CLEAR');
      return;
    }

    if (isEditableTarget(e.target)) return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openPaletteLazy('search', state);
      return;
    }

    if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      if ((e.key === '/' || e.key === '?') && !e.repeat) {
        e.preventDefault();
        openPaletteLazy(e.key === '?' ? 'keymap' : 'search', state);
        return;
      }

      const lower = e.key.toLowerCase();

      if (lower === 'r' && !e.repeat) {
        setRadarMode(!state.radarActive);
      } else if (lower === 'c' && !e.repeat) {
        setCrosshairMode(!state.crosshairActive);
      } else if (lower === 'v' && !e.repeat) {
        setContrailMode(!state.contrailActive);
      } else if (lower === 'm' && !e.repeat) {
        toggleAudioMode(state);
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

function setupFlowDiagrams(root: ParentNode = document) {
  const stepParam = new URLSearchParams(window.location.search).get('step');
  const diagrams = root.querySelectorAll<HTMLElement>('.flow-diagram');
  diagrams.forEach((fig) => {
    if (fig.dataset.flowBound === '1') return;
    fig.dataset.flowBound = '1';
    const diagId = fig.dataset.flowDiagram || '';
    const readout = fig.querySelector<HTMLElement>('[data-flow-readout]');
    const items = fig.querySelectorAll<HTMLElement>('[data-flow-detail]');
    if (!readout || !items.length) return;

    const activate = (el: HTMLElement) => {
      const detail = el.dataset.flowDetail;
      if (!detail) return;
      items.forEach((n) => n.classList.toggle('is-active', n === el));
      readout.textContent = detail;
    };

    if (stepParam && diagId) {
      const sep = stepParam.lastIndexOf(':');
      if (sep > 0 && stepParam.slice(0, sep) === diagId) {
        const idx = Number.parseInt(stepParam.slice(sep + 1), 10);
        if (Number.isFinite(idx) && idx >= 1 && items[idx - 1]) {
          activate(items[idx - 1]);
        }
      }
    }

    items.forEach((item, idx) => {
      item.addEventListener('mouseenter', () => activate(item), { passive: true });
      item.addEventListener('focus', () => activate(item), { passive: true });
      item.addEventListener('click', (e) => {
        activate(item);
        const r = item.getBoundingClientRect();
        runHexEffect('pulse', r.left + r.width * 0.5, r.top + r.height * 0.5);
        playAudioTone('ping', 1);
        const href = item.getAttribute('href') || '#';
        if (diagId && href.startsWith('#')) {
          const url = new URL(window.location.href);
          url.searchParams.set('step', `${diagId}:${idx + 1}`);
          if (href.length > 1) url.hash = href;
          window.history.replaceState(null, '', url.pathname + url.search + url.hash);
          if (e.shiftKey && navigator.clipboard) {
            void navigator.clipboard.writeText(url.toString()).catch(() => {});
            flashToast(`LINK // ${diagId.toUpperCase()} STEP ${idx + 1}`);
          }
        }
        if (href === '#') {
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
  state.lastScrollY = window.scrollY;
  state.pageLoadedAt = performance.now();
  clearHoldCharge(state);
  closeMediaLightbox(false);

  if (!document.hidden && document.title !== TAB_LOST_TITLE) {
    state.savedTitle = document.title;
  }
  if (state.radarActive || state.faviconTimer !== 0) {
    setFaviconPulse(true);
  }

  requestAnimationFrame(() => {
    const waveCanvas = document.getElementById('hex-wave-canvas') as HTMLCanvasElement | null;
    if (waveCanvas) {
      const wave = getHexWave();
      wave?.syncTheme();
      wave?.mount(waveCanvas);
    }
    setupCardInteractions();
    setupFlowDiagrams();
  });
}
