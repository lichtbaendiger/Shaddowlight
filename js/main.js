import createManifold from '../vendor/manifold.js';
import { initGeometry, placeLoops, buildModel, rimProfile, autoFit, toSTL } from './geometry.js';
import { loadSource, traceOutline } from './trace.js';
import { BOX_PRESETS, SHADOW_PRESETS } from './presets.js';
import { Viewer, kelvin } from './viewer3d.js';
import { Plan } from './view2d.js';
import { ProfileView } from './profileview.js';
import { t, fmt, getLang, setLang, translatePage } from './i18n.js';

const $ = (s) => document.querySelector(s);
const STORE = 'schattenlicht-v1';
const h = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  for (const k in props) if (k.includes('-')) e.setAttribute(k, props[k]);
  e.append(...kids);
  return e;
};

const DEFAULTS = {
  boxW: 140, wall: 2.4, floor: 3, minRim: 1, gap: 0,
  shW: 281, shX: 0, shY: 72.5, mode: 'profil',
  lx: 0, ly: -8, lh: 60, ld: 5, temp: 2700,
  post: true, postD: 14, postGap: 3, cable: true, bore: 6, channelW: 5, channelD: 2,
  ambient: 20, bright: 100, boxColor: '#4a3328', wallColor: '#efe3d2', showRays: false, showTarget: false,
};
// Von Hand abgestimmte Lage für Kreuz mit segnender Figur
const CROSS_FIGURE = { boxW: 130, shW: 440, shX: 0, shY: -32, lx: 0, ly: 28 };
const LOOK = new Set(['temp', 'ambient', 'bright', 'boxColor', 'wallColor', 'showRays', 'showTarget']);

const p = { ...DEFAULTS };
// Form: { preset | name, loops (Breite = 1), aspect, src?, trace? }
const shape = { box: null, shadow: null };
let current = null;
let viewer, plan, chart;
const hint = () => (matchMedia('(pointer: coarse)').matches ? t('Ziehen verschiebt, zwei Finger zoomen') : t('Ziehen verschiebt, Mausrad zoomt'));

/* ---------- Bedienfeld ---------- */

const fields = {};

function number(key, text, min, max, step, unit, opts = {}) {
  const label = t(text);
  const id = `f-${key}`;
  const range = h('input', { type: 'range', min, max, step, 'aria-label': label, tabIndex: -1 });
  const num = h('input', { type: 'number', id, min: opts.hardMin ?? min, max: opts.hardMax ?? '', step, inputMode: 'decimal' });
  const get = opts.get || (() => p[key]), set = opts.set || ((v) => { p[key] = v; });
  const show = () => {
    const v = get();
    range.value = v;
    range.style.setProperty('--f', `${Math.max(0, Math.min(100, ((v - min) / (max - min)) * 100))}%`);
    if (document.activeElement !== num) num.value = +(+v).toFixed(step < 1 ? 2 : 1);
  };
  const commit = (raw) => {
    let v = parseFloat(raw);
    if (!Number.isFinite(v)) return;
    v = Math.max(opts.hardMin ?? min, opts.hardMax != null ? Math.min(opts.hardMax, v) : v);
    set(v); show(); changed(key);
  };
  range.addEventListener('input', () => commit(range.value));
  num.addEventListener('input', () => { if (num.value !== '' && +num.value >= (opts.hardMin ?? min)) commit(num.value); });
  num.addEventListener('blur', show);
  fields[key] = show;
  return h('div', { className: 'row' }, h('label', { htmlFor: id, textContent: label }), range,
    h('div', { className: 'num' }, num, h('span', { textContent: unit })));
}

function check(key, label) {
  const i = h('input', { type: 'checkbox' });
  fields[key] = () => { i.checked = p[key]; };
  i.addEventListener('change', () => { p[key] = i.checked; changed(key); });
  return h('label', { className: 'check' }, i, t(label));
}

function color(key, label) {
  const i = h('input', { type: 'color', id: `f-${key}` });
  fields[key] = () => { i.value = p[key]; };
  i.addEventListener('input', () => { p[key] = i.value; changed(key); });
  return h('div', { className: 'row wide' }, h('label', { htmlFor: i.id, textContent: t(label) }), i);
}

function group(title, open, ...kids) {
  return h('fieldset', {}, h('details', { open }, h('summary', { textContent: t(title) }), h('div', { className: 'body' }, ...kids)));
}

