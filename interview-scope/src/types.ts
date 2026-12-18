export type Lang = 'en' | 'ru';
export type SpeechLang = 'en' | 'ru' | 'hy' | 'auto';

export interface CaseInfo {
  file: File;
  topic: string;
  codename: string;
  speechLang: SpeechLang;
  keyMoments: number;
}

/** One analysed video frame (vision workers). */
export interface FaceFrame {
  t: number;
  /** 478 landmarks, x,y normalised to [0,1] */
  lm: Float32Array;
  /** 52 blendshape scores in MediaPipe order */
  bs: Float32Array;
  yaw: number;
  pitch: number;
  roll: number;
}

export interface BodyFrame {
  t: number;
  /** up to two hands, 21 landmarks x,y each */
  hands: Float32Array[];
  /** 33 pose landmarks x,y,visibility, or null */
  pose: Float32Array | null;
}

export interface Word {
  text: string;
  start: number;
  end: number;
}

export interface Transcript {
  text: string;
  words: Word[];
  language: string;
}

/** Audio features at a fixed hop. */
export interface AudioFeatures {
  hop: number; // seconds
  db: Float32Array; // dBFS
  f0: Float32Array; // Hz, 0 = unvoiced
  jitter: Float32Array; // %, 0 = n/a
  centroid: Float32Array; // Hz
  flatness: Float32Array;
  /** downsampled peak envelope for drawing (per hop) */
  peak: Float32Array;
}

/** A continuous signal sampled on a uniform grid. */
export interface Signal {
  id: string;
  dt: number;
  t0: number;
  values: Float32Array; // NaN = missing
  /** baseline median and robust scale */
  base: number;
  scale: number;
  unit: string;
  /** direction considered a deviation: 1 high, -1 low, 0 both */
  dir: 1 | -1 | 0;
}

export type Zone = 'forehead' | 'brows' | 'eyes' | 'mouth' | 'jaw' | 'head' | 'hands' | 'body' | 'voice' | 'speech';

export interface CueHit {
  cue: string;
  start: number;
  end: number;
  peakT: number;
  z: number; // peak z (or equivalent strength)
  value: number; // measured value in cue unit
}

export interface Rect { x: number; y: number; w: number; h: number }

export interface KeyEvent {
  id: number;
  t: number;
  start: number;
  end: number;
  cue: string; // primary cue id
  cues: string[]; // all cue ids merged into this event
  strength: number;
  value: number;
  unit: string;
  valueLabel: string;
  quote: string;
  crop: Rect; // normalised crop region in frame
  zoom: number;
  /** texts written by Claude, per UI language (templates are used otherwise) */
  claude?: Partial<Record<Lang, EventTexts>>;
  thumb?: string; // dataURL of the crop
}

export interface EventTexts {
  title: string;
  description: string;
  meaning: string;
}

export interface ChannelSummary {
  id: string;
  unit: string;
  baseline: number;
  peak: number;
  peakT: number;
}

export interface Analysis {
  info: Omit<CaseInfo, 'file'> & { fileName: string };
  duration: number;
  width: number;
  height: number;
  fps: number;
  faces: (FaceFrame | null)[];
  bodies: BodyFrame[];
  frameDt: number;
  transcript: Transcript;
  audio: AudioFeatures;
  signals: Record<string, Signal>;
  baseline: { start: number; end: number };
  hits: CueHit[];
  events: KeyEvent[];
  channels: ChannelSummary[];
  cueCounts: Record<string, number>;
  createdAt: string;
}
