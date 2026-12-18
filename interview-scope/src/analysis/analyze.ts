// Core analysis: per-person baseline, z-scores, cue hits and merged key events.
// Pure functions, run inside analysis.worker.ts.
import type { AudioFeatures, BodyFrame, CueHit, FaceFrame, KeyEvent, Rect, Signal, Transcript, ChannelSummary } from '../types';
import { CUES } from '../cues';
import { FILLERS_1, FILLERS_2, HEDGES_1, HEDGES_2, CORRECTIONS_1, CORRECTIONS_2, norm } from './lexicon';

export const Z_THRESHOLD = 2.5;
export const MIN_DUR = 0.15;

export interface AnalysisInput {
  faces: (FaceFrame | null)[];
  bodies: BodyFrame[];
  frameDt: number;
  audio: AudioFeatures;
  transcript: Transcript;
  aspect: number; // width / height
  width: number;
  height: number;
  duration: number;
  keyMoments: number;
}

export interface AnalysisOutput {
  signals: Record<string, Signal>;
  baseline: { start: number; end: number };
  hits: CueHit[];
  events: KeyEvent[];
  channels: ChannelSummary[];
  cueCounts: Record<string, number>;
}

// ---------- helpers ----------
const BS = {
  browDownL: 1, browDownR: 2, browInnerUp: 3, browOuterUpL: 4, browOuterUpR: 5,
  blinkL: 9, blinkR: 10, jawOpen: 25, mouthClose: 27, frownL: 30, frownR: 31,
  pressL: 36, pressR: 37, rollLower: 40, rollUpper: 41, shrugLower: 42,
  smileL: 44, smileR: 45, stretchL: 46, stretchR: 47, sneerL: 50, sneerR: 51,
};