function shapePicker(kind, presets) {
  const btns = Object.entries(presets).map(([id, s]) => {
    const b = h('button', { type: 'button', title: t(s.label), 'aria-label': t(s.label) },
      h('img', { alt: '', src: `data:image/svg+xml,${encodeURIComponent(s.svg)}` }));
    b.addEventListener('click', () => usePreset(kind, id));
    b.dataset.id = id;
    return b;
  });
  const file = h('input', { type: 'file', accept: '.svg,.png,.jpg,.jpeg,.webp,image/svg+xml,image/png,image/jpeg,image/webp' });
  const name = h('span');
  const drop = h('label', { className: 'upload' }, file, name);
  file.addEventListener('change', () => { if (file.files[0]) importFile(kind, file.files[0]); file.value = ''; });
  for (const t of ['dragover', 'dragleave', 'drop']) {
    drop.addEventListener(t, (e) => {
      e.preventDefault();
      drop.classList.toggle('over', t === 'dragover');
      if (t === 'drop' && e.dataTransfer.files[0]) importFile(kind, e.dataTransfer.files[0]);
    });
  }

  // Nachjustieren der Konturerkennung, nur bei importierten Dateien
  const canvas = h('canvas', { 'aria-label': t('Importiertes Bild mit erkannter Kontur') });
  const thr = h('input', { type: 'range', min: 2, max: 253, step: 1, id: `${kind}-thr` });
  const smooth = h('input', { type: 'range', min: 0, max: 10, step: 0.5, id: `${kind}-smooth` });
  const inv = h('input', { type: 'checkbox' });
  const many = h('input', { type: 'checkbox' });
  const retrace = () => {
    const s = shape[kind];
    Object.assign(s.trace, { threshold: +thr.value, smooth: +smooth.value, invert: inv.checked, largest: !many.checked });
    applyTrace(kind);
  };
  for (const i of [thr, smooth, inv, many]) i.addEventListener('input', retrace);
  const tune = h('div', { className: 'trace', hidden: true }, canvas,
    h('div', { className: 'row wide' }, h('label', { htmlFor: thr.id, textContent: t('Schwellwert') }), thr),
    h('div', { className: 'row wide' }, h('label', { htmlFor: smooth.id, textContent: t('Glättung') }), smooth),
    h('label', { className: 'check' }, inv, t('Auswahl umkehren')));
  if (kind === 'shadow') tune.append(h('label', { className: 'check' }, many, t('Mehrere getrennte Flächen zulassen')));

  fields[`${kind}-shape`] = () => {
    const s = shape[kind];
    for (const b of btns) b.setAttribute('aria-pressed', String(s?.preset === b.dataset.id));
    name.textContent = s && !s.preset ? t('{name} ersetzen', { name: s.name }) : t('SVG, PNG oder JPG importieren');
    tune.hidden = !s?.src || !!s.preset;
    if (!tune.hidden) {
      thr.value = s.trace.threshold; smooth.value = s.trace.smooth; inv.checked = s.trace.invert; many.checked = !s.trace.largest;
      for (const r of [thr, smooth]) r.style.setProperty('--f', `${((r.value - r.min) / (r.max - r.min)) * 100}%`);
      drawTrace(canvas, s);
    }
  };
  tune.append(h('p', { className: 'note', textContent: t('Am besten klappt es mit einer dunklen Silhouette auf hellem, ruhigem Hintergrund.') }));
  return [h('div', { className: 'shapes' }, ...btns), drop, tune];
}

function drawTrace(canvas, s) {
  const W = canvas.width = 640, H = canvas.height = 300, c = canvas.getContext('2d');
  const k = Math.min((W - 24) / s.src.w, (H - 24) / s.src.h);
  c.fillStyle = '#8c93a6'; c.fillRect(0, 0, W, H);
  c.translate((W - s.src.w * k) / 2, (H - s.src.h * k) / 2); c.scale(k, k);
  c.drawImage(s.src.canvas, 0, 0);
  c.lineWidth = 4 / k; c.strokeStyle = '#1f9fe8'; c.fillStyle = 'rgb(31 159 232 / .22)';
  c.beginPath();
  for (const l of s.pixelLoops) { l.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); }
  c.fill(); c.stroke();
}

