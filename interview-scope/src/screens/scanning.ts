import { h, type Screen } from '../dom';
import { t, lang } from '../i18n';
import { app, emit, go } from '../state';
import { runPipeline, STAGES, type StageId } from '../pipeline';
import { sfx } from '../sound';
import { faceMesh, hands, pose, brackets, faceBox, C, MONO } from '../draw';
import { fillClaudeTexts } from '../claude';
import type { BodyFrame, FaceFrame } from '../types';

// Scan state lives at module level so the analysis survives switching screens.
const scan = {
  running: false,
  error: '',
  progress: Object.fromEntries(STAGES.map((s) => [s, 0])) as Record<StageId, number>,
  logs: [] as { ts: string; msg: string; cls?: string }[],
  tele: {} as Record<string, string>,
  started: 0,
  view: null as ScanScreen | null,
  signal: { cancelled: false },
};

function stamp() {
  const s = (performance.now() - scan.started) / 1000;
  return `+${s.toFixed(1).padStart(5, '0')}`;
}

function start() {
  const info = app.caseInfo!;
  scan.running = true;
  scan.error = '';
  scan.logs = [];
  scan.tele = {};
  scan.started = performance.now();
  for (const s of STAGES) scan.progress[s] = 0;
  scan.signal = { cancelled: false };
  const signal = scan.signal;
  runPipeline(info, app.videoUrl, {
    progress(stage, v) {
      if (signal.cancelled) return;
      const was = scan.progress[stage];
      scan.progress[stage] = Math.max(was, Math.min(1, v));
      if (was < 1 && v >= 1) sfx.tick();
      scan.view?.updateStages();
    },
    log(msg, cls) {
      if (signal.cancelled) return;
      scan.logs.push({ ts: stamp(), msg, cls });
      if (scan.logs.length > 200) scan.logs.shift();
      if (cls === 'ev') sfx.alert();
      scan.view?.updateLog();
    },
    frame(img, face, body, tt) {
      scan.view?.drawFrame(img, face, body, tt);
    },
    telemetry(k, v) {
      scan.tele[k] = v;
      scan.view?.updateTele();
    },
  }, signal)
    .then((analysis) => {
      if (signal.cancelled) return;
      app.analysis = analysis;
      app.scanning = false;
      scan.running = false;
      sfx.ok();
      emit();
      if (app.claude) void fillClaudeTexts(lang());
      setTimeout(() => {
        if (app.screen === 'scan') {
          app.focusEvent = -1;
          go('observe');
        }
      }, 1200);
    })
    .catch((err: Error) => {
      if (signal.cancelled) return;
      scan.running = false;
      app.scanning = false;
      scan.error = err.message;
      console.error(err);
      emit();
      scan.view?.showError();
    });
}

/** cancel any running scan and clear its state before a new case */
export function resetScan() {
  scan.signal.cancelled = true;
  scan.running = false;
  scan.error = '';
}

export class ScanScreen implements Screen {
  private stagesEl!: HTMLElement;
  private logEl!: HTMLElement;
  private teleEl!: HTMLElement;
  private canvas!: HTMLCanvasElement;
  private numEl!: HTMLElement;
  private left!: HTMLElement;
  private flicker = 0;

  mount(root: HTMLElement) {
    const T = t();
    scan.view = this;
    this.canvas = h('canvas', { width: 640, height: 360 });
    this.numEl = h('div', { class: 'stage-num' });
    const stageBox = h('div', { class: 'scan-stage panel corners' }, this.canvas, h('div', { class: 'scanline-bar' }), h('div', { class: 'stage-tag' }, `● ${T.scanning} · ${app.caseInfo?.codename ?? ''}`), this.numEl);
    this.stagesEl = h('div', { class: 'stages panel' });
    this.left = h('div', { class: 'scan-left' }, stageBox, this.stagesEl);
    this.logEl = h('div', { class: 'log' });
    this.teleEl = h('div', { class: 'tele' });
    root.append(h('div', { class: 'scan' },
      this.left,
      h('div', { class: 'scan-right' },
        h('div', { class: 'panel corners', style: 'padding:10px 14px 0' }, h('div', { class: 'label' }, T.telemetry), this.teleEl),
        h('div', { class: 'panel corners', style: 'flex:1;min-height:0;display:flex;flex-direction:column' }, h('div', { class: 'label', style: 'padding:10px 14px 0' }, T.eventLog), this.logEl),
      ),
    ));
    this.drawIdle();
    this.updateStages();
    this.updateLog();
    this.updateTele();
    if (app.scanning && !scan.running && !scan.error) start();
    if (scan.error) this.showError();
    this.flicker = window.setInterval(() => this.flickerNumbers(), 120);
  }

