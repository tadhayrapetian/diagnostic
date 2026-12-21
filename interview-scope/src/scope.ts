// The observation renderer: plays the video into a canvas with a HUD and freezes on key events,
// zooming the "camera" into the relevant zone. Used by the observation screen and the WebM export.
import type { Analysis, FaceFrame, KeyEvent, Rect, Signal } from './types';
import { CUES } from './cues';
import { C, MONO, SANS, FACE, brackets, faceBox, faceMesh, hands as drawHands, lines, pose as drawPose, tag, easeInOut, type Mapper } from './draw';
import { fmtTime, lang, t as tr } from './i18n';
import { formatValue } from './state';
import { sfx } from './sound';

export const TIMING = { zoomIn: 0.8, read: 4.2, count: 2.0, zoomOut: 0.5 };
const FULL: Rect = { x: 0, y: 0, w: 1, h: 1 };

export interface ScopeState {
  mode: 'play' | 'freeze';
  idx: number;
  phase: 'zoomIn' | 'read' | 'count' | 'zoomOut' | 'none';
  remaining: number; // seconds of countdown left
  paused: boolean;
}

export function sigAt(sig: Signal | undefined, t: number, search = 6): number {
  if (!sig) return NaN;
  const i = Math.round((t - sig.t0) / sig.dt);
  for (let d = 0; d <= search; d++) {
    const a = sig.values[i - d];
    if (Number.isFinite(a)) return a;
    const b = sig.values[i + d];
    if (Number.isFinite(b)) return b;
  }
  return NaN;
}

export class Scope {
  hud = true;
  mesh = false;
  mode: 'play' | 'freeze' = 'play';
  idx = -1;
  paused = false;
  /** stop at events while playing */
  autoFreeze = true;
  onFreeze?: (idx: number) => void;
  onResume?: () => void;
  onEnded?: () => void;
  private elapsed = 0;
  private last = 0;
  private prevT = 0;
  private raf = 0;
  private ctx: CanvasRenderingContext2D;
  readonly W: number;
  readonly H: number;
  private ownLoop: boolean;

  constructor(public canvas: HTMLCanvasElement, public video: HTMLVideoElement, public a: Analysis, opts: { maxWidth?: number; ownLoop?: boolean } = {}) {
    const scale = Math.min(1, (opts.maxWidth ?? 1280) / Math.max(a.width, a.height));
    this.W = canvas.width = Math.round(a.width * scale);
    this.H = canvas.height = Math.round(a.height * scale);
    this.ctx = canvas.getContext('2d')!;
    this.ownLoop = opts.ownLoop ?? true;
    video.addEventListener('ended', () => this.onEnded?.());
    if (this.ownLoop) this.raf = requestAnimationFrame(this.loop);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
  }

  /** canvas pixels per unit of HUD size: on screen, keep labels the same CSS size whatever the video
   *  resolution or orientation; offscreen (export), size them from the long side of the frame */
  private uiScale(): number {
    const cw = this.canvas.clientWidth;
    return cw > 0 ? (this.W / cw) * 0.8 : Math.max(this.W, this.H) / 1280;
  }

  private loop = (now: number) => {
    this.tick(now);
    this.raf = requestAnimationFrame(this.loop);
  };

  get events(): KeyEvent[] {
    return this.a.events;
  }

  state(): ScopeState {
    if (this.mode !== 'freeze') return { mode: 'play', idx: this.idx, phase: 'none', remaining: 0, paused: this.paused || this.video.paused };
    const { zoomIn, read, count } = TIMING;
    const e = this.elapsed;
    const phase = e < zoomIn ? 'zoomIn' : e < zoomIn + read ? 'read' : e < zoomIn + read + count ? 'count' : 'zoomOut';
    const remaining = Math.max(0, Math.min(count, zoomIn + read + count - e));
    return { mode: 'freeze', idx: this.idx, phase, remaining, paused: this.paused };
  }

