// Orchestrates the full analysis: audio extraction, workers, frame sampling, analysis, thumbnails.
import type { Analysis, AudioFeatures, BodyFrame, CaseInfo, FaceFrame, Transcript } from './types';
import type { AnalysisOutput } from './analysis/analyze';
import VisionWorker from './workers/vision.worker.ts?worker';
import AudioWorker from './workers/audio.worker.ts?worker';
import WhisperWorker from './workers/whisper.worker.ts?worker';
import AnalysisWorker from './workers/analysis.worker.ts?worker';

export type StageId = 'audio' | 'transcript' | 'face' | 'body' | 'voice' | 'baseline' | 'events';
export const STAGES: StageId[] = ['audio', 'transcript', 'face', 'body', 'voice', 'baseline', 'events'];

export interface PipelineHooks {
  progress(stage: StageId, value: number): void;
  log(msg: string, cls?: 'hl' | 'wr' | 'ev'): void;
  frame(image: ImageBitmap, face: FaceFrame | null, body: BodyFrame, t: number): void;
  telemetry(k: string, v: string): void;
}

const SR = 16000;

async function extractAudio(file: File, duration: number, hooks: PipelineHooks): Promise<Float32Array> {
  hooks.progress('audio', 0.1);
  const buf = await file.arrayBuffer();
  hooks.progress('audio', 0.4);
  try {
    const ctx = new OfflineAudioContext(1, SR, SR);
    const audio = await ctx.decodeAudioData(buf);
    hooks.progress('audio', 0.85);
    const n = audio.length;
    const out = new Float32Array(n);
    for (let c = 0; c < audio.numberOfChannels; c++) {
      const ch = audio.getChannelData(c);
      for (let i = 0; i < n; i++) out[i] += ch[i] / audio.numberOfChannels;
    }
    hooks.log(`AUDIO TRACK DECODED: ${audio.numberOfChannels} CH → MONO ${SR / 1000} kHz, ${(n / SR).toFixed(1)} s`, 'hl');
    return out;
  } catch {
    hooks.log('NO DECODABLE AUDIO TRACK — VOICE CHANNELS WILL BE EMPTY', 'wr');
    return new Float32Array(Math.ceil(duration * SR));
  }
}

function runWorker<T>(worker: Worker, msg: unknown, transfer: Transferable[], onMsg: (m: { type: string; [k: string]: unknown }) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    worker.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'done') resolve(m as T);
      else if (m.type === 'error') reject(new Error(String(m.msg)));
      else onMsg(m);
    };
    worker.onerror = (e) => reject(new Error(e.message || 'worker failed'));
    worker.postMessage(msg, transfer);
  });
}

function loadVideo(url: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    const timer = setTimeout(() => reject(new Error('The video did not load within 30 s. Try converting it to MP4 (H.264).')), 30000);
    v.onloadeddata = () => {
      clearTimeout(timer);
      if (!v.videoWidth || !isFinite(v.duration)) reject(new Error('This file has no readable video track. Try converting it to MP4 (H.264).'));
      else resolve(v);
    };
    v.onerror = () => {
      clearTimeout(timer);
      reject(new Error('This video format cannot be decoded by the browser. Try converting it to MP4 (H.264).'));
    };
    v.src = url;
  });
}

/** seek and wait for the frame; gives up after 4 s so one bad keyframe cannot stall the scan */
function seek(v: HTMLVideoElement, t: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      v.removeEventListener('seeked', done);
      resolve();
    };
    const timer = setTimeout(done, 4000);
    v.addEventListener('seeked', done);
    v.currentTime = t;
  });
}

const MAX_FILE = 2e9;

