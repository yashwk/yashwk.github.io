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
const KEY_WORDS = ['sweep', 'mosaic'] as const;
const SCRAMBLE_GLYPHS = '0123456789ABCDEF#%';

interface TelemetryState {
  boundGlobal: boolean;
  radarActive: boolean;
  radarX: number;
  radarY: number;
  radarAngle: number;
  radarRaf: number;
  rippleRaf: number;
  toastTimer: number;
  keyHistory: string[];
  wordBuffer: string;
  pingTimers: WeakMap<HTMLElement, number>;
  lastBeamHit: WeakMap<HTMLElement, number>;
  cardRects: Array<{ el: HTMLElement; cx: number; cy: number }>;
  rectsDirty: boolean;
}

function getState(): TelemetryState {
  const w = window as unknown as { __yashTelemetry?: TelemetryState };
  if (!w.__yashTelemetry) {
    w.__yashTelemetry = {
      boundGlobal: false,
      radarActive: false,
      radarX: window.innerWidth * 0.5,
      radarY: window.innerHeight * 0.42,
      radarAngle: 0,
      radarRaf: 0,
      rippleRaf: 0,
      toastTimer: 0,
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

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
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
  mode: 'pulse' | 'shockwave' | 'wave',
  x = window.innerWidth * 0.5,
  y = window.innerHeight * 0.5
) {
  if (prefersReducedMotion()) return;
  const el = document.getElementById('hex-ripple');
  if (!el) return;
  const state = getState();
  if (state.rippleRaf) cancelAnimationFrame(state.rippleRaf);

  el.setAttribute('data-mode', mode);
  el.style.setProperty('--rx', `${x}px`);
  el.style.setProperty('--ry', `${y}px`);

  const start = performance.now();
  const duration = mode === 'pulse' ? 360 : mode === 'shockwave' ? 760 : 1100;
  const maxRadius = mode === 'shockwave' ? Math.max(480, Math.hypot(window.innerWidth, window.innerHeight) * 0.52) : 220;

  function tick(now: number) {
    if (!el) return;
    const p = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - p, 3);

    if (mode === 'wave') {
      const pos = -20 + eased * 140;
      el.style.setProperty('--wave', `${pos.toFixed(1)}%`);
      el.style.opacity = String(Math.sin(p * Math.PI) * 0.92);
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

function scrambleHeadingsBrief() {
  if (prefersReducedMotion()) return;
  const targets = document.querySelectorAll<HTMLElement>(
    'main header h1, main section h2, .project-title-link'
  );

  targets.forEach((el) => {
    if (el.children.length > 0) return;
    const original = el.dataset.origScramble || el.textContent || '';
    if (!original.trim()) return;
    el.dataset.origScramble = original;

    const prevTimer = Number(el.dataset.scrambleTimer || '0');
    if (prevTimer) window.clearInterval(prevTimer);

    let step = 0;
    const totalSteps = 12;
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
    }, 34);

    el.dataset.scrambleTimer = String(timer);
  });
}

function refreshCardRects(state: TelemetryState) {
  const els = document.querySelectorAll<HTMLElement>('.project-card, .post-item');
  state.cardRects = Array.from(els).map((el) => {
    const r = el.getBoundingClientRect();
    return { el, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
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

function setRadarMode(enabled: boolean, announce = true) {
  const state = getState();
  state.radarActive = enabled;
  document.documentElement.classList.toggle('radar-mode', enabled);

  const sweep = document.getElementById('radar-sweep');
  if (enabled) {
    state.rectsDirty = true;
    if (sweep) {
      sweep.style.setProperty('--radar-x', `${state.radarX}px`);
      sweep.style.setProperty('--radar-y', `${state.radarY}px`);
    }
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
            }
          }
        }

        state.radarRaf = requestAnimationFrame(loop);
      };

      state.radarRaf = requestAnimationFrame(loop);
    }
  } else {
    if (state.radarRaf) {
      cancelAnimationFrame(state.radarRaf);
      state.radarRaf = 0;
    }
    document.querySelectorAll('.radar-ping').forEach((n) => n.classList.remove('radar-ping'));
    if (announce) flashToast('RADAR SWEEP // OFF');
  }
}

function bindGlobalListeners() {
  const state = getState();
  if (state.boundGlobal) return;
  state.boundGlobal = true;

  let clickStreak = 0;
  let lastClickTime = 0;
  let lastClickX = 0;
  let lastClickY = 0;

  document.addEventListener(
    'pointermove',
    (e) => {
      state.radarX = e.clientX;
      state.radarY = e.clientY;
      if (state.radarActive) {
        const sweep = document.getElementById('radar-sweep');
        if (sweep) {
          sweep.style.setProperty('--radar-x', `${e.clientX}px`);
          sweep.style.setProperty('--radar-y', `${e.clientY}px`);
        }
      }
    },
    { passive: true }
  );

  document.addEventListener(
    'pointerdown',
    (e) => {
      const target = e.target as HTMLElement | null;
      const interactive = Boolean(
        target?.closest('a, button, summary, input, textarea, select, canvas')
      );

      if (e.shiftKey && !interactive) {
        runHexEffect('shockwave', e.clientX, e.clientY);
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
        return;
      }

      runHexEffect('pulse', e.clientX, e.clientY);
    },
    { passive: true }
  );

  window.addEventListener(
    'scroll',
    () => {
      state.rectsDirty = true;
    },
    { passive: true }
  );

  window.addEventListener(
    'resize',
    () => {
      state.rectsDirty = true;
    },
    { passive: true }
  );

  document.addEventListener('keydown', (e) => {
    if (isEditableTarget(e.target)) return;

    if (e.key === 'Escape') {
      if (state.radarActive) setRadarMode(false, false);
      flashToast('TELEMETRY // CLEAR');
      return;
    }

    if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      const lower = e.key.toLowerCase();

      if (lower === 'r' && !e.repeat) {
        setRadarMode(!state.radarActive);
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
        runHexEffect('wave');
        scrambleHeadingsBrief();
        flashToast('KONAMI // TELEMETRY WAVE');
        return;
      }

      if (e.key.length === 1 && /[a-z]/i.test(e.key)) {
        state.wordBuffer = (state.wordBuffer + lower).slice(-12);
        for (const word of KEY_WORDS) {
          if (state.wordBuffer.endsWith(word)) {
            state.wordBuffer = '';
            runHexEffect('wave');
            scrambleHeadingsBrief();
            flashToast(
              word === 'mosaic' ? 'SIGNAL // MOSAIC BURST' : 'SIGNAL // FULL SWEEP'
            );
            break;
          }
        }
      }
    }
  });
}

export function initTelemetry() {
  bindGlobalListeners();
  const state = getState();
  state.rectsDirty = true;
}
