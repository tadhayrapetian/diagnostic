import { h, typeInto, type Screen } from '../dom';
import { computeVerdict } from '../verdict';
import { t, fmtTime, unit } from '../i18n';
import { app, eventTexts, formatValue, go, onTexts } from '../state';
import { Scope, TIMING } from '../scope';
import { CUES } from '../cues';
import { C, MONO } from '../draw';
import type { Analysis } from '../types';

export class ObserveScreen implements Screen {
  private scope!: Scope;
  private video!: HTMLVideoElement;
  private side!: HTMLElement;
  private sensorsEl!: HTMLElement;
  private track!: HTMLCanvasElement;
  private stageEl!: HTMLElement;
  private raf = 0;
  private lastSensor = 0;
  private resumeEl: { txt: HTMLElement; bar: HTMLElement } | null = null;
  private cancelTyping: (() => void)[] = [];
  private offTexts: (() => void) | null = null;
  private keyHandler = (e: KeyboardEvent) => this.onKey(e);
  private playBtn!: HTMLButtonElement;
  private meshBtn!: HTMLButtonElement;
  private hudBtn!: HTMLButtonElement;

  mount(root: HTMLElement) {
    const a = app.analysis;
    if (!a) {
      go('briefing');
      return;
    }
    const T = t();
    this.video = h('video', { src: app.videoUrl, playsinline: 'true', preload: 'auto', style: 'display:none' }) as HTMLVideoElement;
    const canvas = h('canvas', { class: 'main' });
    this.sensorsEl = h('div', { class: 'sensors' });
    this.stageEl = h('div', { class: 'obs-stage' + (app.hud ? '' : ' hud-hidden') }, canvas, h('div', { class: 'scanlines' }), this.sensorsEl, this.video);
    this.side = h('div', { class: 'side' });
    this.track = h('canvas', {});
    const btn = (label: string, title: string, fn: () => void) => {
      const b = h('button', { class: 'ctl', title, onclick: () => { fn(); b.blur(); } }, label);
      return b;
    };
    this.playBtn = btn('❚❚', 'Space', () => this.scope.togglePause());
    this.meshBtn = btn(T.ctlMesh, 'M', () => { app.mesh = this.scope.mesh = !this.scope.mesh; });
    this.hudBtn = btn('HUD', 'H', () => { app.hud = this.scope.hud = !this.scope.hud; this.stageEl.classList.toggle('hud-hidden', !app.hud); });
    const controls = h('div', { class: 'controls' },
      btn('◀◀', '←', () => this.scope.prev()), this.playBtn, btn('▶▶', '→', () => this.scope.next()),
      h('span', { class: 'ctl-sep' }), this.meshBtn, this.hudBtn,
    );
    const trackBox = h('div', { class: 'track' }, h('div', { class: 'hd' }, h('span', { class: 'label' }, T.audioLevel), controls, h('span', { class: 'label keys', style: 'color:var(--dim)' }, T.keys)), this.track);
    root.append(h('div', { class: 'observe' }, this.stageEl, this.side, trackBox));

    this.scope = new Scope(canvas, this.video, a);
    this.scope.mesh = app.mesh;
    this.scope.hud = app.hud;
    this.scope.onFreeze = (i) => this.renderFreeze(i);
    this.scope.onResume = () => this.renderMonitor();
    this.track.addEventListener('click', (e) => this.onTrackClick(e));
    canvas.addEventListener('click', () => this.scope.togglePause());
    window.addEventListener('keydown', this.keyHandler);
    this.offTexts = onTexts(() => {
      if (this.scope.mode === 'freeze') this.renderFreeze(this.scope.idx, false);
    });

    const startAt = app.focusEvent >= 0 ? -1 : app.resumeTime;
    this.video.addEventListener('loadeddata', () => {
      if (app.focusEvent >= 0) {
        const i = app.focusEvent;
        app.focusEvent = -1;
        this.scope.freeze(i);
      } else {
        this.scope.seek(startAt);
        void this.video.play().catch(() => {});
        this.renderMonitor();
      }
    }, { once: true });
    this.renderMonitor();
    this.raf = requestAnimationFrame(this.loop);
  }

