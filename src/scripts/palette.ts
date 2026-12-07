import paletteCss from '../styles/palette.css?inline';

export type PaletteTab = 'search' | 'keymap';

export interface PaletteBridge {
  getModeStates: () => {
    radar: boolean;
    crosshair: boolean;
    contrail: boolean;
    audio: boolean;
  };
  runAction: (id: string) => void;
}

interface PaletteEntry {
  group: string;
  title: string;
  sub: string;
  meta: string;
  metaActive?: boolean;
  keywords: string;
  run: () => void;
}

const STATIC_ROUTES: Array<{ group: string; title: string; href: string; sub: string }> = [
  { group: 'PAGES', title: 'Home', href: '/', sub: 'Portfolio index & interactive lattice' },
  { group: 'PAGES', title: 'All Projects', href: '/projects/', sub: 'Systems & simulation repositories' },
  { group: 'PAGES', title: 'All Writing', href: '/blog/', sub: 'Engineering deep-dives' },
  {
    group: 'PROJECTS',
    title: 'StrikeEngine',
    href: '/projects/strikeengine/',
    sub: 'C++23 6-DOF aerospace simulation & Vulkan 1.3 GNC framework',
  },
  {
    group: 'PROJECTS',
    title: 'StrikeCEM',
    href: '/projects/strikecem/',
    sub: 'C++20 / CUDA Physical Optics radar cross-section solver',
  },
  {
    group: 'PROJECTS',
    title: 'libxtm',
    href: '/projects/libxtm/',
    sub: 'Geospatial terrain compression & random-access ROI codec',
  },
  {
    group: 'PROJECTS',
    title: 'Mosaic',
    href: '/projects/mosaic/',
    sub: '35B MoE local inference engine in 8 GB VRAM via NVMe mmap',
  },
  {
    group: 'WRITING',
    title: 'Running a 35B MoE Language Model on 8 GB VRAM',
    href: '/blog/running-35b-moe-on-8gb-vram-mosaic/',
    sub: 'Mosaic tiered mmap streaming, AVX2 kernels & GPU LRU cache',
  },
  {
    group: 'WRITING',
    title: 'Architecture of a Data-Oriented 6-DOF Aerospace Sim Engine',
    href: '/blog/aerospace-simulation-architecture-strikeengine/',
    sub: 'SoA memory, 1 ms physical truth & Vulkan compute',
  },
  {
    group: 'WRITING',
    title: 'Computing RCS via High-Frequency Physical Optics',
    href: '/blog/physical-optics-radar-cross-section/',
    sub: 'StrikeCEM Physical Optics, PTD fringe & HDF5 signatures',
  },
  {
    group: 'WRITING',
    title: 'Geospatial Terrain Compression in libxtm',
    href: '/blog/terrain-compression-in-libxtm/',
    sub: 'Adaptive predictive coding & quadtree ROI decoding',
  },
];

const KEYMAP_ROWS: Array<{ kbd: string; desc: string }> = [
  { kbd: '/ · Ctrl+K', desc: 'Open command palette' },
  { kbd: '?', desc: 'Open telemetry keymap' },
  { kbd: 'R', desc: 'Toggle radar sweep & card pings' },
  { kbd: 'C', desc: 'Toggle crosshair HUD & DOM caliper' },
  { kbd: 'V', desc: 'Toggle velocity cursor contrail' },
  { kbd: 'M', desc: 'Arm / mute WebAudio synth feedback' },
  { kbd: 'Drag text', desc: 'Linear flow select & copy' },
  { kbd: 'Drag box', desc: 'Bounding-box vector capture' },
  { kbd: 'Alt + Drag', desc: 'Element-edge snap layout caliper' },
  { kbd: 'Hold 300ms', desc: '3D elastic lattice depression' },
  { kbd: 'Shift + Node', desc: 'Copy shareable diagram step URL' },
  { kbd: 'Esc', desc: 'Close overlays & clear telemetry modes' },
];

let activeTab: PaletteTab = 'search';
let selectedIdx = 0;
let currentBridge: PaletteBridge | null = null;
let filteredEntries: PaletteEntry[] = [];
let prevFocus: HTMLElement | null = null;