  unmount() {
    scan.view = null;
    clearInterval(this.flicker);
  }

  private drawIdle() {
    const ctx = this.canvas.getContext('2d')!;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.fillStyle = C.dim;
    ctx.font = `12px ${MONO}`;
    ctx.fillText('AWAITING FRAMES…', 20, 30);
  }

  updateStages() {
    const T = t();
    this.stagesEl.replaceChildren(...STAGES.map((s) => {
      const v = scan.progress[s];
      const cls = v >= 1 ? 'stage done' : v > 0 ? 'stage active' : 'stage';
      const bar = h('div', { class: 'bar' }, h('i', { style: `width:${(v * 100).toFixed(1)}%` }));
      return h('div', { class: cls }, h('span', {}, `${v >= 1 ? '■' : v > 0 ? '▶' : '□'} ${T.stages[s]}`), bar, h('span', { class: 'pct' }, `${Math.floor(v * 100)}%`));
    }));
  }

  updateLog() {
    const items = scan.logs.slice(-40).map((l) => h('div', {}, h('span', { class: 'ts' }, l.ts), h('span', { class: l.cls ?? '' }, l.msg)));
    this.logEl.replaceChildren(...items);
  }

  updateTele() {
    const T = t();
    const rows: [string, string][] = [
      ['RESOLUTION', scan.tele.res ?? '—'],
      ['DURATION', scan.tele.dur ?? '—'],
      [T.framesLabel.toUpperCase(), scan.tele.frames ?? '—'],
      [T.faceLock.toUpperCase(), scan.tele.lock ?? '—'],
      [T.words.toUpperCase(), scan.tele.words ?? '—'],
      ['YAW / PITCH', scan.tele.pose ?? '—'],
    ];
    this.teleEl.replaceChildren(...rows.map(([k, v]) => h('div', {}, h('div', { class: 'k' }, k), h('div', { class: 'v' }, v))));
  }

  private flickerNumbers() {
    if (!scan.running) {
      this.numEl.textContent = scan.error ? 'HALTED' : 'COMPLETE';
      return;
    }
    const r = () => Math.random().toString(16).slice(2, 8).toUpperCase();
    this.numEl.innerHTML = `0x${r()} ${r()}<br>Δ ${(Math.random() * 9).toFixed(3)} · σ ${(Math.random() * 3).toFixed(2)}`;
  }

  drawFrame(img: ImageBitmap, face: FaceFrame | null, body: BodyFrame, tt: number) {
    const c = this.canvas;
    if (c.width !== img.width || c.height !== img.height) {
      c.width = img.width;
      c.height = img.height;
    }
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    ctx.fillStyle = 'rgba(5, 9, 11, 0.35)';
    ctx.fillRect(0, 0, c.width, c.height);
    const map = (x: number, y: number): [number, number] => [x * c.width, y * c.height];
    if (body.pose) pose(ctx, body.pose, map);
    if (body.hands.length) hands(ctx, body.hands, map);
    if (face) {
      faceMesh(ctx, face.lm, map, 0.45);
      const b = faceBox(face.lm);
      brackets(ctx, b.x * c.width - 6, b.y * c.height - 6, b.w * c.width + 12, b.h * c.height + 12);
      scan.tele.pose = `${face.yaw.toFixed(0)}° / ${face.pitch.toFixed(0)}°`;
    }
    ctx.fillStyle = C.lime;
    ctx.font = `11px ${MONO}`;
    ctx.fillText(`T ${tt.toFixed(2)} s`, 10, c.height - 12);
  }

  showError() {
    const T = t();
    this.left.prepend(h('div', { class: 'panel error-box' },
      h('h3', {}, T.errorTitle),
      h('div', { class: 'mono', style: 'font-size:13px;margin-bottom:14px' }, scan.error),
      h('button', { class: 'btn ghost small', onclick: () => go('briefing') }, T.retry),
    ));
  }
}
