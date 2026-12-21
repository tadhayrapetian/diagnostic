/// <reference lib="webworker" />
// Voice features: loudness (dBFS), pitch by YIN, frame jitter, spectral features via Meyda.
import Meyda from 'meyda';

const HOP_S = 0.02;
const WIN = 1024; // YIN analysis window at 16 kHz
const MEYDA_N = 512;

/** YIN pitch estimate (de Cheveigné & Kawahara, 2002). Returns Hz or 0 when unvoiced. */
export function yin(buf: Float32Array, off: number, sr: number, fMin = 60, fMax = 420, threshold = 0.15): number {
  const tauMin = Math.floor(sr / fMax);
  const tauMax = Math.min(Math.floor(sr / fMin), Math.floor(WIN / 2));
  const W = WIN - tauMax;
  const d = new Float32Array(tauMax + 1);
  for (let tau = 1; tau <= tauMax; tau++) {
    let s = 0;
    for (let j = 0; j < W; j++) {
      const diff = buf[off + j] - buf[off + j + tau];
      s += diff * diff;
    }
    d[tau] = s;
  }
  // cumulative mean normalised difference
  const cmnd = new Float32Array(tauMax + 1);
  cmnd[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= tauMax; tau++) {
    running += d[tau];
    cmnd[tau] = running > 0 ? (d[tau] * tau) / running : 1;
  }
  let tauEst = -1;
  for (let tau = tauMin; tau <= tauMax; tau++) {
    if (cmnd[tau] < threshold) {
      while (tau + 1 <= tauMax && cmnd[tau + 1] < cmnd[tau]) tau++;
      tauEst = tau;
      break;
    }
  }
  if (tauEst < 0) return 0;
  // parabolic interpolation
  let better = tauEst;
  if (tauEst > 1 && tauEst < tauMax) {
    const s0 = cmnd[tauEst - 1], s1 = cmnd[tauEst], s2 = cmnd[tauEst + 1];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (denom !== 0) better = tauEst + (s2 - s0) / denom;
  }
  return sr / better;
}

function analyse(samples: Float32Array, sr: number) {
  const hop = Math.round(HOP_S * sr);
  const n = Math.max(0, Math.floor((samples.length - WIN) / hop));
  const db = new Float32Array(n);
  const f0 = new Float32Array(n);
  const jitter = new Float32Array(n);
  const centroid = new Float32Array(n);
  const flatness = new Float32Array(n);
  const peak = new Float32Array(n);

  Meyda.sampleRate = sr;
  Meyda.bufferSize = MEYDA_N;
  const frame = new Float32Array(MEYDA_N);

  // global loudness reference for the voicing gate
  let maxDb = -120;
  for (let i = 0; i < n; i++) {
    const off = i * hop;
    let s = 0, pk = 0;
    for (let j = 0; j < WIN; j++) {
      const v = samples[off + j];
      s += v * v;
      const a = Math.abs(v);
      if (a > pk) pk = a;
    }
    const rms = Math.sqrt(s / WIN);
    db[i] = 20 * Math.log10(rms + 1e-9);
    peak[i] = pk;
    if (db[i] > maxDb) maxDb = db[i];
  }
  const gate = Math.max(-55, maxDb - 38);

  let lastReport = 0;
  for (let i = 0; i < n; i++) {
    const off = i * hop;
    if (db[i] > gate) {
      f0[i] = yin(samples, off, sr);
      for (let j = 0; j < MEYDA_N; j++) frame[j] = samples[off + j];
      const feats = Meyda.extract(['spectralCentroid', 'spectralFlatness'], frame) as
        | { spectralCentroid: number; spectralFlatness: number }
        | null;
      if (feats) {
        centroid[i] = (feats.spectralCentroid || 0) * (sr / MEYDA_N);
        flatness[i] = feats.spectralFlatness || 0;
      }
    }
    const pct = i / n;
    if (pct - lastReport > 0.02) {
      lastReport = pct;
      post({ type: 'progress', value: pct * 0.95 });
    }
  }

  // octave-jump cleanup: median filter of 5 on voiced frames
  const clean = new Float32Array(f0);
  for (let i = 2; i < n - 2; i++) {
    if (!f0[i]) continue;
    const w = [f0[i - 2], f0[i - 1], f0[i], f0[i + 1], f0[i + 2]].filter((v) => v > 0).sort((a, b) => a - b);
    if (w.length >= 3) {
      const med = w[Math.floor(w.length / 2)];
      if (f0[i] > med * 1.7 || f0[i] < med * 0.6) clean[i] = med;
    }
  }
  // speaker-level octave check: the median filter misses runs of doubled or halved pitch,
  // so fold every frame into [0.55, 1.85] × the speaker's overall median, and drop what still falls outside
  const voiced = Array.from(clean).filter((v) => v > 0).sort((a, b) => a - b);
  if (voiced.length > 20) {
    const M = voiced[voiced.length >> 1];
    for (let i = 0; i < n; i++) {
      let v = clean[i];
      if (!v) continue;
      if (v > M * 1.85) v /= 2;
      else if (v < M * 0.55) v *= 2;
      clean[i] = v > M * 0.5 && v < M * 2 ? v : 0;
    }
  }
  // frame-level jitter: mean |T_i - T_{i-1}| / mean T over 0.5 s of voiced frames
  const J = Math.round(0.5 / HOP_S);
  for (let i = J; i < n; i++) {
    let sumDiff = 0, sumT = 0, cnt = 0;
    for (let k = i - J + 1; k <= i; k++) {
      if (clean[k] > 0 && clean[k - 1] > 0) {
        const t1 = 1 / clean[k], t0 = 1 / clean[k - 1];
        sumDiff += Math.abs(t1 - t0);
        sumT += t1;
        cnt++;
      }
    }
    jitter[i] = cnt >= J * 0.6 ? (sumDiff / cnt / (sumT / cnt)) * 100 : 0;
  }
  return { hop: hop / sr, db, f0: clean, jitter, centroid, flatness, peak };
}

function post(msg: unknown, transfer: Transferable[] = []) {
  (self as unknown as DedicatedWorkerGlobalScope).postMessage(msg, transfer);
}

self.onmessage = (e: MessageEvent) => {
  try {
    const { samples, sr } = e.data as { samples: Float32Array; sr: number };
    const r = analyse(samples, sr);
    post({ type: 'done', features: r }, [r.db.buffer, r.f0.buffer, r.jitter.buffer, r.centroid.buffer, r.flatness.buffer, r.peak.buffer]);
  } catch (err) {
    post({ type: 'error', msg: err instanceof Error ? err.message : String(err) });
  }
};