function buildControls() {
  const form = $('#controls');
  const open = [...form.querySelectorAll('details')].map((d) => d.open); // beim Sprachwechsel beibehalten
  form.replaceChildren();
  for (const k in fields) delete fields[k];
  const seg = (v, label) => {
    const i = h('input', { type: 'radio', name: 'mode', value: v });
    i.addEventListener('change', () => { p.mode = v; changed('mode'); });
    return h('label', {}, i, t(label));
  };
  const mode = h('div', { className: 'seg', role: 'radiogroup', 'aria-label': t('Randart') }, seg('profil', 'Nur Höhenverlauf'), seg('exakt', 'Mit Durchbrüchen'));
  const modeNote = h('p', { className: 'note' });
  fields.mode = () => {
    mode.querySelectorAll('input').forEach((i) => { i.checked = i.value === p.mode; });
    modeNote.textContent = p.mode === 'profil'
      ? t('Geschlossener Rand, druckt ohne Stützen. Lücken zwischen Licht und äußerer Schattenkante werden gefüllt.')
      : t('Öffnungen im Rand bilden auch Lücken nach, etwa zwischen Arm und Körper. Dabei entstehen Überhänge im Druck.');
  };
  const fit = h('button', { type: 'button', className: 'button', textContent: t('Schatten passend einsetzen') });
  fit.addEventListener('click', () => { if (fitShadow()) { syncFields(); schedule(); } });

  form.append(
    group('Leuchtkasten', true, ...shapePicker('box', BOX_PRESETS),
      number('boxW', 'Breite', 30, 400, 1, 'mm', { hardMin: 10, hardMax: 2000 }),
      number('boxH', 'Höhe', 30, 400, 1, 'mm', { hardMin: 10, hardMax: 2000, get: () => p.boxW * shape.box.aspect, set: (v) => { p.boxW = v / shape.box.aspect; } }),
      number('wall', 'Wandstärke', 0.8, 8, 0.1, 'mm', { hardMin: 0.4, hardMax: 30 }),
      number('floor', 'Bodenstärke', 1, 10, 0.1, 'mm', { hardMin: 0.4, hardMax: 30 }),
      number('minRim', 'Mindestrand', 0, 20, 0.5, 'mm', { hardMin: 0, hardMax: 100 }),
      number('gap', 'Wandabstand', 0, 50, 0.5, 'mm', { hardMin: 0, hardMax: 300 })),
    group('Schatten an der Wand', true, ...shapePicker('shadow', SHADOW_PRESETS),
      number('shW', 'Breite', 50, 1500, 1, 'mm', { hardMin: 10, hardMax: 6000 }),
      number('shH', 'Höhe', 50, 1500, 1, 'mm', { hardMin: 10, hardMax: 6000, get: () => p.shW * shape.shadow.aspect, set: (v) => { p.shW = v / shape.shadow.aspect; } }),
      number('shX', 'Versatz X', -300, 300, 0.5, 'mm', { hardMin: -3000, hardMax: 3000 }),
      number('shY', 'Versatz Y', -300, 300, 0.5, 'mm', { hardMin: -3000, hardMax: 3000 }),
      fit, mode, modeNote),
    group('Lichtquelle', true,
      number('lx', 'Position X', -150, 150, 0.5, 'mm', { hardMin: -1000, hardMax: 1000 }),
      number('ly', 'Position Y', -150, 150, 0.5, 'mm', { hardMin: -1000, hardMax: 1000 }),
      number('lh', 'Höhe über Wand', 15, 250, 0.5, 'mm', { hardMin: 5, hardMax: 1000 }),
      number('ld', 'Durchmesser', 0, 60, 0.5, 'mm', { hardMin: 0, hardMax: 300 }),
      number('temp', 'Lichtfarbe', 1800, 6500, 100, 'K', { hardMin: 1500, hardMax: 10000 }),
      h('p', { className: 'note', textContent: t('Je kleiner der Durchmesser, desto schärfer die Schattenkante.') })),
    group('LED-Halter und Kabel', false,
      check('post', 'Halter unter der Lichtquelle'),
      number('postD', 'Durchmesser', 4, 60, 0.5, 'mm', { hardMin: 2, hardMax: 200 }),
      number('postGap', 'Licht über Halter', 0, 30, 0.5, 'mm', { hardMin: 0, hardMax: 200 }),
      check('cable', 'Bohrung mit Kabelkanal nach unten'),
      number('bore', 'Bohrung', 1, 30, 0.5, 'mm', { hardMin: 0.5, hardMax: 100 }),
      number('channelW', 'Kanalbreite', 1, 20, 0.5, 'mm', { hardMin: 0.5, hardMax: 100 }),
      number('channelD', 'Kanaltiefe', 0.5, 8, 0.1, 'mm', { hardMin: 0.2, hardMax: 30 })),
    group('Darstellung', false,
      number('ambient', 'Raumlicht', 0, 100, 1, '%', { hardMax: 100 }),
      number('bright', 'Helligkeit', 10, 300, 1, '%', { hardMax: 1000 }),
      color('boxColor', 'Kastenfarbe'), color('wallColor', 'Wandfarbe'),
      check('showRays', 'Lichtstrahlen zeigen'), check('showTarget', 'Sollkontur zeigen')),
  );
  open.forEach((o, i) => { form.querySelectorAll('details')[i].open = o; });
}

