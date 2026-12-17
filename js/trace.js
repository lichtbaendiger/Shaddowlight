// Konturerkennung: SVG/PNG/JPG -> Außenform als Polygon.
// SVG wird hochaufgelöst gerastert, damit Striche, Gruppen, Transformationen und CSS
// ohne eigenen SVG-Interpreter korrekt berücksichtigt werden.

import { t } from './i18n.js';

const MAX_SIDE = 1200;
const PAD = 6;

/** Lädt eine Datei oder SVG-Text und liefert die Rasterdaten zum (mehrfachen) Tracen. */
export async function loadSource(input) {
  let blob;
  let isSvg = false;
  if (typeof input === 'string') {
    isSvg = true;
    blob = new Blob([fixSvg(input)], { type: 'image/svg+xml' });
  } else if (input.type === 'image/svg+xml' || /\.svg$/i.test(input.name || '')) {
    isSvg = true;
    blob = new Blob([fixSvg(await input.text())], { type: 'image/svg+xml' });
  } else {
    blob = input;
  }

  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
    } catch {
      throw new Error(t('Die Datei lässt sich nicht als Bild lesen. Möglich sind SVG, PNG und JPG.'));
    }
    const iw = img.naturalWidth || 1000;
    const ih = img.naturalHeight || 1000;
    const s = isSvg ? MAX_SIDE / Math.max(iw, ih) : Math.min(1, MAX_SIDE / Math.max(iw, ih));
    const w = Math.max(8, Math.round(iw * s));
    const h = Math.max(8, Math.round(ih * s));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    return { canvas, isSvg, ...analyse(ctx.getImageData(0, 0, w, h)) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Ohne width/height hat ein SVG keine Eigengröße; Firefox zeichnet es dann nicht auf ein Canvas.
function fixSvg(text) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const root = doc.documentElement;
  if (root.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) {
    throw new Error(t('Die SVG-Datei ist beschädigt oder enthält keine Grafik.'));
  }
  const absolute = (v) => /^\s*[\d.]+\s*(px|mm|cm|in|pt|pc)?\s*$/.test(v || '');
  if (!absolute(root.getAttribute('width')) || !absolute(root.getAttribute('height'))) {
    const vb = (root.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
    const ok = vb.length === 4 && vb[2] > 0 && vb[3] > 0;
    root.setAttribute('width', ok ? vb[2] : 1000);
    root.setAttribute('height', ok ? vb[3] : 1000);
  }
  return new XMLSerializer().serializeToString(doc);
}

/** Baut ein Feld 0..255: hoch = gehört zur Form. */
export function analyse({ data, width: w, height: h }) {
  const n = w * h;
  const field = new Uint8ClampedArray(n);

  let transparent = 0;
  for (let i = 0; i < n; i++) if (data[i * 4 + 3] < 128) transparent++;
  if (transparent > n * 0.005) {
    for (let i = 0; i < n; i++) field[i] = data[i * 4 + 3];
    return { field, w, h, mode: 'alpha', autoThreshold: 128 };
  }

  // Hintergrundfarbe = Median der Randpixel; gleichmäßiger Rand -> Farbabstand, sonst Helligkeit.
  const edge = [[], [], []];
  const push = (x, y) => { for (let c = 0; c < 3; c++) edge[c].push(data[(y * w + x) * 4 + c]); };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  const bg = edge.map((a) => a.slice().sort((p, q) => p - q)[a.length >> 1]);
  let uniform = 0;
  for (let i = 0; i < edge[0].length; i++) {
    if (Math.max(...[0, 1, 2].map((c) => Math.abs(edge[c][i] - bg[c]))) < 24) uniform++;
  }
  const plain = uniform > edge[0].length * 0.85;
  const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
  for (let i = 0; i < n; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    field[i] = plain
      ? Math.max(Math.abs(r - bg[0]), Math.abs(g - bg[1]), Math.abs(b - bg[2]))
      : 255 - lum(r, g, b);
  }
  return { field, w, h, mode: plain ? 'farbe' : 'helligkeit', autoThreshold: otsu(field) };
}

function otsu(field) {
  const hist = new Float64Array(256);
  for (const v of field) hist[v]++;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let wb = 0, sb = 0, best = -1, lo = 128, hi = 128;
  for (let t = 0; t < 255; t++) {
    wb += hist[t];
    if (!wb) continue;
    const wf = field.length - wb;
    if (!wf) break;
    sb += t * hist[t];
    const d = sb / wb - (sum - sb) / wf;
    const v = wb * wf * d * d;
    if (v > best * (1 + 1e-9)) { best = v; lo = hi = t; } else if (v >= best * (1 - 1e-9)) hi = t;
  }
  return Math.min(250, Math.max(5, Math.round((lo + hi) / 2) + 1));
}

/**
 * Außenkontur(en) ermitteln.
 * opts: { threshold 1..254, invert, smooth 0..10, largest }
 * Ergebnis: { loops, pixelLoops, aspect } – loops normiert auf Breite 1, Mittelpunkt 0/0, y nach oben.
 */
export function traceOutline(src, opts) {
  const { threshold, invert = false, smooth = 0, largest = true } = opts;
  const W = src.w + PAD * 2;
  const H = src.h + PAD * 2;
  let f = new Float32Array(W * H);
  for (let y = 0; y < src.h; y++) {
    for (let x = 0; x < src.w; x++) {
      const v = src.field[y * src.w + x];
      f[(y + PAD) * W + x + PAD] = invert ? 255 - v : v;
    }
  }
  const iso = (invert ? 255 - threshold : threshold) + 0.01;
  if (smooth > 0 && src.mode !== 'alpha') f = blur(f, W, H, Math.min(3, Math.ceil(smooth / 2)));

  const keep = outerMask(f, W, H, iso, largest);
  if (!keep) throw new Error(t('Keine Form gefunden. Ändere den Schwellwert oder kehre die Auswahl um.'));
  for (let i = 0; i < f.length; i++) {
    if (keep[i] === 1) f[i] = Math.max(f[i], iso + 0.5);       // Form inkl. gefüllter Löcher
    else if (keep[i] === 0) f[i] = Math.min(f[i], iso - 0.5);  // Hintergrund / verworfene Teile
  }

  let px = marchingSquares(f, W, H, iso).filter((l) => area(l) > 12);
  if (!px.length) throw new Error(t('Keine Form gefunden. Ändere den Schwellwert oder kehre die Auswahl um.'));
  px.sort((a, b) => area(b) - area(a));
  px = largest ? px.slice(0, 1) : px.slice(0, 40);
  const tol = Math.max(0.35, Math.max(W, H) * 0.0004);
  px = px.map((l) => simplifyLoop(smooth > 0 ? gaussLoop(l, smooth * Math.max(W, H) / 900) : l, tol))
    .filter((l) => l.length >= 3);

  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const l of px) for (const [x, y] of l) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const bw = x1 - x0, bh = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return {
    loops: px.map((l) => l.map(([x, y]) => [(x - cx) / bw, -(y - cy) / bw])),
    pixelLoops: px.map((l) => l.map(([x, y]) => [x - PAD + 0.5, y - PAD + 0.5])),
    aspect: bh / bw,
  };
}

