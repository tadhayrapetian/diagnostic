// Exports: report as PNG and PDF (drawn on canvas), data as JSON, full replay with overlays as WebM.
import { jsPDF } from 'jspdf';
import type { Analysis, Signal } from './types';
import { CUES } from './cues';
import { C, MONO, SANS } from './draw';
import { t, fmtTime, lang, unit } from './i18n';
import { eventTexts, formatValue } from './state';
import { Scope, TIMING } from './scope';
import { computeVerdict } from './verdict';

function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

function slug(a: Analysis) {
  return a.info.codename.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'subject';
}

export function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/);
  const out: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      out.push(line);
      line = w;
    } else line = test;
  }
  if (line) out.push(line);
  return out;
}

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => resolve(null);
    i.src = src;
  });
}

export function channelValue(id: string, v: number) {
  if (!Number.isFinite(v)) return '—';
  const digits = ['jitter', 'speech_rate', 'pauses'].includes(id) ? 2 : 0;
  return v.toFixed(digits);
}

/** most frequent cue types among all deviations */
export function frequentCues(a: Analysis) {
  return Object.entries(a.cueCounts)
    .filter(([k]) => !k.startsWith('__') && CUES[k])
    .sort((x, y) => y[1] - x[1])
    .slice(0, 8);
}

