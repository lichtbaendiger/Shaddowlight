// Geometrie: Wand = Ebene z=0, Betrachter bei +z. Alle Maße in mm, Nullpunkt = Mitte des Leuchtkastens.
//
// Kernidee: Ein Lichtpunkt L in Höhe h über der Wand und die gewünschte Schattenkontur S
// spannen einen Kegel auf (Spitze = L, Grundfläche = S). Schneidet man einen hohen Rand
// mit diesem Kegel, streift jeder Lichtstrahl, der die Oberkante berührt, die Wand genau auf S.
// Daraus folgt die Randhöhe an einem Punkt im Abstand d vom Licht:
//     t = h * (1 - d / D)      D = Abstand der Schattenkante in derselben Richtung

import { t } from './i18n.js';

let M = null;

export async function initGeometry(factory, wasmUrl) {
  M = await factory(wasmUrl ? { locateFile: () => wasmUrl } : {});
  M.setup();
}

const signedArea = (l) => {
  let s = 0;
  for (let i = 0, j = l.length - 1; i < l.length; j = i++) s += l[j][0] * l[i][1] - l[i][0] * l[j][1];
  return s / 2;
};

/** Normierte Kontur auf mm bringen, gegen den Uhrzeigersinn ausrichten. */
export function placeLoops(loops, width, dx = 0, dy = 0) {
  return loops.map((l) => {
    const o = l.map(([x, y]) => [x * width + dx, y * width + dy]);
    return signedArea(o) < 0 ? o.reverse() : o;
  });
}

export function insideLoops(loops, x, y) {
  let c = false;
  for (const l of loops) {
    for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
      const [xi, yi] = l[i], [xj, yj] = l[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
  }
  return c;
}

function edgeTable(loops, lx, ly) {
  const n = loops.reduce((s, l) => s + l.length, 0);
  const e = new Float64Array(n * 4);
  let k = 0;
  for (const l of loops) for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
    e[k++] = l[j][0] - lx; e[k++] = l[j][1] - ly; e[k++] = l[i][0] - lx; e[k++] = l[i][1] - ly;
  }
  return e;
}

// Entfernungen, in denen der Strahl vom Licht in Richtung (ux,uy) die Kontur kreuzt.
function rayHits(e, ux, uy) {
  const hits = [];
  for (let k = 0; k < e.length; k += 4) {
    const sa = ux * e[k + 1] - uy * e[k], sb = ux * e[k + 3] - uy * e[k + 2];
    if ((sa > 0) === (sb > 0)) continue;
    const t = sa / (sa - sb);
    const d = (e[k] + (e[k + 2] - e[k]) * t) * ux + (e[k + 1] + (e[k + 3] - e[k + 1]) * t) * uy;
    if (d > 0) hits.push(d);
  }
  return hits.sort((a, b) => a - b);
}

// Für „Nur Höhenverlauf“: pro Richtung zählt die äußerste Schattenkante.
function outermostPolygon(e) {
  const eps = 5e-5;
  const ang = [];
  for (let k = 0; k < e.length; k += 4) {
    const a = Math.atan2(e[k + 1], e[k]);
    ang.push(a - eps, a + eps);
  }
  for (let i = 0; i < 720; i++) ang.push(-Math.PI + (i + 0.5) * Math.PI / 360);
  ang.sort((a, b) => a - b);
  const out = [];
  let last = -Infinity;
  for (const a of ang) {
    if (a - last < 1e-6) continue;
    last = a;
    const ux = Math.cos(a), uy = Math.sin(a), h = rayHits(e, ux, uy);
    const R = h.length ? h[h.length - 1] : 0.05;
    out.push([ux * R, uy * R]);
  }
  return out;
}