function navigateSpa(href: string) {
  const a = document.createElement('a');
  a.href = href;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function buildEntries(bridge: PaletteBridge): PaletteEntry[] {
  const modes = bridge.getModeStates();
  const entries: PaletteEntry[] = [];

  document.querySelectorAll<HTMLElement>('.prose h2[id], .prose h3[id]').forEach((h) => {
    const label = h.textContent?.replace(/^#\s*/, '').trim();
    if (!label) return;
    entries.push({
      group: 'SECTIONS',
      title: label,
      sub: `#${h.id}`,
      meta: 'SECTION',
      keywords: `section heading ${label} ${h.id}`,
      run: () => {
        h.scrollIntoView({ behavior: 'smooth', block: 'start' });
        window.history.replaceState(null, '', `#${h.id}`);
      },
    });
  });

  for (const r of STATIC_ROUTES) {
    entries.push({
      group: r.group,
      title: r.title,
      sub: r.sub,
      meta: r.href,
      keywords: `${r.group} ${r.title} ${r.sub} ${r.href}`,
      run: () => navigateSpa(r.href),
    });
  }

  entries.push(
    {
      group: 'TELEMETRY',
      title: 'Radar Sweep Mode',
      sub: 'Rotating beam & block sonar pings [R]',
      meta: modes.radar ? 'ACTIVE' : 'OFF',
      metaActive: modes.radar,
      keywords: 'radar sweep r toggle mode',
      run: () => bridge.runAction('radar'),
    },
    {
      group: 'TELEMETRY',
      title: 'Crosshair DOM Caliper',
      sub: 'Oscilloscope axes & hovered element WxH inspector [C]',
      meta: modes.crosshair ? 'ACTIVE' : 'OFF',
      metaActive: modes.crosshair,
      keywords: 'crosshair caliper inspector bounds c toggle mode',
      run: () => bridge.runAction('crosshair'),
    },
    {
      group: 'TELEMETRY',
      title: 'Velocity Contrail',
      sub: 'Phosphor trajectory dots on fast cursor sweep [V]',
      meta: modes.contrail ? 'ACTIVE' : 'OFF',
      metaActive: modes.contrail,
      keywords: 'contrail cursor trail v toggle mode',
      run: () => bridge.runAction('contrail'),
    },
    {
      group: 'TELEMETRY',
      title: 'WebAudio Synth Feedback',
      sub: 'Procedural harmonic UI chimes & pings [M]',
      meta: modes.audio ? 'ARMED' : 'MUTED',
      metaActive: modes.audio,
      keywords: 'audio sound synth mute arm m toggle mode',
      run: () => bridge.runAction('audio'),
    },
    {
      group: 'TELEMETRY',
      title: 'Trigger Full Telemetry Wave',
      sub: 'Sweep lattice wave across screen + scramble headings',
      meta: 'ACTION',
      keywords: 'sweep mosaic konami wave pulse action',
      run: () => bridge.runAction('wave'),
    },
    {
      group: 'TELEMETRY',
      title: 'Toggle Orbit Elevation',
      sub: 'Elevated card hover perspective [orbit]',
      meta: document.documentElement.classList.contains('orbit-mode') ? 'ACTIVE' : 'ACTION',
      metaActive: document.documentElement.classList.contains('orbit-mode'),
      keywords: 'orbit cards 3d elevation',
      run: () => bridge.runAction('orbit'),
    }
  );

  return entries;
}

function fuzzyScore(query: string, title: string, keywords: string): number {
  if (!query) return 1;
  const q = query.toLowerCase().trim();
  const tl = title.toLowerCase();
  if (tl.startsWith(q)) return 260;
  if (tl.includes(q)) return 220 - tl.indexOf(q);
  const text = keywords.toLowerCase();
  if (text.includes(q)) return 100 - text.indexOf(q);
  const terms = q.split(/\s+/).filter(Boolean);
  if (terms.length > 1 && terms.every((t) => text.includes(t))) return 60;
  let qi = 0;
  let streak = 0;
  let score = 0;
  for (let i = 0; i < text.length && qi < q.length; i++) {
    if (text[i] === q[qi]) {
      qi++;
      streak++;
      score += 2 + streak;
    } else {
      streak = 0;
    }
  }
  return qi === q.length ? score : 0;
}

function ensureDom(): HTMLElement {
  let root = document.getElementById('telemetry-palette');
  if (root) return root;

  if (!document.getElementById('palette-style')) {
    const style = document.createElement('style');
    style.id = 'palette-style';
    style.textContent = paletteCss;
    document.head.appendChild(style);
  }

  root = document.createElement('div');
  root.id = 'telemetry-palette';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Telemetry Command Palette');
  root.hidden = true;
  root.innerHTML = `
    <div class="palette-backdrop" data-palette-close></div>
    <div class="palette-panel">
      <div class="palette-top">
        <div class="palette-tabs">
          <button type="button" class="palette-tab" data-palette-tab="search">COMMANDS [/]</button>
          <button type="button" class="palette-tab" data-palette-tab="keymap">KEYMAP [?]</button>
        </div>
        <button type="button" class="palette-close" data-palette-close aria-label="Close palette">[esc]</button>
      </div>
      <div class="palette-search-wrap" id="palette-search-wrap">
        <span class="palette-prompt">&gt;</span>
        <input id="palette-input" type="text" autocomplete="off" spellcheck="false" placeholder="jump to project, article, section, or telemetry mode..." aria-label="Filter commands" />
      </div>
      <div class="palette-body" id="palette-body"></div>
      <div class="palette-foot">
        <span>arrows: select · enter: execute · tab: switch view</span>
        <span>esc: close</span>
      </div>
    </div>
  `;

  root.addEventListener('click', (e) => {
    const t = e.target as HTMLElement | null;
    if (!t) return;
    if (t.closest('[data-palette-close]')) {
      closeTelemetryPalette();
      return;
    }
    const tabBtn = t.closest<HTMLElement>('[data-palette-tab]');
    if (tabBtn) {
      const next = tabBtn.dataset.paletteTab as PaletteTab;
      switchTab(next);
      return;
    }
    const itemBtn = t.closest<HTMLElement>('[data-palette-idx]');
    if (itemBtn) {
      const idx = Number.parseInt(itemBtn.dataset.paletteIdx || '-1', 10);
      executeIndex(idx);
    }
  });

  const input = root.querySelector<HTMLInputElement>('#palette-input');
  input?.addEventListener('input', () => {
    selectedIdx = 0;
    renderPaletteBody();
  });

  root.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      switchTab(activeTab === 'search' ? 'keymap' : 'search');
      return;
    }
    if (activeTab !== 'search' || !filteredEntries.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectedIdx = (selectedIdx + 1) % filteredEntries.length;
      syncSelectionHighlight();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectedIdx = (selectedIdx - 1 + filteredEntries.length) % filteredEntries.length;
      syncSelectionHighlight();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      executeIndex(selectedIdx);
    }
  });

  document.body.appendChild(root);
  return root;
}