  tick(now: number) {
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
    this.last = now;
    if (this.mode === 'freeze') {
      if (!this.paused) this.elapsed += dt;
      const { zoomIn, read, count, zoomOut } = TIMING;
      if (this.elapsed >= zoomIn + read + count + zoomOut) this.resume();
    } else if (this.autoFreeze && !this.video.paused) {
      const cur = this.video.currentTime;
      const i = this.events.findIndex((ev) => ev.t > this.prevT && ev.t <= cur + 0.02);
      if (i >= 0) this.freeze(i);
      else this.prevT = cur;
    }
    this.draw();
  }

  freeze(i: number) {
    const ev = this.events[i];
    if (!ev) return;
    this.video.pause();
    if (Math.abs(this.video.currentTime - ev.t) > 0.02) this.video.currentTime = ev.t;
    this.mode = 'freeze';
    this.idx = i;
    this.elapsed = 0;
    this.paused = false;
    this.prevT = ev.t;
    sfx.freeze();
    this.onFreeze?.(i);
  }

  resume() {
    if (this.mode !== 'freeze') return;
    const ev = this.events[this.idx];
    this.mode = 'play';
    this.prevT = ev ? ev.t + 0.001 : this.video.currentTime;
    this.paused = false;
    sfx.resume();
    void this.video.play().catch(() => {});
    this.onResume?.();
  }

  togglePause() {
    if (this.mode === 'freeze') this.paused = !this.paused;
    else if (this.video.paused) void this.video.play().catch(() => {});
    else this.video.pause();
  }

  seek(t: number) {
    this.mode = 'play';
    this.video.currentTime = Math.max(0, Math.min(this.a.duration - 0.05, t));
    this.prevT = this.video.currentTime;
    this.onResume?.();
  }

  next() {
    const cur = this.mode === 'freeze' ? this.events[this.idx].t + 0.01 : this.video.currentTime;
    const i = this.events.findIndex((e) => e.t > cur + 0.05);
    if (i >= 0) this.freeze(i);
  }

  prev() {
    const cur = this.mode === 'freeze' ? this.events[this.idx].t - 0.01 : this.video.currentTime;
    let i = -1;
    this.events.forEach((e, k) => { if (e.t < cur - 0.3) i = k; });
    if (i >= 0) this.freeze(i);
  }

  /** zoom factor 0..1 for the current freeze */
  private zoomK(): number {
    if (this.mode !== 'freeze') return 0;
    const { zoomIn, read, count, zoomOut } = TIMING;
    const e = this.elapsed;
    if (e < zoomIn) return easeInOut(e / zoomIn);
    if (e < zoomIn + read + count) return 1;
    return 1 - easeInOut(Math.min(1, (e - zoomIn - read - count) / zoomOut));
  }

  faceAt(t: number): FaceFrame | null {
    const f = this.a.faces;
    const x = t / this.a.frameDt;
    const i0 = Math.floor(x), i1 = i0 + 1;
    const a = f[i0], b = f[i1];
    if (a && b) {
      const k = x - i0;
      const lm = new Float32Array(a.lm.length);
      for (let i = 0; i < lm.length; i++) lm[i] = a.lm[i] + (b.lm[i] - a.lm[i]) * k;
      return { ...a, lm };
    }
    for (let d = 0; d < 4; d++) {
      const c = f[i0 - d] ?? f[i1 + d];
      if (c) return c;
    }
    return null;
  }