function syncFields() {
  for (const k in fields) fields[k]();
  const [r, g, b] = kelvin(p.temp).map(Math.round);
  document.documentElement.style.setProperty('--lamp', `rgb(${r} ${g} ${b})`);
}

function changed(key) {
  if (LOOK.has(key)) {
    syncFields();
    viewer?.setLook(p);
    if (key === 'temp' && chart) chart.draw();
    save();
    return;
  }
  syncFields();
  schedule();
}

/* ---------- Formen ---------- */

async function usePreset(kind, id, fit = true) {
  const preset = (kind === 'box' ? BOX_PRESETS : SHADOW_PRESETS)[id];
  const src = await loadSource(preset.svg);
  shape[kind] = { preset: id, name: preset.label, ...traceOutline(src, { threshold: src.autoThreshold, smooth: 0, largest: true }) };
  if (!fit) return;
  if (kind === 'box') { p.boxW = preset.width; placeLight(); }
  if (kind === 'shadow' && id === 'figur' && shape.box?.preset === 'kreuz') {
    Object.assign(p, CROSS_FIGURE);
    plan.auto = true;
  } else fitShadow();
  syncFields(); schedule();
}

async function importFile(kind, file) {
  try {
    const src = await loadSource(file);
    const before = shape[kind];
    shape[kind] = { name: file.name, src, trace: { threshold: src.autoThreshold, smooth: src.isSvg ? 0 : 2, invert: false, largest: true } };
    try { applyTrace(kind, true); } catch (e) { shape[kind] = before; throw e; }
  } catch (e) {
    message([e.message]);
  }
}

function applyTrace(kind, first = false) {
  const s = shape[kind];
  try {
    Object.assign(s, traceOutline(s.src, s.trace));
  } catch (e) {
    if (first) throw e;
    message([e.message]);
    return;
  }
  if (first) {
    if (kind === 'box') placeLight();
    fitShadow();
  }
  syncFields(); schedule();
}

// Licht dorthin setzen, wo im Kasten am meisten Platz ist
function placeLight() {
  const loop = placeLoops(shape.box.loops, p.boxW)[0];
  const H = p.boxW * shape.box.aspect, N = 40;
  const dist = (x, y) => {
    let m = Infinity, c = false;
    for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
      const [ax, ay] = loop[j], [bx, by] = loop[i], dx = bx - ax, dy = by - ay;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      m = Math.min(m, Math.hypot(ax + dx * t - x, ay + dy * t - y));
      if ((ay > y) !== (by > y) && x < (dx * (y - ay)) / dy + ax) c = !c;
    }
    return c ? m : -m;
  };
  let best = [-Infinity, 0, 0];
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    const x = (i / N - 0.5) * p.boxW, y = (j / N - 0.5) * H, d = dist(x, y) - Math.hypot(x, y) * 0.02;
    if (d > best[0]) best = [d, x, y];
  }
  p.lx = Math.round(best[1] * 2) / 2; p.ly = Math.round(best[2] * 2) / 2;
}

function fitShadow() {
  const box = placeLoops(shape.box.loops, p.boxW)[0];
  const base = p.gap + p.floor + p.minRim;
  const ratio = Math.max(1.5, (p.lh / Math.max(5, p.lh - base)) * 1.15);
  const f = autoFit(box, shape.shadow.loops, p.lx, p.ly, ratio);
  if (plan) plan.auto = true; // neue Größe: wieder alles zeigen
  if (!f) { message([t('Für diese Schattenform gibt es keine passende Lage. Verschiebe die Lichtquelle in den Kasten.')]); return false; }
  p.shW = Math.ceil(f.width); p.shX = Math.round(f.x * 2) / 2; p.shY = Math.round(f.y * 2) / 2;
  return true;
}

