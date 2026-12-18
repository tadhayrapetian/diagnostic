/// <reference lib="webworker" />
// Speech recognition with Whisper (base) through transformers.js, with word-level timestamps.
import { pipeline, env } from '@huggingface/transformers';

env.allowLocalModels = false;

const MODEL = 'onnx-community/whisper-base_timestamped';
const SEG = 30; // seconds per window

type Asr = (audio: Float32Array, opts: Record<string, unknown>) => Promise<{ text: string; chunks?: { text: string; timestamp: [number, number | null] }[] }>;

function post(msg: unknown) {
  (self as unknown as DedicatedWorkerGlobalScope).postMessage(msg);
}

async function load(): Promise<Asr> {
  const hasGpu = typeof navigator !== 'undefined' && 'gpu' in navigator && !!(await (navigator as unknown as { gpu: { requestAdapter(): Promise<unknown> } }).gpu.requestAdapter().catch(() => null));
  const device = hasGpu ? 'webgpu' : 'wasm';
  const files = new Map<string, number>();
  const progress_callback = (p: { status: string; file?: string; progress?: number }) => {
    if (p.status === 'progress' && p.file) {
      files.set(p.file, p.progress ?? 0);
      const vals = [...files.values()];
      post({ type: 'download', value: vals.reduce((a, b) => a + b, 0) / vals.length / 100 });
    }
  };
  post({ type: 'log', msg: `LOADING VOICE MODULE (${device.toUpperCase()})` });
  const asr = await pipeline('automatic-speech-recognition', MODEL, {
    device,
    // the quantised decoder loops on hard audio ("I'm not sure… I'm not sure…"); fp32 is stable and not slower on wasm
    dtype: { encoder_model: 'fp32', decoder_model_merged: 'fp32' },
    progress_callback,
  } as Record<string, unknown>);
  return asr as unknown as Asr;
}

/** choose cut points near SEG seconds at the quietest 20 ms inside the last 6 s of each window */
function cutPoints(samples: Float32Array, sr: number): number[] {
  const cuts = [0];
  const hop = Math.round(0.02 * sr);
  let pos = 0;
  while (samples.length - pos > SEG * sr) {
    const from = pos + (SEG - 6) * sr;
    const to = pos + SEG * sr - hop;
    let best = to, bestE = Infinity;
    for (let i = from; i < to; i += hop) {
      let e = 0;
      for (let j = 0; j < hop; j++) e += samples[i + j] * samples[i + j];
      if (e < bestE) { bestE = e; best = i; }
    }
    pos = best;
    cuts.push(pos);
  }
  cuts.push(samples.length);
  return cuts;
}

/** remove hallucinated loops: the same phrase of 3+ words repeated back to back more than twice */
function dropLoops<T extends { text: string }>(ws: T[]): T[] {
  const key = (w: T) => w.text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const out: T[] = [];
  let i = 0;
  while (i < ws.length) {
    let skipped = false;
    for (let n = 12; n >= 3 && !skipped; n--) {
      if (i + n * 3 > ws.length) continue;
      const a = ws.slice(i, i + n).map(key).join(' ');
      let reps = 1;
      while (i + n * (reps + 1) <= ws.length && ws.slice(i + n * reps, i + n * (reps + 1)).map(key).join(' ') === a) reps++;
      if (reps >= 3) {
        out.push(...ws.slice(i, i + n));
        i += n * reps;
        skipped = true;
      }
    }
    if (!skipped) out.push(ws[i++]);
  }
  return out;
}

const LANGS: Record<string, string> = { en: 'english', ru: 'russian', hy: 'armenian' };

self.onmessage = async (e: MessageEvent) => {
  const { samples, sr, lang } = e.data as { samples: Float32Array; sr: number; lang: string };
  try {
    const asr = await load();
    post({ type: 'log', msg: 'VOICE MODULE ONLINE' });
    const cuts = cutPoints(samples, sr);
    const words: { text: string; start: number; end: number }[] = [];
    let text = '';
    for (let k = 0; k < cuts.length - 1; k++) {
      const a = cuts[k], b = cuts[k + 1];
      const offset = a / sr;
      const seg = samples.subarray(a, b);
      const opts: Record<string, unknown> = { return_timestamps: 'word', task: 'transcribe' };
      if (lang !== 'auto' && LANGS[lang]) opts.language = LANGS[lang];
      const out = await asr(seg, opts);
      const segWords: { text: string; start: number; end: number }[] = [];
      for (const c of out.chunks ?? []) {
        const s = (c.timestamp[0] ?? 0) + offset;
        let en = (c.timestamp[1] ?? c.timestamp[0] + 0.3) + offset;
        // Whisper often stretches a word over the following silence
        if (en - s > 1.2) en = s + Math.min(1.2, 0.12 + 0.07 * c.text.trim().length);
        const w = c.text.trim();
        if (w) segWords.push({ text: w, start: s, end: Math.max(en, s + 0.05) });
      }
      const kept = dropLoops(segWords);
      words.push(...kept);
      text += ' ' + kept.map((w) => w.text).join(' ');
      post({ type: 'progress', value: (k + 1) / (cuts.length - 1), partial: out.text });
    }
    post({ type: 'done', transcript: { text: text.trim(), words, language: lang } });
  } catch (err) {
    post({ type: 'error', msg: err instanceof Error ? err.message : String(err) });
  }
};