  sensors(t: number) {
    const S = this.a.signals;
    const z = (sig: Signal | undefined, v: number) => (sig && Number.isFinite(v) ? (v - sig.base) / sig.scale : NaN);
    // pitch: median of voiced values over the last 0.3 s
    const pv: number[] = [];
    const ps = S.pitch;
    if (ps) for (let k = 0; k < 15; k++) { const v = ps.values[Math.round(t / ps.dt) - k]; if (Number.isFinite(v)) pv.push(v); }
    pv.sort((x, y) => x - y);
    const pitch = pv.length ? pv[pv.length >> 1] : NaN;
    const blink = sigAt(S.blink_rate, t);
    const gaze = sigAt(S.gaze, t);
    const ten = ['brow_inner', 'forehead', 'lip_press', 'jaw'].map((id) => z(S[id], sigAt(S[id], t))).filter(Number.isFinite);
    const tension = ten.length ? Math.max(...ten) : NaN;
    return {
      pitch: { v: pitch, z: z(S.pitch, pitch), unit: 'Hz' },
      blink: { v: blink, z: z(S.blink_rate, blink), unit: '/min' },
      gaze: { v: gaze, z: z(S.gaze, gaze), unit: '%' },
      tension: { v: tension, z: tension, unit: 'σ' },
    };
  }

