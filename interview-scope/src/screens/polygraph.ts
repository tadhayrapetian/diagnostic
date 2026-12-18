import { h, type Screen } from '../dom';
import { t, fmtTime } from '../i18n';
import { app, go, openEvent, eventTexts } from '../state';
import { C, MONO } from '../draw';
import { CUES } from '../cues';
import type { Analysis, Signal } from '../types';

interface Lane {
  key: string;
  sig: Signal | undefined;
  color: string;
  cues: string[];
  fmt: (v: number) => string;
  /** draw as filled blocks instead of a line */
  blocks?: boolean;
}

function lanes(a: Analysis): Lane[] {
  const S = a.signals;
  return [
    { key: 'loudness', sig: S.loudness, color: C.teal, cues: ['loudness'], fmt: (v) => `${v.toFixed(0)} dBFS` },
    { key: 'pitch', sig: S.pitch, color: C.lime, cues: ['pitch_peak', 'jitter'], fmt: (v) => `${v.toFixed(0)} Hz` },
    { key: 'brows', sig: S.brow_inner, color: C.teal, cues: ['brow_inner', 'brow_outer', 'forehead', 'micro'], fmt: (v) => `${(v * 100).toFixed(0)}%` },
    { key: 'blinks', sig: S.blink, color: C.lime, cues: ['blink_rate', 'blink_burst'], fmt: (v) => `${(v * 100).toFixed(0)}%` },
    { key: 'gaze', sig: S.gaze, color: C.teal, cues: ['gaze_shift', 'head_turn', 'head_tilt'], fmt: (v) => `${v.toFixed(0)}%` },
    { key: 'hands', sig: S.hand_face, color: C.lime, cues: ['touch_face', 'touch_nose', 'touch_mouth', 'touch_neck', 'fidget', 'arms_crossed', 'shrug', 'freeze'], fmt: (v) => `${v.toFixed(2)} fh` },
    { key: 'pauses', sig: S.speaking, color: C.teal, cues: ['pause', 'latency', 'filler', 'hedge', 'repeat', 'self_correct', 'speech_rate'], fmt: (v) => (v > 0.5 ? 'speech' : 'silence'), blocks: true },
  ];
}

export class PolyScreen implements Screen {
  private canvas!: HTMLCanvasElement;
  private tip!: HTMLElement;
  private view = { t0: 0, t1: 1 };
  private drag: { x: number; t0: number; t1: number; moved: boolean } | null = null;
  private mouse: { x: number; y: number } | null = null;
  private ro: ResizeObserver | null = null;
  private a!: Analysis;
  private L: Lane[] = [];
  private readonly LEFT = 120;
  private readonly TOP = 30;

  mount(root: HTMLElement) {
    const a = app.analysis;
    if (!a) {
      go('briefing');
      return;
    }
    this.a = a;
    this.L = lanes(a);
    this.view = { t0: 0, t1: a.duration };
    const T = t();
    this.canvas = h('canvas');
    this.tip = h('div', { class: 'poly-tip' });
    const box = h('div', { class: 'poly-canvas panel corners' }, this.canvas, this.tip);
    root.append(h('div', { class: 'poly' },
      h('div', { class: 'poly-head' },
        h('span', { class: 'label', style: 'color:var(--lime)' }, `// ${T.navPoly.toUpperCase()} · ${a.info.codename}`),
        h('span', { class: 'label' }, T.polyHint),
        h('button', { class: 'btn ghost small', onclick: () => { this.view = { t0: 0, t1: a.duration }; this.draw(); } }, '⤢ 1:1'),
      ),
      box,
    ));
    this.canvas.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    this.canvas.addEventListener('mousedown', (e) => (this.drag = { x: e.clientX, t0: this.view.t0, t1: this.view.t1, moved: false }));
    window.addEventListener('mouseup', this.onUp);
    this.canvas.addEventListener('mousemove', (e) => this.onMove(e));
    this.canvas.addEventListener('mouseleave', () => { this.mouse = null; this.tip.style.display = 'none'; this.draw(); });
    this.ro = new ResizeObserver(() => this.draw());
    this.ro.observe(box);
  }

  unmount() {
    window.removeEventListener('mouseup', this.onUp);
    this.ro?.disconnect();
  }

  private X(tt: number, W: number) {
    return this.LEFT + ((tt - this.view.t0) / (this.view.t1 - this.view.t0)) * (W - this.LEFT - 16);
  }
  private Tm(x: number, W: number) {
    return this.view.t0 + ((x - this.LEFT) / (W - this.LEFT - 16)) * (this.view.t1 - this.view.t0);
  }

