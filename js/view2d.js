// Draufsicht auf die Wand: Kasten, Schatten und Licht maßstäblich; Licht und Schatten sind ziehbar.
const NS = 'http://www.w3.org/2000/svg';
const el = (n, a = {}) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); return e; };
const pathOf = (loops) => loops.map((l) => 'M' + l.map(([x, y]) => `${x.toFixed(2)} ${(-y).toFixed(2)}`).join('L') + 'Z').join('');

export class Plan {
  constructor(host, onMove) {
    this.svg = el('svg', { role: 'img', 'aria-label': 'Maßstäbliche Ansicht von Leuchtkasten, Schatten und Lichtquelle' });
    host.append(this.svg);
    this.onMove = onMove;
    const L = this.l = {};
    for (const k of ['grid', 'shadow', 'cast', 'box', 'inner', 'bad', 'dims', 'light', 'mark']) this.svg.append(L[k] = el('g', { class: `pl-${k}` }));
    this.svg.addEventListener('pointerdown', (e) => this.#down(e));
  }

  #pt(e) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(this.svg.getScreenCTM().inverse());
    return [p.x, -p.y];
  }

  #down(e) {
    const g = e.target.closest('[data-drag]');
    if (!g) return;
    e.preventDefault();
    const kind = g.dataset.drag, [x0, y0] = this.#pt(e), p = this.p;
    const s = kind === 'licht' ? [p.lx, p.ly] : [p.shX, p.shY];
    this.dragging = true;
    const ctm = this.svg.getScreenCTM().inverse();
    const move = (ev) => {
      const q = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(ctm);
      const r = (v) => Math.round(v * 2) / 2;
      this.onMove(kind, r(s[0] + q.x - x0), r(s[1] - q.y - y0));
    };
    const up = () => {
      this.dragging = false;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      this.onMove(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  update({ boxLoop, shadowLoops, profile, model, bounds, p }) {
    this.p = p;
    const { l } = this;
    if (!this.dragging) {
      const m = Math.max(bounds.x1 - bounds.x0, bounds.y1 - bounds.y0) * 0.09 + 10;
      const vb = [bounds.x0 - m, -bounds.y1 - m, bounds.x1 - bounds.x0 + 2 * m, bounds.y1 - bounds.y0 + 2 * m];
      this.svg.setAttribute('viewBox', vb.join(' '));
      this.unit = Math.max(vb[2], vb[3]) / 100;
      this.svg.style.setProperty('--u', `${this.unit}px`);
    }
    const u = this.unit;
    for (const k in l) if (k !== 'mark') l[k].replaceChildren();

    const b = bounds, step = 50;
    for (let x = Math.ceil((b.x0 - 400) / step) * step; x <= b.x1 + 400; x += step) l.grid.append(el('line', { x1: x, x2: x, y1: -b.y1 - 800, y2: -b.y0 + 800 }));
    for (let y = Math.ceil((b.y0 - 400) / step) * step; y <= b.y1 + 400; y += step) l.grid.append(el('line', { y1: -y, y2: -y, x1: b.x0 - 800, x2: b.x1 + 800 }));

    if (model) l.cast.append(el('path', { d: pathOf(model.cast), 'fill-rule': 'evenodd' }));
    l.shadow.append(el('path', { d: pathOf(shadowLoops), 'data-drag': 'schatten' }));
    l.box.append(el('path', { d: pathOf([boxLoop]) }));
    if (model) l.inner.append(el('path', { d: pathOf(model.innerLoops) }));

    const pts = profile.points;
    let d = '';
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

    const g = el('g', { 'data-drag': 'licht' });
    g.append(
      el('circle', { class: 'hit', cx: p.lx, cy: -p.ly, r: Math.max(p.ld / 2, 5 * u) }),
      el('circle', { class: 'ring', cx: p.lx, cy: -p.ly, r: Math.max(p.ld / 2, 2.2 * u) + u }),
      el('circle', { class: 'led', cx: p.lx, cy: -p.ly, r: Math.max(p.ld / 2, 0.8 * u) }),
    );
    l.light.append(g);
  }

  mark(q) {
    this.l.mark.replaceChildren();
    if (!q) return;
    const k = q.D > q.d ? q.D / q.d : 1;
    this.l.mark.append(
      el('line', { x1: this.p.lx, y1: -this.p.ly, x2: this.p.lx + (q.x - this.p.lx) * k, y2: -(this.p.ly + (q.y - this.p.ly) * k) }),
      el('circle', { cx: q.x, cy: -q.y, r: 1.1 * this.unit }),
    );
  }
}