/* ---------- Berechnung ---------- */

let queued = false;
function schedule() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; compute(); });
}

function compute() {
  const boxLoop = placeLoops(shape.box.loops, p.boxW)[0];
  const shadowLoops = placeLoops(shape.shadow.loops, p.shW, p.shX, p.shY);
  const bounds = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  for (const l of [boxLoop, ...shadowLoops]) for (const [x, y] of l) {
    bounds.x0 = Math.min(bounds.x0, x); bounds.x1 = Math.max(bounds.x1, x);
    bounds.y0 = Math.min(bounds.y0, y); bounds.y1 = Math.max(bounds.y1, y);
  }
  let model;
  try {
    model = buildModel(boxLoop, shadowLoops, p);
  } catch (e) {
    current = null;
    $('#download').disabled = true;
    message([e.message || t('Dieser Körper lässt sich nicht berechnen. Ändere die Maße.')]);
    return;
  }
  const profile = rimProfile(boxLoop, shadowLoops, p);
  current = { model, profile, boxLoop, shadowLoops, bounds, p };
  viewer?.setModel(current);
  plan.update(current);
  chart.set(profile, p);

  const msgs = model.warnings.slice();
  const bad = profile.points.reduce((s, q, i, a) => s + (q.ok ? 0 : (i + 1 < a.length ? a[i + 1].s : profile.length) - q.s), 0) / profile.length;
  if (bad > 0.004 && model.lightInside) {
    msgs.push({ text: t('An {n} % des Rands liegt die Schattenkante zu nah am Kasten (rot markiert). Dort bestimmt der Kasten selbst den Schatten.', { n: fmt(bad * 100, 0) }), action: t('Schatten passend einsetzen'), run: () => { if (fitShadow()) { syncFields(); schedule(); } } });
  }
  message(msgs);
  facts(model, profile);
  $('#download').disabled = false;
  save();
}

function facts(m, profile) {
  const blur = profile.points.filter((q) => q.ok).map((q) => p.ld * (q.D / q.d - 1)).sort((a, b) => a - b);
  const rows = [
    [t('Maße'), `${m.size.map((v) => fmt(v, 0)).join(' × ')} mm`, true],
    [t('Material'), `${fmt(m.volume / 1000, 0)} cm³`],
    [t('Formtreue'), `${fmt(Math.floor(m.match * 1000) / 10)} %`],
    [t('Dreiecke'), fmt(m.print.indices.length / 3, 0)],
    [t('Randunschärfe'), blur.length ? t('ca. {n} mm', { n: fmt(blur[blur.length >> 1], 0) }) : '–'],
  ];
  $('#facts').replaceChildren(...rows.map(([k, v, full]) => h('div', { className: full ? 'full' : '' }, h('dt', { textContent: k }), h('dd', { textContent: v }))));
}

function message(list) {
  $('#messages').replaceChildren(...list.map((m) => {
    if (typeof m === 'string') return h('p', { textContent: m });
    const b = h('button', { type: 'button', className: 'plain', textContent: m.action });
    b.addEventListener('click', m.run);
    return h('p', {}, m.text, ' ', b);
  }));
}

function download() {
  if (!current) return;
  const url = URL.createObjectURL(new Blob([toSTL(current.model.print, p.gap)], { type: 'model/stl' }));
  const label = (s, presets) => (s.preset ? t(presets[s.preset].label) : s.name.replace(/\.[^.]+$/, ''))
    .toLowerCase().replace(/[^a-z0-9äöüß]+/g, '-').replace(/^-|-$/g, '') || 'form';
  const a = h('a', { href: url, download: `${t('leuchtkasten')}_${label(shape.box, BOX_PRESETS)}_${label(shape.shadow, SHADOW_PRESETS)}.stl` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/* ---------- Sitzung merken ---------- */

let saveTimer;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const pack = (s) => ({ preset: s.preset, name: s.name, loops: s.loops, aspect: s.aspect });
    try { localStorage.setItem(STORE, JSON.stringify({ touched: true, p, box: pack(shape.box), shadow: pack(shape.shadow) })); } catch { /* Speicher gesperrt oder voll */ }
  }, 400);
}