export async function runPipeline(info: CaseInfo, url: string, hooks: PipelineHooks, signal: { cancelled: boolean; onCancel?: () => void }): Promise<Analysis> {
  if (info.file.size > MAX_FILE) throw new Error(`The file is ${(info.file.size / 1e9).toFixed(1)} GB. Files over 2 GB do not fit in browser memory: export a shorter clip or 1080p version.`);
  const workers: Worker[] = [];
  signal.onCancel = () => workers.forEach((w) => w.terminate());
  const video = await loadVideo(url);
  const duration = video.duration;
  const W = video.videoWidth, H = video.videoHeight;
  hooks.log(`FILE ${info.file.name} · ${W}×${H} · ${duration.toFixed(1)} s`, 'hl');
  hooks.telemetry('res', `${W}×${H}`);
  hooks.telemetry('dur', `${duration.toFixed(1)} s`);

  // 1. audio
  const samples = await extractAudio(info.file, duration, hooks);
  hooks.progress('audio', 1);

  // 2. speech + voice in parallel workers
  const whisper = new WhisperWorker();
  workers.push(whisper);
  const transcriptP = runWorker<{ transcript: Transcript }>(whisper, { samples: samples.slice(), sr: SR, lang: info.speechLang }, [], (m) => {
    if (m.type === 'progress') {
      hooks.progress('transcript', 0.15 + 0.85 * (m.value as number));
      const p = String(m.partial ?? '').trim();
      if (p) hooks.log(`ASR › ${p.slice(0, 90)}`);
    } else if (m.type === 'download') hooks.progress('transcript', 0.15 * (m.value as number));
    else if (m.type === 'log') hooks.log(String(m.msg), m.cls as 'wr' | undefined);
  }).then((r) => {
    hooks.progress('transcript', 1);
    hooks.log(`TRANSCRIPT: ${r.transcript.words.length} WORDS WITH TIMESTAMPS`, 'hl');
    hooks.telemetry('words', String(r.transcript.words.length));
    whisper.terminate();
    return r.transcript;
  }).catch((err) => {
    hooks.log(`ASR FAILED: ${err.message} — SPEECH CUES SKIPPED`, 'wr');
    hooks.progress('transcript', 1);
    whisper.terminate();
    return { text: '', words: [], language: info.speechLang } as Transcript;
  });

  const audioW = new AudioWorker();
  workers.push(audioW);
  const audioP = runWorker<{ features: AudioFeatures }>(audioW, { samples, sr: SR }, [], (m) => {
    if (m.type === 'progress') hooks.progress('voice', m.value as number);
  }).then((r) => {
    hooks.progress('voice', 1);
    const f0 = Array.from(r.features.f0).filter((x) => x > 0).sort((a, b) => a - b);
    if (f0.length) hooks.log(`VOICE PRINT: MEDIAN PITCH ${f0[f0.length >> 1].toFixed(0)} Hz`, 'hl');
    audioW.terminate();
    return r.features;
  });

  // 3. vision: sample frames and stream them to the vision worker
  const frameDt = duration <= 180 ? 1 / 15 : duration <= 480 ? 0.1 : 1 / 6;
  const nFrames = Math.max(1, Math.floor(duration / frameDt));
  const faces: (FaceFrame | null)[] = new Array(nFrames).fill(null);
  const bodies: BodyFrame[] = new Array(nFrames);
  const vision = new VisionWorker();
  workers.push(vision);
  const ready = new Promise<void>((resolve, reject) => {
    vision.onmessage = (e) => {
      if (e.data.type === 'ready') resolve();
      else if (e.data.type === 'log') hooks.log(String(e.data.msg), e.data.cls);
      else if (e.data.type === 'error') reject(new Error(`Face tracker failed to start: ${e.data.msg}`));
    };
    vision.onerror = (e) => reject(new Error(`Face tracker failed to start: ${e.message || 'worker error'}`));
  });
  vision.postMessage({ type: 'init', wasmBase: new URL('/mediapipe', location.href).href });
  await ready;
  hooks.log('FACIAL MESH · HAND TRACKER · POSE SKELETON ONLINE', 'hl');

  const scale = Math.min(1, 1280 / W);
  const bw = Math.round(W * scale), bh = Math.round(H * scale);
  let faceCount = 0;
  let pending = 0;
  let resolveSlot: (() => void) | null = null;
  let done = 0;
  const previews = new Map<number, ImageBitmap>();
  const allDone = new Promise<void>((resolve, reject) => {
    vision.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'frame') {
        faces[m.idx] = m.face;
        bodies[m.idx] = m.body;
        if (m.face) faceCount++;
        done++;
        pending--;
        resolveSlot?.();
        hooks.progress('face', done / nFrames);
        hooks.progress('body', done / nFrames);
        const pv = previews.get(m.idx);
        if (pv) {
          previews.delete(m.idx);
          hooks.frame(pv, m.face, m.body, m.t);
          pv.close();
        }
        if (done % 15 === 0) {
          hooks.telemetry('frames', `${done}/${nFrames}`);
          hooks.telemetry('lock', `${Math.round((faceCount / done) * 100)}%`);
        }
        if (done === nFrames) resolve();
      } else if (m.type === 'error') {
        bodies[m.idx] = { t: m.idx * frameDt, hands: [], pose: null };
        done++;
        pending--;
        errors++;
        resolveSlot?.();
        if (errors === 1) hooks.log(`FRAME SKIPPED: ${m.msg}`, 'wr');
        if (done === nFrames) resolve();
      } else if (m.type === 'log') hooks.log(String(m.msg), m.cls);
    };
    vision.onerror = (e) => reject(new Error(`Face tracker crashed: ${e.message || 'worker error'}`));
  });
  let errors = 0;
  let lastLog = 0;
  for (let i = 0; i < nFrames; i++) {
    if (signal.cancelled) throw new Error('cancelled');
    const t = i * frameDt;
    await seek(video, t);
    const bitmap = await createImageBitmap(video, { resizeWidth: bw, resizeHeight: bh, resizeQuality: 'medium' });
    if (i % 3 === 0) previews.set(i, await createImageBitmap(video, { resizeWidth: Math.round(bw / 2), resizeHeight: Math.round(bh / 2) }));
    const waitStart = performance.now();
    while (pending >= 2) {
      await Promise.race([new Promise<void>((r) => (resolveSlot = r)), new Promise((r) => setTimeout(r, 1000))]);
      if (signal.cancelled) throw new Error('cancelled');
      if (performance.now() - waitStart > 60000) throw new Error('The face tracker stopped responding for 60 s. Close other heavy tabs and try again.');
    }
    pending++;
    vision.postMessage({ type: 'frame', t, idx: i, bitmap }, [bitmap]);
    if (t - lastLog > 5) {
      lastLog = t;
      hooks.log(`SCAN ${fmt(t)} · MESH ${faces[Math.max(0, done - 1)] ? 'LOCKED' : 'SEARCHING'}`);
    }
  }
  await Promise.race([allDone, new Promise((_, rej) => setTimeout(() => rej(new Error('The face tracker stopped responding.')), 60000 + pending * 30000))]);
  vision.terminate();
  if (errors > nFrames * 0.5) throw new Error(`Face tracking failed on ${errors} of ${nFrames} frames.`);
  for (let i = 0; i < nFrames; i++) if (!bodies[i]) bodies[i] = { t: i * frameDt, hands: [], pose: null };
  if (faceCount < nFrames * 0.1) hooks.log('FACE NOT FOUND IN MOST FRAMES', 'wr');
  else hooks.log(`FACE LOCK ${Math.round((faceCount / nFrames) * 100)}% OF FRAMES`, 'hl');

  const [transcript, audio] = await Promise.all([transcriptP, audioP]);

  // 4. analysis worker: baseline + events
  hooks.progress('baseline', 0.3);
  hooks.log('CALIBRATING PERSONAL BASELINE…');
  const aw = new AnalysisWorker();
  workers.push(aw);
  const res = await runWorker<{ out: AnalysisOutput }>(aw, {
    faces, bodies, frameDt, audio, transcript, aspect: W / H, width: W, height: H, duration, keyMoments: info.keyMoments,
  }, [], () => {});
  aw.terminate();
  const out = res.out;
  hooks.progress('baseline', 1);
  hooks.log(`BASELINE WINDOW ${fmt(out.baseline.start)}–${fmt(out.baseline.end)}`, 'hl');
  hooks.progress('events', 0.4);
  hooks.log(`${out.hits.length} RAW DEVIATIONS (z > 2.5, > 150 ms)`);
  for (const ev of out.events) hooks.log(`EVENT ${String(ev.id).padStart(2, '0')} @ ${fmt(ev.t)} · ${ev.cue.toUpperCase()} · ${ev.cues.length} SIGNALS`, 'ev');

  // 5. thumbnails of each event crop
  const c = document.createElement('canvas');
  c.width = 480;
  c.height = Math.round((480 * H) / W);
  const cx = c.getContext('2d')!;
  for (let i = 0; i < out.events.length; i++) {
    const ev = out.events[i];
    await seek(video, Math.min(duration - 0.01, ev.t));
    cx.drawImage(video, ev.crop.x * W, ev.crop.y * H, ev.crop.w * W, ev.crop.h * H, 0, 0, c.width, c.height);
    ev.thumb = c.toDataURL('image/jpeg', 0.85);
    hooks.progress('events', 0.4 + (0.6 * (i + 1)) / out.events.length);
  }
  hooks.progress('events', 1);
  video.removeAttribute('src');
  video.load();

  return {
    info: { topic: info.topic, codename: info.codename, speechLang: info.speechLang, keyMoments: info.keyMoments, fileName: info.file.name },
    duration, width: W, height: H, fps: 1 / frameDt, faces, bodies, frameDt, transcript, audio,
    signals: out.signals, baseline: out.baseline, hits: out.hits, events: out.events, channels: out.channels,
    cueCounts: out.cueCounts, createdAt: new Date().toISOString(),
  };
}

function fmt(s: number) {
  const m = Math.floor(s / 60);
  const x = (s - m * 60).toFixed(1).padStart(4, '0');
  return `${String(m).padStart(2, '0')}:${x}`;
}