export async function renderReport(a: Analysis): Promise<HTMLCanvasElement> {
  await document.fonts.ready;
  const T = t();
  const W = 1240;
  const pad = 70;
  const imgs = await Promise.all(a.events.map((e) => (e.thumb ? loadImg(e.thumb) : Promise.resolve(null))));
  // measure pass then draw pass
  const draw = (ctx: CanvasRenderingContext2D, doDraw: boolean) => {
    let y = pad;
    const text = (s: string, x: number, yy: number, font: string, color: string, align: CanvasTextAlign = 'left') => {
      if (!doDraw) return;
      ctx.font = font;
      ctx.fillStyle = color;
      ctx.textAlign = align;
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(s, x, yy);
      ctx.textAlign = 'left';
    };
    if (doDraw) {
      ctx.fillStyle = C.bg;
      ctx.fillRect(0, 0, W, ctx.canvas.height);
      ctx.strokeStyle = 'rgba(95,212,208,0.05)';
      for (let gx = 0; gx < W; gx += 32) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, ctx.canvas.height); ctx.stroke(); }
      for (let gy = 0; gy < ctx.canvas.height; gy += 32) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }
      ctx.save();
      ctx.translate(pad + 4, y + 8);
      ctx.rotate(-0.02);
      ctx.strokeStyle = C.red;
      ctx.lineWidth = 3;
      ctx.font = `700 20px ${MONO}`;
      const sw = ctx.measureText(T.classified).width + 30;
      ctx.strokeRect(0, -26, sw, 40);
      ctx.fillStyle = C.red;
      ctx.fillText(T.classified, 15, 2);
      ctx.restore();
    }
    y += 80;
    text(`${T.dossier} · ${a.info.codename}`, pad, y, `700 46px ${SANS}`, C.text);
    y += 36;
    text(T.tagline.toUpperCase(), pad, y, `16px ${MONO}`, C.teal);
    y += 36;
    {
      const vd = computeVerdict(a);
      const col = vd.kind === 'lying' ? C.red : vd.kind === 'truthful' ? C.lime : C.amber;
      if (doDraw) { ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.strokeRect(pad, y, W - pad * 2, 150); }
      text(T.verdictTitle, pad + 26, y + 34, `13px ${MONO}`, C.muted);
      text(T.verdict[vd.kind], pad + 26, y + 96, `800 60px ${SANS}`, col);
      text(`${T.verdictIndex}: ${vd.index}/100`, W - pad - 26, y + 96, `18px ${MONO}`, C.text, 'right');
      text(T.finalLine, pad + 26, y + 130, `13px ${MONO}`, C.muted);
      y += 190;
    }
    const meta: [string, string][] = [
      [T.subject, a.info.codename], [T.topicLbl, a.info.topic || '—'], [T.duration, fmtTime(a.duration)], [T.analysed, new Date(a.createdAt).toLocaleString()],
    ];
    const cw = (W - pad * 2) / 4;
    meta.forEach(([k, v], i) => {
      if (doDraw) { ctx.fillStyle = C.line2; ctx.fillRect(pad + i * cw, y, cw - 16, 1); }
      text(k.toUpperCase(), pad + i * cw, y + 26, `13px ${MONO}`, C.muted);
      if (doDraw) ctx.font = `18px ${MONO}`;
      const lines = doDraw ? wrap(ctx, v, cw - 20).slice(0, 2) : [v];
      lines.forEach((l, j) => text(l, pad + i * cw, y + 52 + j * 24, `18px ${MONO}`, C.text));
    });
    y += 110;
    text(`${T.baselineWin}: ${fmtTime(a.baseline.start)}–${fmtTime(a.baseline.end)} · z > 2.5 · > 150 ms`, pad, y, `14px ${MONO}`, C.amber);
    y += 50;
    // channels
    const section = (title: string) => {
      text(title, pad, y, `700 15px ${MONO}`, C.lime);
      if (doDraw) { ctx.fillStyle = C.line2; ctx.fillRect(pad, y + 12, W - pad * 2, 1); }
      y += 44;
    };
    section(T.channels);
    const cols = [pad, pad + 420, pad + 640, pad + 860];
    [T.channel, T.norm, T.peak, T.at].forEach((h, i) => text(h.toUpperCase(), cols[i], y, `12px ${MONO}`, C.dim));
    y += 30;
    for (const ch of a.channels) {
      text(T.chan[ch.id] ?? ch.id, cols[0], y, `16px ${MONO}`, C.text);
      text(`${channelValue(ch.id, ch.baseline)} ${unit(ch.unit)}`, cols[1], y, `16px ${MONO}`, C.teal);
      text(`${channelValue(ch.id, ch.peak)} ${unit(ch.unit)}`, cols[2], y, `16px ${MONO}`, C.amber);
      text(fmtTime(ch.peakT, true), cols[3], y, `16px ${MONO}`, C.muted);
      if (doDraw) { ctx.fillStyle = C.line; ctx.fillRect(pad, y + 12, W - pad * 2, 1); }
      y += 34;
    }
    y += 30;
    section(T.eventsTitle);
    a.events.forEach((ev, i) => {
      const img = imgs[i];
      const tw = 240, th = Math.round(tw * (a.height / a.width));
      if (doDraw) {
        ctx.fillStyle = '#000';
        ctx.fillRect(pad, y, tw, th);
        if (img) ctx.drawImage(img, pad, y, tw, th);
        ctx.strokeStyle = C.line2;
        ctx.strokeRect(pad + 0.5, y + 0.5, tw, th);
      }
      const tx = pad + tw + 28;
      const maxW = W - tx - pad;
      const txt = eventTexts(ev);
      const v = formatValue(ev);
      let yy = y + 18;
      text(`#${String(i + 1).padStart(2, '0')} · ${fmtTime(ev.t, true)} · ${CUES[ev.cue].callout} · ${v.n} ${v.u}`, tx, yy, `14px ${MONO}`, C.red);
      yy += 32;
      text(txt.title, tx, yy, `700 24px ${SANS}`, C.text);
      yy += 28;
      if (ev.quote) {
        if (doDraw) ctx.font = `15px ${MONO}`;
        const ql = doDraw ? wrap(ctx, `“${ev.quote}”`, maxW).slice(0, 3) : [ev.quote, '', ''].slice(0, Math.ceil(ev.quote.length / 70));
        for (const l of ql) { text(l, tx, yy, `15px ${MONO}`, C.lime); yy += 22; }
      }
      for (const [s, col] of [[txt.description, C.text], [`${T.possibleMeaning}: ${txt.meaning}`, C.muted]] as const) {
        if (doDraw) ctx.font = `16px ${SANS}`;
        const ls = doDraw ? wrap(ctx, s, maxW) : new Array(Math.ceil(s.length / 85)).fill('');
        for (const l of ls) { text(l, tx, yy, `16px ${SANS}`, col); yy += 22; }
      }
      y = Math.max(y + th, yy) + 30;
    });
    y += 10;
    section(T.frequent);
    const freq = frequentCues(a);
    const maxC = Math.max(1, ...freq.map((f) => f[1]));
    for (const [cue, n] of freq) {
      text(CUES[cue].title[lang()][0], pad, y, `15px ${MONO}`, C.text);
      if (doDraw) {
        ctx.fillStyle = C.line;
        ctx.fillRect(pad + 360, y - 10, 600, 8);
        ctx.fillStyle = C.teal;
        ctx.fillRect(pad + 360, y - 10, (600 * n) / maxC, 8);
      }
      text(String(n), pad + 990, y, `15px ${MONO}`, C.teal);
      y += 30;
    }
    y += 40;
    // final statement
    if (doDraw) ctx.font = `700 34px ${SANS}`;
    const fl = doDraw ? wrap(ctx, T.finalLine, W - pad * 2 - 80) : [T.finalLine, ''];
    const boxH = fl.length * 44 + 60;
    if (doDraw) {
      ctx.strokeStyle = C.amber;
      ctx.lineWidth = 2;
      ctx.strokeRect(pad, y, W - pad * 2, boxH);
    }
    fl.forEach((l, i) => text(l, W / 2, y + 62 + i * 44, `700 34px ${SANS}`, C.amber, 'center'));
    y += boxH + pad;
    return y;
  };
  const probe = document.createElement('canvas').getContext('2d')!;
  probe.canvas.width = W;
  const height = draw(probe, true) + 200; // generous: wrapping is measured on the same font
  const c = document.createElement('canvas');
  c.width = W;
  c.height = height;
  const ctx = c.getContext('2d')!;
  const used = draw(ctx, true);
  // trim
  const out = document.createElement('canvas');
  out.width = W;
  out.height = used;
  out.getContext('2d')!.drawImage(c, 0, 0);
  return out;
}