function median(a: number[]): number {
  if (!a.length) return NaN;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function robust(values: number[], floor: number) {
  const med = median(values);
  const mad = median(values.map((v) => Math.abs(v - med)));
  return { base: med, scale: Math.max(mad * 1.4826, floor) };
}

function finite(a: Float32Array, from = 0, to = a.length): number[] {
  const out: number[] = [];
  for (let i = Math.max(0, from); i < Math.min(a.length, to); i++) if (Number.isFinite(a[i])) out.push(a[i]);
  return out;
}

function smooth(a: Float32Array, k: number): Float32Array {
  if (k <= 1) return a;
  const out = new Float32Array(a.length);
  const h = Math.floor(k / 2);
  for (let i = 0; i < a.length; i++) {
    let s = 0, n = 0;
    for (let j = i - h; j <= i + h; j++) if (j >= 0 && j < a.length && Number.isFinite(a[j])) { s += a[j]; n++; }
    out[i] = n ? s / n : NaN;
  }
  return out;
}

function mkSignal(id: string, dt: number, values: Float32Array, unit: string, dir: 1 | -1 | 0): Signal {
  return { id, dt, t0: 0, values, base: NaN, scale: 1, unit, dir };
}

/** fill short gaps (missing face) so that runs are not broken by single dropouts */
function bridge(a: Float32Array, maxGap: number) {
  let last = -1;
  for (let i = 0; i < a.length; i++) {
    if (Number.isFinite(a[i])) {
      if (last >= 0 && i - last > 1 && i - last <= maxGap) for (let j = last + 1; j < i; j++) a[j] = a[last] + ((a[i] - a[last]) * (j - last)) / (i - last);
      last = i;
    }
  }
}

// ---------- signal extraction ----------
function faceSignals(faces: (FaceFrame | null)[], dt: number, aspect: number) {
  const n = faces.length;
  const arr = () => new Float32Array(n).fill(NaN);
  const s = {
    brow_inner: arr(), brow_outer: arr(), forehead: arr(), blink: arr(), lip_press: arr(), lip_bite: arr(),
    smile_asym: arr(), jaw: arr(), gx: arr(), gy: arr(), yaw: arr(), pitch: arr(), roll: arr(), faceMotion: arr(),
    smile: arr(), frown: arr(), sneer: arr(), stretch: arr(), faceH: arr(),
  };
  const P = (f: FaceFrame, i: number): [number, number] => [f.lm[i * 2] * aspect, f.lm[i * 2 + 1]];
  let prev: FaceFrame | null = null;
  for (let i = 0; i < n; i++) {
    const f = faces[i];
    if (!f) { prev = null; continue; }
    const b = f.bs;
    const browOuter = (b[BS.browOuterUpL] + b[BS.browOuterUpR]) / 2;
    const browDown = (b[BS.browDownL] + b[BS.browDownR]) / 2;
    s.brow_inner[i] = b[BS.browInnerUp];
    s.brow_outer[i] = browOuter;
    s.forehead[i] = Math.max(b[BS.browInnerUp], browOuter) + 0.5 * browDown;
    s.blink[i] = (b[BS.blinkL] + b[BS.blinkR]) / 2;
    const press = (b[BS.pressL] + b[BS.pressR]) / 2;
    s.lip_press[i] = press + 0.3 * b[BS.mouthClose];
    s.lip_bite[i] = (b[BS.rollLower] + b[BS.rollUpper]) / 2;
    const sm = Math.max(b[BS.smileL], b[BS.smileR]);
    s.smile_asym[i] = sm > 0.15 ? Math.abs(b[BS.smileL] - b[BS.smileR]) * 100 : 0;
    s.jaw[i] = ((b[BS.shrugLower] + press) / 2) * (1 - b[BS.jawOpen]);
    s.smile[i] = (b[BS.smileL] + b[BS.smileR]) / 2;
    s.frown[i] = (b[BS.frownL] + b[BS.frownR]) / 2;
    s.sneer[i] = (b[BS.sneerL] + b[BS.sneerR]) / 2;
    s.stretch[i] = (b[BS.stretchL] + b[BS.stretchR]) / 2;
    s.yaw[i] = f.yaw;
    s.pitch[i] = f.pitch;
    s.roll[i] = f.roll;
    // iris position relative to eye corners
    const eye = (c1: number, c2: number, top: number, bot: number, iris: number) => {
      const a = P(f, c1), bb = P(f, c2), t = P(f, top), btm = P(f, bot), ir = P(f, iris);
      const ex = bb[0] - a[0], ey = bb[1] - a[1];
      const w = Math.hypot(ex, ey) || 1e-6;
      const ux = ex / w, uy = ey / w;
      const mx = (a[0] + bb[0]) / 2, my = (a[1] + bb[1]) / 2;
      const gx = ((ir[0] - mx) * ux + (ir[1] - my) * uy) / w;
      const cy = (t[1] + btm[1]) / 2;
      const gy = (ir[1] - cy) / w;
      return [gx, gy];
    };
    if (f.lm.length >= 478 * 2) {
      const l = eye(33, 133, 159, 145, 468);
      const r = eye(362, 263, 386, 374, 473);
      s.gx[i] = (l[0] + r[0]) / 2;
      s.gy[i] = (l[1] + r[1]) / 2;
    }
    const top = P(f, 10), chin = P(f, 152);
    const fh = Math.hypot(top[0] - chin[0], top[1] - chin[1]) || 1e-3;
    s.faceH[i] = fh;
    if (prev) {
      let m = 0;
      for (const k of [1, 10, 152, 234, 454, 33, 263, 61, 291]) {
        const a = P(f, k), c = P(prev, k);
        m += Math.hypot(a[0] - c[0], a[1] - c[1]);
      }
      s.faceMotion[i] = m / 9 / fh / dt;
    }
    prev = f;
  }
  return s;
}

function blinkEvents(blink: Float32Array, dt: number) {
  const times: number[] = [];
  let closed = false;
  let lastT = -1;
  for (let i = 0; i < blink.length; i++) {
    const v = blink[i];
    if (!Number.isFinite(v)) continue;
    if (!closed && v > 0.45) {
      closed = true;
      const t = i * dt;
      if (t - lastT > 0.12) times.push(t);
      lastT = t;
    } else if (closed && v < 0.3) closed = false;
  }
  return times;
}

function bodySignals(bodies: BodyFrame[], faces: (FaceFrame | null)[], dt: number, aspect: number) {
  const n = bodies.length;
  const arr = () => new Float32Array(n).fill(NaN);
  const shrug = arr(), bodyMotion = arr(), handMotion = arr(), handFace = arr();
  const crossed = new Uint8Array(n);
  const touch: (string | null)[] = new Array(n).fill(null);
  let lastFace: FaceFrame | null = null;
  let lastFaceI = -100;
  for (let i = 0; i < n; i++) {
    const b = bodies[i];
    const f = faces[i];
    if (f) { lastFace = f; lastFaceI = i; }
    const p = b.pose;
    if (p) {
      const V = (k: number) => p[k * 3 + 2];
      const X = (k: number) => p[k * 3] * aspect;
      const Y = (k: number) => p[k * 3 + 1];
      if (V(11) > 0.5 && V(12) > 0.5) {
        const sw = Math.hypot(X(11) - X(12), Y(11) - Y(12)) || 1e-3;
        const shoulderY = (Y(11) + Y(12)) / 2;
        const earY = (Y(7) + Y(8)) / 2;
        shrug[i] = -((shoulderY - earY) / sw);
        if (V(15) > 0.5 && V(16) > 0.5) {
          const sideShoulder = Math.sign(X(11) - X(12));
          const sideWrist = Math.sign(X(15) - X(16));
          const hipY = V(23) > 0.3 ? (Y(23) + Y(24)) / 2 : shoulderY + sw * 1.6;
          const wristsMid = Y(15) > shoulderY && Y(16) > shoulderY && Y(15) < hipY && Y(16) < hipY;
          crossed[i] = sideShoulder !== 0 && sideWrist === -sideShoulder && wristsMid ? 1 : 0;
        }
        const prev = bodies[i - 1]?.pose;
        if (prev) {
          let m = 0;
          for (const k of [11, 12, 13, 14, 15, 16, 0]) m += Math.hypot((p[k * 3] - prev[k * 3]) * aspect, p[k * 3 + 1] - prev[k * 3 + 1]);
          bodyMotion[i] = m / 7 / sw / dt;
        }
      }
    }
    // hands
    const prevB = bodies[i - 1];
    if (b.hands.length && prevB?.hands.length) {
      let m = 0;
      const h = b.hands[0], g = prevB.hands[0];
      for (let k = 0; k < 21; k++) m += Math.hypot((h[k * 2] - g[k * 2]) * aspect, h[k * 2 + 1] - g[k * 2 + 1]);
      handMotion[i] = m / 21 / dt;
    } else if (!b.hands.length) handMotion[i] = 0;
    // touches
    const face = f ?? (i - lastFaceI <= Math.round(1 / dt) ? lastFace : null);
    if (face && b.hands.length) {
      const P = (k: number): [number, number] => [face.lm[k * 2] * aspect, face.lm[k * 2 + 1]];
      const top = P(10), chin = P(152);
      const fh = Math.hypot(top[0] - chin[0], top[1] - chin[1]);
      let minX = 9, maxX = -9, minY = 9, maxY = -9;
      for (let k = 0; k < 468; k++) {
        const q = P(k);
        if (q[0] < minX) minX = q[0];
        if (q[0] > maxX) maxX = q[0];
        if (q[1] < minY) minY = q[1];
        if (q[1] > maxY) maxY = q[1];
      }
      const nose = P(1), mouth = P(13);
      const neck: [number, number] = [chin[0], chin[1] + fh * 0.35];
      let best: string | null = null;
      let bestD = Infinity;
      for (const h of b.hands) {
        for (const tip of [4, 8, 12, 16, 20]) {
          const x = h[tip * 2] * aspect, y = h[tip * 2 + 1];
          const dn = Math.hypot(x - nose[0], y - nose[1]) / fh;
          const dm = Math.hypot(x - mouth[0], y - mouth[1]) / fh;
          const dk = Math.hypot(x - neck[0], y - neck[1]) / fh;
          const inFace = x > minX - fh * 0.05 && x < maxX + fh * 0.05 && y > minY && y < maxY + fh * 0.05;
          const dist = Math.min(dn, dm, dk, inFace ? 0.5 : 9);
          if (dist < bestD) bestD = dist;
          if (dn < 0.16) best = 'touch_nose';
          else if (dm < 0.16 && best !== 'touch_nose') best = 'touch_mouth';
          else if (dk < 0.22 && !best) best = 'touch_neck';
          else if (inFace && !best) best = 'touch_face';
        }
      }
      touch[i] = best;
      handFace[i] = bestD;
    }
  }
  return { shrug, bodyMotion, handMotion, handFace, crossed, touch };
}

// ---------- hit detection ----------
function zOf(sig: Signal, v: number) {
  return (v - sig.base) / sig.scale;
}

function runs(sig: Signal, cue: string, opts: { minDur?: number; maxDur?: number; z?: number; low?: boolean } = {}): CueHit[] {
  const zt = opts.z ?? Z_THRESHOLD;
  const minDur = opts.minDur ?? MIN_DUR;
  const out: CueHit[] = [];
  const v = sig.values;
  let start = -1, peak = -1, peakZ = 0;
  const close = (end: number) => {
    const dur = (end - start) * sig.dt;
    if (dur >= minDur && (!opts.maxDur || dur <= opts.maxDur)) {
      out.push({ cue, start: start * sig.dt, end: end * sig.dt, peakT: peak * sig.dt, z: peakZ, value: v[peak] });
    }
    start = -1;
  };
  for (let i = 0; i < v.length; i++) {
    const x = v[i];
    const z = Number.isFinite(x) ? (opts.low ? -zOf(sig, x) : zOf(sig, x)) : NaN;
    if (z > zt) {
      if (start < 0) { start = i; peak = i; peakZ = z; }
      else if (z > peakZ) { peakZ = z; peak = i; }
    } else if (start >= 0) close(i);
  }
  if (start >= 0) close(v.length);
  return out;
}

// ---------- main ----------
export function analyze(input: AnalysisInput): AnalysisOutput {
  const { faces, bodies, frameDt: dt, audio, transcript, aspect, duration } = input;
  const nV = faces.length;
  const F = faceSignals(faces, dt, aspect);
  const B = bodySignals(bodies, faces, dt, aspect);
  for (const k of Object.keys(F) as (keyof typeof F)[]) bridge(F[k], Math.round(0.3 / dt));

  // blink rate per minute in a 10 s trailing window
  const blinks = blinkEvents(F.blink, dt);
  const blinkRate = new Float32Array(nV).fill(NaN);
  {
    let j0 = 0, j1 = 0;
    for (let i = 0; i < nV; i++) {
      const t = i * dt;
      while (j1 < blinks.length && blinks[j1] <= t) j1++;
      while (j0 < j1 && blinks[j0] < t - 10) j0++;
      const win = Math.min(10, t);
      if (win >= 4 && faces[i]) blinkRate[i] = ((j1 - j0) / win) * 60;
    }
    bridge(blinkRate, Math.round(1 / dt));
  }

  // motion = face + body + hands, smoothed over 1 s
  const motion = new Float32Array(nV).fill(NaN);
  for (let i = 0; i < nV; i++) {
    const parts = [F.faceMotion[i], B.bodyMotion[i], Number.isFinite(B.handMotion[i]) ? B.handMotion[i] * 2 : NaN].filter(Number.isFinite);
    if (parts.length) motion[i] = parts.reduce((a, b) => a + b, 0) / parts.length;
  }
  const motionS = smooth(motion, Math.max(1, Math.round(1 / dt)));

  // audio grid
  const hop = audio.hop;
  const nA = audio.db.length;
  let maxDb = -120;
  for (let i = 0; i < nA; i++) if (audio.db[i] > maxDb) maxDb = audio.db[i];
  // voice activity: above the noise floor by 10 dB and within 35 dB of the loudest frame
  const sortedDb = Array.from(audio.db).sort((x, y) => x - y);
  const noiseFloor = sortedDb[Math.floor(sortedDb.length * 0.1)] ?? -90;
  const gate = Math.max(noiseFloor + 10, maxDb - 35, -60);
  const vad = new Uint8Array(nA);
  for (let i = 0; i < nA; i++) vad[i] = audio.db[i] > gate ? 1 : 0;
  // close gaps shorter than 0.15 s, drop blips shorter than 0.1 s
  const closeRuns = (val: 0 | 1, maxLen: number) => {
    for (let i = 0; i < nA; ) {
      if (vad[i] !== val) { i++; continue; }
      let j = i;
      while (j < nA && vad[j] === val) j++;
      if (i > 0 && j < nA && j - i < maxLen) vad.fill(val ? 0 : 1, i, j);
      i = j;
    }
  };
  closeRuns(0, Math.round(0.15 / audio.hop));
  closeRuns(1, Math.round(0.1 / audio.hop));
  const loud = new Float32Array(nA).fill(NaN);
  const pitch = new Float32Array(nA).fill(NaN);
  const jit = new Float32Array(nA).fill(NaN);
  for (let i = 0; i < nA; i++) {
    if (audio.db[i] > gate) loud[i] = audio.db[i];
    if (audio.f0[i] > 0) pitch[i] = audio.f0[i];
    if (audio.jitter[i] > 0) jit[i] = audio.jitter[i];
  }
  const loudS = smooth(loud, 5);

  // speech rate (words/s, 3 s centred window) on a 0.1 s grid
  const sdt = 0.1;
  const nS = Math.ceil(duration / sdt) + 1;
  const words = transcript.words;
  const rate = new Float32Array(nS).fill(NaN);
  const speaking = new Float32Array(nS).fill(0);
  for (let i = 0; i < nA; i++) if (vad[i]) speaking[Math.min(nS - 1, Math.floor((i * hop) / sdt))] = 1;
  {
    let a = 0, b = 0;
    for (let i = 0; i < nS; i++) {
      const t = i * sdt;
      while (b < words.length && words[b].start <= t + 1.5) b++;
      while (a < b && words[a].end < t - 1.5) a++;
      const cnt = b - a;
      if (cnt >= 2 && speaking[i]) rate[i] = cnt / 3;
    }
  }

  // ----- choose baseline window: calmest 10–25 s stretch with speech, within the first 90 s
  const L = Math.min(25, Math.max(10, duration * 0.3));
  // the norm comes from the opening of the interview: the calmest window that starts in the first 30 s
  const searchEnd = Math.min(duration, 30 + L);
  const probes: [Float32Array, number][] = [[F.brow_inner, dt], [F.lip_press, dt], [motionS, dt], [loudS, hop], [pitch, hop]];
  const globals = probes.map(([a]) => robust(finite(a), 1e-3));
  let bestStart = 0, bestScore = Infinity;
  for (let s0 = 0; s0 + L <= Math.max(L, searchEnd); s0 += 1) {
    let score = 0;
    probes.forEach(([a, d], k) => {
      const vals = finite(a, Math.floor(s0 / d), Math.floor((s0 + L) / d));
      const g = globals[k];
      score += vals.length ? vals.reduce((acc, v) => acc + Math.abs(v - g.base) / g.scale, 0) / vals.length : 3;
    });
    let sp = 0, cnt = 0;
    for (let i = Math.floor(s0 / sdt); i < Math.min(nS, Math.floor((s0 + L) / sdt)); i++) { sp += speaking[i]; cnt++; }
    const speechFrac = cnt ? sp / cnt : 0;
    if (speechFrac < 0.3) score += 4 * (0.3 - speechFrac) * 10;
    score += s0 * 0.03; // prefer the start of the interview
    if (score < bestScore) { bestScore = score; bestStart = s0; }
  }
  const baseline = { start: bestStart, end: Math.min(duration, bestStart + L) };
  const inBase = (d: number) => [Math.floor(baseline.start / d), Math.ceil(baseline.end / d)] as const;

  const signals: Record<string, Signal> = {};
  const add = (id: string, d: number, values: Float32Array, unit: string, dir: 1 | -1 | 0, floor: number) => {
    const sig = mkSignal(id, d, values, unit, dir);
    const [a, b] = inBase(d);
    let vals = finite(values, a, b);
    if (vals.length < 10) vals = finite(values);
    const r = robust(vals.length ? vals : [0], floor);
    sig.base = r.base;
    sig.scale = Math.max(r.scale, floor);
    signals[id] = sig;
    return sig;
  };

  add('brow_inner', dt, F.brow_inner, 'σ', 1, 0.07);
  add('brow_outer', dt, F.brow_outer, 'σ', 1, 0.06);
  add('forehead', dt, F.forehead, 'σ', 1, 0.08);
  add('blink', dt, F.blink, '', 1, 0.1);
  const blinkSig = add('blink_rate', dt, blinkRate, 'blinks/min', 1, 4);
  add('lip_press', dt, F.lip_press, 'σ', 1, 0.08);
  add('lip_bite', dt, F.lip_bite, 'σ', 1, 0.06);
  add('smile_asym', dt, F.smile_asym, '%', 1, 6);
  add('jaw', dt, F.jaw, 'σ', 1, 0.06);
  // gaze / head relative to the baseline axis
  const gxB = robust(finite(F.gx, ...inBase(dt)), 0.01).base;
  const gyB = robust(finite(F.gy, ...inBase(dt)), 0.01).base;
  const yawB = robust(finite(F.yaw, ...inBase(dt)), 1).base;
  const pitchB = robust(finite(F.pitch, ...inBase(dt)), 1).base;
  const rollB = robust(finite(F.roll, ...inBase(dt)), 1).base;
  const gaze = new Float32Array(nV).fill(NaN);
  const turn = new Float32Array(nV).fill(NaN);
  const tilt = new Float32Array(nV).fill(NaN);
  for (let i = 0; i < nV; i++) {
    if (Number.isFinite(F.gx[i])) gaze[i] = Math.hypot(F.gx[i] - gxB, (F.gy[i] - gyB) * 0.8) * 100;
    if (Number.isFinite(F.yaw[i])) turn[i] = Math.abs(F.yaw[i] - yawB);
    if (Number.isFinite(F.roll[i])) tilt[i] = Math.max(Math.abs(F.roll[i] - rollB), Math.abs(F.pitch[i] - pitchB) * 0.8);
  }
  add('gaze', dt, smooth(gaze, 3), '%', 1, 3);
  add('head_turn', dt, turn, '°', 1, 3);
  add('head_tilt', dt, tilt, '°', 1, 3);
  add('shrug', dt, smooth(B.shrug, 3), 'σ', 1, 0.03);
  add('motion', dt, motionS, '', 0, 0.02);
  add('hand_face', dt, B.handFace, '', -1, 0.1);
  add('loudness', hop, loudS, 'dBFS', 1, 2);
  add('pitch', hop, pitch, 'Hz', 1, 8);
  add('jitter', hop, jit, '%', 1, 0.4);
  add('speech_rate', sdt, rate, 'words/s', 1, 0.5);
  add('speaking', sdt, speaking, '', 0, 0.1);

  // ----- hits
  const hits: CueHit[] = [];
  const S = signals;
  hits.push(...runs(S.brow_inner, 'brow_inner'));
  hits.push(...runs(S.brow_outer, 'brow_outer'));
  hits.push(...runs(S.forehead, 'forehead', { minDur: 0.3 }));
  hits.push(...runs(S.lip_press, 'lip_press', { minDur: 0.35 })); // shorter presses are mostly p/b/m articulation
  hits.push(...runs(S.lip_bite, 'lip_bite', { minDur: 0.35 }));
  hits.push(...runs(S.smile_asym, 'smile_asym', { minDur: 0.3 }));
  hits.push(...runs(S.jaw, 'jaw', { minDur: 0.4 }));
  hits.push(...runs(S.gaze, 'gaze_shift'));
  hits.push(...runs(S.head_turn, 'head_turn', { minDur: 0.3 }));
  hits.push(...runs(S.head_tilt, 'head_tilt', { minDur: 0.3 }));
  hits.push(...runs(S.shrug, 'shrug'));
  hits.push(...runs(S.loudness, 'loudness', { minDur: 0.2 }));
  hits.push(...runs(S.pitch, 'pitch_peak'));
  hits.push(...runs(S.jitter, 'jitter', { minDur: 0.3, z: 3 }));
  hits.push(...runs(S.speech_rate, 'speech_rate', { minDur: 0.8 }));
  hits.push(...runs(blinkSig, 'blink_rate', { minDur: 1 }));
  // fidgeting and freezing
  hits.push(...runs(S.motion, 'fidget', { minDur: 0.5 }));
  hits.push(...runs(S.motion, 'freeze', { minDur: 1.5, low: true, z: 1.8 }).map((h) => ({ ...h, z: h.z + 0.7, value: h.end - h.start })));
  // microexpressions: a flash above z 3.5 shorter than 0.5 s, isolated (no other deviation of that signal within ±1 s).
  // Mouth-driven flashes are only counted outside speech, where articulation would explain them.
  const speakingAt = (tt: number) => speaking[Math.min(nS - 1, Math.max(0, Math.round(tt / sdt)))] > 0;
  const microFrom = (sig: Signal, mouth: boolean) => {
    const all = runs(sig, 'micro', { minDur: 0.01, z: 3 });
    for (const h of all) {
      const dur = h.end - h.start;
      if (dur < 0.08 || dur > 0.49 || h.z < 3.5) continue;
      if (all.some((o) => o !== h && Math.abs(o.peakT - h.peakT) < 1)) continue;
      if (mouth && speakingAt(h.peakT)) continue;
      hits.push({ ...h, value: Math.max(dur, dt) });
    }
  };
  microFrom(S.brow_inner, false);
  microFrom(S.brow_outer, false);
  microFrom(S.lip_press, true);
  for (const [id, vals, mouth] of [['smile', F.smile, false], ['frown', F.frown, false], ['sneer', F.sneer, false], ['stretch', F.stretch, true]] as const) {
    const sig = mkSignal(id, dt, vals, '', 1);
    const r = robust(finite(vals, ...inBase(dt)), 0.08);
    sig.base = r.base;
    sig.scale = r.scale;
    microFrom(sig, mouth);
  }
  // blink bursts: 3+ blinks inside 2 s
  for (let i = 0; i + 2 < blinks.length; i++) {
    let j = i;
    while (j + 1 < blinks.length && blinks[j + 1] - blinks[i] <= 2) j++;
    const count = j - i + 1;
    if (count >= 3) {
      hits.push({ cue: 'blink_burst', start: blinks[i], end: blinks[j] + 0.2, peakT: blinks[i + 1], z: 2.4 + count * 0.3, value: count });
      i = j;
    }
  }
  // touches & crossed arms (discrete, from contiguous frames)
  const touchBaseFrac = (() => {
    const [a, b] = inBase(dt);
    let c = 0, n = 0;
    for (let i = a; i < Math.min(b, nV); i++) { n++; if (B.touch[i]) c++; }
    return n ? c / n : 0;
  })();
  for (let i = 0; i < nV; ) {
    const kind = B.touch[i];
    if (!kind) { i++; continue; }
    let j = i;
    while (j + 1 < nV && (B.touch[j + 1] || (j + 2 < nV && B.touch[j + 2]))) j++;
    const dur = (j - i + 1) * dt;
    if (dur >= 0.2) hits.push({ cue: kind, start: i * dt, end: (j + 1) * dt, peakT: (i + Math.floor((j - i) / 2)) * dt, z: (2.8 + Math.min(dur, 3)) * (1 - touchBaseFrac * 0.8), value: dur });
    i = j + 1;
  }
  {
    const [a, b] = inBase(dt);
    let c = 0;
    for (let i = a; i < Math.min(b, nV); i++) c += B.crossed[i];
    const baseCrossed = c / Math.max(1, b - a) > 0.4;
    if (!baseCrossed) {
      for (let i = 0; i < nV; ) {
        if (!B.crossed[i]) { i++; continue; }
        let j = i;
        while (j + 1 < nV && B.crossed[j + 1]) j++;
        const dur = (j - i + 1) * dt;
        if (dur >= 1.5) hits.push({ cue: 'arms_crossed', start: i * dt, end: (j + 1) * dt, peakT: i * dt + 0.5, z: 2.6 + Math.min(dur / 4, 1.5), value: dur });
        i = j + 1;
      }
    }
  }
  // nods / shakes: direction reversals over 1.5 s windows
  const oscillation = (a: Float32Array, cue: string) => {
    const amp = 1.5;
    const ext: number[] = [];
    let dirUp = 0, ref = NaN, refI = 0;
    for (let i = 0; i < a.length; i++) {
      const v = a[i];
      if (!Number.isFinite(v)) continue;
      if (!Number.isFinite(ref)) { ref = v; refI = i; continue; }
      if (dirUp >= 0 && v < ref - amp) { if (dirUp > 0) ext.push(refI * dt); dirUp = -1; ref = v; refI = i; }
      else if (dirUp <= 0 && v > ref + amp) { if (dirUp < 0) ext.push(refI * dt); dirUp = 1; ref = v; refI = i; }
      else if ((dirUp > 0 && v > ref) || (dirUp < 0 && v < ref) || dirUp === 0) { ref = v; refI = i; }
    }
    const out: CueHit[] = [];
    // baseline reversal rate
    const baseRev = ext.filter((t) => t >= baseline.start && t <= baseline.end).length / Math.max(1, baseline.end - baseline.start);
    for (let i = 0; i < ext.length; ) {
      let j = i;
      while (j + 1 < ext.length && ext[j + 1] - ext[j] < 0.8) j++;
      const cycles = Math.floor((j - i + 1) / 2);
      const span = ext[j] - ext[i] + 0.4;
      const rate = (j - i + 1) / span;
      if (cycles >= 2 && rate > baseRev * 2) out.push({ cue, start: ext[i], end: ext[j] + 0.2, peakT: (ext[i] + ext[j]) / 2, z: 2.4 + cycles * 0.35, value: cycles });
      i = j + 1;
    }
    return out;
  };
  hits.push(...oscillation(F.pitch, 'nod'));
  hits.push(...oscillation(F.yaw, 'shake'));

  // speech: pauses, latency, fillers, hedges, repeats, self-corrections
  // pauses = silent stretches (voice activity) inside speech: words within 1.5 s on both sides
  const silences: { a: number; b: number }[] = [];
  for (let i = 0; i < nA; ) {
    if (vad[i]) { i++; continue; }
    let j = i;
    while (j < nA && !vad[j]) j++;
    silences.push({ a: i * hop, b: j * hop });
    i = j;
  }
  const inner = silences.filter((sl) => {
    const before = words.some((w) => w.end <= sl.a + 0.2 && w.end >= sl.a - 1.5);
    const after = words.some((w) => w.start >= sl.b - 0.2 && w.start <= sl.b + 1.5);
    return before && after && sl.b - sl.a > 0.05;
  });
  const baseGaps = inner.filter((sl) => sl.a >= baseline.start && sl.b <= baseline.end).map((sl) => sl.b - sl.a);
  const gapBase = robust(baseGaps.length >= 4 ? baseGaps : inner.map((sl) => sl.b - sl.a), 0.15);
  signals.pauses = { id: 'pauses', dt: sdt, t0: 0, values: new Float32Array(nS).fill(0), base: gapBase.base, scale: gapBase.scale, unit: 's', dir: 1 };
  for (const sl of inner) {
    const g = sl.b - sl.a;
    for (let k = Math.floor(sl.a / sdt); k < Math.min(nS, Math.floor(sl.b / sdt)); k++) signals.pauses.values[k] = g;
    let prev: (typeof words)[number] | undefined;
    for (const w of words) if (w.end <= sl.a + 0.2) prev = w;
    if (prev && /\?\s*$/.test(prev.text) && g > 0.5) {
      hits.push({ cue: 'latency', start: sl.a, end: sl.b, peakT: sl.b - 0.1, z: 2.5 + Math.min(g, 4) * 0.8, value: g });
    } else if (g > 0.6 && g < 6) {
      const z = Math.max((g - gapBase.base) / gapBase.scale, 2.5 + (g - 0.6) * 1.5);
      hits.push({ cue: 'pause', start: sl.a, end: sl.b, peakT: sl.b - 0.05, z: Math.min(z, 7), value: g });
    }
  }
  const lw = words.map((w) => norm(w.text));
  const fillerTimes: number[] = [];
  const hedgeTimes: number[] = [];
  const correctionTimes: number[] = [];
  for (let i = 0; i < lw.length; i++) {
    const bi = i + 1 < lw.length ? `${lw[i]} ${lw[i + 1]}` : '';
    const tri = i + 2 < lw.length ? `${bi} ${lw[i + 2]}` : '';
    if (FILLERS_1.has(lw[i]) || FILLERS_2.includes(bi)) fillerTimes.push(words[i].start);
    if (HEDGES_1.has(lw[i]) || HEDGES_2.includes(bi) || HEDGES_2.includes(tri)) hedgeTimes.push(words[i].start);
    if (CORRECTIONS_2.includes(bi) || CORRECTIONS_2.includes(tri) || CORRECTIONS_1.has(lw[i]) || /-$/.test(words[i].text.trim())) correctionTimes.push(words[i].start);
    if (i > 0 && lw[i] && lw[i] === lw[i - 1] && lw[i].length > 0) {
      hits.push({ cue: 'repeat', start: words[i - 1].start, end: words[i].end, peakT: words[i].start, z: 2.7, value: 2 });
    }
  }
  const clusterHits = (times: number[], cue: string, minCount: number, base: number) => {
    for (let i = 0; i < times.length; ) {
      let j = i;
      while (j + 1 < times.length && times[j + 1] - times[i] <= 5) j++;
      const count = j - i + 1;
      if (count >= minCount) hits.push({ cue, start: times[i], end: times[j] + 0.4, peakT: times[i], z: base + count * 0.3, value: count });
      i = j + 1;
    }
  };
  clusterHits(fillerTimes, 'filler', 2, 2.2);
  clusterHits(hedgeTimes, 'hedge', 1, 2.3);
  clusterHits(correctionTimes, 'self_correct', 1, 2.5);

  hits.sort((a, b) => a.start - b.start);

  // ----- merge into events
  const events = selectEvents(hits, input, signals, baseline);

  // counts
  const cueCounts: Record<string, number> = {};
  for (const h of hits) cueCounts[h.cue] = (cueCounts[h.cue] ?? 0) + 1;
  cueCounts.__fillers = fillerTimes.length;
  cueCounts.__hedges = hedgeTimes.length;
  cueCounts.__blinks = blinks.length;

  // channel summaries
  const summary = (id: string, sig: Signal, unit = sig.unit): ChannelSummary => {
    let peak = -Infinity, peakT = 0;
    for (let i = 0; i < sig.values.length; i++) if (Number.isFinite(sig.values[i]) && sig.values[i] > peak) { peak = sig.values[i]; peakT = i * sig.dt; }
    return { id, unit, baseline: sig.base, peak: Number.isFinite(peak) ? peak : NaN, peakT };
  };
  const longestPause = hits.filter((h) => h.cue === 'pause' || h.cue === 'latency').reduce((m, h) => (h.value > m.v ? { v: h.value, t: h.start } : m), { v: 0, t: 0 });
  const channels: ChannelSummary[] = [
    summary('loudness', S.loudness),
    summary('pitch', S.pitch),
    summary('jitter', S.jitter),
    summary('speech_rate', S.speech_rate),
    { id: 'pauses', unit: 's', baseline: gapBase.base, peak: longestPause.v, peakT: longestPause.t },
    summary('blink_rate', S.blink_rate),
    { ...summary('brow_inner', S.brow_inner, '%'), baseline: S.brow_inner.base * 100, peak: summary('x', S.brow_inner).peak * 100 },
    summary('gaze', S.gaze),
    summary('head_turn', S.head_turn),
    { ...summary('hand_face', S.hand_face, 'touches'), baseline: 0, peak: hits.filter((h) => h.cue.startsWith('touch_')).length },
  ];

  return { signals, baseline, hits, events, channels, cueCounts };
}

const ZONE_WEIGHT: Record<string, number> = { brows: 1.1, forehead: 1.1, eyes: 1.05, mouth: 1.1, jaw: 1, head: 0.95, hands: 1.2, body: 1, voice: 1, speech: 0.9 };

function selectEvents(hits: CueHit[], input: AnalysisInput, _signals: Record<string, Signal>, baseline: { start: number; end: number }): KeyEvent[] {
  // local clusters: the strongest hit seeds an event and absorbs hits whose peak lies within ±1 s
  const order = [...hits].sort((x, y) => y.z - x.z);
  const taken = new Set<CueHit>();
  const clusters: CueHit[][] = [];
  for (const seed of order) {
    if (taken.has(seed)) continue;
    const cl = hits.filter((h) => !taken.has(h) && Math.abs(h.peakT - seed.peakT) <= 1);
    cl.forEach((h) => taken.add(h));
    clusters.push(cl);
  }
  const cands = clusters.map((cl) => {
    const scored = cl.map((h) => ({ h, s: Math.min(h.z, 8) * (ZONE_WEIGHT[CUES[h.cue]?.zone] ?? 1) }));
    scored.sort((a, b) => b.s - a.s);
    const primary = scored[0].h;
    const distinct = [...new Set(cl.map((h) => h.cue))];
    const strength = Math.min(primary.z, 8) / Z_THRESHOLD + 0.3 * Math.min(4, distinct.length - 1);
    return { primary, cues: [primary.cue, ...distinct.filter((c) => c !== primary.cue)], strength, start: Math.min(...cl.map((h) => h.start)), end: Math.max(...cl.map((h) => h.end)) };
  });
  // greedy pick with spacing and diversity
  const N = input.keyMoments;
  const chosen: typeof cands = [];
  const used: Record<string, number> = {};
  const pool = [...cands];
  while (chosen.length < N && pool.length) {
    let bi = -1, bs = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      const c = pool[i];
      const inBaseline = c.primary.peakT >= baseline.start && c.primary.peakT <= baseline.end ? 0.85 : 1;
      const s = c.strength * Math.pow(0.75, used[c.primary.cue] ?? 0) * inBaseline;
      if (s > bs) { bs = s; bi = i; }
    }
    const c = pool.splice(bi, 1)[0];
    if (chosen.some((x) => Math.abs(x.primary.peakT - c.primary.peakT) < 4)) continue;
    chosen.push(c);
    used[c.primary.cue] = (used[c.primary.cue] ?? 0) + 1;
  }
  chosen.sort((a, b) => a.primary.peakT - b.primary.peakT);
  return chosen.map((c, i) => {
    const def = CUES[c.primary.cue];
    const t = c.primary.peakT;
    const fi = Math.min(input.faces.length - 1, Math.max(0, Math.round(t / input.frameDt)));
    const { crop, zoom } = cropFor(def.zone, c.primary.cue, input, fi);
    const quote = quoteAt(input.transcript, t);
    let value = c.primary.value;
    if (def.unit === 'σ') value = c.primary.z;
    return {
      id: i + 1, t, start: c.start, end: c.end, cue: c.primary.cue, cues: c.cues, strength: c.strength,
      value, unit: def.unit, valueLabel: '', quote, crop, zoom,
    };
  });
}

