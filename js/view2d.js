// Draufsicht auf die Wand: Kasten, Schatten und Licht maßstäblich; Licht und Schatten sind ziehbar.
const NS = 'http://www.w3.org/2000/svg';
const el = (n, a = {}) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); return e; };
const pathOf = (loops) => loops.map((l) => 'M' + l.map(([x, y]) => `${x.toFixed(2)} ${(-y).toFixed(2)}`).join('L') + 'Z').join('');

const SLOP = 5;        // px Fingerweg, bevor etwas verschoben wird
const LIGHT_HIT = 24;  // px Griffradius um die Lichtquelle
const MIN_SPAN = 15, MAX_SPAN = 8000; // sichtbarer Ausschnitt in mm

/**
 * Bedienung: Auf der Lichtquelle ziehen verschiebt das Licht, überall sonst den Schatten.
 * Zwei Finger, Mausrad oder Tasten zoomen; zwei Finger oder mittlere/rechte Maustaste verschieben den Ausschnitt.
 */
export class Plan {
  constructor(host, onMove) {
    this.svg = el('svg', { role: 'img', 'aria-label': 'Maßstäbliche Ansicht von Leuchtkasten, Schatten und Lichtquelle' });
    host.append(this.svg);
    this.onMove = onMove;
    const L = this.l = {};
    for (const k of ['grid', 'cast', 'shadow', 'box', 'inner', 'bad', 'dims', 'light', 'mark']) this.svg.append(L[k] = el('g', { class: `pl-${k}` }));

    this.view = null;      // { cx, cy, w, h } in mm, y nach unten
    this.auto = true;      // Ausschnitt folgt dem Modell, bis jemand zoomt oder zieht
    this.ptr = new Map();  // aktive Finger/Maus
    this.act = null;       // { kind: 'licht' | 'schatten' | 'ansicht' | 'fertig', ... }

    const s = this.svg;
    s.addEventListener('pointerdown', (e) => this.#down(e));
    s.addEventListener('pointermove', (e) => this.#move(e));
    for (const t of ['pointerup', 'pointercancel']) s.addEventListener(t, (e) => this.#up(e));
    s.addEventListener('contextmenu', (e) => e.preventDefault());
    s.addEventListener('wheel', (e) => {
      e.preventDefault();
      const r = this.#rect();
      this.#zoomAt(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0016)), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
    new ResizeObserver(() => { if (this.data) { if (this.auto) this.fit(); else this.#apply(); } }).observe(host);
  }

  #rect() { return this.svg.getBoundingClientRect(); }

  // mm je Bildschirmpixel
  get #mm() {
    const r = this.#rect();
    return this.view && r.width ? Math.max(this.view.w / r.width, this.view.h / r.height) : 1;
  }

  /** Alles zeigen und dem Modell wieder folgen. */
  fit() {
    this.auto = true;
    if (!this.data) return;
    const b = this.data.bounds;
    // Platz für Tasten oben, Maßlinie und Hinweis unten (in Pixeln)
    const r = this.#rect(), W = r.width || 400, H = r.height || 400, top = 58, bottom = 66, side = 18;
    const mm = Math.max((b.x1 - b.x0) / Math.max(50, W - 2 * side), (b.y1 - b.y0) / Math.max(50, H - top - bottom));
    this.view = { cx: (b.x0 + b.x1) / 2, cy: -(b.y0 + b.y1) / 2 + ((bottom - top) / 2) * mm, w: W * mm, h: H * mm };
    this.#apply();
  }

  zoom(f) {
    const r = this.#rect();
    this.#zoomAt(f, r.width / 2, r.height / 2);
  }

  #zoomAt(f, px, py) {
    if (!this.view) return;
    const r = this.#rect(), v = this.view, mm = this.#mm;
    const span = Math.max(v.w, v.h);
    f = Math.min(span / MIN_SPAN, Math.max(span / MAX_SPAN, f));
    const x = (px - r.width / 2) * mm, y = (py - r.height / 2) * mm;
    this.view = { cx: v.cx + x - x / f, cy: v.cy + y - y / f, w: v.w / f, h: v.h / f };
    this.auto = false;
    this.#apply();
  }

  #apply() {
    const v = this.view;
    this.svg.setAttribute('viewBox', [v.cx - v.w / 2, v.cy - v.h / 2, v.w, v.h].map((n) => n.toFixed(3)).join(' '));
    this.unit = this.#mm * 4.2; // Strichstärken und Symbole bleiben am Bildschirm gleich groß
    this.svg.style.setProperty('--u', `${this.unit}px`);
    this.#draw();
  }

  #down(e) {
    if (e.pointerType !== 'mouse') e.preventDefault();
    try { this.svg.setPointerCapture(e.pointerId); } catch { /* Zeiger schon wieder weg */ }
    this.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.ptr.size === 1) {
      if (e.pointerType === 'mouse' && e.button !== 0) { this.act = { kind: 'ansicht' }; return; }
      const r = this.#rect(), mm = this.#mm, v = this.view, p = this.data.p;
      const lx = r.width / 2 + (p.lx - v.cx) / mm, ly = r.height / 2 + (-p.ly - v.cy) / mm;
      const hit = Math.max(LIGHT_HIT, p.ld / 2 / mm);
      const kind = Math.hypot(e.clientX - r.left - lx, e.clientY - r.top - ly) <= hit ? 'licht' : 'schatten';
      this.act = {
        kind, x: e.clientX, y: e.clientY, moved: false, slop: e.pointerType === 'mouse' ? 1 : SLOP,
        from: kind === 'licht' ? [p.lx, p.ly] : [p.shX, p.shY],
      };
    } else if (this.ptr.size === 2) {
      // Zweiter Finger: angefangenes Verschieben zurücknehmen, ab jetzt zoomen
      const a = this.act;
      if (a?.moved) this.onMove(a.kind, ...a.from);
      this.act = { kind: 'ansicht' };
      this.onMove(null);
    }
  }

  #move(e) {
    const q = this.ptr.get(e.pointerId);
    if (!q) return;
    const a = this.act;
    if (a?.kind === 'ansicht') {
      const pts = [...this.ptr.values()].slice(0, 2);
      const mid = () => [pts.reduce((s, t) => s + t.x, 0) / pts.length, pts.reduce((s, t) => s + t.y, 0) / pts.length];
      const gap = () => (pts.length > 1 ? Math.max(12, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)) : 1);
      const m0 = mid(), g0 = gap();
      q.x = e.clientX; q.y = e.clientY;
      const m1 = mid(), r = this.#rect(), mm = this.#mm;
      this.view.cx -= (m1[0] - m0[0]) * mm;
      this.view.cy -= (m1[1] - m0[1]) * mm;
      this.#zoomAt(gap() / g0, m1[0] - r.left, m1[1] - r.top);
      return;
    }
    q.x = e.clientX; q.y = e.clientY;
    if (!a || a.kind === 'fertig') return;
    if (!a.moved) {
      if (Math.hypot(q.x - a.x, q.y - a.y) < a.slop) return;
      a.moved = true; a.x = q.x; a.y = q.y; // ab hier zählen, damit nichts springt
      this.auto = false;                    // Ausschnitt beim Ziehen und danach stehen lassen
      return;
    }
    const mm = this.#mm, grid = mm < 0.35 ? 10 : 2; // hineingezoomt 0,1 mm, sonst 0,5 mm
    const snap = (n) => Math.round(n * grid) / grid + 0; // + 0 vermeidet „-0“
    this.onMove(a.kind, snap(a.from[0] + (q.x - a.x) * mm), snap(a.from[1] - (q.y - a.y) * mm));
  }

  #up(e) {
    if (!this.ptr.delete(e.pointerId)) return;
    if (this.ptr.size) { this.act = { kind: 'fertig' }; return; } // Restfinger nach dem Zoomen bewegt nichts
    this.act = null;
    this.onMove(null);
  }