export async function exportPng(a: Analysis) {
  const c = await renderReport(a);
  c.toBlob((b) => b && download(b, `dossier-${slug(a)}.png`), 'image/png');
}

export async function exportPdf(a: Analysis) {
  const c = await renderReport(a);
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = 210, pageH = 297;
  const pxPerPage = Math.floor((c.width * pageH) / pageW);
  const slice = document.createElement('canvas');
  slice.width = c.width;
  for (let y = 0, page = 0; y < c.height; y += pxPerPage, page++) {
    const hgt = Math.min(pxPerPage, c.height - y);
    slice.height = pxPerPage;
    const sctx = slice.getContext('2d')!;
    sctx.fillStyle = C.bg;
    sctx.fillRect(0, 0, slice.width, slice.height);
    sctx.drawImage(c, 0, y, c.width, hgt, 0, 0, c.width, hgt);
    if (page > 0) pdf.addPage();
    pdf.addImage(slice.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, pageW, pageH);
  }
  pdf.save(`dossier-${slug(a)}.pdf`);
}

function downsample(sig: Signal, hz = 10) {
  const step = Math.max(1, Math.round(1 / hz / sig.dt));
  const out: (number | null)[] = [];
  for (let i = 0; i < sig.values.length; i += step) {
    const v = sig.values[i];
    out.push(Number.isFinite(v) ? Math.round(v * 1000) / 1000 : null);
  }
  return { dt: sig.dt * step, unit: sig.unit, baseline: sig.base, scale: sig.scale, values: out };
}

