// Abgewickelter Rand: waagerecht der Weg entlang der Außenkante, senkrecht die Höhe.
export class ProfileView {
  constructor(canvas, readout, onHover) {
    Object.assign(this, { canvas, readout, onHover });
    this.ctx = canvas.getContext('2d');
    new ResizeObserver(() => this.draw()).observe(canvas.parentElement);
    const at = (e) => {
      if (!this.data) return;
      const r = canvas.getBoundingClientRect();
      const s = ((e.clientX - r.left - this.ml) / (r.width - this.ml - 8)) * this.data.profile.length;
      const pts = this.data.profile.points;
      let lo = 0, hi = pts.length - 1;
      while (lo < hi) { const m = (lo + hi + 1) >> 1; if (pts[m].s <= s) lo = m; else hi = m - 1; }
      this.hover = pts[lo];
      this.draw(); onHover(this.hover);
    };
    canvas.addEventListener('pointerdown', at);
    canvas.addEventListener('pointermove', at);
    canvas.addEventListener('pointerleave', () => { this.hover = null; this.draw(); onHover(null); });
    this.ml = 34;
  }

  set(profile, p) { this.data = { profile, p }; this.hover = null; this.draw(); }

  draw() {
    const { canvas, ctx, data, ml } = this;
    const box = canvas.parentElement.getBoundingClientRect();
    if (!box.width || !data) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2), W = canvas.clientWidth, H = canvas.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const css = getComputedStyle(document.documentElement), col = (n) => css.getPropertyValue(n).trim();
    const { points: pts, length } = data.profile, gap = data.p.gap;
    const top = Math.max(...pts.map((q) => q.top)) - gap;
    const step = top > 120 ? 50 : top > 50 ? 20 : top > 22 ? 10 : 5;
    const max = Math.ceil((top * 1.05) / step) * step;
    const X = (s) => ml + (s / length) * (W - ml - 8), Y = (z) => H - 6 - ((z - gap) / max) * (H - 16);

    ctx.font = '11px Barlow, sans-serif';
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (let z = 0; z <= max; z += step) {
      if (max / step > 4 && (z / step) % 2) continue;
      ctx.strokeStyle = col('--line'); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(ml, Math.round(Y(z + gap)) + 0.5); ctx.lineTo(W - 8, Math.round(Y(z + gap)) + 0.5); ctx.stroke();
      ctx.fillStyle = col('--muted'); ctx.fillText(String(z), ml - 7, Y(z + gap));
    }
    for (let i = 0; i < pts.length; i++) {
      const snap = (x) => Math.round(x * dpr) / dpr;
      const x0 = snap(X(pts[i].s)), x1 = snap(X(i + 1 < pts.length ? pts[i + 1].s : length));
      ctx.fillStyle = pts[i].ok ? col('--lamp') : col('--bad');
      for (const [a, b] of pts[i].solid) ctx.fillRect(x0, Y(b), x1 - x0, Y(a) - Y(b));
    }
    const q = this.hover;
    if (q) {
      ctx.strokeStyle = col('--mark'); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(X(q.s), 4); ctx.lineTo(X(q.s), H - 6); ctx.stroke();
      ctx.fillStyle = col('--mark'); ctx.beginPath(); ctx.arc(X(q.s), Y(q.top), 4, 0, 7); ctx.fill();
      this.readout.textContent = `${fmt(q.top - gap)} mm hoch, Schattenkante ${fmt(q.D)} mm vom Licht`;
    } else this.readout.textContent = `${fmt(Math.min(...pts.map((v) => v.top)) - gap)} bis ${fmt(top)} mm auf ${fmt(length, 0)} mm Umfang`;
  }
}

export const fmt = (v, d = 1) => v.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
