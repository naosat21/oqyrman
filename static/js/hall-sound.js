'use strict';

// Every sound is synthesised: no audio files to download.
const SOUNDS = {
  fire: { label: 'Камин', icon: 'flame', tone: 'orange' },
  rain: { label: 'Дождь', icon: 'rain', tone: 'sky' },
  pages: { label: 'Шелест страниц', icon: 'book-open', tone: 'amber' },
};
const sound = { ctx: null, out: null, noise: null, live: {}, on: {}, volume: 0.6, sleep: 0 };

(() => {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('hallSound')) || {}; } catch {}
  for (const k of Object.keys(SOUNDS)) sound.on[k] = saved[k] === true;
  if (saved.volume >= 0 && saved.volume <= 1) sound.volume = saved.volume;
})();
const anySound = () => Object.values(sound.on).some(Boolean);
const saveSound = () => localStorage.setItem('hallSound', JSON.stringify({ ...sound.on, volume: sound.volume }));

function soundReady() {
  if (sound.ctx) return true;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return false;
  const ctx = sound.ctx = new Ctx();
  sound.out = ctx.createGain();
  sound.out.gain.value = 0;
  sound.out.connect(ctx.destination);
  const white = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate), brown = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate);
  const w = white.getChannelData(0), b = brown.getChannelData(0);
  let last = 0;
  for (let i = 0; i < w.length; i++) {
    w[i] = Math.random() * 2 - 1;
    last = (last + 0.02 * w[i]) / 1.02;
    b[i] = last * 3.5;
  }
  // Blend the end into the start so the loop has no click.
  const fade = Math.floor(ctx.sampleRate * 0.2);
  for (let i = 0; i < fade; i++) {
    const k = i / fade, j = b.length - fade + i;
    b[j] = b[j] * (1 - k) + b[i] * k;
  }
  sound.noise = { white, brown, start: fade / ctx.sampleRate };
  return true;
}

function noiseNode(kind) {
  const src = sound.ctx.createBufferSource();
  src.buffer = sound.noise[kind];
  src.loop = true;
  if (kind === 'brown') src.loopStart = sound.noise.start;
  return src;
}
function filterNode(type, frequency, Q = 0.7) {
  const f = sound.ctx.createBiquadFilter();
  Object.assign(f, { type });
  f.frequency.value = frequency;
  f.Q.value = Q;
  return f;
}

function burstNoise(to, at, { len, freq, q = 1, gain, sweep = freq }) {
  const src = noiseNode('white'), f = filterNode('bandpass', freq, q), g = sound.ctx.createGain();
  f.frequency.setValueAtTime(freq, at);
  f.frequency.exponentialRampToValueAtTime(sweep, at + len);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + len * 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  src.connect(f).connect(g).connect(to);
  src.start(at, Math.random() * 4);
  src.stop(at + len + 0.02);
}

const MAKERS = {
  fire(to) {
    const low = noiseNode('brown'), f = filterNode('lowpass', 420), g = sound.ctx.createGain();
    const lfo = sound.ctx.createOscillator(), depth = sound.ctx.createGain();
    g.gain.value = 0.34;
    lfo.frequency.value = 0.37;
    depth.gain.value = 0.09;
    lfo.connect(depth).connect(g.gain);
    low.connect(f).connect(g).connect(to);
    low.start();
    lfo.start();
    const crackle = () => {
      const now = sound.ctx.currentTime, n = Math.random() < 0.25 ? 4 : 1;
      for (let i = 0; i < n; i++) burstNoise(to, now + 0.02 + Math.random() * 0.12, { len: 0.012 + Math.random() * 0.03, freq: 900 + Math.random() * 3200, q: 2.5, gain: 0.12 + Math.random() * 0.4 });
    };
    return { stop: () => { low.stop(); lfo.stop(); }, tick: crackle, every: () => 90 + Math.random() * 620 };
  },
  rain(to) {
    const src = noiseNode('white'), hp = filterNode('highpass', 1100), lp = filterNode('lowpass', 7200), g = sound.ctx.createGain();
    const lfo = sound.ctx.createOscillator(), depth = sound.ctx.createGain();
    g.gain.value = 0.085;
    lfo.frequency.value = 0.09;
    depth.gain.value = 0.025;
    lfo.connect(depth).connect(g.gain);
    src.connect(hp).connect(lp).connect(g).connect(to);
    const body = noiseNode('brown'), bg = sound.ctx.createGain();
    bg.gain.value = 0.13;
    body.connect(bg).connect(to);
    for (const n of [src, lfo, body]) n.start();
    const drop = () => burstNoise(to, sound.ctx.currentTime + 0.02, { len: 0.03 + Math.random() * 0.05, freq: 1400 + Math.random() * 2400, q: 9, gain: 0.1 + Math.random() * 0.16 });
    return { stop: () => { for (const n of [src, lfo, body]) n.stop(); }, tick: drop, every: () => 70 + Math.random() * 300 };
  },
  pages(to) {
    return { stop() {}, tick: () => pageSound(to, 0.3), every: () => 7000 + Math.random() * 16000 };
  },
};