export function exportJson(a: Analysis) {
  const data = {
    tool: 'Interview Scope',
    note: 'Behavioural deviations from the subject’s own baseline. The verdict is derived from how often and how strongly the subject deviated from baseline; it is not proof. Face landmarks are not included.',
    verdict: computeVerdict(a),
    case: a.info,
    duration: a.duration,
    video: { width: a.width, height: a.height, analysisFps: a.fps },
    baseline: a.baseline,
    channels: a.channels,
    events: a.events.map((e) => ({
      id: e.id, t: e.t, start: e.start, end: e.end, cue: e.cue, cues: e.cues, strength: e.strength,
      value: e.value, unit: e.unit, quote: e.quote, crop: e.crop, zoom: e.zoom, texts: eventTexts(e), source: e.claude?.[lang()] ? 'claude' : 'template',
    })),
    hits: a.hits,
    cueCounts: a.cueCounts,
    transcript: a.transcript,
    signals: Object.fromEntries(Object.entries(a.signals).map(([k, s]) => [k, downsample(s)])),
  };
  download(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `interview-scope-${slug(a)}.json`);
}

// ---------- WebM replay ----------

function drawPanel(ctx: CanvasRenderingContext2D, x: number, w: number, h: number, scope: Scope, a: Analysis) {
  const T = t();
  const st = scope.state();
  ctx.fillStyle = C.panel;
  ctx.fillRect(x, 0, w, h);
  ctx.fillStyle = C.line;
  ctx.fillRect(x, 0, 1, h);
  const p = 26;
  let y = 44;
  const tx = (s: string, font: string, color: string, dy: number, maxW = w - p * 2, maxLines = 4) => {
    ctx.font = font;
    ctx.fillStyle = color;
    for (const l of wrap(ctx, s, maxW).slice(0, maxLines)) {
      ctx.fillText(l, x + p, y);
      y += dy;
    }
  };
  ctx.textBaseline = 'alphabetic';
  if (st.mode === 'freeze') {
    const ev = a.events[st.idx];
    const txt = eventTexts(ev);
    const v = formatValue(ev);
    const n = (k: number) => String(k).padStart(2, '0');
    tx(`${T.closeUp} ${n(st.idx + 1)} ${T.of} ${n(a.events.length)}`, `13px ${MONO}`, C.text, 18);
    a.events.forEach((_, i) => {
      ctx.fillStyle = i === st.idx ? C.lime : i < st.idx ? C.teal : C.line2;
      ctx.fillRect(x + p + i * 26, y - 6, 22, 4);
    });
    y += 30;
    tx(`${T.observation} · ${fmtTime(ev.t, true)}`, `12px ${MONO}`, C.muted, 36);
    tx(txt.title, `700 32px ${SANS}`, C.text, 36, w - p * 2, 3);
    y += 10;
    if (ev.quote) { tx(`“${ev.quote}”`, `15px ${MONO}`, C.lime, 22); y += 12; }
    tx(txt.description, `16px ${SANS}`, C.text, 23);
    y += 18;
    tx(T.possibleMeaning, `12px ${MONO}`, C.amber, 22);
    tx(txt.meaning, `15px ${SANS}`, C.muted, 21);
    y += 50;
    ctx.font = `700 54px ${MONO}`;
    ctx.fillStyle = C.teal;
    ctx.fillText(v.n, x + p, y);
    const nw = ctx.measureText(v.n).width;
    ctx.font = `16px ${MONO}`;
    ctx.fillText(v.u, x + p + nw + 10, y);
    y += 26;
    tx(v.cap, `12px ${SANS}`, C.muted, 18);
    y += 18;
    tx(T.disclaimerLine, `13px ${MONO}`, C.amber, 19);
    y += 14;
    const rem = st.phase === 'zoomOut' ? 0 : st.remaining;
    tx(`${T.resumes} ${rem.toFixed(1)} s`, `12px ${MONO}`, C.muted, 14);
    ctx.fillStyle = C.bg;
    ctx.fillRect(x + p, y, w - p * 2, 6);
    ctx.fillStyle = C.teal;
    ctx.fillRect(x + p, y, ((w - p * 2) * rem) / TIMING.count, 6);
  } else {
    tx(`● ${T.monitoring}`, `13px ${MONO}`, C.lime, 30);
    tx(a.info.codename, `12px ${MONO}`, C.muted, 34);
    tx(a.info.topic || '—', `700 26px ${SANS}`, C.text, 30, w - p * 2, 2);
    y += 20;
    const now = scope.video.currentTime;
    for (const e of a.events) {
      ctx.globalAlpha = e.t < now ? 0.45 : 1;
      ctx.font = `13px ${MONO}`;
      ctx.fillStyle = C.red;
      ctx.fillText(fmtTime(e.t), x + p, y);
      ctx.fillStyle = C.muted;
      ctx.fillText(`${CUES[e.cue].callout}`, x + p + 70, y);
      ctx.globalAlpha = 1;
      y += 26;
    }
    y += 16;
    tx(T.disclaimerLine, `13px ${MONO}`, C.amber, 19);
  }
}