  update(data) {
    this.data = data;
    if (this.auto || !this.view) this.fit(); else this.#draw();
  }

  #draw() {
    const { boxLoop, shadowLoops, profile, model, p } = this.data;
    const { l, view: v } = this;
    const u = this.unit, r = this.#rect(), mm = this.#mm;
    for (const k in l) if (k !== 'mark') l[k].replaceChildren();

    // Raster: Schrittweite passend zur Vergrößerung
    const step = this.step = [1, 5, 10, 50, 100, 500, 1000].find((s) => s / mm >= 22) || 1000;
    const hw = Math.max(v.w, r.width * mm) / 2, hh = Math.max(v.h, r.height * mm) / 2;
    let d = '';
    for (let x = Math.ceil((v.cx - hw) / step) * step; x <= v.cx + hw; x += step) d += `M${x} ${v.cy - hh}V${v.cy + hh}`;
    for (let y = Math.ceil((v.cy - hh) / step) * step; y <= v.cy + hh; y += step) d += `M${v.cx - hw} ${y}H${v.cx + hw}`;
    l.grid.append(el('path', { d }));

    if (model) l.cast.append(el('path', { d: pathOf(model.cast), 'fill-rule': 'evenodd' }));
    l.shadow.append(el('path', { d: pathOf(shadowLoops) }));
    l.box.append(el('path', { d: pathOf([boxLoop]) }));
    if (model) l.inner.append(el('path', { d: pathOf(model.innerLoops) }));

    const pts = profile.points;
    d = '';
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], c = pts[(i + 1) % pts.length];
      if (!a.ok || !c.ok) d += `M${a.x.toFixed(2)} ${(-a.y).toFixed(2)}L${c.x.toFixed(2)} ${(-c.y).toFixed(2)}`;
    }
    if (d) l.bad.append(el('path', { d }));

    const sx = shadowLoops.flat().map((q) => q[0]), sy = shadowLoops.flat().map((q) => q[1]);
    const X0 = Math.min(...sx), X1 = Math.max(...sx), Y0 = Math.min(...sy);
    const text = el('text', { x: (X0 + X1) / 2, y: -Y0 + 5.4 * u });
    text.textContent = `${Math.round(X1 - X0)} mm`;
    l.dims.append(el('path', { d: `M${X0} ${-Y0 + 2 * u}H${X1}M${X0} ${-Y0 + u}v${2 * u}M${X1} ${-Y0 + u}v${2 * u}` }), text);

    l.light.append(
      el('circle', { class: 'ring', cx: p.lx, cy: -p.ly, r: Math.max(p.ld / 2, 2.2 * u) + u }),
      el('circle', { class: 'led', cx: p.lx, cy: -p.ly, r: Math.max(p.ld / 2, 0.8 * u) }),
    );
  }

  mark(q) {
    this.l.mark.replaceChildren();
    if (!q || !this.data) return;
    const p = this.data.p;
    const k = q.D > q.d ? q.D / q.d : 1;
    this.l.mark.append(
      el('line', { x1: p.lx, y1: -p.ly, x2: p.lx + (q.x - p.lx) * k, y2: -(p.ly + (q.y - p.ly) * k) }),
      el('circle', { cx: q.x, cy: -q.y, r: 1.1 * this.unit }),
    );
  }
}