function blur(f, W, H, r) {
  const t = new Float32Array(f.length), o = new Float32Array(f.length), k = 2 * r + 1;
  for (let y = 0; y < H; y++) {
    let s = 0;
    for (let x = -r; x < W; x++) {
      s += x + r < W ? f[y * W + x + r] : 0;
      if (x - r - 1 >= 0) s -= f[y * W + x - r - 1];
      if (x >= 0) t[y * W + x] = s / k;
    }
  }
  for (let x = 0; x < W; x++) {
    let s = 0;
    for (let y = -r; y < H; y++) {
      s += y + r < H ? t[(y + r) * W + x] : 0;
      if (y - r - 1 >= 0) s -= t[(y - r - 1) * W + x];
      if (y >= 0) o[y * W + x] = s / k;
    }
  }
  return o;
}

// 1 = Form (Löcher gefüllt), 0 = außen. Nur die Außenform zählt.
function outerMask(f, W, H, iso, largest) {
  const N = W * H;
  const label = new Int32Array(N);
  const stack = new Int32Array(N);
  const sizes = [0];
  for (let i = 0; i < N; i++) {
    if (label[i] || f[i] < iso) continue;
    const id = sizes.length;
    let sp = 0, size = 0;
    stack[sp++] = i; label[i] = id;
    while (sp) {
      const p = stack[--sp]; size++;
      const x = p % W;
      for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) {
        if (q >= 0 && q < N && !label[q] && f[q] >= iso) { label[q] = id; stack[sp++] = q; }
      }
    }
    sizes.push(size);
  }
  if (sizes.length === 1) return null;
  let big = 1;
  for (let i = 2; i < sizes.length; i++) if (sizes[i] > sizes[big]) big = i;
  if (sizes[big] < 20) return null;
  const min = Math.max(20, sizes[big] * 0.002);
  const on = (i) => label[i] && (largest ? label[i] === big : sizes[label[i]] >= min);

  const out = new Uint8Array(N).fill(1);
  let sp = 0;
  stack[sp++] = 0; out[0] = 0;
  while (sp) {
    const p = stack[--sp], x = p % W;
    for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) {
      if (q >= 0 && q < N && out[q] && !on(q)) { out[q] = 0; stack[sp++] = q; }
    }
  }
  return out;
}