  private onWheel(e: WheelEvent) {
    e.preventDefault();
    const W = this.canvas.clientWidth;
    const r = this.canvas.getBoundingClientRect();
    const tm = this.Tm(e.clientX - r.left, W);
    const f = Math.exp(e.deltaY * 0.0015);
    const span = Math.max(2, Math.min(this.a.duration, (this.view.t1 - this.view.t0) * f));
    let t0 = tm - ((tm - this.view.t0) / (this.view.t1 - this.view.t0)) * span;
    t0 = Math.max(0, Math.min(this.a.duration - span, t0));
    this.view = { t0, t1: t0 + span };
    this.draw();
  }

  private onMove(e: MouseEvent) {
    const r = this.canvas.getBoundingClientRect();
    this.mouse = { x: e.clientX - r.left, y: e.clientY - r.top };
    if (this.drag) {
      const W = this.canvas.clientWidth;
      const dx = e.clientX - this.drag.x;
      if (Math.abs(dx) > 3) this.drag.moved = true;
      const span = this.drag.t1 - this.drag.t0;
      let t0 = this.drag.t0 - (dx / (W - this.LEFT - 16)) * span;
      t0 = Math.max(0, Math.min(this.a.duration - span, t0));
      this.view = { t0, t1: t0 + span };
    }
    this.draw();
  }

  private onUp = (e: MouseEvent) => {
    const d = this.drag;
    this.drag = null;
    if (!d || d.moved || e.target !== this.canvas) return;
    const i = this.eventNear(this.mouse?.x ?? -99);
    if (i >= 0) openEvent(i);
  };