function restore() {
  try {
    const d = JSON.parse(localStorage.getItem(STORE));
    const ok = (s) => s && Array.isArray(s.loops) && s.loops[0]?.length >= 3 && s.aspect > 0;
    if (!d || !ok(d.box) || !ok(d.shadow)) return false;
    // Unveränderte frühere Startansicht (Kreuz und Figur) durch die aktuelle ersetzen
    if (!d.touched && d.box.preset === 'kreuz' && d.shadow.preset === 'figur' && Object.keys(CROSS_FIGURE).every((k) => d.p?.[k] === CROSS_FIGURE[k])) return false;
    for (const k in DEFAULTS) if (typeof d.p?.[k] === typeof DEFAULTS[k]) p[k] = d.p[k];
    shape.box = d.box; shape.shadow = d.shadow;
    return true;
  } catch { return false; }
}

/* ---------- Start ---------- */

function showTab(three) {
  $('#v3d').hidden = !three; $('#cams').hidden = !three || !viewer;
  $('#v2d').hidden = three; $('#hint2d').hidden = three; $('#zooms').hidden = three;
  $('#t3d').setAttribute('aria-selected', three); $('#t2d').setAttribute('aria-selected', !three);
  if (three) viewer?.resize();
}

function applyLanguage() {
  translatePage();
  buildControls();
  $('#hint2d').textContent = hint();
  $('#lang').textContent = getLang() === 'de' ? 'English' : 'Deutsch';
  $('#lang').lang = getLang() === 'de' ? 'en' : 'de';
  plan.svg.setAttribute('aria-label', t('Maßstäbliche Ansicht von Leuchtkasten, Schatten und Lichtquelle'));
}

async function start() {
  translatePage();
  $('#controls').addEventListener('submit', (e) => e.preventDefault());
  plan = new Plan($('#v2d'), (kind, x, y) => {
    if (kind === 'licht') { p.lx = x; p.ly = y; }
    if (kind === 'schatten') { p.shX = x; p.shY = y; }
    const at = kind && { x: fmt(x), y: fmt(y) };
    $('#hint2d').textContent = !kind ? hint() : kind === 'licht' ? t('Licht: X {x} mm, Y {y} mm', at) : t('Schatten: X {x} mm, Y {y} mm', at);
    if (kind) { syncFields(); schedule(); }
  });
  $('#zooms').addEventListener('click', (e) => {
    const z = e.target.dataset.zoom;
    if (z === 'fit') plan.fit(); else if (z) plan.zoom(z === 'in' ? 1.5 : 1 / 1.5);
  });
  chart = new ProfileView($('#profile'), $('#readout'), (q) => { viewer?.mark(q); plan.mark(q); });
  applyLanguage();
  $('#lang').addEventListener('click', () => {
    setLang(getLang() === 'de' ? 'en' : 'de');
    applyLanguage(); syncFields(); compute();
  });
  $('#t3d').addEventListener('click', () => showTab(true));
  $('#t2d').addEventListener('click', () => showTab(false));
  $('#cams').addEventListener('click', (e) => { if (e.target.dataset.cam) viewer?.view(e.target.dataset.cam); });
  $('#download').addEventListener('click', download);
  $('#reset').addEventListener('click', async () => {
    if (!confirm(t('Alle Einstellungen und importierten Formen verwerfen?'))) return;
    Object.assign(p, DEFAULTS);
    plan.auto = true;
    await defaults(); syncFields(); schedule();
  });

  const defaults = async () => { await usePreset('box', 'lotus', false); await usePreset('shadow', 'buddha', false); };
  await initGeometry(createManifold);
  if (!restore()) await defaults();
  let no3d = false;
  try { viewer = new Viewer($('#v3d')); } catch { no3d = true; showTab(false); $('#t3d').disabled = true; }
  syncFields();
  compute();
  if (no3d) message([t('Dieser Browser stellt kein WebGL bereit. Anordnung und STL-Ausgabe funktionieren trotzdem.')]);
  $('#busy').remove();
  document.fonts?.ready.then(() => chart.draw());
}

start().catch((e) => { console.error(e); $('#busy').textContent = t('Start fehlgeschlagen: {e}', { e: e.message }); });