function marchingSquares(f, W, H, iso) {
  const next = new Map();
  const pts = new Map();
  const hk = (x, y) => 2 * (y * W + x);      // Kante (x,y)-(x+1,y)
  const vk = (x, y) => 2 * (y * W + x) + 1;  // Kante (x,y)-(x,y+1)
  const lerp = (a, b) => (iso - a) / (b - a);
  for (let y = 0; y < H - 1; y++) {
    for (let x = 0; x < W - 1; x++) {
      const a = f[y * W + x], b = f[y * W + x + 1], c = f[(y + 1) * W + x + 1], d = f[(y + 1) * W + x];
      const k = (a >= iso ? 1 : 0) | (b >= iso ? 2 : 0) | (c >= iso ? 4 : 0) | (d >= iso ? 8 : 0);
      if (k === 0 || k === 15) continue;
      const T = hk(x, y), B = hk(x, y + 1), L = vk(x, y), R = vk(x + 1, y);
      const seg = (p, q) => {
        next.set(q, p);
        for (const e of [p, q]) {
          if (pts.has(e)) continue;
          pts.set(e, e === T ? [x + lerp(a, b), y] : e === B ? [x + lerp(d, c), y + 1]
            : e === L ? [x, y + lerp(a, d)] : [x + 1, y + lerp(b, c)]);
        }
      };
      switch (k) { // Form liegt immer auf derselben Seite -> einheitlicher Umlaufsinn
        case 1: seg(L, T); break;
        case 2: seg(T, R); break;
        case 3: seg(L, R); break;
        case 4: seg(R, B); break;
        case 5: seg(L, T); seg(R, B); break;
        case 6: seg(T, B); break;
        case 7: seg(L, B); break;
        case 8: seg(B, L); break;
        case 9: seg(B, T); break;
        case 10: seg(T, R); seg(B, L); break;
        case 11: seg(B, R); break;
        case 12: seg(R, L); break;
        case 13: seg(R, T); break;
        case 14: seg(T, L); break;
      }
    }
  }
  const loops = [];
  while (next.size) {
    const start = next.keys().next().value;
    const loop = [];
    let e = start;
    while (next.has(e)) {
      loop.push(pts.get(e));
      const q = next.get(e);
      next.delete(e);
      e = q;
    }
    if (e === start && loop.length > 2) loops.push(loop);
  }
  return loops;
}

/** Vorzeichenbehaftete Fläche; bei unseren Pixel-Konturen positiv für Außenkonturen. */
export function area(l) {
  let s = 0;
  for (let i = 0, j = l.length - 1; i < l.length; j = i++) s += l[j][0] * l[i][1] - l[i][0] * l[j][1];
  return s / 2;
}

function gaussLoop(loop, sigma) {
  const n0 = loop.length;
  const len = [0];
  for (let i = 1; i <= n0; i++) {
    const a = loop[i - 1], b = loop[i % n0];
    len.push(len[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = len[n0];
  const n = Math.max(16, Math.round(total));
  const step = total / n;
  const pts = [];
  for (let i = 0, k = 0; i < n; i++) {
    const s = i * step;
    while (len[k + 1] < s) k++;
    const t = (s - len[k]) / (len[k + 1] - len[k] || 1), a = loop[k], b = loop[(k + 1) % n0];
    pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  const sg = sigma / step;
  const r = Math.min(Math.ceil(sg * 3), (n >> 1) - 1);
  const w = [];
  let ws = 0;
  for (let i = -r; i <= r; i++) { const g = Math.exp(-(i * i) / (2 * sg * sg)); w.push(g); ws += g; }
  return pts.map((_, i) => {
    let x = 0, y = 0;
    for (let j = -r; j <= r; j++) {
      const p = pts[(i + j + n) % n];
      x += p[0] * w[j + r]; y += p[1] * w[j + r];
    }
    return [x / ws, y / ws];
  });
}

// Douglas-Peucker auf geschlossener Kontur
function simplifyLoop(loop, tol) {
  let far = 0, fd = -1;
  for (let i = 1; i < loop.length; i++) {
    const d = (loop[i][0] - loop[0][0]) ** 2 + (loop[i][1] - loop[0][1]) ** 2;
    if (d > fd) { fd = d; far = i; }
  }
  const open = loop.concat([loop[0]]);
  const keep = new Uint8Array(open.length);
  keep[0] = keep[far] = keep[open.length - 1] = 1;
  const stack = [[0, far], [far, open.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop();
    const [ax, ay] = open[i], dx = open[j][0] - ax, dy = open[j][1] - ay, l = Math.hypot(dx, dy) || 1e-9;
    let m = -1, md = tol;
    for (let k = i + 1; k < j; k++) {
      const d = Math.abs((open[k][0] - ax) * dy - (open[k][1] - ay) * dx) / l;
      if (d > md) { md = d; m = k; }
    }
    if (m > 0) { keep[m] = 1; stack.push([i, m], [m, j]); }
  }
  return open.slice(0, -1).filter((_, i) => keep[i]);
}