export interface RecordJob {
  cancel(): void;
  done: Promise<void>;
}

export function recordReplay(a: Analysis, videoUrl: string, onProgress: (p: number) => void): RecordJob {
  let cancelled = false;
  let stop: () => void = () => {};
  const done = (async () => {
    await document.fonts.ready;
    const video = document.createElement('video');
    video.src = videoUrl;
    video.playsInline = true;
    video.preload = 'auto';
    await new Promise<void>((res, rej) => { video.onloadeddata = () => res(); video.onerror = () => rej(new Error('video')); });
    const sc = document.createElement('canvas');
    const scope = new Scope(sc, video, a, { maxWidth: 1280, ownLoop: false });
    scope.mesh = false;
    const panelW = Math.round(scope.H * 0.62);
    const out = document.createElement('canvas');
    out.width = scope.W + panelW;
    out.height = scope.H;
    const octx = out.getContext('2d')!;
    const stream = out.captureStream(30);
    const ac = new AudioContext();
    const src = ac.createMediaElementSource(video);
    const dest = ac.createMediaStreamDestination();
    src.connect(dest);
    for (const tr of dest.stream.getAudioTracks()) stream.addTrack(tr);
    const mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m)) ?? 'video/webm';
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const totalLen = a.duration + a.events.length * (TIMING.zoomIn + TIMING.read + TIMING.count + TIMING.zoomOut);
    let elapsed = 0;
    let last = performance.now();
    let raf = 0;
    const finished = new Promise<void>((resolve) => {
      stop = () => {
        cancelAnimationFrame(raf);
        if (rec.state !== 'inactive') rec.stop();
        video.pause();
        resolve();
      };
      scope.onEnded = () => setTimeout(stop, 400);
    });
    const loop = (now: number) => {
      elapsed += (now - last) / 1000;
      last = now;
      scope.tick(now);
      octx.drawImage(sc, 0, 0);
      drawPanel(octx, scope.W, panelW, scope.H, scope, a);
      onProgress(Math.min(0.99, elapsed / totalLen));
      raf = requestAnimationFrame(loop);
    };
    video.currentTime = 0;
    await ac.resume();
    rec.start(1000);
    await video.play();
    raf = requestAnimationFrame(loop);
    await finished;
    await new Promise((r) => setTimeout(r, 300));
    void ac.close();
    if (!cancelled) {
      onProgress(1);
      download(new Blob(chunks, { type: 'video/webm' }), `replay-${slug(a)}.webm`);
    }
  })();
  return {
    cancel() {
      cancelled = true;
      stop();
    },
    done,
  };
}