export function quoteAt(tr: Transcript, t: number): string {
  const ws = tr.words.filter((w) => w.end >= t - 2.2 && w.start <= t + 2.2);
  if (!ws.length) {
    // nearest preceding words
    const prev = tr.words.filter((w) => w.end < t).slice(-6);
    return prev.map((w) => w.text).join(' ');
  }
  return ws.slice(0, 16).map((w) => w.text).join(' ');
}

const ZONE_POINTS: Record<string, number[]> = {
  forehead: [10, 109, 338, 67, 297, 70, 300, 105, 334, 107, 336, 63, 293],
  brows: [70, 63, 105, 66, 107, 336, 296, 334, 293, 300, 151, 159, 386],
  eyes: [33, 133, 362, 263, 159, 145, 386, 374, 70, 300, 168],
  mouth: [61, 291, 0, 17, 13, 14, 37, 267, 84, 314, 2],
  jaw: [61, 291, 152, 172, 397, 136, 365, 2],
};

function cropFor(zone: string, cue: string, input: AnalysisInput, fi: number): { crop: Rect; zoom: number } {
  const aspect = input.aspect;
  // nearest frame with a face
  let f: FaceFrame | null = null;
  for (let d = 0; d < 15 && !f; d++) f = input.faces[fi - d] ?? input.faces[fi + d] ?? null;
  const pts: [number, number][] = [];
  const addFace = (ids: number[] | null) => {
    if (!f) return;
    if (ids) for (const k of ids) pts.push([f.lm[k * 2], f.lm[k * 2 + 1]]);
    else for (let k = 0; k < 468; k += 3) pts.push([f.lm[k * 2], f.lm[k * 2 + 1]]);
  };
  let pad = 2.1;
  if (ZONE_POINTS[zone] && cue !== 'micro') addFace(ZONE_POINTS[zone]);
  else if (zone === 'hands') {
    const b = input.bodies[fi];
    for (const h of b?.hands ?? []) for (let k = 0; k < 21; k++) pts.push([h[k * 2], h[k * 2 + 1]]);
    addFace([10, 152, 234, 454]);
    pad = 1.3;
  } else if (zone === 'body') {
    const p = input.bodies[fi]?.pose;
    if (p) for (const k of [0, 7, 8, 11, 12, 13, 14, 15, 16]) if (p[k * 3 + 2] > 0.4) pts.push([p[k * 3], p[k * 3 + 1]]);
    pad = 1.25;
  } else if (zone === 'voice' || zone === 'speech') {
    addFace([10, 152, 234, 454, 61, 291]);
    pad = 1.5;
  } else {
    addFace(null);
    pad = 1.35;
  }
  if (!pts.length) return { crop: { x: 0, y: 0, w: 1, h: 1 }, zoom: 1 };
  let minX = 1, minY = 1, maxX = 0, maxY = 0;
  for (const [x, y] of pts) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  // match the frame aspect ratio
  // a crop with equal normalised width and height has the frame's aspect ratio in pixels
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const side = Math.max((maxX - minX) * pad, (maxY - minY) * pad, 0.02 * aspect);
  // do not magnify beyond the source detail: keep at least ~170 source pixels across the crop
  const maxZoom = Math.max(1, Math.min(6, Math.min(input.width, input.height) / 170));
  const zoom = Math.max(1, Math.min(maxZoom, 1 / side));
  const w = 1 / zoom;
  const h = 1 / zoom;
  const x = Math.min(1 - w, Math.max(0, cx - w / 2));
  const y = Math.min(1 - h, Math.max(0, cy - h / 2));
  return { crop: { x, y, w, h }, zoom };
}