/** Höhenverlauf entlang der Außenkante; je Punkt eine Liste massiver Höhenbereiche. */
export function rimProfile(boxLoop, shadowLoops, p) {
  const { lx, ly, lh, mode } = p;
  const e = edgeTable(shadowLoops, lx, ly);
  const base = p.gap + p.floor + p.minRim;
  const pts = [];
  let s = 0;
  for (let i = 0; i < boxLoop.length; i++) {
    const a = boxLoop[i], b = boxLoop[(i + 1) % boxLoop.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1e-9) continue;
    const a0 = Math.atan2(a[1] - ly, a[0] - lx), a1 = Math.atan2(b[1] - ly, b[0] - lx);
    let da = Math.abs(a1 - a0); if (da > Math.PI) da = 2 * Math.PI - da;
    const n = Math.max(1, Math.ceil(len / 1.2), Math.ceil(da / 0.008));
    for (let k = 0; k < n; k++) {
      const x = a[0] + ((b[0] - a[0]) * k) / n, y = a[1] + ((b[1] - a[1]) * k) / n;
      pts.push({ x, y, s: s + (len * k) / n });
    }
    s += len;
  }
  for (const q of pts) {
    const dx = q.x - lx, dy = q.y - ly, d = Math.hypot(dx, dy) || 1e-6;
    const hits = rayHits(e, dx / d, dy / d);
    const D = hits.length ? hits[hits.length - 1] : 0;
    q.d = d; q.D = D;
    q.ok = D >= (d * lh) / (lh - base) - 0.05;
    q.solid = [[p.gap, base]];
    const tz = (R) => lh * (1 - d / R);
    let iv;
    if (mode === 'profil' || hits.length < 2) iv = [[0, D]];
    else {
      const r = hits.slice();
      if (r.length % 2) r.unshift(0);
      iv = [];
      for (let k = 0; k < r.length; k += 2) iv.push([r[k], r[k + 1]]);
    }
    for (const [r0, r1] of iv) {
      const z1 = r1 > 0 ? tz(r1) : 0, z0 = r0 > 0 ? Math.max(tz(r0), p.gap) : p.gap;
      if (z1 > z0) q.solid.push([z0, z1]);
    }
    q.top = Math.max(...q.solid.map((v) => v[1]));
  }
  return { points: pts, length: s, base };
}

function meshOf(man) {
  const m = man.getMesh();
  const np = m.numProp;
  let pos = m.vertProperties;
  if (np !== 3) {
    const n = pos.length / np, o = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) o[i * 3 + c] = pos[i * np + c];
    pos = o;
  }
  return { positions: new Float32Array(pos), indices: new Uint32Array(m.triVerts) };
}