  unmount() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.keyHandler);
    this.offTexts?.();
    if (this.scope) {
      app.resumeTime = this.scope.mode === 'freeze' ? this.scope.events[this.scope.idx].t + 0.05 : this.video.currentTime;
      this.scope.destroy();
    }
    this.cancelTyping.forEach((f) => f());
    this.video?.pause();
    this.video?.removeAttribute('src');
  }

  private onKey(e: KeyboardEvent) {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.metaKey || e.ctrlKey || e.altKey) return;
    // e.code is the physical key, so shortcuts also work with a Russian or Armenian layout
    const c = e.code;
    const handled = ['Space', 'ArrowRight', 'ArrowLeft', 'KeyM', 'KeyH'].includes(c);
    if (!handled) return;
    e.preventDefault();
    // a focused button would otherwise also be "clicked" by Space on keyup
    (document.activeElement as HTMLElement | null)?.blur?.();
    if (c === 'Space') this.scope.togglePause();
    else if (c === 'ArrowRight') this.scope.next();
    else if (c === 'ArrowLeft') this.scope.prev();
    else if (c === 'KeyM') { app.mesh = this.scope.mesh = !this.scope.mesh; }
    else if (c === 'KeyH') {
      app.hud = this.scope.hud = !this.scope.hud;
      this.stageEl.classList.toggle('hud-hidden', !app.hud);
    }
  }

  private loop = (now: number) => {
    const st = this.scope.state();
    const playTxt = st.paused ? '▶' : '❚❚';
    if (this.playBtn.textContent !== playTxt) this.playBtn.textContent = playTxt;
    this.meshBtn.classList.toggle('on', this.scope.mesh);
    this.hudBtn.classList.toggle('on', this.scope.hud);
    if (this.resumeEl && st.mode === 'freeze') {
      const rem = st.phase === 'zoomOut' ? 0 : st.remaining;
      this.resumeEl.txt.textContent = st.paused ? `❚❚ ${t().paused}` : `${t().resumes} ${rem.toFixed(1)} s`;
      this.resumeEl.bar.style.width = `${(rem / TIMING.count) * 100}%`;
    }
    if (now - this.lastSensor > 120) {
      this.lastSensor = now;
      this.renderSensors();
    }
    this.drawTrack();
    this.raf = requestAnimationFrame(this.loop);
  };

  private renderSensors() {
    const T = t();
    const tt = this.scope.mode === 'freeze' ? this.scope.events[this.scope.idx].t : this.video.currentTime;
    const s = this.scope.sensors(tt);
    const item = (key: string, v: number, z: number, unit: string, digits = 0) => {
      const hot = Math.abs(z) > 2.5;
      const w = Number.isFinite(z) ? Math.min(50, (Math.abs(z) / 5) * 50) : 0;
      const left = z >= 0 ? 50 : 50 - w;
      return h('div', { class: 'sensor' + (hot ? ' hot' : '') },
        h('div', { class: 'k' }, T.sensors[key]),
        h('div', { class: 'v' }, Number.isFinite(v) ? `${v.toFixed(digits)} ${unit}` : '—', h('small', {}, Number.isFinite(z) ? `${z >= 0 ? '+' : ''}${z.toFixed(1)}σ` : '')),
        h('div', { class: 'meter' }, h('b'), h('i', { style: `left:${left}%;width:${w}%` })),
      );
    };
    this.sensorsEl.replaceChildren(
      item('pitch', s.pitch.v, s.pitch.z, unit('Hz')),
      item('blink', s.blink.v, s.blink.z, ''),
      item('gaze', s.gaze.v, s.gaze.z, '%'),
      item('tension', s.tension.v, s.tension.z, 'σ', 1),
      h('div', { class: 'cap' }, `↔ ${T.deviation}`),
    );
  }

  private segs(a: Analysis, cur: number) {
    return h('div', { class: 'segs' }, ...a.events.map((_, i) => {
      const el = h('i', { class: i === cur ? 'cur' : i < cur ? 'done' : '', title: `#${i + 1}` });
      el.addEventListener('click', () => this.scope.freeze(i));
      return el;
    }));
  }

  private renderFreeze(i: number, animate = true) {
    const a = app.analysis!;
    const ev = a.events[i];
    const T = t();
    this.cancelTyping.forEach((f) => f());
    this.cancelTyping = [];
    const txt = eventTexts(ev);
    const v = formatValue(ev);
    const title = h('h2', { class: 'obs-title' });
    const desc = h('div', { class: 'desc' });
    const meaning = h('p');
    const resumeTxt = h('span');
    const resumeBar = h('i', { style: 'width:100%' });
    this.resumeEl = { txt: resumeTxt, bar: resumeBar };
    const n = (x: number) => String(x).padStart(2, '0');
    this.side.replaceChildren(...[
      h('div', { class: 'cu-head' }, h('span', { class: 'label', style: 'color:var(--text)' }, `${T.closeUp} ${n(i + 1)} ${T.of} ${n(a.events.length)}`), this.segs(a, i)),
      h('div', {}, h('div', { class: 'label' }, `${T.observation} · ${fmtTime(ev.t, true)}`), title),
      ev.quote ? h('div', { class: 'quote' }, `“${ev.quote}”`) : null,
      desc,
      h('div', { class: 'meaning' }, h('div', { class: 'label amber' }, T.possibleMeaning), meaning),
      h('div', {}, h('div', { class: 'bignum' }, h('span', { class: 'n' }, v.n), h('span', { class: 'u' }, v.u)), h('div', { class: 'bignum-cap' }, `${v.cap} · ${T.deviation}`)),
      h('div', { class: 'tags' }, ...ev.cues.slice(0, 6).map((c) => h('span', {}, CUES[c]?.callout ?? c))),
      h('div', { class: 'disc' }, T.disclaimerLine),
      h('div', { class: 'resume' }, resumeTxt, h('div', { class: 'bar' }, resumeBar)),
    ].filter((x): x is NonNullable<typeof x> => !!x));
    if (animate) {
      this.cancelTyping.push(typeInto(title, txt.title, 40));
      this.cancelTyping.push(typeInto(desc, txt.description, 90));
      this.cancelTyping.push(typeInto(meaning, txt.meaning, 90));
    } else {
      title.textContent = txt.title;
      desc.textContent = txt.description;
      meaning.textContent = txt.meaning;
    }
  }

  private renderMonitor() {
    const a = app.analysis!;
    const T = t();
    this.cancelTyping.forEach((f) => f());
    this.cancelTyping = [];
    this.resumeEl = null;
    const now = this.video?.currentTime ?? 0;
    const nextIdx = a.events.findIndex((e) => e.t > now);
    this.side.replaceChildren(
      h('div', { class: 'cu-head' }, h('span', { class: 'label', style: 'color:var(--lime)' }, `● ${T.monitoring}`), this.segs(a, nextIdx - 1)),
      h('div', {}, h('div', { class: 'label' }, a.info.codename), h('h2', { class: 'obs-title', style: 'font-size:24px' }, a.info.topic || '—')),
      (() => { const vd = computeVerdict(a); return h('div', { class: `verdict v-${vd.kind}`, style: 'margin:0;padding:12px 14px' }, h('div', { class: 'label' }, T.verdictTitle), h('div', { class: 'vword', style: 'font-size:30px' }, T.verdict[vd.kind]), h('div', { class: 'vidx' }, `${T.verdictIndex}: ${vd.index}/100`)); })(),
      h('div', { class: 'label' }, T.nextEvent),
      a.events.length
        ? h('div', { class: 'mon-list' }, ...a.events.map((e, i) => {
          const b = h('button', { class: e.t < now ? 'past' : '' }, h('span', { class: 'tc' }, fmtTime(e.t)), h('span', {}, `${CUES[e.cue].callout} · ${eventTexts(e).title}`));
          b.addEventListener('click', () => this.scope.freeze(i));
          return b;
        }))
        : h('div', { class: 'note' }, T.noEvents),
      h('div', { class: 'disc' }, T.disclaimerLine),
    );
  }

  private onTrackClick(e: MouseEvent) {
    const a = app.analysis!;
    const r = this.track.getBoundingClientRect();
    const x = e.clientX - r.left;
    const pad = 8;
    const tt = ((x - pad) / (r.width - pad * 2)) * a.duration;
    // click near an event marker → open it
    const near = a.events.findIndex((ev) => Math.abs(((ev.t / a.duration) * (r.width - pad * 2) + pad) - x) < 7);
    if (near >= 0) this.scope.freeze(near);
    else {
      this.scope.seek(tt);
      void this.video.play().catch(() => {});
    }
  }

  private drawTrack() {
    const a = app.analysis!;
    const c = this.track;
    const dpr = window.devicePixelRatio || 1;
    const W = c.clientWidth, H = c.clientHeight;
    if (!W) return;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
    }
    const ctx = c.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const pad = 8;
    const iw = W - pad * 2;
    const X = (tt: number) => pad + (tt / a.duration) * iw;
    const top = 4, bottom = H - 18;
    const mid = (top + bottom) / 2;
    // baseline region
    ctx.fillStyle = 'rgba(255,179,71,0.07)';
    ctx.fillRect(X(a.baseline.start), top, X(a.baseline.end) - X(a.baseline.start), bottom - top);
    // envelope (dBFS mapped -60..0)
    const au = a.audio;
    ctx.fillStyle = 'rgba(95,212,208,0.55)';
    for (let px = 0; px < iw; px++) {
      const i0 = Math.floor(((px / iw) * a.duration) / au.hop);
      const i1 = Math.max(i0 + 1, Math.floor((((px + 1) / iw) * a.duration) / au.hop));
      let m = -120;
      for (let i = i0; i < i1 && i < au.db.length; i++) if (au.db[i] > m) m = au.db[i];
      const amp = Math.max(0, (m + 60) / 60) * (bottom - top) * 0.5;
      ctx.fillRect(pad + px, mid - amp, 1, amp * 2 || 1);
    }
    // ticks
    ctx.fillStyle = C.dim;
    ctx.font = `10px ${MONO}`;
    ctx.textBaseline = 'top';
    const step = a.duration > 600 ? 60 : a.duration > 180 ? 30 : a.duration > 60 ? 10 : 5;
    for (let s = 0; s <= a.duration; s += step) {
      ctx.fillRect(X(s), bottom, 1, 4);
      ctx.fillText(fmtTime(s), X(s) + 3, bottom + 4);
    }
    // events
    const cur = this.scope.mode === 'freeze' ? this.scope.idx : -1;
    a.events.forEach((ev, i) => {
      const x = X(ev.t);
      ctx.fillStyle = C.red;
      ctx.globalAlpha = i === cur ? 1 : 0.8;
      ctx.fillRect(x - 0.5, top, 1.5, bottom - top);
      ctx.beginPath();
      ctx.moveTo(x - 5, top);
      ctx.lineTo(x + 5, top);
      ctx.lineTo(x, top + 7);
      ctx.fill();
      ctx.globalAlpha = 1;
      if (i === cur) {
        ctx.strokeStyle = C.red;
        ctx.strokeRect(x - 7, top - 1, 14, bottom - top + 2);
      }
    });
    // playhead
    const pt = this.scope.mode === 'freeze' ? a.events[this.scope.idx].t : this.video.currentTime;
    ctx.fillStyle = C.lime;
    ctx.fillRect(X(pt) - 1, top - 2, 2, bottom - top + 4);
    ctx.beginPath();
    ctx.arc(X(pt), bottom, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}