function executeIndex(idx: number) {
  const item = filteredEntries[idx];
  if (!item) return;
  closeTelemetryPalette();
  item.run();
}

function syncSelectionHighlight() {
  const body = document.getElementById('palette-body');
  if (!body) return;
  body.querySelectorAll<HTMLElement>('[data-palette-idx]').forEach((el) => {
    const isSel = Number(el.dataset.paletteIdx) === selectedIdx;
    el.classList.toggle('is-selected', isSel);
    if (isSel) el.scrollIntoView({ block: 'nearest' });
  });
}

function switchTab(next: PaletteTab) {
  activeTab = next;
  const searchWrap = document.getElementById('palette-search-wrap');
  if (searchWrap) searchWrap.hidden = next !== 'search';
  document.querySelectorAll<HTMLElement>('[data-palette-tab]').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.paletteTab === next);
  });
  renderPaletteBody();
  if (next === 'search') {
    document.getElementById('palette-input')?.focus();
  }
}

function renderPaletteBody() {
  const body = document.getElementById('palette-body');
  if (!body || !currentBridge) return;

  if (activeTab === 'keymap') {
    body.innerHTML = `<div class="keymap-grid">${KEYMAP_ROWS.map(
      (row) => `<div class="keymap-row"><span class="keymap-desc">${row.desc}</span><kbd class="keymap-kbd">${row.kbd}</kbd></div>`
    ).join('')}</div>`;
    return;
  }

  const input = document.getElementById('palette-input') as HTMLInputElement | null;
  const query = input?.value || '';
  const all = buildEntries(currentBridge);
  filteredEntries = all
    .map((entry) => ({ entry, score: fuzzyScore(query, entry.title, entry.keywords) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => (query ? b.score - a.score : 0))
    .map((x) => x.entry);

  if (!filteredEntries.length) {
    filteredEntries = [];
    body.innerHTML = `<div class="palette-empty">NO MATCHING SIGNAL // TRY DIFFERENT TERMS</div>`;
    return;
  }

  selectedIdx = Math.min(selectedIdx, filteredEntries.length - 1);
  let lastGroup = '';
  let html = '';
  filteredEntries.forEach((entry, idx) => {
    if (entry.group !== lastGroup) {
      lastGroup = entry.group;
      html += `<div class="palette-group-label">${entry.group}</div>`;
    }
    html += `<button type="button" class="palette-item${idx === selectedIdx ? ' is-selected' : ''}" data-palette-idx="${idx}"><span class="palette-item-main"><span class="palette-item-title">${entry.title}</span><span class="palette-item-sub">${entry.sub}</span></span><span class="palette-item-meta${entry.metaActive ? ' is-on' : ''}">${entry.meta}</span></button>`;
  });
  body.innerHTML = html;
}

export function openTelemetryPalette(tab: PaletteTab, bridge: PaletteBridge) {
  currentBridge = bridge;
  const root = ensureDom();
  const alreadyOpen = !root.hidden;
  if (!alreadyOpen) {
    prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    root.hidden = false;
    document.documentElement.classList.add('palette-open');
  }
  const input = document.getElementById('palette-input') as HTMLInputElement | null;
  if (input && tab === 'search' && !alreadyOpen) {
    input.value = '';
  }
  selectedIdx = 0;
  switchTab(tab);
  if (tab === 'keymap') {
    root.querySelector<HTMLElement>('.palette-close')?.focus();
  }
}

export function closeTelemetryPalette() {
  const root = document.getElementById('telemetry-palette');
  if (!root || root.hidden) return;
  root.hidden = true;
  document.documentElement.classList.remove('palette-open');
  prevFocus?.focus?.();
  prevFocus = null;
}