/** Baut Druckkörper und prüft den tatsächlich entstehenden Schatten. */
export function buildModel(boxLoop, shadowLoops, p) {
  const bin = [];
  const keep = (o) => { bin.push(o); return o; };
  const { CrossSection: CS, Manifold: MF } = M;
  const warnings = [];
  const { lx, ly, lh, gap } = p;
  const base = gap + p.floor + p.minRim;
  if (lh <= base + 2) {
    throw new Error(t('Die Lichtquelle muss höher als {n} mm über der Wand sitzen (Boden und Mindestrand liegen darunter).', { n: Math.ceil(base + 2) }));
  }
  try {
    const outer = keep(keep(new CS([boxLoop], 'Positive')).simplify(0.01));
    const inner = keep(keep(outer.offset(-p.wall, 'Miter', 3)).simplify(0.01));
    const ring = inner.isEmpty() ? outer : keep(outer.subtract(inner));
    if (inner.isEmpty()) warnings.push(t('Die Wandstärke füllt den ganzen Kasten. Verringere sie oder vergrößere den Kasten.'));

    const rel = shadowLoops.map((l) => l.map(([x, y]) => [x - lx, y - ly]));
    const target = keep(new CS(rel, 'NonZero'));
    const e = edgeTable(shadowLoops, lx, ly);
    const footprint = p.mode === 'profil' ? keep(new CS([outermostPolygon(e)], 'Positive')) : target;

    // Lichtkegel: Grundfläche an der Wand, Spitze in der Lichtquelle
    const cone = keep(keep(footprint.extrude(lh, 0, 0, [0, 0])).translate([lx, ly, 0]));
    const tall = keep(keep(ring.extrude(lh * 0.9995 - gap)).translate([0, 0, gap]));
    const rim = keep(tall.intersect(cone));
    const floor = keep(keep(outer.extrude(p.floor)).translate([0, 0, gap]));
    let body = keep(rim.add(floor));
    if (p.minRim > 0) body = keep(body.add(keep(keep(ring.extrude(p.floor + p.minRim)).translate([0, 0, gap]))));

    const parts = body.decompose().map(keep);
    if (parts.length > 1) {
      parts.sort((a, b) => b.volume() - a.volume());
      const loose = parts.slice(1).filter((q) => q.volume() > 0.5).length;
      body = parts[0];
      if (loose === 1) warnings.push(t('1 Teil des Schattens hat keine Verbindung zum Rand und wurde weggelassen.'));
      else if (loose) warnings.push(t('{n} Teile des Schattens haben keine Verbindung zum Rand und wurden weggelassen.', { n: loose }));
    }
    const shade = body;

    // Halter, Kabelbohrung und Kabelkanal
    const postTop = lh - p.postGap;
    const postHeight = postTop - gap;
    const postOn = p.post && postHeight > p.floor;
    if (postOn) {
      body = keep(body.add(keep(keep(MF.cylinder(postHeight, p.postD / 2, p.postD / 2, 64)).translate([lx, ly, gap]))));
    }
    if (p.cable) {
      if (postOn && p.bore > p.postD - 1.6) warnings.push(t('Die Kabelbohrung ist fast so breit wie der LED-Halter. Lass mindestens 0,8 mm Wand stehen.'));
      body = keep(body.subtract(keep(keep(MF.cylinder(lh * 2, p.bore / 2, p.bore / 2, 48)).translate([lx, ly, gap - lh / 2]))));
      const depth = Math.min(p.channelD, p.floor - 0.6);
      if (depth > 0.2) {
        const minY = Math.min(...boxLoop.map((q) => q[1]));
        const L = ly - minY + 5;
        body = keep(body.subtract(keep(keep(MF.cube([p.channelW, L, depth + 1])).translate([lx - p.channelW / 2, ly - L, gap - 1]))));
      } else warnings.push(t('Der Boden ist zu dünn für einen Kabelkanal.'));
    }

    // Gegenprobe: fertigen Körper vom Licht aus auf die Wand projizieren
    const cast = keep(keep(shade.warp((v) => {
      const k = lh / (lh - v[2]);
      v[0] = lx + (v[0] - lx) * k; v[1] = ly + (v[1] - ly) * k;
    })).project());
    const want = keep(keep(target.translate([lx, ly])).add(outer));
    const both = keep(cast.intersect(want)), any = keep(cast.add(want));
    const match = any.area() > 0 ? both.area() / any.area() : 0;

    const bb = body.boundingBox();
    const innerLoops = inner.toPolygons().map((l) => l.map((q) => [q[0], q[1]]));
    const lightInside = insideLoops([boxLoop], lx, ly) && insideLoops(shadowLoops, lx, ly);
    if (!insideLoops([boxLoop], lx, ly)) warnings.push(t('Die Lichtquelle sitzt außerhalb des Leuchtkastens. Schiebe sie hinein.'));
    else if (!insideLoops(innerLoops, lx, ly) || !discInside(innerLoops, lx, ly, p.ld / 2)) warnings.push(t('Die Lichtquelle passt nicht zwischen die Wände. Verkleinere oder verschiebe sie.'));
    if (!insideLoops(shadowLoops, lx, ly)) warnings.push(t('Die Lichtquelle liegt außerhalb der Schattenform. Verschiebe Licht oder Schatten.'));

    return {
      print: meshOf(body),
      shade: meshOf(shade),
      size: [bb.max[0] - bb.min[0], bb.max[1] - bb.min[1], bb.max[2] - bb.min[2]],
      volume: body.volume(),
      pieces: body.decompose().map(keep).length,
      match,
      cast: cast.toPolygons().map((l) => l.map((q) => [q[0], q[1]])),
      innerLoops,
      lightInside,
      warnings,
    };
  } finally {
    for (const o of new Set(bin)) { try { o.delete(); } catch { /* bereits freigegeben */ } }
  }
}