  private eventNear(x: number) {
    const W = this.canvas.clientWidth;
    let best = -1, bd = 8;
    this.a.events.forEach((ev, i) => {
      const d = Math.abs(this.X(ev.t, W) - x);
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }

  draw() {
    const c = this.canvas;
    const W = c.clientWidth, H = c.clientHeight;
    if (!W || !H) return;
    const dpr = window.devicePixelRatio || 1;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
    }
    const ctx = c.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const T = t();
    const a = this.a;
    const laneH = (H - this.TOP - 24) / this.L.length;
    const x0 = this.LEFT, x1 = W - 16;

    // baseline window
    ctx.fillStyle = 'rgba(255,179,71,0.06)';
    ctx.fillRect(this.X(a.baseline.start, W), this.TOP, this.X(a.baseline.end, W) - this.X(a.baseline.start, W), H - this.TOP - 24);

    // time grid
    const span = this.view.t1 - this.view.t0;
    const steps = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300];
    const step = steps.find((s) => (span / s) < (W - x0) / 90) ?? 600;
    ctx.font = `10px ${MONO}`;
    ctx.textBaseline = 'top';
    for (let s = Math.ceil(this.view.t0 / step) * step; s <= this.view.t1; s += step) {
      const x = this.X(s, W);
      ctx.fillStyle = 'rgba(95,212,208,0.08)';
      ctx.fillRect(x, this.TOP, 1, H - this.TOP - 24);
      ctx.fillStyle = C.dim;
      ctx.fillText(step < 1 ? `${fmtTime(s)}.${Math.round((s % 1) * 10)}` : fmtTime(s), x + 3, H - 18);
    }

    this.L.forEach((lane, li) => {
      const y0 = this.TOP + li * laneH;
      const yb = y0 + laneH - 6;
      const yt = y0 + 8;
      ctx.strokeStyle = C.line;
      ctx.beginPath();
      ctx.moveTo(0, y0 + laneH);
      ctx.lineTo(W, y0 + laneH);
      ctx.stroke();
      ctx.fillStyle = C.muted;
      ctx.font = `11px ${MONO}`;
      ctx.textBaseline = 'middle';
      ctx.fillText(T.lanes[lane.key], 12, y0 + laneH / 2 - 6);
      const sig = lane.sig;
      if (!sig) return;
      // y range: robust around the baseline
      const vals: number[] = [];
      for (let i = 0; i < sig.values.length; i += Math.max(1, Math.floor(sig.values.length / 3000))) if (Number.isFinite(sig.values[i])) vals.push(sig.values[i]);
      vals.sort((p, q) => p - q);
      let lo = lane.blocks ? 0 : Math.min(vals[Math.floor(vals.length * 0.01)] ?? 0, sig.base - 3 * sig.scale);
      let hi = lane.blocks ? 1 : Math.max(vals[Math.floor(vals.length * 0.99)] ?? 1, sig.base + 4 * sig.scale);
      if (lane.key === 'hands') { lo = 0; hi = Math.max(1.5, sig.base + 2 * sig.scale); }
      if (hi - lo < 1e-6) hi = lo + 1;
      const Y = (v: number) => {
        const k = (v - lo) / (hi - lo);
        const kk = lane.key === 'hands' ? 1 - Math.min(1, k) : k;
        return yb - Math.max(0, Math.min(1, kk)) * (yb - yt);
      };
      ctx.fillStyle = C.dim;
      ctx.font = `9px ${MONO}`;
      ctx.fillText(`σ ${lane.fmt(sig.scale).replace(/^-/, '')}`, 12, y0 + laneH / 2 + 9);
      // signal: min/max per pixel column
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, y0, x1 - x0, laneH);
      ctx.clip();
      ctx.strokeStyle = lane.color;
      ctx.fillStyle = lane.color;
      ctx.lineWidth = 1.2;
      const cols = Math.floor(x1 - x0);
      if (lane.blocks) {
        ctx.globalAlpha = 0.35;
        for (let px = 0; px < cols; px++) {
          const tt = this.Tm(x0 + px, W);
          const v = sig.values[Math.round(tt / sig.dt)];
          if (v > 0.5) ctx.fillRect(x0 + px, yt + (yb - yt) * 0.3, 1, (yb - yt) * 0.4);
        }
        ctx.globalAlpha = 1;
      } else {
        ctx.beginPath();
        let penDown = false;
        for (let px = 0; px < cols; px++) {
          const ta = this.Tm(x0 + px, W), tb = this.Tm(x0 + px + 1, W);
          const i0 = Math.floor(ta / sig.dt), i1 = Math.max(i0 + 1, Math.floor(tb / sig.dt));
          let mn = Infinity, mx = -Infinity;
          for (let i = i0; i < i1; i++) {
            const v = sig.values[i];
            if (Number.isFinite(v)) { if (v < mn) mn = v; if (v > mx) mx = v; }
          }
          if (mn === Infinity) { penDown = false; continue; }
          const ya = Y(mn), yb2 = Y(mx);
          if (!penDown) ctx.moveTo(x0 + px, ya);
          ctx.lineTo(x0 + px, ya);
          ctx.lineTo(x0 + px, yb2);
          penDown = true;
        }
        ctx.stroke();
      }
      // baseline dashed
      if (!lane.blocks) {
        ctx.strokeStyle = C.amber;
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x0, Y(sig.base));
        ctx.lineTo(x1, Y(sig.base));
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.strokeStyle = C.amber;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(x0, (yt + yb) / 2);
        ctx.lineTo(x1, (yt + yb) / 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      // cue hits on this lane
      ctx.fillStyle = 'rgba(255,77,77,0.22)';
      for (const hit of a.hits) {
        if (!lane.cues.includes(hit.cue) || hit.end < this.view.t0 || hit.start > this.view.t1) continue;
        const xa = this.X(hit.start, W), xb = this.X(hit.end, W);
        ctx.fillRect(xa, yt, Math.max(2, xb - xa), yb - yt);
      }
      ctx.restore();
    });

    // event markers across all lanes
    const hover = this.mouse ? this.eventNear(this.mouse.x) : -1;
    a.events.forEach((ev, i) => {
      const x = this.X(ev.t, W);
      if (x < x0 - 5 || x > x1 + 5) return;
      ctx.strokeStyle = C.red;
      ctx.lineWidth = i === hover ? 2 : 1;
      ctx.globalAlpha = i === hover ? 1 : 0.75;
      ctx.beginPath();
      ctx.moveTo(x, this.TOP);
      ctx.lineTo(x, H - 24);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = C.red;
      ctx.fillRect(x - 12, 6, 24, 18);
      ctx.fillStyle = C.bg;
      ctx.font = `700 10px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(i + 1).padStart(2, '0'), x, 15);
      ctx.textAlign = 'left';
    });

    // cursor + tooltip
    if (this.mouse && this.mouse.x > x0) {
      const tm = this.Tm(this.mouse.x, W);
      ctx.strokeStyle = 'rgba(200,245,106,0.5)';
      ctx.beginPath();
      ctx.moveTo(this.mouse.x, this.TOP);
      ctx.lineTo(this.mouse.x, H - 24);
      ctx.stroke();
      this.tip.style.display = 'block';
      this.tip.style.left = `${Math.min(W - 260, this.mouse.x + 14)}px`;
      this.tip.style.top = `${Math.max(30, this.mouse.y - 10)}px`;
      if (hover >= 0) {
        const ev = a.events[hover];
        this.tip.textContent = `#${hover + 1} ${fmtTime(ev.t, true)} · ${CUES[ev.cue].callout} · ${eventTexts(ev).title}`;
        this.tip.style.borderColor = C.red;
      } else {
        const li = Math.floor((this.mouse.y - this.TOP) / laneH);
        const lane = this.L[li];
        const v = lane?.sig ? lane.sig.values[Math.round(tm / lane.sig.dt)] : NaN;
        this.tip.textContent = `${fmtTime(tm, true)}${lane ? ` · ${T.lanes[lane.key]} ${Number.isFinite(v) ? lane.fmt(v) : '—'} · ${T.baselineLbl} ${lane.sig ? lane.fmt(lane.sig.base) : '—'}` : ''}`;
        this.tip.style.borderColor = C.line2;
      }
    } else this.tip.style.display = 'none';
  }
}