function pageSound(to, level) {
  const now = sound.ctx.currentTime + 0.02;
  burstNoise(to, now, { len: 0.2, freq: 1700, sweep: 4200, gain: level * 0.7, q: 0.8 });
  burstNoise(to, now + 0.16, { len: 0.24, freq: 4600, sweep: 2100, gain: level, q: 0.7 });
}

function startLayer(kind) {
  if (sound.live[kind]) return;
  const gain = sound.ctx.createGain();
  gain.gain.setValueAtTime(0, sound.ctx.currentTime);
  gain.gain.linearRampToValueAtTime(1, sound.ctx.currentTime + 1.2);
  gain.connect(sound.out);
  const layer = sound.live[kind] = { gain, timer: 0, ...MAKERS[kind](gain) };
  const loop = () => {
    layer.timer = setTimeout(() => { if (sound.ctx.state === 'running') layer.tick(); loop(); }, layer.every());
  };
  loop();
}
function stopLayer(kind) {
  const layer = sound.live[kind];
  if (!layer) return;
  delete sound.live[kind];
  clearTimeout(layer.timer);
  layer.gain.gain.cancelScheduledValues(sound.ctx.currentTime);
  layer.gain.gain.setTargetAtTime(0, sound.ctx.currentTime, 0.15);
  setTimeout(() => { layer.stop(); layer.gain.disconnect(); }, 900);
}

// Plays what is switched on while the hall is on screen, and goes silent everywhere else.
function syncSound() {
  const audible = Boolean(me) && view === 'hall' && !document.hidden;
  clearTimeout(sound.sleep);
  if (audible && anySound() && soundReady()) {
    sound.ctx.resume().catch(() => {});
    sound.out.gain.setTargetAtTime(sound.volume ** 2, sound.ctx.currentTime, 0.1);
    for (const k of Object.keys(SOUNDS)) sound.on[k] ? startLayer(k) : stopLayer(k);
  } else if (sound.ctx) {
    sound.out.gain.setTargetAtTime(0, sound.ctx.currentTime, 0.12);
    for (const k of Object.keys(SOUNDS)) stopLayer(k);
    sound.sleep = setTimeout(() => sound.ctx.suspend().catch(() => {}), 1200);
  }
  $('#hallSound').classList.toggle('playing', anySound());
}

function rustle() {
  if (!sound.on.pages || !sound.ctx || sound.ctx.state !== 'running') return;
  pageSound(sound.out, 0.5);
}

function renderSoundTray() {
  $('#soundTray').innerHTML = `<div class="tray-head"><b>${esc(t('Звуки зала'))}</b><small>${esc(t('Слышно только вам'))}</small></div>
    <div class="sound-list">${Object.entries(SOUNDS).map(([k, s]) => `<button type="button" class="sound-row" role="switch" aria-checked="${sound.on[k]}" data-sound="${k}">
      <span class="tile ${s.tone}">${icon(s.icon)}</span><span>${esc(t(s.label))}</span><i class="switch" aria-hidden="true"></i></button>`).join('')}</div>
    <label class="sound-volume">${icon('sound')}<input id="soundVolume" type="range" min="0" max="1" step="0.05" value="${sound.volume}" aria-label="${esc(t('Громкость'))}"></label>`;
}
function openSoundTray() {
  closeStickers();
  renderSoundTray();
  show($('#soundTray'));
  $('#hallSound').setAttribute('aria-expanded', 'true');
}
function closeSoundTray() {
  hide($('#soundTray'));
  $('#hallSound').setAttribute('aria-expanded', 'false');
}
$('#hallSound').onclick = () => { haptic(); $('#soundTray').hidden ? openSoundTray() : closeSoundTray(); };
$('#soundTray').onclick = (e) => {
  const row = e.target.closest('[data-sound]');
  if (!row) return;
  const k = row.dataset.sound;
  sound.on[k] = !sound.on[k];
  row.setAttribute('aria-checked', String(sound.on[k]));
  haptic();
  saveSound();
  syncSound();
  if (k === 'pages') rustle();
};
$('#soundTray').addEventListener('input', (e) => {
  if (e.target.id !== 'soundVolume') return;
  sound.volume = +e.target.value;
  saveSound();
  sound.out?.gain.setTargetAtTime(sound.volume ** 2, sound.ctx.currentTime, 0.05);
});
document.addEventListener('pointerdown', (e) => {
  if (sound.ctx?.state === 'suspended' && view === 'hall' && anySound()) syncSound();
  if (!$('#soundTray').hidden && !e.target.closest('#soundTray, #hallSound')) closeSoundTray();
}, { capture: true });
document.addEventListener('visibilitychange', syncSound);