function discInside(loops, x, y, r) {
  for (const l of loops) for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
    const dx = l[i][0] - l[j][0], dy = l[i][1] - l[j][1];
    const t = Math.max(0, Math.min(1, ((x - l[j][0]) * dx + (y - l[j][1]) * dy) / (dx * dx + dy * dy || 1)));
    if (Math.hypot(l[j][0] + dx * t - x, l[j][1] + dy * t - y) < r) return false;
  }
  return true;
}

/**
 * Kleinste Schattengröße (mit Versatz) suchen, bei der die Schattenkante überall
 * mindestens `ratio`-mal so weit vom Licht entfernt liegt wie der Kastenrand.
 */
export function autoFit(boxLoop, shadowNorm, lx, ly, ratio = 1.5) {
  const per = resample(boxLoop, 140).map(([x, y]) => [(x - lx) * ratio, (y - ly) * ratio]);
  const loops = shadowNorm;
  let y0 = Infinity, y1 = -Infinity;
  for (const l of loops) for (const [, y] of l) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const reach = Math.max(...per.map(([x, y]) => Math.hypot(x, y)));
  const fits = (u, v, w) => per.every(([x, y]) => insideLoops(loops, u + x / w, v + y / w));
  let best = null;
  const probe = (u, v) => {
    if (!insideLoops(loops, u, v)) return;
    let hi = best ? best.w * 0.995 : reach * 40;
    if (!fits(u, v, hi)) return;
    let lo = reach * 0.5;
    for (let i = 0; i < 11; i++) { const m = (lo + hi) / 2; if (fits(u, v, m)) hi = m; else lo = m; }
    best = { w: hi, u, v };
  };
  const N = 15;
  probe(0, 0);
  for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) probe(-0.5 + i / N, y0 + ((y1 - y0) * j) / N);
  for (let step = 1 / N / 2, k = 0; best && k < 4; k++, step /= 2) {
    const { u, v } = best;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (i || j) probe(u + i * step / 2, v + (j * step * (y1 - y0)) / 2);
  }
  return best && { width: best.w, x: lx - best.u * best.w, y: ly - best.v * best.w };
}

function resample(loop, n) {
  const seg = loop.map((a, i) => { const b = loop[(i + 1) % loop.length]; return Math.hypot(b[0] - a[0], b[1] - a[1]); });
  const total = seg.reduce((a, b) => a + b, 0);
  const out = loop.length <= 80 ? loop.slice() : [];
  let i = 0, acc = 0;
  for (let k = 0; k < n; k++) {
    const s = (total * k) / n;
    while (acc + seg[i] < s) acc += seg[i++];
    const t = (s - acc) / (seg[i] || 1), a = loop[i], b = loop[(i + 1) % loop.length];
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}

/** Binäres STL; Rückseite liegt auf z=0, also direkt auf dem Druckbett. */
export function toSTL({ positions, indices }, zShift = 0) {
  const n = indices.length / 3;
  const buf = new ArrayBuffer(84 + n * 50);
  const dv = new DataView(buf);
  const head = 'Lichtbaendiger Shaddowlight, unit: mm';
  for (let i = 0; i < head.length; i++) dv.setUint8(i, head.charCodeAt(i));
  dv.setUint32(80, n, true);
  let o = 84;
  const v = (i) => [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2] - zShift];
  for (let t = 0; t < n; t++) {
    const a = v(indices[t * 3]), b = v(indices[t * 3 + 1]), c = v(indices[t * 3 + 2]);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const nn = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const l = Math.hypot(...nn) || 1;
    for (const x of [nn[0] / l, nn[1] / l, nn[2] / l, ...a, ...b, ...c]) { dv.setFloat32(o, x, true); o += 4; }
    dv.setUint16(o, 0, true); o += 2;
  }
  return buf;
}