  draw() {
    const { ctx, W, H, video } = this;
    const a = this.a;
    const k = this.zoomK();
    const ev = this.mode === 'freeze' ? this.events[this.idx] : null;
    const target = ev?.crop ?? FULL;
    const view: Rect = {
      x: FULL.x + (target.x - FULL.x) * k,
      y: FULL.y + (target.y - FULL.y) * k,
      w: FULL.w + (target.w - FULL.w) * k,
      h: FULL.h + (target.h - FULL.h) * k,
    };
    const VW = video.videoWidth || a.width, VH = video.videoHeight || a.height;
    ctx.save();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    if (video.readyState >= 2) ctx.drawImage(video, view.x * VW, view.y * VH, view.w * VW, view.h * VH, 0, 0, W, H);
    ctx.restore();
    const map: Mapper = (x, y) => [((x - view.x) / view.w) * W, ((y - view.y) / view.h) * H];
    const t = ev ? ev.t : video.currentTime;
    const face = this.faceAt(t);
    const T = tr();
    const s = this.uiScale();
    const fs = (n: number) => Math.max(9, Math.round(n * s * 1.25));

    if (ev) {
      // darken + vignette while frozen
      ctx.fillStyle = `rgba(5, 9, 11, ${0.18 * k})`;
      ctx.fillRect(0, 0, W, H);
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, `rgba(0,0,0,${0.55 * k})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    if (!this.hud) return;

    if (!ev) {
      if (face && this.mesh) faceMesh(ctx, face.lm, map, 0.3);
      if (face) {
        const b = faceBox(face.lm);
        const [x0, y0] = map(b.x, b.y);
        const [x1, y1] = map(b.x + b.w, b.y + b.h);
        const pad = (x1 - x0) * 0.12;
        brackets(ctx, x0 - pad, y0 - pad, x1 - x0 + pad * 2, y1 - y0 + pad * 2, C.lime, 0.2, 2);
        tag(ctx, `${a.info.codename} · TRACK`, x0 - pad, y0 - pad - fs(12) * 2.1, { size: fs(11) });
      }
      // top-left REC
      const blinkOn = Math.floor(performance.now() / 600) % 2 === 0;
      if (!video.paused) tag(ctx, `${blinkOn ? '●' : '○'} REC`, 20 * s, 20 * s, { color: C.red, size: fs(13), bold: true });
      else tag(ctx, `❚❚ ${T.paused.toUpperCase()}`, 20 * s, 20 * s, { color: C.amber, size: fs(13), bold: true });
      const inBase = t >= a.baseline.start && t <= a.baseline.end;
      tag(ctx, inBase ? `BASELINE CALIBRATION ${fmtTime(a.baseline.start)}–${fmtTime(a.baseline.end)}` : `BASELINE LOCKED · z>2.5`, W - 20 * s, 20 * s, { align: 'right', color: inBase ? C.amber : C.teal, size: fs(11) });
    } else {
      this.drawZone(ev, face, map, Math.max(0, (this.elapsed - TIMING.zoomIn * 0.6) / 0.4));
      // tags
      tag(ctx, `■ ${T.freeze}`, 20 * s, 20 * s, { color: C.bg, bg: C.lime, size: fs(13), bold: true });
      tag(ctx, `${ev.zoom.toFixed(1)}× ${T.crop}`, W - 20 * s, 20 * s, { align: 'right', color: C.lime, size: fs(13), bold: true });
      tag(ctx, `EVENT ${String(this.idx + 1).padStart(2, '0')}/${String(this.events.length).padStart(2, '0')}`, 20 * s, 20 * s + fs(13) * 2.4, { color: C.red, size: fs(11) });
      // bottom caption
      const def = CUES[ev.cue];
      ctx.save();
      ctx.fillStyle = 'rgba(5,9,11,0.8)';
      ctx.fillRect(0, H - fs(16) * 3.2, W, fs(16) * 3.2);
      ctx.font = `700 ${fs(18)}px ${SANS}`;
      ctx.fillStyle = C.text;
      ctx.textBaseline = 'middle';
      ctx.fillText(def.zoneLabel[lang()], 24 * s, H - fs(16) * 1.6);
      ctx.font = `${fs(13)}px ${MONO}`;
      ctx.fillStyle = C.lime;
      ctx.textAlign = 'right';
      ctx.fillText(`${T.answerAt} ${fmtTime(ev.t, true)}`, W - 24 * s, H - fs(16) * 1.6);
      ctx.restore();
    }
    // timecode bottom-left (always)
    if (!ev) {
      tag(ctx, `TC ${fmtTime(video.currentTime, true)} / ${fmtTime(a.duration)}`, 20 * s, H - 20 * s - fs(12) * 1.9, { size: fs(12), color: C.text });
      tag(ctx, `${a.width}×${a.height} · ${Math.round(a.fps)} FPS ANALYSIS`, W - 20 * s, H - 20 * s - fs(10) * 1.9, { size: fs(10), color: C.muted, align: 'right' });
    }
    // frame corners
    brackets(ctx, 8, 8, W - 16, H - 16, 'rgba(200,245,106,0.6)', 0.05, 2);
  }

  /** contours, leader line and callout for the frozen event */
  private drawZone(ev: KeyEvent, face: FaceFrame | null, map: Mapper, alpha: number) {
    const ctx = this.ctx;
    const W = this.W, H = this.H;
    const s = this.uiScale();
    const def = CUES[ev.cue];
    alpha = Math.max(0, Math.min(1, alpha));
    if (alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = C.lime;
    ctx.lineWidth = Math.max(1.5, 2 * s);
    const lm = face?.lm;
    const P = (i: number) => (lm ? map(lm[i * 2], lm[i * 2 + 1]) : [W / 2, H / 2]) as [number, number];
    const anchorPts: [number, number][] = [];
    const fi = Math.round(ev.t / this.a.frameDt);
    const body = this.a.bodies[fi];
    const zone = def.zone;

    if (lm && (zone === 'forehead' || zone === 'brows')) {
      const brows = [...[70, 63, 105, 66, 107].reverse(), 9, 336, 296, 334, 293, 300].map(P);
      const top = P(10), mid = P(168);
      const up = [top[0] - mid[0], top[1] - mid[1]];
      if (zone === 'forehead') {
        ctx.setLineDash([6 * s + 2, 4 * s + 2]);
        for (const f of [0.28, 0.48, 0.68]) {
          ctx.beginPath();
          brows.forEach((p, i) => {
            const bend = Math.sin((i / (brows.length - 1)) * Math.PI) * 0.06;
            const x = p[0] + up[0] * (f + bend), y = p[1] + up[1] * (f + bend);
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          });
          ctx.stroke();
        }
        ctx.setLineDash([]);
        anchorPts.push([top[0] - up[0] * 0.45, top[1] - up[1] * 0.45]);
      }
      ctx.lineWidth = Math.max(2, 3 * s);
      lines(ctx, lm, FACE.leftBrow, map);
      lines(ctx, lm, FACE.rightBrow, map);
      if (zone === 'brows') anchorPts.push(P(105), P(334));
    } else if (lm && zone === 'eyes') {
      lines(ctx, lm, FACE.leftEye, map);
      lines(ctx, lm, FACE.rightEye, map);
      ctx.strokeStyle = C.teal;
      for (const [iris, c1, c2] of [[468, 33, 133], [473, 362, 263]]) {
        const ip = P(iris), e = P(c1), f = P(c2);
        const r = Math.hypot(e[0] - f[0], e[1] - f[1]) * 0.22;
        ctx.beginPath();
        ctx.arc(ip[0], ip[1], r, 0, Math.PI * 2);
        ctx.stroke();
        if (ev.cue === 'gaze_shift') {
          const cx = (e[0] + f[0]) / 2, cy = (e[1] + f[1]) / 2;
          ctx.strokeStyle = C.red;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + (ip[0] - cx) * 5, cy + (ip[1] - cy) * 5);
          ctx.stroke();
          ctx.strokeStyle = C.teal;
        }
      }
      anchorPts.push(P(468), P(473));
    } else if (lm && (zone === 'mouth' || zone === 'jaw')) {
      if (ev.cue === 'micro') faceMesh(ctx, lm, map, 0.5);
      ctx.lineWidth = Math.max(2, 2.5 * s);
      lines(ctx, lm, FACE.lips, map);
      if (zone === 'jaw') {
        ctx.strokeStyle = C.teal;
        const jaw = [234, 93, 132, 58, 172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397, 288, 361, 323, 454].map(P);
        ctx.beginPath();
        jaw.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
        ctx.stroke();
        anchorPts.push(P(152));
      } else anchorPts.push(P(13), P(61), P(291));
    } else if (lm && zone === 'head') {
      lines(ctx, lm, FACE.oval, map);
      const nose = P(1), bridge = P(168), l = P(33), r = P(263);
      ctx.strokeStyle = C.red;
      ctx.beginPath();
      ctx.moveTo(bridge[0], bridge[1]);
      ctx.lineTo(nose[0] + (nose[0] - bridge[0]) * 3, nose[1] + (nose[1] - bridge[1]) * 3);
      ctx.moveTo(l[0] - (r[0] - l[0]) * 0.6, l[1] - (r[1] - l[1]) * 0.6);
      ctx.lineTo(r[0] + (r[0] - l[0]) * 0.6, r[1] + (r[1] - l[1]) * 0.6);
      ctx.stroke();
      anchorPts.push(nose);
    } else if (zone === 'hands') {
      if (body?.hands.length) {
        drawHands(ctx, body.hands, map, C.lime);
        for (const hnd of body.hands) anchorPts.push(map(hnd[8 * 2], hnd[8 * 2 + 1]));
      }
      if (lm) {
        ctx.strokeStyle = C.teal;
        ctx.lineWidth = 1;
        lines(ctx, lm, FACE.oval, map);
        const target = ev.cue === 'touch_nose' ? P(1) : ev.cue === 'touch_mouth' ? P(13) : ev.cue === 'touch_neck' ? P(152) : P(234);
        ctx.fillStyle = C.red;
        ctx.beginPath();
        ctx.arc(target[0], target[1], 5 * s + 2, 0, Math.PI * 2);
        ctx.fill();
        if (!anchorPts.length) anchorPts.push(target);
      }
    } else if (zone === 'body') {
      if (body?.pose) {
        drawPose(ctx, body.pose, map, C.lime);
        const p = body.pose;
        anchorPts.push(map((p[11 * 3] + p[12 * 3]) / 2, (p[11 * 3 + 1] + p[12 * 3 + 1]) / 2));
      }
      if (lm) {
        ctx.strokeStyle = 'rgba(95,212,208,0.6)';
        lines(ctx, lm, FACE.oval, map);
      }
    } else if (lm) {
      // voice / speech: lips + waveform strip
      lines(ctx, lm, FACE.lips, map);
      ctx.strokeStyle = 'rgba(95,212,208,0.6)';
      ctx.lineWidth = 1;
      lines(ctx, lm, FACE.oval, map);
      anchorPts.push(P(13));
    }
    if (zone === 'voice' || zone === 'speech') this.drawWave(ev);
    if (!anchorPts.length) anchorPts.push([W / 2, H / 2]);

    // callout
    const ax = anchorPts.reduce((m, p) => m + p[0], 0) / anchorPts.length;
    const ay = anchorPts.reduce((m, p) => m + p[1], 0) / anchorPts.length;
    const v = formatValue(ev);
    const label = def.callout;
    const sub = `${v.n} ${v.u}`;
    ctx.font = `700 ${Math.round(18 * s + 4)}px ${MONO}`;
    const lw = Math.max(ctx.measureText(label).width, 80 * s) + 28 * s;
    const lh = 58 * s + 10;
    const right = ax < W * 0.6;
    let bx = right ? ax + W * 0.12 : ax - W * 0.12 - lw;
    let by = ay - H * 0.16 - lh;
    bx = Math.max(16, Math.min(W - lw - 16, bx));
    by = Math.max(70 * s, Math.min(H - lh - 90 * s, by));
    const ex = right ? bx : bx + lw;
    ctx.strokeStyle = C.lime;
    ctx.lineWidth = Math.max(1.2, 1.5 * s);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(ex, by + lh);
    ctx.lineTo(ex, by);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(ax, ay, 4 * s + 2, 0, Math.PI * 2);
    ctx.fillStyle = C.red;
    ctx.fill();
    ctx.strokeStyle = C.red;
    ctx.beginPath();
    const pulse = 10 * s + 6 + ((performance.now() / 40) % 18) * s;
    ctx.arc(ax, ay, pulse, 0, Math.PI * 2);
    ctx.globalAlpha = alpha * 0.5;
    ctx.stroke();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(5,9,11,0.85)';
    ctx.fillRect(bx, by, lw, lh);
    ctx.strokeStyle = C.lime;
    ctx.strokeRect(bx + 0.5, by + 0.5, lw - 1, lh - 1);
    ctx.fillStyle = C.lime;
    ctx.textBaseline = 'top';
    ctx.fillText(label, bx + 14 * s, by + 10 * s + 2);
    ctx.font = `${Math.round(14 * s + 3)}px ${MONO}`;
    ctx.fillStyle = C.teal;
    ctx.fillText(sub, bx + 14 * s, by + 36 * s + 4);
    ctx.restore();
  }

  private drawWave(ev: KeyEvent) {
    const ctx = this.ctx;
    const W = this.W, H = this.H;
    const s = this.uiScale();
    const au = this.a.audio;
    const w = W * 0.42, h = 64 * s + 20;
    const x0 = W / 2 - w / 2, y0 = H - 70 * s - h - 40;
    ctx.save();
    ctx.fillStyle = 'rgba(5,9,11,0.8)';
    ctx.fillRect(x0, y0, w, h);
    ctx.strokeStyle = C.teal;
    ctx.lineWidth = 1;
    const span = 3;
    ctx.beginPath();
    for (let i = 0; i <= w; i += 2) {
      const tt = ev.t - span + (i / w) * span * 2;
      const k = Math.round(tt / au.hop);
      const pk = au.peak[k] ?? 0;
      const amp = Math.min(1, pk * 2.2) * h * 0.45;
      ctx.moveTo(x0 + i, y0 + h / 2 - amp);
      ctx.lineTo(x0 + i, y0 + h / 2 + amp);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,77,77,0.18)';
    const sx = x0 + ((ev.start - (ev.t - span)) / (span * 2)) * w;
    const exx = x0 + ((ev.end - (ev.t - span)) / (span * 2)) * w;
    ctx.fillRect(Math.max(x0, sx), y0, Math.min(x0 + w, exx) - Math.max(x0, sx), h);
    ctx.strokeStyle = C.red;
    ctx.beginPath();
    ctx.moveTo(x0 + w / 2, y0);
    ctx.lineTo(x0 + w / 2, y0 + h);
    ctx.stroke();
    ctx.restore();
  }
}
