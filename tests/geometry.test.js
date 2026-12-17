// Unabhängige Prüfung: Strahlen vom Licht durch das fertige Dreiecksnetz schießen
// und mit der gewünschten Schattenform vergleichen. Start: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import factory from '../vendor/manifold.js';
import { initGeometry, buildModel, placeLoops, insideLoops, toSTL, autoFit, rimProfile } from '../js/geometry.js';

await initGeometry(factory);

const cross = [[47, 0], [83, 0], [83, 47], [130, 47], [130, 83], [83, 83], [83, 186], [47, 186], [47, 83], [0, 83], [0, 47], [47, 47]]
  .map(([x, y]) => [(x - 65) / 130, -(y - 93) / 130]);
const ngon = (n, f) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI, r = f(a, i); return [r * Math.cos(a), r * Math.sin(a)]; });
const star = ngon(10, (a, i) => (i % 2 ? 0.3 : 0.5));
const circle = ngon(96, () => 0.5);
const hook = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [0.3, 0.5], [0.3, -0.25], [0.2, -0.25], [0.2, 0.2], [-0.5, 0.2]];

const base = {
  wall: 2.4, floor: 3, minRim: 1, gap: 0, mode: 'profil', lx: 0, ly: 28, lh: 60, ld: 12,
  post: false, postD: 14, postGap: 3, cable: false, bore: 6, channelW: 5, channelD: 2,
};

function blocked(mesh, L, W) {
  const { positions: P, indices: I } = mesh;
  const d = [W[0] - L[0], W[1] - L[1], W[2] - L[2]];
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]];
    const e2 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
    const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
    if (Math.abs(det) < 1e-12) continue;
    const s = [L[0] - P[a], L[1] - P[a + 1], L[2] - P[a + 2]];
    const u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det;
    if (u < 0 || u > 1) continue;
    const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
    const v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det;
    if (v < 0 || u + v > 1) continue;
    const k = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
    if (k > 1e-6 && k < 1 - 1e-6) return true;
  }
  return false;
}

function edgeDistance(loops, x, y) {
  let m = Infinity;
  for (const l of loops) for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
    const dx = l[i][0] - l[j][0], dy = l[i][1] - l[j][1];
    const t = Math.max(0, Math.min(1, ((x - l[j][0]) * dx + (y - l[j][1]) * dy) / (dx * dx + dy * dy)));
    m = Math.min(m, Math.hypot(l[j][0] + dx * t - x, l[j][1] + dy * t - y));
  }
  return m;
}

function compare(model, boxLoop, shadow, p, R) {
  let wrong = 0, n = 0, seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  while (n < 1500) {
    const x = (rnd() - 0.5) * R, y = (rnd() - 0.5) * R;
    if (edgeDistance([...shadow, boxLoop], x, y) < 0.3) continue; // Kante selbst: 0,3 mm Toleranz
    n++;
    const want = insideLoops(shadow, x, y) || insideLoops([boxLoop], x, y);
    if (blocked(model.shade, [p.lx, p.ly, p.lh], [x, y, 0]) !== want) wrong++;
  }
  return wrong / n;
}

function assertWatertight({ indices: I }) {
  const edges = new Map();
  for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = I[t + k], b = I[t + ((k + 1) % 3)];
    edges.set(`${a},${b}`, (edges.get(`${a},${b}`) || 0) + 1);
  }
  for (const [k, c] of edges) {
    const [a, b] = k.split(',');
    assert.equal(c, 1); assert.equal(edges.get(`${b},${a}`), 1);
  }
}

for (const [name, shape, width] of [['Stern', star, 620], ['Kreis', circle, 420]]) {
  test(`Kreuz wirft ${name}`, () => {
    const box = placeLoops([cross], 130)[0], shadow = placeLoops([shape], width);
    const m = buildModel(box, shadow, base);
    assert.deepEqual(m.warnings, []);
    assert.equal(compare(m, box, shadow, base, 700), 0);
    assert.ok(m.match > 0.995, `match ${m.match}`);
    assertWatertight(m.print);
  });
}

test('Hinterschnitt: Durchbrüche treffen exakt, reiner Höhenverlauf füllt die Lücke', () => {
  const p = { ...base, lx: 0, ly: 0, mode: 'exakt' };
  const box = placeLoops([circle], 60)[0], shadow = placeLoops([hook], 320, 0, 10);
  const exact = buildModel(box, shadow, p);
  assert.equal(compare(exact, box, shadow, p, 420), 0);
  const prof = buildModel(box, shadow, { ...p, mode: 'profil' });
  assert.ok(prof.match < exact.match);
  assertWatertight(exact.print);
});

test('Licht außermittig, mit Wandabstand, Halter und Kabelkanal', () => {
  const p = { ...base, lx: 8, ly: 20, lh: 72, gap: 6, post: true, cable: true };
  const box = placeLoops([cross], 130)[0], shadow = placeLoops([star], 700, 15, -10);
  const m = buildModel(box, shadow, p);
  assert.equal(compare(m, box, shadow, p, 800), 0);
  assert.equal(m.pieces, 1);
  assertWatertight(m.print);
  const stl = new DataView(toSTL(m.print, p.gap));
  const head = String.fromCharCode(...new Uint8Array(stl.buffer, 0, 80));
  assert.ok(head.startsWith('Lichtbaendiger'));
  let minZ = Infinity;
  for (let i = 0; i < stl.getUint32(80, true); i++) for (let k = 0; k < 3; k++) minZ = Math.min(minZ, stl.getFloat32(84 + i * 50 + 12 + k * 12 + 8, true));
  assert.ok(Math.abs(minZ) < 1e-4);
});

test('Automatisches Einpassen macht jede Richtung erreichbar', () => {
  const box = placeLoops([cross], 130)[0];
  const fit = autoFit(box, [star], 0, 28);
  const prof = rimProfile(box, placeLoops([star], fit.width, fit.x, fit.y), base);
  assert.ok(prof.points.every((q) => q.ok));
});
